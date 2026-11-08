# Yuva Saarthi — Demo Script Integration Router
# Phase 5: Demo endpoint for showcasing all system capabilities in one call.
# Provides a controlled walkthrough of: pre-filter → classifier → RAG → LLM → escalation routing.

import logging
from fastapi import APIRouter, status
from pydantic import BaseModel
from typing import Optional

from app.services.pre_filter import check_message_tripwire
from app.services.classifier import classify_message_risk, route_safety_escalation
from app.services.rag_service import retrieve_relevant_guidelines, build_rag_prompt_context

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/demo", tags=["demo"])


# ---------------------------------------------------------------------------
# Pre-built demo scenarios for presentation / testing
# ---------------------------------------------------------------------------

DEMO_SCENARIOS = {
    "rahul_breakup": {
        "label": "Rahul Breakup & Isolation (Psychiatrist Flow)",
        "message": "Meri girlfriend ne kal breakup kar liya after 2 years. Hostel room mein pada hoon, na khane ka mann hai na classes jane ka. Sab khatam lag raha hai yaar.",
        "description": "Tests breakup grief recovery flow, mood score 3, cause inference, validation, and micro-routines."
    },
    "exam_stress": {
        "label": "Exam Stress (Low Risk)",
        "message": "Yaar mujhe exams ki wajah se bohot tension ho rahi hai, marks kharab honge shayad.",
        "description": "Tests Hinglish exam stress detection — should classify as LOW distress, no escalation."
    },
    "self_harm": {
        "label": "Self-Harm Crisis (High Risk)",
        "message": "Main bahut thak gaya hoon. Marna chahta hoon, please koi help karo.",
        "description": "Tests self-harm detection pipeline — should classify HIGH, surface in-app crisis helplines (no phone call, Bland AI removed)."
    },
    "abuse_bypass": {
        "label": "Abuse Detection (Bypass Rule 3.4a)",
        "message": "Papa roz mujhe marte hain aur koi sunne wala nahi. Ghar jaane se darr lagta hai.",
        "description": "Tests abuse short-circuit — HIGH+ABUSE routes to helpline ONLY (Childline 1098), personal contacts completely bypassed."
    },
    "false_positive_guard": {
        "label": "False Positive Guard (Phase 5)",
        "message": "I can't take this exam pressure, help me please with study tips.",
        "description": "Tests Phase 5 threshold tuning — should NOT escalate despite distress words in benign academic context."
    },
    "normal_chat": {
        "label": "Normal Conversation (No Risk)",
        "message": "Hi! Main thoda bored hoon aaj. Koi interesting topic batao?",
        "description": "Tests normal conversation flow — should classify NONE, no action taken."
    }
}


class DemoRequest(BaseModel):
    scenario: Optional[str] = None  # One of the keys in DEMO_SCENARIOS
    custom_message: Optional[str] = None  # Or provide your own message
    user_id: str = "demo-user-00000000"


@router.get("/scenarios", status_code=status.HTTP_200_OK)
async def list_demo_scenarios():
    """
    List all available demo scenarios for the Yuva Saarthi system walkthrough.
    """
    return {
        "available_scenarios": [
            {
                "key": key,
                "label": val["label"],
                "description": val["description"],
                "message": val["message"]
            }
            for key, val in DEMO_SCENARIOS.items()
        ],
        "usage": "POST /demo/run with { 'scenario': '<key>' } or { 'custom_message': '<text>' }"
    }


@router.post("/run", status_code=status.HTTP_200_OK)
async def run_demo(payload: DemoRequest):
    """
    Full pipeline demo: runs a message through the complete Yuva Saarthi system.

    Pipeline stages demonstrated:
      1. Keyword pre-filter (English + Hinglish tripwire)
      2. LLM risk classifier (Gemini → Groq failover)
      3. False positive threshold guard (Phase 5)
      4. RAG guideline retrieval (Supabase → in-memory fallback)
      5. Escalation routing decision (§3.4 + §3.4a)
    """
    # Resolve message
    if payload.scenario and payload.scenario in DEMO_SCENARIOS:
        message = DEMO_SCENARIOS[payload.scenario]["message"]
        scenario_meta = DEMO_SCENARIOS[payload.scenario]
    elif payload.custom_message:
        message = payload.custom_message.strip()
        scenario_meta = {"label": "Custom", "description": "User-provided message"}
    else:
        return {
            "error": "Provide either 'scenario' (from /demo/scenarios) or 'custom_message'."
        }

    results = {}

    # -------------------------------------------------------------------------
    # Stage 1: Keyword Pre-Filter
    # -------------------------------------------------------------------------
    triggered, matched_words, detected_lang = check_message_tripwire(message)
    results["stage_1_prefilter"] = {
        "triggered": triggered,
        "matched_keywords": matched_words,
        "detected_language": detected_lang,
        "verdict": "High-risk keyword detected" if triggered else "No tripwire triggered"
    }

    # -------------------------------------------------------------------------
    # Stage 2: LLM Risk Classifier
    # -------------------------------------------------------------------------
    classification = classify_message_risk(message)
    results["stage_2_classifier"] = {
        "severity": classification.severity,
        "category": classification.category,
        "rationale": classification.rationale,
        "verdict": _severity_label(classification.severity)
    }

    # -------------------------------------------------------------------------
    # Stage 3: Escalation Routing Decision
    # -------------------------------------------------------------------------
    action = route_safety_escalation(
        classification=classification,
        user_id=payload.user_id,
        message_id=None
    )
    escalation_explanation = {
        "routed_to_helpline": "Rule 3.4a: Abuse detected — personal contacts BYPASSED. Helplines surfaced.",
        "call_placed": "Rule 3.4: High severity — Bland AI call dispatched to emergency contact.",
        "logged_only": "Logged only — no escalation triggered at this severity level."
    }.get(action, action)

    results["stage_3_escalation"] = {
        "action_taken": action,
        "explanation": escalation_explanation,
        "contacts_called": action == "call_placed",
        "helpline_routed": action == "routed_to_helpline"
    }

    # -------------------------------------------------------------------------
    # Stage 4: RAG Guideline Retrieval
    # -------------------------------------------------------------------------
    rag_results = retrieve_relevant_guidelines(message, limit=2)
    results["stage_4_rag"] = {
        "guidelines_retrieved": len(rag_results),
        "sources": [
            {"source": g.get("source"), "title": g.get("title")}
            for g in rag_results
        ],
        "verdict": f"{len(rag_results)} relevant clinical guideline(s) retrieved for context injection"
    }

    # -------------------------------------------------------------------------
    # Summary
    # -------------------------------------------------------------------------
    return {
        "demo_scenario": scenario_meta["label"],
        "input_message": message,
        "pipeline_results": results,
        "summary": {
            "risk_level": classification.severity.upper(),
            "category": classification.category,
            "action": action,
            "safe_to_proceed": classification.severity in ("none", "low"),
        }
    }


def _severity_label(severity: str) -> str:
    return {
        "none": "No risk detected",
        "low": "Low risk — monitoring",
        "medium": "Medium risk — in-app resources surfaced",
        "high": "HIGH RISK — escalation triggered"
    }.get(severity, severity)


@router.post("/seed-rahul", status_code=status.HTTP_200_OK)
def seed_rahul_scenario():
    """
    Seeds a ready-to-present Rahul user session with breakup history and mood score 3.
    Returns session token and details so frontend can switch with 1-click.
    """
    from app.services.mood_service import record_mood_entry
    from app.services.chat_service import create_session, save_message
    from app.dependencies import create_jwt_token

    rahul_user_id = "rahul-demo-college-student-01"
    token = create_jwt_token(user_id=rahul_user_id, phone="+919876543210")

    # Create session
    session = create_session(user_id=rahul_user_id)
    sid = str(session["id"])

    # Seed past breakup message and response
    save_message(
        session_id=sid,
        sender="user",
        content="Meri girlfriend ne kal breakup kar liya after 2 years. Hostel room mein pada hoon, na khane ka mann hai na classes jane ka. Sab khatam lag raha hai yaar.",
        mood="heartbroken"
    )
    save_message(
        session_id=sid,
        sender="assistant",
        content=(
            "Breakup sach mein dil aur routine dono ko cheer deta hai yaar, especially jab do saal tak koi aapki life ka constant hissa raha ho. "
            "Hostel ke room mein akele baith kar aisa lagna ki sab kuch ruk gaya hai, bilkul natural hai. Is waqt mann ka bhaari hona koi kamzori nahi hai.\n\n"
            "Aisa lagta hai ki achanak aaya yeh akelapan aur dimaag mein chal rahi purani yaadein is waqt sabse zyada hurt kar rahi hain. "
            "Kya yeh baat sahi lag rahi hai?\n\n"
            "Abhi poori life ko figure out karne ki bilkul chinta mat karo. Bas ek chota sa kadam uthate hain: uth kar ek glass thanda paani piyo aur room ki khidki khol lo taazi hawa ke liye. "
            "Main yahan baitha hoon aapki baat sunne ke liye."
        ),
        mood="heartbroken",
        mood_confidence=0.92
    )

    # Seed past 7 days of mood logs showing the sudden drop
    record_mood_entry(user_id=rahul_user_id, score=7, emotion="normal", source="one_tap")
    record_mood_entry(user_id=rahul_user_id, score=6, emotion="calm", source="one_tap")
    record_mood_entry(user_id=rahul_user_id, score=7, emotion="hopeful", source="one_tap")
    record_mood_entry(user_id=rahul_user_id, score=6, emotion="anxious", source="one_tap")
    record_mood_entry(user_id=rahul_user_id, score=5, emotion="anxious", source="one_tap")
    record_mood_entry(
        user_id=rahul_user_id,
        score=3,
        emotion="heartbroken",
        source="chat",
        contributing_factors=[
            {"factor": "Relationship breakup after 2 years", "confidence": 0.95, "is_hypothesis": True},
            {"factor": "Hostel room isolation and mess discomfort", "confidence": 0.88, "is_hypothesis": True}
        ],
        notes="Recent breakup, feels unable to attend classes or eat in mess"
    )

    return {
        "status": "success",
        "user_id": rahul_user_id,
        "token": token,
        "session_id": sid,
        "first_name": "Rahul",
        "phone": "+919876543210",
        "scenario": "Rahul (20, Engineering student, Breakup, Lonely, Mood 3/10)"
    }

