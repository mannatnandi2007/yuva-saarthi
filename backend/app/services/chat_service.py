# Yuva Saarthi — Chat Orchestration Service
# Reference: PRD §3.2, §3.3, §3.4, §3.4a & Execution Plan Phase 2
#
# High-severity messages route to verified helplines without automated calling.
# BUG-005 FIX: save_message() return value is captured; message_id passed to risk logging.
# BUG-009 FIX: started_at coercion handled via explicit string→datetime parsing.
# FEATURE: Cross-Login Context — new sessions are seeded with the previous session's
#           summary_snapshot so the AI remembers past interactions (PRD §3.2).

import os
import re
import uuid
import logging
from datetime import datetime, timezone
from typing import Optional, List, Dict, Any
from dataclasses import dataclass
from fastapi import HTTPException, status

from app.config import settings
from app.supabase_client import supabase, is_supabase_configured
from app.services.llm_service import get_ai_response, AIResponse, get_last_request_provider
from app.schemas import MessageHistoryItem


logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Return type for the main send_chat_message() function
# ---------------------------------------------------------------------------

@dataclass
class ChatServiceResult:
    reply: str
    severity: str
    category: str
    rationale: str
    action_taken: str
    heading: Optional[str] = None
    provider: str = "local_fallback"  # 'gemini' | 'groq' | 'third_party' | 'local_fallback'
    mood: str = "normal"
    mood_confidence: float = 0.8
    mood_score: int = 5
    likely_causes: Optional[List[Dict[str, Any]]] = None
    confirmation_question: Optional[str] = None
    referral: Optional[Dict[str, Any]] = None
    forward_plan: Optional[List[str]] = None
    degraded: bool = False
    escalation_interrupted: bool = False
    requires_human_support: bool = False
    support_level: Optional[str] = None
    human_support_recommendation: Optional[Dict[str, Any]] = None
    safety_assessment: Optional[Dict[str, Any]] = None
    safety_alert_status: Optional[Dict[str, Any]] = None


# ---------------------------------------------------------------------------
# Session helpers
# ---------------------------------------------------------------------------

def get_latest_session_summary(user_id: str) -> Optional[str]:
    """
    Cross-Login Context API (PRD §3.2).

    Retrieve the summary_snapshot from the most recent PREVIOUS session that
    belongs to this user.  This is called BEFORE inserting the new session so
    the query can never accidentally return the session we are about to create.

    Returns:
        str  — the prior summary text when it is non-empty, otherwise None.
        None — if no previous session exists, the prior summary is NULL/empty,
               or the Supabase lookup fails (graceful degradation).

    Security: the query is always filtered by user_id so user A can never
    receive user B's conversation context.
    """
    if not is_supabase_configured():
        # Check in-memory sessions for this user
        user_sess = [s for s in _IN_MEMORY_SESSIONS.values() if str(s.get("user_id")) == str(user_id)]
        if user_sess:
            return user_sess[-1].get("summary_snapshot")
        return None

    try:
        result = (
            supabase.table("sessions")
            .select("summary_snapshot")
            .eq("user_id", user_id)
            .order("started_at", desc=True)
            .limit(1)
            .execute()
        )
        rows = result.data or []
        if rows:
            snapshot = rows[0].get("summary_snapshot")
            # Treat NULL and whitespace-only strings as "no prior context"
            if snapshot and snapshot.strip():
                return snapshot
    except Exception as e:
        # Non-fatal: a missing prior summary is never a reason to block
        # session creation.  Log at WARNING level and fall through.
        logger.warning(
            "get_latest_session_summary: lookup failed for user %s — "
            "new session will start without prior context. Error: %s",
            user_id, e,
        )
    return None
# Resilient in-memory session and message store (prevents failures during database connection drops)
_IN_MEMORY_SESSIONS: Dict[str, dict] = {}
_IN_MEMORY_MESSAGES: Dict[str, List[dict]] = {}


def create_session(user_id: str) -> dict:
    """
    Create a new row in the sessions table owned by user_id.
    Seeds the session with prior rolling summary if available (Cross-Login Context).
    Maintains an in-memory session registry for offline resilience.
    """
    prior_summary = get_latest_session_summary(user_id)

    if not is_supabase_configured():
        sid = str(uuid.uuid4())
        row = {
            "id": sid,
            "user_id": user_id,
            "started_at": datetime.now(timezone.utc).isoformat(),
            "summary_snapshot": prior_summary,
        }
        _IN_MEMORY_SESSIONS[sid] = row
        return row

    try:
        try:
            supabase.table("users").upsert({
                "id": user_id,
                "phone": f"+9198{str(user_id).replace('-', '')[:8]}"
            }, on_conflict="id").execute()
        except Exception:
            pass

        result = (
            supabase.table("sessions")
            .insert({"user_id": user_id})
            .execute()
        )
        if not result.data:
            sid = str(uuid.uuid4())
            row = {
                "id": sid,
                "user_id": user_id,
                "started_at": datetime.now(timezone.utc).isoformat(),
                "summary_snapshot": prior_summary,
            }
            _IN_MEMORY_SESSIONS[sid] = row
            return row

        row = result.data[0]
        sid = str(row["id"])

        if prior_summary:
            from app.services.summary_service import save_session_summary
            save_session_summary(sid, prior_summary)
            row["summary_snapshot"] = prior_summary
            logger.info(
                "[CROSS-LOGIN CONTEXT] Seeded session %s for user %s with prior summary (%d words).",
                sid, user_id, len(prior_summary.split()),
            )

        _IN_MEMORY_SESSIONS[sid] = row
        return row
    except HTTPException:
        raise
    except Exception as e:
        logger.error("create_session error for user %s: %s", user_id, e)
        sid = str(uuid.uuid4())
        row = {
            "id": sid,
            "user_id": user_id,
            "started_at": datetime.now(timezone.utc).isoformat(),
            "summary_snapshot": prior_summary,
        }
        _IN_MEMORY_SESSIONS[sid] = row
        return row


def generate_chat_heading(summary: Optional[str] = None, first_message: Optional[str] = None) -> str:
    """
    Generate an intuitive, human-friendly heading for a conversation (max 4-6 words)
    based on its rolling summary or initial user message.
    """
    text = (summary or "").strip()

    # 1. Check for explicit "Heading: " prefix in stored summary
    if text.startswith("Heading:"):
        first_line = text.split("\n", 1)[0]
        heading = first_line.replace("Heading:", "").strip()
        if heading:
            return heading

    # 2. Semantic keyword matching for high-frequency youth well-being themes
    lower_text = f"{summary or ''} {first_message or ''}".lower()

    if any(k in lower_text for k in ["exam", "padhai", "marks", "grade", "board", "jee", "neet", "test", "study", "academic"]):
        return "Exam Stress & Academic Focus"
    if any(k in lower_text for k in ["parent", "father", "mother", "papa", "mummy", "ghar", "family", "sharma ji"]):
        return "Family Pressure & Expectations"
    if any(k in lower_text for k in ["anxious", "anxiety", "panic", "ghabrahat", "palpitation", "chest heavy"]):
        return "Anxiety & Calming Support"
    if any(k in lower_text for k in ["lonely", "isolated", "akela", "alone", "nobody understands", "left out"]):
        return "Loneliness & Finding Connection"
    if any(k in lower_text for k in ["sleep", "insomnia", "neend", "nightmare", "awake", "overthinking"]):
        return "Late Night Overthinking & Sleep"
    if any(k in lower_text for k in ["friend", "dost", "breakup", "relationship", "crush", "fight"]):
        return "Relationship & Social Dynamics"
    if any(k in lower_text for k in ["overwhelm", "exhaust", "burnout", "tired", "heavy"]):
        return "Navigating Emotional Overwhelm"
    if any(k in lower_text for k in ["career", "future", "job", "college", "admission"]):
        return "Career & Future Pathways"
    if any(k in lower_text for k in ["hopeless", "sad", "crying", "rona", "low", "worthless"]):
        return "Support Through Low Mood"

    # 3. If first message is available, create a title from cleaned words
    if first_message:
        clean = re.sub(r'[^a-zA-Z0-9\s]', '', first_message).strip()
        words = clean.split()
        stopwords = {"hi", "hello", "hey", "i", "am", "feel", "feeling", "mujhe", "bohot", "zyada", "aaj", "really", "very", "is", "the", "to", "my", "karein", "batao", "please"}
        filtered = [w.capitalize() for w in words if w.lower() not in stopwords]
        if filtered:
            return " ".join(filtered[:4])
        elif words:
            return " ".join([w.capitalize() for w in words[:4]])

    # 4. Fallback default
    return "Safe Space Chat"


def _list_in_memory_sessions(user_id: str, limit: int = 50, offset: int = 0) -> List[dict]:
    matching = [s for s in _IN_MEMORY_SESSIONS.values() if str(s.get("user_id")) == str(user_id)]
    matching = sorted(matching, key=lambda s: s.get("started_at", ""), reverse=True)
    for r in matching:
        snapshot = r.get("summary_snapshot")
        r["heading"] = generate_chat_heading(summary=snapshot)
    return matching[offset:offset + limit]


def list_sessions(user_id: str, limit: int = 50, offset: int = 0) -> List[dict]:
    """
    Return all sessions belonging to user_id, newest first.
    Enriched with human-friendly 'heading' and supports limit/offset pagination (Phase 4).
    Called by GET /sessions.
    """
    if not is_supabase_configured():
        return _list_in_memory_sessions(user_id=user_id, limit=limit, offset=offset)
    try:
        try:
            result = (
                supabase.table("sessions")
                .select("id, user_id, started_at, summary_snapshot, heading")
                .eq("user_id", user_id)
                .order("started_at", desc=True)
                .execute()
            )
        except Exception as col_err:
            if "heading" in str(col_err).lower() or "42703" in str(col_err):
                result = (
                    supabase.table("sessions")
                    .select("id, user_id, started_at, summary_snapshot")
                    .eq("user_id", user_id)
                    .order("started_at", desc=True)
                    .execute()
                )
            else:
                raise
        rows = result.data or []
        if offset > 0 or len(rows) > limit:
            rows = rows[offset:offset + limit]

        for r in rows:
            snapshot = r.get("summary_snapshot")
            if not r.get("heading"):
                r["heading"] = generate_chat_heading(summary=snapshot)
        return rows
    except Exception as e:
        logger.warning("list_sessions DB error for user %s (%s); falling back to memory.", user_id, e)
        return _list_in_memory_sessions(user_id=user_id, limit=limit, offset=offset)


def delete_session(session_id: str, user_id: str) -> bool:
    """
    Delete a specific session and its associated messages for user_id.
    Called by DELETE /sessions/{session_id}.
    """
    from app.services.summary_service import _IN_MEMORY_SUMMARIES

    if str(session_id).startswith("local-") or session_id in ("default-session", "default"):
        _IN_MEMORY_SUMMARIES.pop(session_id, None)
        _IN_MEMORY_SESSIONS.pop(session_id, None)
        _IN_MEMORY_MESSAGES.pop(session_id, None)
        return True

    # 1. Validate ownership before deleting
    validate_session_ownership(session_id, user_id)

    # 2. Clean in-memory caches
    _IN_MEMORY_SUMMARIES.pop(session_id, None)
    _IN_MEMORY_SESSIONS.pop(session_id, None)
    _IN_MEMORY_MESSAGES.pop(session_id, None)

    if not is_supabase_configured():
        return True

    try:
        try:
            supabase.table("messages").delete().eq("session_id", session_id).execute()
        except Exception as me:
            logger.debug("Could not delete messages for session %s: %s", session_id, me)

        supabase.table("sessions").delete().eq("id", session_id).eq("user_id", user_id).execute()
        logger.info("[DELETE] Session %s deleted for user %s", session_id, user_id)
        return True
    except Exception as e:
        logger.warning("Supabase delete_session failed for %s (%s); local state cleared.", session_id, e)
        return True


def delete_all_sessions(user_id: str) -> int:
    """
    Wipe all chat sessions and message history belonging to user_id.
    Called by DELETE /sessions.
    """
    from app.services.summary_service import _IN_MEMORY_SUMMARIES
    user_sids = [
        sid for sid, s in list(_IN_MEMORY_SESSIONS.items())
        if str(s.get("user_id")) == str(user_id)
    ]
    for sid in user_sids:
        _IN_MEMORY_SESSIONS.pop(sid, None)
        _IN_MEMORY_MESSAGES.pop(sid, None)
        _IN_MEMORY_SUMMARIES.pop(sid, None)

    if not is_supabase_configured():
        return len(user_sids)

    try:
        # Fetch user's session IDs
        result = supabase.table("sessions").select("id").eq("user_id", user_id).execute()
        session_ids = [str(r["id"]) for r in (result.data or [])]

        if not session_ids:
            return 0

        # Delete all messages for these sessions
        for sid in session_ids:
            try:
                supabase.table("messages").delete().eq("session_id", sid).execute()
            except Exception:
                pass

        # Delete all sessions for user
        supabase.table("sessions").delete().eq("user_id", user_id).execute()
        count = len(session_ids)
        logger.info("[DELETE ALL] Deleted %d sessions for user %s", count, user_id)
        return count
    except Exception as e:
        logger.error("Error deleting all sessions for user %s: %s", user_id, e)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Could not delete all sessions: {e}",
        )


def delete_sessions_batch(session_ids: List[str], user_id: str) -> int:
    """
    Delete a specific list of sessions for user_id in a single call.
    Called by POST /chat/sessions/batch-delete.

    Behaviour:
      - Duplicate IDs are silently deduplicated (preserving order) before
        any deletion occurs, so callers need not pre-sanitise the list.
      - Ownership is validated for EVERY ID before any deletions begin,
        using validate_session_ownership().  If any session is missing (404)
        or belongs to a different user (403) the HTTPException is raised
        immediately and NO sessions are deleted (fail-fast, all-or-nothing).
      - _IN_MEMORY_SUMMARIES cache is invalidated per session via the
        reused delete_session() helper, which handles each ID atomically.

    Returns:
        int — the number of unique sessions actually deleted.
    """
    # 1. Deduplicate while preserving insertion order
    unique_ids = list(dict.fromkeys(session_ids))

    # 2. Pre-validate ownership for ALL IDs before touching the DB.
    #    Any 404 / 403 aborts the entire batch — no partial deletes.
    for session_id in unique_ids:
        # Skip transient / dev sessions (validate_session_ownership handles
        # them too, but checking here avoids the extra DB round-trip).
        if not (str(session_id).startswith("local-") or session_id in ("default-session", "default")):
            validate_session_ownership(session_id, user_id)

    # 3. All ownership checks passed — now delete each session.
    #    delete_session() handles DB deletion + cache invalidation.
    deleted = 0
    for session_id in unique_ids:
        try:
            delete_session(session_id=session_id, user_id=user_id)
            deleted += 1
        except HTTPException:
            # Re-raise: this should only happen on transient race conditions
            # (e.g. another process deleted the session between our pre-check
            # and this delete call). Surface to the caller as-is.
            raise
    logger.info(
        "[BATCH DELETE] Deleted %d sessions for user %s", deleted, user_id
    )
    return deleted


def validate_session_ownership(session_id: str, user_id: str) -> dict:
    """
    Fetch the session and confirm it belongs to the authenticated user.
    Handles transient / dev sessions gracefully.
    """
    # If session is transient or local, allow it
    if str(session_id).startswith("local-") or session_id in ("default-session", "default"):
        return {"id": session_id, "user_id": user_id, "summary_snapshot": None}

    session = None
    try:
        result = (
            supabase.table("sessions")
            .select("id, user_id, summary_snapshot")
            .eq("id", session_id)
            .single()
            .execute()
        )
        session = result.data
    except Exception as e:
        logger.warning("validate_session_ownership lookup failed: %s", e)
        # If DB query failed (e.g. offline / DNS failure / table error), check in-memory store
        if session_id in _IN_MEMORY_SESSIONS:
            sess = _IN_MEMORY_SESSIONS[session_id]
            if str(sess.get("user_id")) != str(user_id):
                logger.warning(
                    "Ownership violation: user %s attempted to access session %s owned by %s",
                    user_id, session_id, sess.get("user_id")
                )
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="You do not have access to this session.",
                )
            return sess

        err_str = str(e)
        # If network error or invalid UUID syntax, allow session without crashing
        if "ConnectError" in type(e).__name__ or "getaddrinfo" in err_str or "invalid input syntax for type uuid" in err_str:
            fallback = {"id": session_id, "user_id": user_id, "summary_snapshot": None}
            _IN_MEMORY_SESSIONS[session_id] = fallback
            return fallback
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Session not found.",
        )

    if not session:
        if session_id in _IN_MEMORY_SESSIONS:
            sess = _IN_MEMORY_SESSIONS[session_id]
            if str(sess.get("user_id")) != str(user_id):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="You do not have access to this session.",
                )
            return sess
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Session not found.",
        )

    if str(session["user_id"]) != str(user_id):
        logger.warning(
            "Ownership violation: user %s attempted to access session %s owned by %s",
            user_id, session_id, session["user_id"]
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this session.",
        )

    _IN_MEMORY_SESSIONS[session_id] = session
    return session


# ---------------------------------------------------------------------------
# Message helpers
# ---------------------------------------------------------------------------

def save_message(
    session_id: str,
    sender: str,
    content: str,
    risk_tier: Optional[str] = None,
    risk_rationale: Optional[str] = None,
    mood: Optional[str] = None,
    mood_confidence: Optional[float] = None,
) -> dict:
    """
    Insert one message row into the messages table.
    sender must be one of: 'user', 'assistant', 'system' (matches DB CHECK constraint).
    Persists mood and mood_confidence for Phase 3 emotion engine.
    Returns the full inserted row including the generated message id.
    """
    payload = {
        "session_id": session_id,
        "sender": sender,
        "content": content,
    }
    if risk_tier:
        payload["risk_tier"] = risk_tier
    if risk_rationale:
        payload["risk_rationale"] = risk_rationale
    if mood:
        payload["mood"] = mood
    if mood_confidence is not None:
        payload["mood_confidence"] = mood_confidence

    if not is_supabase_configured():
        msg = {
            "id": str(uuid.uuid4()),
            **payload,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        _IN_MEMORY_MESSAGES.setdefault(session_id, []).append(msg)
        return msg

    try:
        result = supabase.table("messages").insert(payload).execute()
        if not result.data:
            raise Exception("No data returned from messages insert")
        msg = result.data[0]
        _IN_MEMORY_MESSAGES.setdefault(session_id, []).append(msg)
        return msg
    except Exception as e:
        err_str = str(e).lower()
        if ("mood" in payload or "mood_confidence" in payload) and "column" in err_str:
            # Fallback if DB schema doesn't yet have mood columns
            fallback_payload = {k: v for k, v in payload.items() if k not in ("mood", "mood_confidence")}
            try:
                res = supabase.table("messages").insert(fallback_payload).execute()
                if res.data:
                    msg = {**res.data[0], **{k: v for k, v in payload.items() if k in ("mood", "mood_confidence")}}
                    _IN_MEMORY_MESSAGES.setdefault(session_id, []).append(msg)
                    return msg
            except Exception:
                pass
        logger.warning("save_message error for session %s sender %s: %s (using local fallback)", session_id, sender, e)
        msg = {
            "id": str(uuid.uuid4()),
            **payload,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        _IN_MEMORY_MESSAGES.setdefault(session_id, []).append(msg)
        return msg


def _log_risk_event(
    user_id: str,
    message_id: str,
    severity: str,
    category: str,
    action_taken: str,
) -> Optional[str]:
    """
    Insert a risk_events row whenever severity is non-trivial.
    Called after save_message() so message_id is available (BUG-005 fix).
    Returns the generated risk_event_id to link alert_attempts table.
    """
    if severity == "none":
        return None
    try:
        result = supabase.table("risk_events").insert({
            "user_id": user_id,
            "message_id": message_id,
            "severity": severity,
            "category": category,
            "action_taken": action_taken,
        }).execute()
        if result.data and len(result.data) > 0:
            risk_id = result.data[0].get("id")
            logger.info(
                "[RISK EVENT] Logged: id=%s severity=%s category=%s action=%s user=%s msg=%s",
                risk_id, severity, category, action_taken, user_id, message_id
            )
            return risk_id
    except Exception as e:
        logger.error("Failed to log risk_event for msg %s: %s", message_id, e)
    return None


def get_message_history(session_id: str, user_id: str) -> List[dict]:
    """
    Return all messages for a session, oldest first.
    Validates session ownership before reading.
    Called by GET /chat/history/{session_id}.
    """
    validate_session_ownership(session_id, user_id)

    try:
        result = (
            supabase.table("messages")
            .select("id, sender, content, risk_tier, mood, mood_confidence, created_at")
            .eq("session_id", session_id)
            .order("created_at", desc=False)
            .execute()
        )
        rows = result.data or []
        if rows:
            return rows
        return _IN_MEMORY_MESSAGES.get(session_id, [])
    except Exception as e:
        err_str = str(e).lower()
        if "column" in err_str and "mood" in err_str:
            try:
                result = (
                    supabase.table("messages")
                    .select("id, sender, content, risk_tier, created_at")
                    .eq("session_id", session_id)
                    .order("created_at", desc=False)
                    .execute()
                )
                if result.data:
                    return result.data
            except Exception:
                pass
        logger.warning("get_message_history error for session %s: %s (using local memory)", session_id, e)
        return _IN_MEMORY_MESSAGES.get(session_id, [])


# ---------------------------------------------------------------------------
# Main chat orchestration
# ---------------------------------------------------------------------------

async def send_chat_message(
    session_id: str,
    user_id: str,
    message: str,
) -> ChatServiceResult:
    """
    Full chat turn: validate → save user msg → AI → save assistant msg → escalate if needed → return.

    High-severity messages route to verified helplines and human-support recommendations.
    BUG-005 FIX: message_id is captured from save_message() and passed to risk event logging.
    Phase 3: Mood and mood_confidence persisted with assistant response.
    """
    # Step 1: Ownership check — raises 403/404 if invalid
    session = validate_session_ownership(session_id, user_id)
    rolling_summary = session.get("summary_snapshot")

    # Step 2: Persist the user's message — capture the returned row for message_id
    # BUG-005 FIX: return value was previously discarded
    user_msg_row = save_message(
        session_id=session_id,
        sender="user",
        content=message,
    )
    message_id = user_msg_row.get("id")

    # Step 3: Fetch prior message turns for multi-turn context (Phase 2)
    turns = []
    try:
        hist_res = (
            supabase.table("messages")
            .select("sender, content")
            .eq("session_id", session_id)
            .order("created_at", desc=True)
            .limit(12)
            .execute()
        )
        raw_rows = hist_res.data or []
        for r in reversed(raw_rows):
            sender = r.get("sender")
            role = "assistant" if sender == "assistant" else "user"
            turns.append({"role": role, "content": r.get("content", "")})
    except Exception as hist_err:
        logger.debug("Could not fetch turns for session %s: %s", session_id, hist_err)

    # Step 3: Run full conversation turn through LangGraph StateGraph
    from app.graph.workflow import run_yuva_graph
    from app.graph.state import YuvaSaarthiState

    initial_graph_state: YuvaSaarthiState = {
        "user_id": user_id,
        "session_id": session_id,
        "current_input": message,
        "messages": turns,
    }

    graph_state = await run_yuva_graph(initial_graph_state)

    reply_text = graph_state.get("response", "")
    final_severity = graph_state.get("risk_level", "none")
    final_category = graph_state.get("risk_category", "none")
    final_rationale = graph_state.get("risk_rationale", "")
    final_mood = graph_state.get("emotion", "normal")
    final_mood_score = graph_state.get("mood_score", 5)
    likely_causes = graph_state.get("likely_causes", [])
    confirmation_question = graph_state.get("confirmation_question", "")
    referral = graph_state.get("referral", {})
    forward_plan = graph_state.get("forward_plan", [])
    action_taken = graph_state.get("action_taken", "logged_only")
    active_provider = graph_state.get("llm_provider", "local_fallback")
    escalation_interrupted = graph_state.get("escalation_interrupted", False)
    requires_human_support = bool(graph_state.get("requires_human_support", False))
    support_level = graph_state.get("support_level")
    human_support_recommendation = graph_state.get("human_support_recommendation")

    logger.info("[LANGGRAPH TELEMETRY] session=%s provider=%s score=%d risk=%s", session_id, active_provider, final_mood_score, final_severity)

    # Step 4: Persist the assistant's response with risk metadata and mood
    save_message(
        session_id=session_id,
        sender="assistant",
        content=reply_text,
        risk_tier=final_severity if final_severity != "none" else None,
        risk_rationale=final_rationale if final_severity != "none" else None,
        mood=final_mood,
        mood_confidence=0.85,
    )

    # Step 5: Log risk event to DB and obtain risk_event_id
    risk_event_id = None
    if message_id and final_severity != "none":
        risk_event_id = _log_risk_event(
            user_id=user_id,
            message_id=message_id,
            severity=final_severity,
            category=final_category,
            action_taken=action_taken,
        )

    # Step 5b: Safety Monitor + Automated SMSGate Alert Routing
    safety_assessment = None
    safety_alert_status = None
    try:
        from app.services.safety_monitor import evaluate_message_safety
        from app.services.alert_manager import process_safety_alert
        from app.routers.safety import get_user_contacts_and_prefs

        safety_assessment = evaluate_message_safety(
            current_input=message,
            turns=turns,
            rolling_summary=rolling_summary,
            use_ai_classifier=False,
        )
        if final_category == "abuse" and final_severity == "high":
            safety_assessment["is_abuse"] = True
            safety_assessment["trusted_contact_alert"] = False
        elif final_severity == "high" and safety_assessment.get("risk_level") not in ("critical", "high"):
            safety_assessment["risk_level"] = "high"
            safety_assessment["risk_category"] = "self_harm"
            safety_assessment["trusted_contact_alert"] = True
            safety_assessment["requires_immediate_intervention"] = True

        logger.info(
            "[SAFETY MONITOR] user=%s level=%s category=%s alert=%s",
            user_id,
            safety_assessment.get("risk_level"),
            safety_assessment.get("risk_category"),
            safety_assessment.get("trusted_contact_alert"),
        )

        if safety_assessment.get("trusted_contact_alert") and safety_assessment.get("risk_level") in ("critical", "high", "elevated"):
            contacts, prefs = get_user_contacts_and_prefs(user_id)
            safety_alert_status = process_safety_alert(
                user_id=user_id,
                safety_result=safety_assessment,
                contacts=contacts,
                user_phone=prefs.get("phone"),
                user_first_name=prefs.get("first_name"),
                share_first_name=bool(prefs.get("share_first_name_in_alerts", False)),
                sms_alerts_enabled=bool(prefs.get("sms_alerts_enabled", False)),
                session_id=session_id,
                event_key=str(message_id) if message_id else None,
            )
            logger.info(
                "[SAFETY ALERT] user=%s level=%s sms=%s",
                user_id,
                safety_assessment.get("risk_level"),
                safety_alert_status.get("alert_triggered"),
            )
    except Exception as safety_err:
        logger.warning("[SAFETY ALERT PIPELINE] Non-fatal error for user %s: %s", user_id, safety_err)

    # Step 5b: Dispatch optional legacy notification channels (Fast2SMS, Telegram, Email) if configured
    if final_severity == "high" and getattr(settings, "notify_channels", ""):
        try:
            import asyncio
            asyncio.create_task(
                asyncio.to_thread(
                    _trigger_notifications_background,
                    user_id=user_id,
                    risk_event_id=risk_event_id,
                    severity=final_severity,
                    category=final_category,
                )
            )
        except Exception as notify_err:
            logger.warning("Could not schedule notification task: %s", notify_err)

    # Step 6: Derive conversation heading immediately & update rolling summary asynchronously
    heading = generate_chat_heading(summary=rolling_summary, first_message=message)

    def _background_summary_job():
        try:
            from app.services.summary_service import generate_rolling_summary, save_session_summary
            new_summary = generate_rolling_summary(
                existing_summary=rolling_summary,
                user_message=message,
                assistant_reply=reply_text,
            )
            derived_heading = generate_chat_heading(summary=new_summary, first_message=message)
            full_snapshot = f"Heading: {derived_heading}\n\n{new_summary}"
            save_session_summary(session_id, full_snapshot)
            try:
                supabase.table("sessions").update({"heading": derived_heading}).eq("id", session_id).execute()
            except Exception as head_err:
                logger.warning("Could not persist sessions.heading for %s: %s", session_id, head_err)
        except Exception as sum_err:
            logger.debug("Background summary update error: %s", sum_err)

    try:
        import asyncio
        asyncio.create_task(asyncio.to_thread(_background_summary_job))
    except Exception:
        pass

    return ChatServiceResult(
        reply=reply_text,
        severity=final_severity,
        category=final_category,
        rationale=final_rationale,
        action_taken=action_taken,
        heading=heading,
        provider=active_provider,
        mood=final_mood,
        mood_confidence=0.85,
        mood_score=final_mood_score,
        likely_causes=likely_causes,
        confirmation_question=confirmation_question,
        referral=referral,
        forward_plan=forward_plan,
        degraded=active_provider == "local_fallback",
        escalation_interrupted=escalation_interrupted,
        requires_human_support=requires_human_support,
        support_level=support_level,
        human_support_recommendation=human_support_recommendation,
        safety_assessment=safety_assessment,
        safety_alert_status=safety_alert_status,
    )


def _trigger_notifications_background(
    user_id: str,
    risk_event_id: Optional[str] = None,
    severity: str = "high",
    category: str = "self_harm",
) -> None:
    """
    Phase 5: Multi-channel notification dispatch (SMS, Telegram, Email).
    Fetches emergency contacts from DB and dispatches through all configured channels.
    Respects abuse bypass, rate limiting, and deduplication.
    """
    try:
        from app.services.notifier import dispatch_notifications

        # Fetch emergency contacts for this user
        contacts = []
        try:
            result = (
                supabase.table("emergency_contacts")
                .select("id, phone, relationship, priority_order, telegram_chat_id, email")
                .eq("user_id", user_id)
                .order("priority_order", desc=False)
                .execute()
            )
            contacts = result.data or []
        except Exception as ce:
            logger.warning("[NOTIFY] Could not fetch contacts for user %s: %s", user_id, ce)
            # Try without the new columns in case migration hasn't been applied
            try:
                result = (
                    supabase.table("emergency_contacts")
                    .select("id, phone, relationship, priority_order")
                    .eq("user_id", user_id)
                    .order("priority_order", desc=False)
                    .execute()
                )
                contacts = result.data or []
            except Exception:
                pass

        if not contacts:
            # Fallback 1: check in-memory signup session cache for emergency contacts or user phone
            try:
                from app.routers.auth import _SESSION_CACHE
                for cached in _SESSION_CACHE.values():
                    if str(cached.get("id")) == str(user_id):
                        if cached.get("emergency_contacts"):
                            contacts = cached["emergency_contacts"]
                        elif cached.get("phone"):
                            contacts = [{"id": f"user-{user_id}", "phone": cached["phone"], "relationship": "Self"}]
                        break
            except Exception:
                pass

        if not contacts:
            # Fallback 2: user's registered phone in users table or TWILIO_TEST_TO_NUMBER
            try:
                ures = supabase.table("users").select("phone").eq("id", user_id).limit(1).execute()
                if ures.data and ures.data[0].get("phone"):
                    contacts = [{"id": f"user-{user_id}", "phone": ures.data[0]["phone"], "relationship": "Self"}]
            except Exception:
                pass
            if not contacts and settings.twilio_test_to_number:
                contacts = [{"id": "sandbox-test", "phone": settings.twilio_test_to_number, "relationship": "Sandbox"}]

        if not contacts:
            logger.info("[NOTIFY] No emergency contacts or registered phone found for user %s", user_id)
            return

        # Fetch user's name for message personalization
        user_name = "Your child"
        try:
            user_result = (
                supabase.table("users")
                .select("phone")
                .eq("id", user_id)
                .limit(1)
                .execute()
            )
            if user_result.data:
                user_name = f"the young person (phone: {user_result.data[0].get('phone', 'N/A')})"
        except Exception:
            pass

        round_result = dispatch_notifications(
            user_id=user_id,
            contacts=contacts,
            risk_event_id=risk_event_id,
            severity=severity,
            category=category,
            user_first_name=user_name,
        )

        sent_count = sum(1 for r in round_result.results if r.success)
        logger.info(
            "[NOTIFY] Dispatch complete for user=%s: %d/%d successful, skipped=%s",
            user_id, sent_count, round_result.channels_attempted,
            round_result.skipped_reason or "none",
        )
    except Exception as e:
        logger.error("[NOTIFY] Notification dispatch failed for user %s: %s", user_id, e)
