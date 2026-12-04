# Yuva Saarthi — LangGraph Typed State Definition
# Reference: PRD §3.2, §3.3 & LangGraph Migration Plan

from typing import TypedDict, List, Dict, Any, Optional


class YuvaSaarthiState(TypedDict, total=False):
    """
    Unified typed state passed across all LangGraph nodes.
    Maintains full conversational, clinical, and safety context per turn.
    """
    user_id: str
    session_id: str
    messages: List[Dict[str, str]]
    current_input: str
    
    # Emotional & Clinical Assessment
    emotion: str                          # Dominant emotion (sad, anxious, lonely, etc.)
    mood_score: int                       # 1 (acute distress) to 10 (thriving)
    likely_causes: List[Dict[str, Any]]   # 1-3 hypotheses inferred from user's words
    
    # Safety & Escalation
    risk_level: str                       # none, low, medium, high
    risk_category: str                    # none, self_harm, abuse, distress
    risk_rationale: str
    requires_escalation: bool
    escalation_interrupted: bool          # Human-in-the-loop interrupt state
    action_taken: str                     # routed_to_helpline, logged_only
    
    # Clinical Guidance & Referral
    retrieved_context: List[str]          # Guidelines from WHO, NIMHANS, ICMR
    immediate_human_help: bool            # Triggered when retrieved title/category contains 'Immediate Human Help'
    requires_human_support: bool          # Structured flag for frontend Immediate Human Help UI
    support_level: Optional[str]          # e.g. 'immediate_human_help'
    human_support_recommendation: Optional[Dict[str, Any]]
    assessment_state: Dict[str, Any]      # Natural PHQ-9/GAD-7 dialogue state
    breakup_or_grief_flow: Dict[str, Any] # Acknowledge & move-forward flow
    referral: Dict[str, Any]              # Tiered referral (self_help, campus, psychiatrist)
    forward_plan: List[str]               # 1-2 micro-steps forward
    confirmation_question: str            # "Does this sound right to you?"
    
    # Final Output & Telemetry
    response: str                         # Empathetic conversational reply
    heading: Optional[str]                # Session heading
    degraded: bool                        # Offline fallback indicator
    llm_provider: str                     # gemini | groq | local_fallback

