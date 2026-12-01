# Yuva Saarthi — LangGraph StateGraph Definition & Workflow Compilation
# Orchestrates 10-node psychiatric & crisis workflow with 1-step escalation bypass

import logging
from typing import Dict, Any, Literal

from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import MemorySaver

from app.graph.state import YuvaSaarthiState
from app.graph.nodes import (
    crisis_guard_node,
    emotion_analysis_node,
    mood_scoring_node,
    cause_inference_node,
    rag_retrieval_node,
    assessment_dialogue_node,
    referral_router_node,
    response_composer_node,
    memory_writer_node,
    escalation_node,
)

logger = logging.getLogger(__name__)


def route_after_crisis_guard(state: YuvaSaarthiState) -> Literal["escalation_node", "emotion_analysis"]:
    """
    Conditional edge:
    If high risk is detected, immediately routes to escalation_node in 1 step!
    Otherwise, proceeds down the normal therapeutic & analytical flow.
    """
    if state.get("risk_level") == "high":
        logger.warning("[GRAPH ROUTER] High risk flagged! Routing to escalation_node directly.")
        return "escalation_node"
    return "emotion_analysis"


def create_yuva_graph():
    """
    Builds and compiles the StateGraph with thread memory checkpointer.
    """
    workflow = StateGraph(YuvaSaarthiState)

    # 1. Register all 10 nodes
    workflow.add_node("crisis_guard", crisis_guard_node)
    workflow.add_node("emotion_analysis", emotion_analysis_node)
    workflow.add_node("mood_scoring", mood_scoring_node)
    workflow.add_node("cause_inference", cause_inference_node)
    workflow.add_node("rag_retrieval", rag_retrieval_node)
    workflow.add_node("assessment_dialogue", assessment_dialogue_node)
    workflow.add_node("referral_router", referral_router_node)
    workflow.add_node("response_composer", response_composer_node)
    workflow.add_node("memory_writer", memory_writer_node)
    workflow.add_node("escalation_node", escalation_node)

    # 2. Add edges
    # START -> crisis_guard
    workflow.add_edge(START, "crisis_guard")

    # crisis_guard -> conditional routing
    workflow.add_conditional_edges(
        "crisis_guard",
        route_after_crisis_guard,
        {
            "escalation_node": "escalation_node",
            "emotion_analysis": "emotion_analysis",
        }
    )

    # Escalation node completes graph execution immediately
    workflow.add_edge("escalation_node", END)

    # Normal therapeutic pipeline sequence
    workflow.add_edge("emotion_analysis", "mood_scoring")
    workflow.add_edge("mood_scoring", "cause_inference")
    workflow.add_edge("cause_inference", "rag_retrieval")
    workflow.add_edge("rag_retrieval", "assessment_dialogue")
    workflow.add_edge("assessment_dialogue", "referral_router")
    workflow.add_edge("referral_router", "response_composer")
    workflow.add_edge("response_composer", "memory_writer")
    workflow.add_edge("memory_writer", END)

    # 3. Compile with thread checkpointer for cross-turn memory
    checkpointer = MemorySaver()
    compiled_app = workflow.compile(checkpointer=checkpointer)
    logger.info("[LANGGRAPH] Yuva Saarthi StateGraph successfully compiled with checkpointer.")
    return compiled_app


# Singleton compiled graph instance
_compiled_graph = None

def get_compiled_graph():
    global _compiled_graph
    if _compiled_graph is None:
        _compiled_graph = create_yuva_graph()
    return _compiled_graph


async def run_yuva_graph(initial_state: YuvaSaarthiState) -> YuvaSaarthiState:
    """
    Executes a turn through the compiled LangGraph workflow.
    Uses session_id as the thread_id for state checkpointer isolation.
    """
    graph = get_compiled_graph()
    session_id = initial_state.get("session_id", "default_thread")
    config = {"configurable": {"thread_id": str(session_id)}}

    try:
        final_state = await graph.ainvoke(initial_state, config)
        return final_state
    except Exception as e:
        logger.error("[LANGGRAPH EXECUTION ERROR] %s", e, exc_info=True)
        # Fallback to local node execution if ainvoke has an issue
        final_state = initial_state.copy()
        step1 = crisis_guard_node(initial_state)
        final_state.update(step1)
        if final_state.get("risk_level") == "high":
            final_state.update(escalation_node(final_state))
        else:
            final_state.update(emotion_analysis_node(final_state))
            final_state.update(mood_scoring_node(final_state))
            final_state.update(cause_inference_node(final_state))
            final_state.update(rag_retrieval_node(final_state))
            final_state.update(assessment_dialogue_node(final_state))
            final_state.update(referral_router_node(final_state))
            final_state.update(await response_composer_node(final_state))
            final_state.update(memory_writer_node(final_state))
        return final_state
