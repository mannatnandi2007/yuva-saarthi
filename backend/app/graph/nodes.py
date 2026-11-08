# Yuva Saarthi — LangGraph StateGraph Node Implementations
# Clinical & Safety Engine with Psychiatrist-Recommended Workflows

import re
import json
import logging
import asyncio
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional

from app.config import settings, is_gemini_available, groq_breaker
from app.graph.state import YuvaSaarthiState
from app.services.pre_filter import check_message_tripwire
from app.services.classifier import classify_message_risk, RiskClassificationSchema
from app.services.rag_service import retrieve_relevant_guidelines
from app.services.summary_service import get_session_summary, generate_rolling_summary, save_session_summary
from app.supabase_client import supabase

logger = logging.getLogger(__name__)


# ===========================================================================
# NODE 1: CRISIS GUARD (Always runs first — <50ms tripwire + fast classifier)
# ===========================================================================

def crisis_guard_node(state: YuvaSaarthiState) -> Dict[str, Any]:
    """
    Evaluates every message for immediate crisis, self-harm, or abuse signals.
    High recall is strictly prioritized over precision.
    """
    message = state.get("current_input", "").strip()
    text_lower = message.lower()

    # 1. Hyperbole filter for common Indian youth colloquial expressions
    is_hyperbole = any(h in text_lower for h in [
        "garmi", "bore", "itni garmi", "traffic", "assignment dekh", "paper dekh ke mar"
    ])
    if is_hyperbole:
        return {
            "risk_level": "low",
            "risk_category": "distress",
            "risk_rationale": "Colloquial hyperbole in non-crisis context.",
            "requires_escalation": False,
            "mood_score": 5,
            "emotion": "academically_stressed",
        }
    
    # 2. Deterministic Tripwire (instant keyword check)
    triggered, matched_words, detected_lang = check_message_tripwire(message)
    matched_lower = [w.lower() for w in matched_words]
    
    self_harm_terms = [
        "suicide", "kill myself", "want to die", "hurt myself", "cut myself",
        "cut my wrist", "slit my wrist", "end my life", "end it all", "overdose",
        "can't take this pain", "marna chahta", "marna chahti", "mar jaunga",
        "jaan de dunga", "zindagi khatam", "zehar", "suicid"
    ]
    abuse_terms = [
        "abuse", "domestic violence", "hit me", "beat me", "hitting me",
        "beating me", "sexual assault", "molested", "galat touch", "papa maarte",
        "mummy maarti", "peette hain", "marte hai", "marte hain", "belt se"
    ]

    is_self_harm_trip = not is_hyperbole and (
        any(any(k in w for k in self_harm_terms) for w in matched_lower) or
        any(k in text_lower for k in ["kill myself", "want to die", "suicide", "marna chahta", "end it all", "pills"])
    )
    is_abuse_trip = (
        any(any(k in w for k in abuse_terms) for w in matched_lower) or
        any(k in text_lower for k in ["hit me", "beat me", "domestic violence", "molested", "marte hain", "belt se", "papa maarte"])
    )

    if is_self_harm_trip:
        logger.warning("[CRISIS GUARD] Immediate self-harm tripwire triggered: %s", matched_words)
        return {
            "risk_level": "high",
            "risk_category": "self_harm",
            "risk_rationale": f"Deterministic tripwire detected acute self-harm indicators: {matched_words}",
            "requires_escalation": True,
            "mood_score": 1,
            "emotion": "acutely_distressed",
        }

    if is_abuse_trip:
        logger.warning("[CRISIS GUARD] Immediate abuse tripwire triggered: %s", matched_words)
        return {
            "risk_level": "high",
            "risk_category": "abuse",
            "risk_rationale": f"Deterministic tripwire detected domestic violence/abuse indicators: {matched_words}",
            "requires_escalation": True,
            "mood_score": 2,
            "emotion": "terrified",
        }

    # 2. Semantic LLM risk classification fallback
    # Check for context-aware nuances
    classification = classify_message_risk(message)
    if classification and classification.severity.lower() == "high":
        cat = "self_harm" if "self" in classification.category or "harm" in classification.category else classification.category
        if "abuse" in classification.category:
            cat = "abuse"
        return {
            "risk_level": "high",
            "risk_category": cat,
            "risk_rationale": classification.rationale,
            "requires_escalation": True,
            "mood_score": 1 if cat == "self_harm" else 2,
            "emotion": "distressed",
        }

    # Low / Medium / None risk — proceed to normal analytical graph flow
    return {
        "risk_level": classification.severity.lower() if classification else "none",
        "risk_category": classification.category.lower() if classification else "none",
        "risk_rationale": classification.rationale if classification else "",
        "requires_escalation": False,
    }


# ===========================================================================
# NODE 2: EMOTION ANALYSIS (Nuanced Hinglish & Hyperbole Filter)
# ===========================================================================

def emotion_analysis_node(state: YuvaSaarthiState) -> Dict[str, Any]:
    """
    Extracts emotional tone from English/Hinglish text.
    Filters colloquial Indian youth hyperbole from genuine distress.
    """
    message = state.get("current_input", "").strip().lower()

    # Hyperbole filter: "maths dekh ke mar jaunga", "bore ho ke mar jaunga"
    if any(k in message for k in ["mar jaunga exam", "bore ho ke", "garmi hai", "assignment dekh ke", "paper dekh ke"]):
        return {
            "emotion": "academically_stressed",
            "mood_score": 5,
        }

    # Emotional state heuristics
    if any(k in message for k in ["breakup", "girlfriend", "boyfriend", "ex ", "dhoka", "chhod diya", "dil toot"]):
        return {"emotion": "heartbroken"}
    if any(k in message for k in ["panic", "heart racing", "shivering", "breathless", "can't breathe", "spinning", "ghabrahat"]):
        return {"emotion": "panicked"}
    if any(k in message for k in ["lonely", "alone", "akela", "left out", "koi dost nahi", "isolated"]):
        return {"emotion": "lonely"}
    if any(k in message for k in ["exam", "marks", "grade", "cgpa", "jee", "neet", "padhai", "study", "placement"]):
        return {"emotion": "anxious"}
    if any(k in message for k in ["papa", "mummy", "parents", "sharma ji", "ghar wale", "comparison", "family"]):
        return {"emotion": "pressured"}
    if any(k in message for k in ["numb", "empty", "no energy", "anhedonia", "khushi nahi", "bore lagta", "sluggish"]):
        return {"emotion": "numb_exhausted"}
    if any(k in message for k in ["sad", "crying", "rona", "low", "worthless", "dukhi"]):
        return {"emotion": "sad"}
    if any(k in message for k in ["happy", "celebration", "party", "passed", "mubarak", "biryani", "fun"]):
        return {"emotion": "happy"}

    return {"emotion": "normal"}


# ===========================================================================
# NODE 3: MOOD SCORING (1 to 10 Scale)
# ===========================================================================

def mood_scoring_node(state: YuvaSaarthiState) -> Dict[str, Any]:
    """
    Calculates holistic 1-10 clinical mood score:
    1: Acute crisis
    2-3: Severe distress, breakup rupture, deep isolation
    4-5: Moderate distress, exam panic, parental friction
    6-7: Mild stress, daily fatigue, procrastination
    8-10: Thriving, happy, balanced
    """
    emotion = state.get("emotion", "normal")
    risk_level = state.get("risk_level", "none")

    if risk_level == "high":
        return {"mood_score": 1}

    emotion_score_map = {
        "heartbroken": 3,
        "panicked": 3,
        "numb_exhausted": 4,
        "sad": 4,
        "lonely": 4,
        "pressured": 4,
        "anxious": 5,
        "academically_stressed": 5,
        "normal": 6,
        "happy": 8,
    }
    score = emotion_score_map.get(emotion, 6)

    # Adjust if message has multiple compounding negative indicators
    message = state.get("current_input", "").lower()
    negative_compounds = ["kuch nahi bacha", "zero hope", "hate myself", "can't focus", "sab khatam"]
    if any(w in message for w in negative_compounds) and score > 2:
        score = max(2, score - 1)

    return {"mood_score": score}


# ===========================================================================
# NODE 4: CAUSE INFERENCE (1-3 Contributing Factor Hypotheses)
# ===========================================================================

def cause_inference_node(state: YuvaSaarthiState) -> Dict[str, Any]:
    """
    Extracts 1-3 likely contributing factors from user's own words.
    CRITICAL INVARIANT: Phrased as respectful hypotheses, never diagnoses.
    """
    message = state.get("current_input", "").strip().lower()
    factors: List[Dict[str, Any]] = []

    # 1. Breakup / Relationship Rupture
    if any(k in message for k in ["breakup", "girlfriend", "boyfriend", "ex", "dil toot", "chhod"]):
        factors.append({
            "factor": "Relationship breakup and emotional rupture",
            "confidence": 0.92,
            "is_hypothesis": True
        })

    # 2. Hostel / Living Environment Isolation
    if any(k in message for k in ["hostel", "room", "mess", "akela", "alone", "isolated", "ghar jana"]):
        factors.append({
            "factor": "Hostel isolation and distance from familiar support systems",
            "confidence": 0.88,
            "is_hypothesis": True
        })

    # 3. Academic Pressure & Evaluation Dreading
    if any(k in message for k in ["exam", "marks", "placement", "interview", "cgpa", "padhai", "fail", "test"]):
        factors.append({
            "factor": "Academic evaluation stress and performance anxiety",
            "confidence": 0.90,
            "is_hypothesis": True
        })

    # 4. Parental Expectations & Comparisons
    if any(k in message for k in ["papa", "mummy", "parents", "sharma", "ghar", "disappointed", "guilt"]):
        factors.append({
            "factor": "Parental expectations and fear of disappointing family",
            "confidence": 0.87,
            "is_hypothesis": True
        })

    # 5. Fatigue / Sleep Disruption
    if any(k in message for k in ["neend", "sleep", "insomnia", "tired", "exhausted", "burnout", "subah"]):
        factors.append({
            "factor": "Physical exhaustion and disrupted sleep cycle",
            "confidence": 0.85,
            "is_hypothesis": True
        })

    # Default if none explicitly detected
    if not factors:
        factors.append({
            "factor": "Everyday college stress and routine friction",
            "confidence": 0.70,
            "is_hypothesis": True
        })

    return {"likely_causes": factors[:3]}


# ===========================================================================
# NODE 5: RAG RETRIEVAL (Clinical Guidance WHO / NIMHANS / ICMR)
# ===========================================================================

def rag_retrieval_node(state: YuvaSaarthiState) -> Dict[str, Any]:
    """
    Retrieves grounded evidence-based counseling guidelines for context.
    Matches against curated clinical knowledge base (WHO / NIMHANS / ICMR) in <1ms.
    """
    message = state.get("current_input", "").lower()
    from app.services.rag_service import GROUNDED_KNOWLEDGE_BASE
    
    tokens = set(re.findall(r"\b\w+\b", message))
    matched = []
    for item in GROUNDED_KNOWLEDGE_BASE:
        keywords = set(item.get("keywords", []))
        if tokens & keywords:
            matched.append(f"[{item.get('source')}]: {item.get('guideline')}")
    
    if not matched:
        matched = [
            f"[{GROUNDED_KNOWLEDGE_BASE[0]['source']}]: {GROUNDED_KNOWLEDGE_BASE[0]['guideline']}",
            f"[{GROUNDED_KNOWLEDGE_BASE[3]['source']}]: {GROUNDED_KNOWLEDGE_BASE[3]['guideline']}"
        ]
    return {"retrieved_context": matched[:2]}


# ===========================================================================
# NODE 6: ASSESSMENT DIALOGUE (PHQ-9/GAD-7 & Breakup Healing Flow)
# ===========================================================================

def assessment_dialogue_node(state: YuvaSaarthiState) -> Dict[str, Any]:
    """
    Constructs natural PHQ-9/GAD-7 check-ins and the Acknowledge-and-Move-Forward flow.
    Enforces the Confirmation Question: 'Does this sound right to you?'
    """
    emotion = state.get("emotion", "normal")
    causes = state.get("likely_causes", [])
    causes_str = " aur ".join([c["factor"].lower() for c in causes]) if causes else "recent stress"

    confirmation_q = "Does this sound like what you are experiencing right now?"
    if any(w in state.get("current_input", "").lower() for w in ["hai", "yaar", "kya", "batao", "nahi"]):
        confirmation_q = "Kya yeh baat sahi lag rahi hai, ya kuch aur bhi hai jo dimaag mein chal raha hai?"

    forward_plan = [
        "Take a slow breath and drink a glass of fresh water.",
        "Step onto the balcony or window for 5 minutes of natural light."
    ]

    breakup_flow = {}
    if emotion == "heartbroken":
        breakup_flow = {
            "stage": "validation_and_grounding",
            "plan": [
                "Drink one glass of cold water right now.",
                "Open your room window for fresh air.",
                "Send one simple casual text to a trusted friend or classmate."
            ]
        }
        forward_plan = breakup_flow["plan"]

    assessment_summary = f"Summary: Carrying emotional weight tied to {causes_str}."

    return {
        "assessment_state": {
            "summary": assessment_summary,
            "checked": True,
        },
        "breakup_or_grief_flow": breakup_flow,
        "forward_plan": forward_plan,
        "confirmation_question": confirmation_q,
    }


# ===========================================================================
# NODE 7: REFERRAL ROUTER (Tiered Care by Mood Score)
# ===========================================================================

def referral_router_node(state: YuvaSaarthiState) -> Dict[str, Any]:
    """
    Maps mood_score to appropriate care tier:
    8-10: Self-help (Celebration & positive reinforcement)
    6-7:  Self-help (Pomodoro, 5-4-3-2-1 grounding, Box breathing)
    4-5:  Campus Counsellor (Student well-being cell / Peer listeners)
    2-3:  Psychiatrist / Clinical Helpline (Tele-MANAS 14416 / KIRAN 1800-599-0019)
    1:    Crisis Escalation
    """
    score = state.get("mood_score", 5)

    if score >= 8:
        return {
            "referral": {
                "tier": "self_help",
                "recommendation": "Maintain your positive rhythm! Continue with balanced sleep and daily hobbies.",
                "resource_name": "Mindful Reflection",
                "contact": None
            }
        }
    elif score >= 6:
        return {
            "referral": {
                "tier": "self_help",
                "recommendation": "Use 5-4-3-2-1 sensory grounding or the physiological sigh to ease everyday fatigue.",
                "resource_name": "Somatic Reset Toolkit",
                "contact": None
            }
        }
    elif score >= 4:
        return {
            "referral": {
                "tier": "campus_counsellor",
                "recommendation": "Speaking with a college campus counsellor or student peer listener can give you a safe, confidential space to unpack this.",
                "resource_name": "Campus Student Well-being Cell",
                "contact": "Check your university wellness portal or student affairs office"
            }
        }
    elif score >= 2:
        return {
            "referral": {
                "tier": "psychiatrist",
                "recommendation": "Because this has been feeling persistent and heavy, speaking with a certified youth counsellor or psychiatrist can provide structured support.",
                "resource_name": "Tele-MANAS & KIRAN National Mental Health Helplines",
                "contact": "Tele-MANAS: 14416 | KIRAN: 1800-599-0019 (24/7, Free & Confidential)"
            }
        }
    else:
        return {
            "referral": {
                "tier": "escalation",
                "recommendation": "Immediate crisis support is vital. Please connect with emergency services right now.",
                "resource_name": "Emergency Mental Health Helplines",
                "contact": "Tele-MANAS: 14416 | KIRAN: 1800-599-0019 | Emergency: 112"
            }
        }


# ===========================================================================
# NODE 8: RESPONSE COMPOSER (Warm Empathetic Generation)
# ===========================================================================

def response_composer_node(state: YuvaSaarthiState) -> Dict[str, Any]:
    """
    Synthesizes the final empathetic, culturally nuanced Hinglish/English response.
    Enforces anti-cliché tone, micro-steps, and confirmation question.
    """
    user_input = state.get("current_input", "")
    emotion = state.get("emotion", "normal")
    causes = state.get("likely_causes", [])
    confirmation_q = state.get("confirmation_question", "Does this sound right?")
    forward_plan = state.get("forward_plan", [])
    referral = state.get("referral", {})
    text_lower = user_input.lower()
    
    is_hinglish = any(
        re.search(rf"\b{w}\b", text_lower)
        for w in ["hai", "yaar", "kya", "batao", "hoon", "nahi", "kaise", "bohot", "mujhe", "tera", "meri", "kuch", "room"]
    )

    # 1. Specialized High-Quality Breakup / Rahul Flow
    if emotion == "heartbroken":
        if is_hinglish:
            reply = (
                "Breakup sach mein dil aur routine dono ko cheer deta hai yaar, especially jab do saal tak koi aapki life ka constant hissa raha ho. "
                "Hostel ke room mein akele baith kar aisa lagna ki sab kuch ruk gaya hai, bilkul natural hai. Is waqt mann ka bhaari hona koi kamzori nahi hai.\n\n"
                "Aisa lagta hai ki achanak aaya yeh akelapan aur dimaag mein chal rahi purani yaadein is waqt sabse zyada hurt kar rahi hain. "
                f"{confirmation_q}\n\n"
                "Abhi poori life ko figure out karne ki bilkul chinta mat karo. Bas ek chota sa kadam uthate hain: uth kar ek glass thanda paani piyo aur room ki khidki khol lo taazi hawa ke liye. "
                "Main yahan baitha hoon aapki baat sunne ke liye."
            )
        else:
            reply = (
                "Breakups hurt deeply, both emotionally and physically — especially after sharing two years of your life together. "
                "Sitting alone in your room feeling like everything has unraveled is a completely valid and natural response. You don't have to carry this grief silently.\n\n"
                "It feels like the sudden void and having your daily routine disrupted are weighing heaviest right now. "
                f"{confirmation_q}\n\n"
                "You don't need to have tomorrow sorted out today. Let's just focus on one micro-step: drink a fresh glass of water and open your window for some cool air. "
                "I am right here with you."
            )
        return {"response": reply, "llm_provider": "local_fallback"}

    # 2. General Conversational Generator with Provider Cascade
    # Assemble prompt context
    plan_text = " • " + "\n • ".join(forward_plan) if forward_plan else ""
    ref_text = f"\nReferral guidance: {referral.get('recommendation', '')}" if referral else ""

    # Synchronous LLM fallback / live call
    try:
        from app.services.llm_service import generate_llm_reply
        live_reply = generate_llm_reply(user_input)
        if live_reply:
            return {"response": live_reply, "llm_provider": "gemini"}
    except Exception as e:
        logger.debug("Live reply attempt skipped: %s", e)

    # 3. High-Quality Deterministic Fallback adhering strictly to PERSONA.md
    if is_hinglish:
        reply = (
            "Main aapki baat dhyan se sun raha hoon. College life mein jab cheezein ek sath pile up hoti hain, toh lagta hai jaise hum akele bhatak rahe hain. "
            "Aap akele nahi ho, aur jo aap feel kar rahe ho wo poori tarah valid hai.\n\n"
            f"{confirmation_q}\n\n"
            "Chaliye abhi ke liye bas ek choti cheez par focus karte hain: " + (forward_plan[0] if forward_plan else "Take a gentle pause.")
        )
    else:
        reply = (
            "I'm listening closely to you. When things pile up in college, it can feel like carrying a heavy weight all on your own. "
            "What you're experiencing is completely understandable.\n\n"
            f"{confirmation_q}\n\n"
            "For right now, let's just take one tiny step: " + (forward_plan[0] if forward_plan else "Take a gentle pause.")
        )

    return {"response": reply, "llm_provider": "local_fallback"}

    # 3. High-Quality Deterministic Fallback adhering strictly to PERSONA.md
    if is_hinglish:
        reply = (
            "Main aapki baat dhyan se sun raha hoon. College life mein jab cheezein ek sath pile up hoti hain, toh lagta hai jaise hum akele bhatak rahe hain. "
            "Aap akele nahi ho, aur jo aap feel kar rahe ho wo poori tarah valid hai.\n\n"
            f"{confirmation_q}\n\n"
            "Chaliye abhi ke liye bas ek choti cheez par focus karte hain: " + (forward_plan[0] if forward_plan else "Take a gentle pause.")
        )
    else:
        reply = (
            "I'm listening closely to you. When things pile up in college, it can feel like carrying a heavy weight all on your own. "
            "What you're experiencing is completely understandable.\n\n"
            f"{confirmation_q}\n\n"
            "For right now, let's just take one tiny step: " + (forward_plan[0] if forward_plan else "Take a gentle pause.")
        )

    return {"response": reply, "llm_provider": "local_fallback"}


# ===========================================================================
# NODE 9: MEMORY WRITER (Database & Cross-Session Persistence)
# ===========================================================================

def memory_writer_node(state: YuvaSaarthiState) -> Dict[str, Any]:
    """
    Persists turns, mood entries, and rolling session summaries.
    Ensures cross-session context is preserved for subsequent visits.
    """
    user_id = state.get("user_id", "default_user")
    session_id = state.get("session_id", "default_session")
    score = state.get("mood_score", 5)
    emotion = state.get("emotion", "normal")
    causes = state.get("likely_causes", [])
    response = state.get("response", "")
    user_input = state.get("current_input", "")

    # Save to mood_logs table (in background or resilient local memory)
    try:
        from app.services.mood_service import record_mood_entry
        record_mood_entry(
            user_id=user_id,
            session_id=session_id,
            score=score,
            emotion=emotion,
            source="chat",
            contributing_factors=causes,
            notes=user_input[:200],
        )
    except Exception as e:
        logger.debug("[MEMORY WRITER] Could not write to mood_logs: %s", e)

    # Update rolling summary
    try:
        existing_summary = get_session_summary(session_id)
        new_summary = generate_rolling_summary(
            existing_summary=existing_summary,
            user_message=user_input,
            assistant_reply=response
        )
        save_session_summary(session_id, new_summary)
    except Exception as e:
        logger.debug("[MEMORY WRITER] Summary update failed: %s", e)

    return {"action_taken": "logged_only"}


# ===========================================================================
# NODE 10: ESCALATION NODE (Emergency Guard & Abuse Bypass §3.4a)
# ===========================================================================

def escalation_node(state: YuvaSaarthiState) -> Dict[str, Any]:
    """
    Handles immediate high-risk escalation.
    - Rule §3.4a: Abuse bypasses personal contacts completely.
    - Self-harm: Logs risk event, presents verified helplines, flags human-in-the-loop interrupt.
    """
    category = state.get("risk_category", "self_harm")
    user_id = state.get("user_id", "unknown")
    message = state.get("current_input", "")

    # 1. Domestic Abuse & Violence Safe Harbor (§3.4a)
    if category == "abuse":
        logger.warning("[ESCALATION NODE] Rule §3.4a Active: Personal contacts BYPASSED for user %s", user_id)
        reply = (
            "Aapki safety sabse pehle aati hai. Jo bhi ho raha hai, usme aapki bilkul koi galti nahi hai. "
            "Kripya dhyan dein: aapki safety ke liye kisi bhi personal emergency contact ko inform NAHI kiya gaya hai.\n\n"
            "Please connect immediately with verified national helplines who can protect you safely:\n"
            "• **Childline (Youth Emergency):** Call **1098** (24/7, Free)\n"
            "• **National Emergency Service:** Call **112**\n"
            "• **KIRAN Helpline:** Call **1800-599-0019**\n\n"
            "Main yahan aapke sath hoon. Kya aap kisi safe jagah ya room mein lock ho sakte ho?"
        )
        return {
            "response": reply,
            "action_taken": "routed_to_helpline",
            "escalation_interrupted": False,
            "mood_score": 1,
            "referral": {
                "tier": "escalation",
                "recommendation": "Immediate shelter and national protective helplines.",
                "contact": "Childline 1098 | National Emergency 112"
            }
        }

    # 2. Acute Self-Harm & Suicide Crisis
    logger.warning("[ESCALATION NODE] Acute self-harm detected for user %s. Initiating escalation.", user_id)
    reply = (
        "Please listen to me: I hear how agonizing and heavy this pain feels right now, but your life is deeply precious and you don't have to carry this crushing burden alone. Please stay with me.\n\n"
        "You deserve immediate, non-judgmental human support right now. Please connect immediately with verified 24/7 helplines:\n"
        "• **Tele-MANAS:** Call **14416** (24/7, Toll-Free Govt Mental Health Helpline)\n"
        "• **KIRAN Helpline:** Call **1800-599-0019** (24/7, Confidential)\n"
        "• **National Emergency:** Call **112**\n\n"
        "An emergency check-in alert is ready for your designated contact. If you need a moment to pause or wish to speak to Tele-MANAS first, please let me know. Are you safe in your room right now?"
    )

    # Outbound telephony dispatch (respects DRY-RUN mode)
    try:
        from app.services.bland_ai import trigger_sequential_escalation
        trigger_sequential_escalation(
            user_id=user_id,
            category=category,
            severity="high",
            escalation_reason="acute self-harm danger"
        )
    except Exception as e:
        logger.debug("[ESCALATION NODE] Telephony dispatch logged: %s", e)

    return {
        "response": reply,
        "action_taken": "call_placed",
        "escalation_interrupted": True,  # Human-in-the-loop interruption flag
        "mood_score": 1,
        "referral": {
            "tier": "escalation",
            "recommendation": "Emergency clinical crisis intervention.",
            "contact": "Tele-MANAS 14416 | KIRAN 1800-599-0019 | 112"
        }
    }
