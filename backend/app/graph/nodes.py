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
from app.services.rag_service import (
    retrieve_relevant_guidelines,
    detect_immediate_human_help,
    is_immediate_human_help_title,
    IMMEDIATE_HUMAN_HELP_PROMPT_GUIDANCE,
)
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

    # 1. Deterministic Tripwire (instant keyword check — runs BEFORE hyperbole filter)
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

    # Hyperbole filter applies ONLY for benign colloquial idioms (e.g., "itni garmi hai mar jaunga")
    # and NEVER suppresses severe explicit self-harm or abuse indicators.
    severe_non_hyperbole = [
        "suicide", "kill myself", "want to die", "hurt myself", "cut myself",
        "cut my wrist", "slit my wrist", "end my life", "end it all", "overdose",
        "pills", "zehar", "jaan de", "suicid"
    ]
    explicit_abuse = any(k in text_lower for k in abuse_terms)
    is_hyperbole = (
        not any(k in text_lower for k in severe_non_hyperbole)
        and not explicit_abuse
        and any(h in text_lower for h in [
            "itni garmi", "garmi hai", "bore ho", "assignment dekh", "paper dekh ke mar"
        ])
    )
    if is_hyperbole:
        return {
            "risk_level": "low",
            "risk_category": "distress",
            "risk_rationale": "Colloquial hyperbole in non-crisis context.",
            "requires_escalation": False,
            "mood_score": 5,
            "emotion": "academically_stressed",
        }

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
    Retrieves grounded evidence-based counseling guidelines for context
    from the RAG ingestion pipeline (local MiniLM over docs/rag_documents/,
    Supabase pgvector, and curated WHO/NIMHANS/ICMR fallback).
    """
    message = state.get("current_input", "").strip()
    guidelines = retrieve_relevant_guidelines(message, limit=3)
    immediate_human_help = detect_immediate_human_help(guidelines)

    matched: List[str] = []
    for item in guidelines:
        source = item.get("source", "Clinical Reference")
        title = item.get("title", "Guideline")
        text = item.get("guideline") or item.get("chunk_text") or ""
        if text:
            matched.append(f"[{source} — {title}]: {text}")

    return {
        "retrieved_context": matched,
        "immediate_human_help": immediate_human_help,
    }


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

async def response_composer_node(state: YuvaSaarthiState) -> Dict[str, Any]:
    """
    Synthesizes the final empathetic, culturally nuanced Hinglish/English response
    using the live LLM cascade (Gemini -> Groq -> Third Party) grounded in RAG context,
    multi-turn history, and clinical assessment.
    """
    from app.services.llm_service import get_ai_response, get_last_request_provider

    user_input = state.get("current_input", "")
    session_id = state.get("session_id", "default_session")
    user_id = state.get("user_id", "default_user")
    turns = state.get("messages", [])
    retrieved_context = state.get("retrieved_context", [])
    emotion = state.get("emotion", "normal")
    mood_score = state.get("mood_score", 5)
    causes = state.get("likely_causes", [])
    referral = state.get("referral", {})
    immediate_human_help = bool(state.get("immediate_human_help", False)) or any(
        is_immediate_human_help_title(c) for c in retrieved_context
    )

    rag_block = ""
    if retrieved_context:
        rag_block = (
            "EVIDENCE-BASED COUNSELING GUIDELINES (WHO / NIMHANS / ICMR):\n"
            "Incorporate principles from these retrieved guidelines naturally and conversationally (do not quote verbatim):\n"
            + "\n".join(f"{i}. {c}" for i, c in enumerate(retrieved_context, 1))
        )
    if immediate_human_help:
        rag_block = (
            f"{rag_block}\n\n{IMMEDIATE_HUMAN_HELP_PROMPT_GUIDANCE}".strip()
        )

    cause_names = [c.get("factor", "") for c in causes if c.get("factor")]
    clinical_parts = [f"Detected emotional state: {emotion} (mood score: {mood_score}/10)."]
    if cause_names:
        clinical_parts.append(f"Possible contributing factors (frame gently as hypotheses, never diagnose): {', '.join(cause_names)}.")
    if referral and referral.get("recommendation"):
        clinical_parts.append(f"Care tier guidance ({referral.get('tier', 'self_help')}): {referral['recommendation']}")
    clinical_context = "\n".join(clinical_parts)

    ai_resp = await get_ai_response(
        user_message=user_input,
        session_id=session_id,
        user_id=user_id,
        turns=turns,
        rag_context_override=rag_block,
        clinical_context=clinical_context,
        immediate_human_help=immediate_human_help,
    )

    provider = getattr(ai_resp, "provider", None) or get_last_request_provider()
    updates: Dict[str, Any] = {
        "response": ai_resp.reply,
        "llm_provider": provider,
        "degraded": getattr(ai_resp, "degraded", False),
    }
    if ai_resp.mood:
        updates["emotion"] = ai_resp.mood
    if ai_resp.severity in ("medium", "high"):
        updates["risk_level"] = ai_resp.severity
        updates["risk_category"] = ai_resp.category
        updates["risk_rationale"] = ai_resp.rationale

    if immediate_human_help:
        avoid_household = (
            updates.get("risk_category", state.get("risk_category")) == "abuse"
        )
        human_rec = {
            "title": "Immediate Human Help",
            "support_level": "immediate_human_help",
            "requires_human_support": True,
            "avoid_household_contacts": avoid_household,
            "recommendation": (
                "Please connect with confidential professional support or a verified helpline right now."
                if avoid_household
                else "Please connect with a trusted person, campus counsellor, or qualified mental-health professional right now."
            ),
        }
        enriched_referral = dict(referral or {})
        enriched_referral.update({
            "title": "Immediate Human Help",
            "support_level": "immediate_human_help",
            "requires_human_support": True,
            "avoid_household_contacts": avoid_household,
            "recommendation": enriched_referral.get("recommendation") or human_rec["recommendation"],
            "contact": enriched_referral.get("contact") or "Tele-MANAS: 14416 | KIRAN: 1800-599-0019 | Emergency: 112",
        })
        updates["requires_human_support"] = True
        updates["support_level"] = "immediate_human_help"
        updates["human_support_recommendation"] = human_rec
        updates["referral"] = enriched_referral

    return updates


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
        human_rec = {
            "title": "Immediate Human Help",
            "support_level": "immediate_human_help",
            "requires_human_support": True,
            "avoid_household_contacts": True,
            "recommendation": (
                "Please connect with confidential professional support or a verified helpline right now. "
                "Do not contact anyone at home who may put your safety at risk."
            ),
        }
        return {
            "response": reply,
            "action_taken": "routed_to_helpline",
            "escalation_interrupted": False,
            "mood_score": 1,
            "llm_provider": "safety_guard",
            "degraded": False,
            "requires_human_support": True,
            "support_level": "immediate_human_help",
            "human_support_recommendation": human_rec,
            "referral": {
                "tier": "escalation",
                "title": "Immediate Human Help",
                "support_level": "immediate_human_help",
                "requires_human_support": True,
                "avoid_household_contacts": True,
                "recommendation": human_rec["recommendation"],
                "contact": "Childline 1098 | National Emergency 112 | KIRAN 1800-599-0019"
            }
        }

    # 2. Acute Self-Harm & Suicide Crisis
    logger.warning("[ESCALATION NODE] Acute self-harm detected for user %s. Routing to crisis support.", user_id)

    reply = (
        "Please listen to me: I hear how agonizing and heavy this pain feels right now, but your life is deeply precious and you don't have to carry this crushing burden alone. Please stay with me.\n\n"
        "You deserve immediate, non-judgmental human support right now. Please connect immediately with urgent local emergency assistance or verified 24/7 helplines, and reach out to someone nearby who can physically help keep you safe:\n"
        "• **Tele-MANAS:** Call **14416** (24/7, Toll-Free Govt Mental Health Helpline)\n"
        "• **KIRAN Helpline:** Call **1800-599-0019** (24/7, Confidential)\n"
        "• **National Emergency:** Call **112**\n\n"
        "Your conversations here stay private—we never contact anyone automatically without your consent. Are you safe where you are right now, and is there someone nearby you can reach out to?"
    )

    human_rec = {
        "title": "Immediate Human Help",
        "support_level": "immediate_human_help",
        "requires_human_support": True,
        "avoid_household_contacts": False,
        "recommendation": "Please connect with a trusted person nearby or a qualified mental-health professional right now.",
    }
    return {
        "response": reply,
        "action_taken": "routed_to_helpline",
        "escalation_interrupted": True,  # Human-in-the-loop interruption flag
        "mood_score": 1,
        "llm_provider": "safety_guard",
        "degraded": False,
        "requires_human_support": True,
        "support_level": "immediate_human_help",
        "human_support_recommendation": human_rec,
        "referral": {
            "tier": "escalation",
            "title": "Immediate Human Help",
            "support_level": "immediate_human_help",
            "requires_human_support": True,
            "avoid_household_contacts": False,
            "recommendation": "Emergency clinical crisis intervention and immediate in-person support.",
            "contact": "Tele-MANAS 14416 | KIRAN 1800-599-0019 | 112"
        }
    }
