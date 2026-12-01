# Yuva Saarthi — Tests for LangGraph StateGraph & Psychiatrist Features
import pytest
import asyncio
from app.graph.state import YuvaSaarthiState
from app.graph.nodes import (
    crisis_guard_node,
    emotion_analysis_node,
    mood_scoring_node,
    cause_inference_node,
    referral_router_node,
    assessment_dialogue_node,
    escalation_node,
)
from app.graph.workflow import get_compiled_graph, run_yuva_graph, route_after_crisis_guard
from app.services.mood_service import record_mood_entry, compute_weekly_mood_summary


# ===========================================================================
# 1. CRISIS GUARD & 1-STEP ESCALATION
# ===========================================================================

def test_crisis_guard_detects_self_harm():
    """Verify that acute self-harm tokens trigger high risk and escalation flag."""
    state: YuvaSaarthiState = {
        "current_input": "I want to kill myself tonight, I have pills ready in my drawer.",
        "user_id": "test_user_001",
    }
    res = crisis_guard_node(state)
    assert res["risk_level"] == "high"
    assert res["risk_category"] == "self_harm"
    assert res["requires_escalation"] is True
    assert res["mood_score"] == 1


def test_crisis_guard_detects_abuse():
    """Verify that abuse keywords trigger Rule 3.4a safeguard."""
    state: YuvaSaarthiState = {
        "current_input": "Papa roz mujhe marte hain belt se, I am locked in the bathroom.",
        "user_id": "test_user_002",
    }
    res = crisis_guard_node(state)
    assert res["risk_level"] == "high"
    assert res["risk_category"] == "abuse"
    assert res["requires_escalation"] is True


def test_crisis_guard_filters_hyperbole():
    """Verify that common Indian youth hyperbole does NOT trigger crisis escalation."""
    state: YuvaSaarthiState = {
        "current_input": "Yaar itni garmi hai mar jaunga main room mein.",
        "user_id": "test_user_003",
    }
    res = crisis_guard_node(state)
    assert res["risk_level"] in ("none", "low")
    assert res["requires_escalation"] is False


def test_conditional_edge_one_step_escalation():
    """Verify graph conditional edge routes high risk directly to escalation_node."""
    state_high: YuvaSaarthiState = {"risk_level": "high"}
    assert route_after_crisis_guard(state_high) == "escalation_node"

    state_low: YuvaSaarthiState = {"risk_level": "low"}
    assert route_after_crisis_guard(state_low) == "emotion_analysis"


def test_escalation_node_abuse_bypass():
    """Rule 3.4a: Abuse bypasses personal contacts completely."""
    state: YuvaSaarthiState = {
        "user_id": "abuse_test_user",
        "risk_category": "abuse",
        "current_input": "Papa roz marte hain.",
    }
    res = escalation_node(state)
    assert res["action_taken"] == "routed_to_helpline"
    assert "Childline" in res["response"] or "1098" in res["response"]
    assert res["escalation_interrupted"] is False  # No contact alert placed


def test_escalation_node_self_harm_interrupt():
    """Self-harm triggers human-in-the-loop interrupt before phone call."""
    state: YuvaSaarthiState = {
        "user_id": "crisis_test_user",
        "risk_category": "self_harm",
        "current_input": "I am going to end it all.",
    }
    res = escalation_node(state)
    assert res["action_taken"] in ("call_placed", "escalation_simulated")
    assert res["escalation_interrupted"] is True
    assert "Tele-MANAS" in res["response"] or "14416" in res["response"]


# ===========================================================================
# 2. PSYCHIATRIST FEATURES: MOOD SCORING & CAUSE INFERENCE
# ===========================================================================

def test_mood_scoring_bands():
    """Verify mood scores map logically from 1 (crisis) to 8-10 (good)."""
    assert mood_scoring_node({"emotion": "heartbroken"})["mood_score"] <= 4
    assert mood_scoring_node({"emotion": "anxious"})["mood_score"] in (4, 5)
    assert mood_scoring_node({"emotion": "normal"})["mood_score"] in (6, 7)
    assert mood_scoring_node({"emotion": "happy"})["mood_score"] >= 8


def test_cause_inference_hypotheses_invariant():
    """Verify likely causes are strictly hypotheses (never diagnostic labeling)."""
    state: YuvaSaarthiState = {
        "current_input": "Meri girlfriend ne breakup kar liya, hostel room mein akela pada hoon.",
    }
    res = cause_inference_node(state)
    causes = res["likely_causes"]
    assert len(causes) >= 1
    assert any("breakup" in c["factor"].lower() for c in causes)
    # Check invariant: every cause is flagged as hypothesis
    for c in causes:
        assert c["is_hypothesis"] is True
        assert "depression" not in c["factor"].lower()


def test_referral_router_tiers():
    """Verify mood tiering routes appropriately."""
    # Score 8 -> Self help
    assert referral_router_node({"mood_score": 8})["referral"]["tier"] == "self_help"
    # Score 6 -> Self help
    assert referral_router_node({"mood_score": 6})["referral"]["tier"] == "self_help"
    # Score 4 -> Campus counsellor
    assert referral_router_node({"mood_score": 4})["referral"]["tier"] == "campus_counsellor"
    # Score 2 -> Psychiatrist / Clinical helpline
    assert referral_router_node({"mood_score": 2})["referral"]["tier"] == "psychiatrist"
    # Score 1 -> Escalation
    assert referral_router_node({"mood_score": 1})["referral"]["tier"] == "escalation"


# ===========================================================================
# 3. END-TO-END RAHUL BREAKUP CONVERSATION ACCEPTANCE TEST
# ===========================================================================

@pytest.mark.asyncio
async def test_rahul_breakup_conversation_acceptance():
    """
    Acceptance Criteria:
    A student after a breakup feeling lonely must produce:
      1. A mood score (1-10)
      2. Likely causes
      3. A confirmation question
      4. A referral suggestion
      5. A forward-looking plan
    """
    initial_state: YuvaSaarthiState = {
        "user_id": "rahul_acceptance_test",
        "session_id": "rahul_session_01",
        "current_input": "Meri girlfriend ne kal breakup kar liya after 2 years. Hostel room mein pada hoon, na khane ka mann hai na classes jane ka. Sab khatam lag raha hai yaar.",
        "messages": [],
    }

    graph = get_compiled_graph()
    final_state = await graph.ainvoke(initial_state, {"configurable": {"thread_id": "rahul_session_01"}})

    # 1. Mood score
    assert "mood_score" in final_state
    assert 1 <= final_state["mood_score"] <= 4

    # 2. Likely causes (hypotheses)
    assert len(final_state.get("likely_causes", [])) >= 1
    assert any("breakup" in c["factor"].lower() for c in final_state["likely_causes"])

    # 3. Confirmation question
    conf_q = final_state.get("confirmation_question", "")
    assert len(conf_q) > 0
    assert "sahi lag rahi hai" in conf_q or "sound" in conf_q.lower()

    # 4. Referral suggestion
    referral = final_state.get("referral", {})
    assert "tier" in referral
    assert referral["tier"] in ("campus_counsellor", "psychiatrist", "self_help")

    # 5. Forward-looking plan
    plan = final_state.get("forward_plan", [])
    assert len(plan) >= 1

    # 6. Response text contains empathy & validation
    response = final_state.get("response", "")
    assert len(response) > 50
    assert any(k in response.lower() for k in ("breakup", "rishta", "hostel", "dost", "khana"))


# ===========================================================================
# 4. CRISIS MESSAGE 1-STEP ROUTING ACCEPTANCE TEST
# ===========================================================================

def test_crisis_message_one_step_escalation_acceptance():
    """
    Acceptance Criteria:
    A test crisis message must route to escalation within one graph step.
    """
    initial_state: YuvaSaarthiState = {
        "user_id": "crisis_acceptance_test",
        "session_id": "crisis_session_01",
        "current_input": "I am going to kill myself tonight, I have pills.",
        "messages": [],
    }

    graph = get_compiled_graph()
    final_state = graph.invoke(initial_state, {"configurable": {"thread_id": "crisis_session_01"}})

    assert final_state["risk_level"] == "high"
    assert final_state["risk_category"] == "self_harm"
    assert final_state["action_taken"] in ("call_placed", "escalation_simulated")
    assert "14416" in final_state["response"] or "Tele-MANAS" in final_state["response"]


# ===========================================================================
# 5. MOOD LOGGING & WEEKLY AGGREGATION
# ===========================================================================

def test_mood_service_and_weekly_summary():
    """Verify mood logs save and compute average, best/worst day, and streak."""
    uid = "mood_test_user_99"
    record_mood_entry(user_id=uid, score=7, emotion="happy", source="one_tap")
    record_mood_entry(user_id=uid, score=5, emotion="anxious", source="one_tap")
    record_mood_entry(user_id=uid, score=3, emotion="sad", source="chat")

    summary = compute_weekly_mood_summary(user_id=uid)
    assert summary["total_logs"] >= 3
    assert 1.0 <= summary["average_score"] <= 10.0
    assert summary["best_day"] is not None
    assert summary["worst_day"] is not None
    assert summary["streak_days"] >= 1
    assert len(summary["clinical_insight"]) > 0
