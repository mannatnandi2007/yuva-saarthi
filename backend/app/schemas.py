# Yuva Saarthi — Shared Pydantic Schemas
# Reference: PRD §5 (Data Models) & Execution Plan Phase 2
#
# All API request payloads and response shapes are defined here so routes stay
# thin and teammates (Mannat, Aklesh, Aakansha, Khushal) have one authoritative contract
# to reference when integrating.

from enum import Enum
import uuid
from pydantic import BaseModel, Field, ConfigDict, field_validator
from typing import Optional, List, Dict, Any
from datetime import datetime


class MoodEnum(str, Enum):
    """Supported mood values for Yuva Saarthi emotional tracking."""
    NORMAL = "normal"
    HAPPY = "happy"
    OVERJOYED = "overjoyed"
    SAD = "sad"
    ANGRY = "angry"
    ANXIOUS = "anxious"
    TIRED = "tired"


# ---------------------------------------------------------------------------
# Auth / User
# ---------------------------------------------------------------------------

class UserProfile(BaseModel):
    """Response schema for GET /users/me"""
    model_config = ConfigDict(extra="ignore")

    id: str
    phone: Optional[str] = None
    age_band: Optional[str] = None
    created_at: Optional[datetime] = None


# ---------------------------------------------------------------------------
# Emergency Contacts
# ---------------------------------------------------------------------------

class ContactResponse(BaseModel):
    """Single emergency contact as returned by GET /contacts"""
    model_config = ConfigDict(extra="ignore")

    id: str
    phone: str
    relationship: str
    priority_order: int


# ---------------------------------------------------------------------------
# Sessions
# ---------------------------------------------------------------------------

class SessionCreateResponse(BaseModel):
    """Response for POST /sessions"""
    session_id: str
    user_id: str
    started_at: datetime


class SessionListItem(BaseModel):
    """One item in the GET /sessions list"""
    model_config = ConfigDict(extra="ignore")

    session_id: str
    started_at: datetime
    summary_snapshot: Optional[str] = None
    heading: Optional[str] = None


class DeleteSessionResponse(BaseModel):
    """Response for session deletion"""
    success: bool
    session_id: Optional[str] = None
    deleted_count: int = 1
    message: str


class BatchDeleteRequest(BaseModel):
    """
    Request body for POST /chat/sessions/batch-delete.

    Accepts a non-empty list of session UUIDs to delete in a single request.
    All sessions must belong to the authenticated user — any ownership violation
    aborts the entire batch (no partial deletes).
    Duplicate IDs are silently deduplicated before processing.
    """
    session_ids: List[str] = Field(
        ...,
        min_length=1,
        description="Non-empty list of session UUIDs to delete. Duplicates are ignored.",
    )


# ---------------------------------------------------------------------------
# Chat
# ---------------------------------------------------------------------------

class ChatRequest(BaseModel):
    """
    Request body for POST /chat.
    NOTE: user_id is intentionally NOT here — it is always derived from the
    authenticated token, never trusted from the request body (security rule).
    """
    session_id: str = Field(..., description="UUID of the chat session (from POST /sessions)")
    message: str = Field(..., min_length=1, max_length=4000, description="The user's message text")


class StructuredTurnOutput(BaseModel):
    """Single structured turn output produced by the LLM (Phase 2)."""
    reply: str = Field(..., description="The conversational response to the user.")
    mood: str = Field("normal", description="Detected user mood (e.g., anxious, distressed, lonely, normal, hopeful).")
    mood_confidence: float = Field(0.8, ge=0.0, le=1.0, description="Confidence in mood detection.")
    severity: str = Field("none", description="Safety severity: none, low, medium, high.")
    category: str = Field("none", description="Safety category: none, self_harm, abuse, distress.")
    language: str = Field("hinglish", description="Detected language/register: english, hindi, hinglish.")
    rationale: str = Field("", description="Clinical rationale for the safety classification.")


class RiskClassificationResponse(BaseModel):
    """Embedded risk result in the chat response"""
    severity: str  # none | low | medium | high
    category: str  # none | self_harm | abuse | distress
    rationale: str


class ContributingFactor(BaseModel):
    factor: str
    confidence: float = Field(0.8, ge=0.0, le=1.0)
    is_hypothesis: bool = True


class ReferralInfo(BaseModel):
    tier: str  # self_help | campus_counsellor | psychiatrist | escalation
    recommendation: str
    resource_name: Optional[str] = None
    contact: Optional[str] = None


class ChatResponse(BaseModel):
    """Response for POST /chat, enriched with psychiatrist-recommended indicators."""
    reply: str
    risk_classification: RiskClassificationResponse
    action_taken: str  # matches action_taken_type DB enum
    heading: Optional[str] = None
    session_id: Optional[str] = None
    llm_provider: Optional[str] = None  # 'gemini' | 'groq' | 'third_party' | 'local_fallback'
    mood: Optional[str] = "normal"
    mood_confidence: Optional[float] = 0.8
    mood_score: Optional[int] = 5  # 1 to 10 scale
    likely_causes: Optional[List[Dict[str, Any]]] = None
    confirmation_question: Optional[str] = None
    referral: Optional[Dict[str, Any]] = None
    forward_plan: Optional[List[str]] = None
    degraded: Optional[bool] = False
    escalation_interrupted: Optional[bool] = False
    requires_human_support: Optional[bool] = False
    support_level: Optional[str] = None
    human_support_recommendation: Optional[Dict[str, Any]] = None
    safety_assessment: Optional[Dict[str, Any]] = None
    safety_alert_status: Optional[Dict[str, Any]] = None


# ---------------------------------------------------------------------------
# Psychiatrist Features — Daily Mood & Weekly Summary
# ---------------------------------------------------------------------------

class MoodCheckinRequest(BaseModel):
    score: int = Field(..., ge=1, le=10, description="Daily mood score from 1 to 10")
    emotion: str = Field(..., description="Emotion label (e.g. happy, anxious, sad, calm, tired)")
    notes: Optional[str] = None
    tags: Optional[List[str]] = None


class MoodLogItem(BaseModel):
    id: str
    user_id: str
    score: int
    emotion: str
    contributing_factors: Optional[List[Dict[str, Any]]] = None
    source: str
    notes: Optional[str] = None
    created_at: datetime


class WeeklyMoodSummary(BaseModel):
    average_score: float
    trend: str  # 'improving' | 'stable' | 'declining' | 'fluctuating'
    best_day: Optional[str] = None
    worst_day: Optional[str] = None
    streak_days: int = 1
    total_logs: int = 0
    recurring_patterns: List[str] = []
    daily_scores: List[Dict[str, Any]] = []
    clinical_insight: str


# ---------------------------------------------------------------------------
# DPDP Privacy & Data Management
# ---------------------------------------------------------------------------

class DataExportResponse(BaseModel):
    user_id: str
    exported_at: datetime
    profile: Dict[str, Any]
    sessions: List[Dict[str, Any]]
    messages: List[Dict[str, Any]]
    mood_logs: List[Dict[str, Any]]
    consent_status: Dict[str, Any]


class DataDeleteResponse(BaseModel):
    success: bool
    user_id: str
    message: str
    records_deleted: Dict[str, int]


# ---------------------------------------------------------------------------
# Chat History
# ---------------------------------------------------------------------------

class MessageHistoryItem(BaseModel):
    """One message row for GET /chat/history/{session_id}"""
    model_config = ConfigDict(extra="ignore")

    id: str
    sender: str        # user | assistant | system
    content: str
    risk_tier: Optional[str] = None
    mood: Optional[str] = "normal"
    mood_confidence: Optional[float] = None
    created_at: datetime


# ---------------------------------------------------------------------------
# Share Summary Links
# ---------------------------------------------------------------------------

class ShareSummaryGenerateRequest(BaseModel):
    """Request body for POST /share/summary/generate"""
    session_id: Optional[str] = Field(None, description="Optional chat session UUID to summarize")

    @field_validator("session_id")
    @classmethod
    def validate_session_uuid(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("session_id must be a valid UUID, not empty.")
        try:
            parsed = uuid.UUID(cleaned)
        except ValueError as exc:
            raise ValueError("Invalid UUID format for session_id.") from exc
        if str(parsed) != cleaned.lower():
            raise ValueError("Invalid UUID format for session_id.")
        return cleaned.lower()


class ShareSummaryGenerateResponse(BaseModel):
    """Response for POST /share/summary/generate"""
    title: str
    summary_text: str
    source: str  # 'session' | 'weekly_mood'


class ShareSummaryCreateRequest(BaseModel):
    """Request body for POST /share/summary"""
    summary_text: str = Field(
        ...,
        min_length=1,
        max_length=10000,
        description="Summary content to share (1 to 10,000 characters)",
    )
    title: Optional[str] = Field(None, max_length=200)
    session_id: Optional[str] = Field(None, description="Optional chat session UUID")
    expires_in_hours: Optional[int] = Field(
        24,
        ge=1,
        le=720,
        description="Hours until link expires (1 to 720; null for non-expiring)",
    )

    @field_validator("summary_text")
    @classmethod
    def validate_non_whitespace_summary(cls, v: str) -> str:
        if not v or not v.strip():
            raise ValueError("summary_text must not be empty or whitespace-only.")
        return v

    @field_validator("session_id")
    @classmethod
    def validate_session_uuid(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("session_id must be a valid UUID, not empty.")
        try:
            parsed = uuid.UUID(cleaned)
        except ValueError as exc:
            raise ValueError("Invalid UUID format for session_id.") from exc
        if str(parsed) != cleaned.lower():
            raise ValueError("Invalid UUID format for session_id.")
        return cleaned.lower()


class ShareSummaryCreateResponse(BaseModel):
    """Response for POST /share/summary"""
    id: str
    token: str
    share_url: str
    title: str
    summary_text: str
    expires_at: Optional[datetime] = None
    created_at: datetime


class PublicSharedSummaryResponse(BaseModel):
    """Sanitized public view for GET /share/{token} (no PII)"""
    id: str
    title: str
    summary_text: str
    created_at: datetime
    expires_at: Optional[datetime] = None


class ShareSummaryListItem(BaseModel):
    """Owner list item for GET /share"""
    id: str
    title: str
    summary_text: str
    revoked: bool = False
    expires_at: Optional[datetime] = None
    created_at: datetime


class ShareRevokeResponse(BaseModel):
    """Response for DELETE /share/{share_id}"""
    success: bool
    id: str
    revoked: bool
    message: str

