# Yuva Saarthi — Share Summary Service
# Handles summary generation, expiring share-token issuance, validation,
# expiration checking, and Supabase + in-memory persistence.

import logging
import uuid
from datetime import datetime, timezone, timedelta
from typing import Optional, Dict, Any, List, Union

import jwt
from fastapi import HTTPException, status

from app.config import settings
from app.supabase_client import supabase, is_supabase_configured, get_supabase_service_client
from app.services.mood_service import compute_weekly_mood_summary
from app.services.summary_service import get_session_summary, generate_rolling_summary
from app.services.chat_service import (
    _IN_MEMORY_SESSIONS,
    _IN_MEMORY_MESSAGES,
    get_message_history,
    validate_session_ownership,
)

logger = logging.getLogger(__name__)

SUMMARY_MIN_CHARS = 1
SUMMARY_MAX_CHARS = 10000
DEFAULT_EXPIRY_HOURS = 24
MAX_EXPIRY_HOURS = 720  # 30 days

# Resilient in-memory store for offline/local-dev mode
_IN_MEMORY_SHARES: Dict[str, Dict[str, Any]] = {}


def is_valid_uuid(value: Any) -> bool:
    """Return True if value is a canonical UUID string, False otherwise."""
    if not isinstance(value, str):
        return False
    cleaned = value.strip()
    if not cleaned:
        return False
    try:
        parsed = uuid.UUID(cleaned)
        return str(parsed) == cleaned.lower()
    except (ValueError, AttributeError, TypeError):
        return False


def is_share_link_expired(
    expires_at: Optional[Union[str, datetime]],
    now: Optional[datetime] = None,
) -> bool:
    """
    Determine whether a share link has expired.
    Fail-closed on malformed timestamps or unexpected types.
    """
    current_time = now if now is not None else datetime.now(timezone.utc)
    if current_time.tzinfo is None:
        current_time = current_time.replace(tzinfo=timezone.utc)

    if expires_at is None:
        return False

    if isinstance(expires_at, datetime):
        exp_dt = expires_at
    elif isinstance(expires_at, str):
        cleaned = expires_at.strip()
        if not cleaned:
            return True
        try:
            exp_dt = datetime.fromisoformat(cleaned.replace("Z", "+00:00"))
        except ValueError:
            return True
    else:
        return True

    if exp_dt.tzinfo is None:
        exp_dt = exp_dt.replace(tzinfo=timezone.utc)

    if current_time >= exp_dt:
        return True
    else:
        return False


def create_share_token(share_id: str, expires_at: Optional[datetime] = None) -> str:
    """Sign an HS256 JWT specifically scoped to sharing a summary."""
    now = datetime.now(timezone.utc)
    payload: Dict[str, Any] = {
        "sub": share_id,
        "purpose": "share_summary",
        "iat": now,
        "iss": "yuvaa_saarthi",
    }
    if expires_at is not None:
        exp_aware = expires_at if expires_at.tzinfo is not None else expires_at.replace(tzinfo=timezone.utc)
        payload["exp"] = exp_aware
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def _get_share_db_client():
    return get_supabase_service_client() or supabase


def _raise_share_db_error(operation: str, exc: Exception) -> None:
    err_str = str(exc)
    err_lower = err_str.lower()
    logger.error("Supabase %s failed on shared_summaries: %s", operation, err_str)
    if "PGRST205" in err_str or "could not find the table" in err_lower:
        detail = (
            "Cloud database table 'shared_summaries' is missing on Supabase. "
            "Apply pending migration 20261205010000_share_summaries.sql."
        )
    elif (
        "42501" in err_str
        or "row-level security" in err_lower
        or "permission denied" in err_lower
        or "401" in err_str
        or "403" in err_str
    ):
        detail = (
            "Cloud database access to RLS-protected 'shared_summaries' requires "
            "a backend SUPABASE_SERVICE_ROLE_KEY."
        )
    else:
        detail = f"Cloud database error during share {operation}. Please check Supabase connection."
    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail=detail,
    )


def get_share_record_by_id(share_id: str) -> Optional[Dict[str, Any]]:
    """Fetch a share record by UUID from Supabase (if configured) or in-memory store."""
    if is_supabase_configured():
        try:
            res = (
                _get_share_db_client()
                .table("shared_summaries")
                .select("*")
                .eq("id", share_id)
                .single()
                .execute()
            )
            if res.data:
                _IN_MEMORY_SHARES[share_id] = res.data
                return res.data
        except Exception as exc:
            err_str = str(exc)
            if "PGRST116" in err_str or "0 rows" in err_str:
                return None
            _raise_share_db_error("lookup", exc)
        return None

    return _IN_MEMORY_SHARES.get(share_id)


def validate_share_token(
    token: str,
    now: Optional[datetime] = None,
) -> Dict[str, Any]:
    """
    Validate a share token across signature, purpose, UUID format, record existence,
    revocation status, and expiration timestamp.
    """
    if not token or not isinstance(token, str) or not token.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Share token is required.",
        )

    try:
        payload = jwt.decode(
            token.strip(),
            settings.jwt_secret,
            algorithms=[settings.jwt_algorithm],
            options={"verify_exp": False},
        )
    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or tampered share token.",
        )

    if payload.get("purpose") != "share_summary":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Token is not valid for sharing summaries.",
        )

    share_id = payload.get("sub")
    if not is_valid_uuid(share_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Share token has an invalid summary identifier.",
        )

    record = get_share_record_by_id(share_id)
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Shared summary not found.",
        )

    if record.get("revoked"):
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="This share link has been revoked.",
        )

    record_expires = record.get("expires_at")
    if record_expires is not None:
        if is_share_link_expired(record_expires, now=now):
            raise HTTPException(
                status_code=status.HTTP_410_GONE,
                detail="This share link has expired.",
            )
    elif payload.get("exp") is not None:
        try:
            exp_dt = datetime.fromtimestamp(float(payload["exp"]), tz=timezone.utc)
        except (TypeError, ValueError, OSError):
            raise HTTPException(
                status_code=status.HTTP_410_GONE,
                detail="This share link has expired.",
            )
        if is_share_link_expired(exp_dt, now=now):
            raise HTTPException(
                status_code=status.HTTP_410_GONE,
                detail="This share link has expired.",
            )

    return record


def generate_user_summary(user_id: str, session_id: Optional[str] = None) -> Dict[str, Any]:
    """
    Generate a clean, non-identifying summary for the user from a specific
    chat session (if session_id is provided) or their 7-day mood & well-being overview.
    """
    if session_id is not None:
        if not is_valid_uuid(session_id):
            raise HTTPException(
                status_code=422,
                detail="Invalid session_id UUID format.",
            )
        messages = get_message_history(session_id=session_id, user_id=user_id)
        existing_snapshot = get_session_summary(session_id)
        if existing_snapshot and existing_snapshot.strip():
            summary_text = existing_snapshot.strip()
        elif messages:
            last_user = next((m.get("content", "") for m in reversed(messages) if m.get("sender") == "user"), "")
            last_assistant = next((m.get("content", "") for m in reversed(messages) if m.get("sender") == "assistant"), "")
            summary_text = generate_rolling_summary(None, last_user, last_assistant)
        else:
            summary_text = "Session started. No conversation messages recorded yet."

        return {
            "title": "Conversation Well-Being Summary",
            "summary_text": summary_text[:SUMMARY_MAX_CHARS],
            "source": "session",
        }

    weekly = compute_weekly_mood_summary(user_id)
    patterns = ", ".join(weekly.get("recurring_patterns") or []) or "None recorded"
    summary_text = (
        f"7-Day Average Mood Score: {weekly.get('average_score', 6.0)}/10 "
        f"(Trend: {weekly.get('trend', 'stable')}). "
        f"Highest Day: {weekly.get('best_day') or 'N/A'}; "
        f"Lowest Day: {weekly.get('worst_day') or 'N/A'}. "
        f"Recurring Patterns: {patterns}. "
        f"Reflection: {weekly.get('clinical_insight', '')}"
    ).strip()

    return {
        "title": "7-Day Well-Being Summary",
        "summary_text": summary_text[:SUMMARY_MAX_CHARS],
        "source": "weekly_mood",
    }


def create_share_link(
    user_id: str,
    summary_text: str,
    title: Optional[str] = None,
    session_id: Optional[str] = None,
    expires_in_hours: Optional[int] = DEFAULT_EXPIRY_HOURS,
) -> Dict[str, Any]:
    """
    Persist a shareable summary snapshot and issue a signed expiring token.
    """
    if not isinstance(summary_text, str) or not summary_text.strip():
        raise HTTPException(
            status_code=422,
            detail="summary_text must not be empty.",
        )

    if len(summary_text) > SUMMARY_MAX_CHARS:
        raise HTTPException(
            status_code=422,
            detail=f"summary_text must not exceed {SUMMARY_MAX_CHARS} characters.",
        )

    clean_session_id = None
    if session_id is not None:
        if not is_valid_uuid(session_id):
            raise HTTPException(
                status_code=422,
                detail="Invalid session_id UUID format.",
            )
        clean_session_id = session_id.strip().lower()
        if is_supabase_configured():
            validate_session_ownership(clean_session_id, str(user_id))
        elif clean_session_id in _IN_MEMORY_SESSIONS:
            owner = str(_IN_MEMORY_SESSIONS[clean_session_id].get("user_id", ""))
            if owner and owner != str(user_id):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Access denied: you do not own this session.",
                )

    now = datetime.now(timezone.utc)
    expires_at_dt: Optional[datetime] = None
    if expires_in_hours is not None:
        if expires_in_hours < 1 or expires_in_hours > MAX_EXPIRY_HOURS:
            raise HTTPException(
                status_code=422,
                detail=f"expires_in_hours must be between 1 and {MAX_EXPIRY_HOURS}.",
            )
        expires_at_dt = now + timedelta(hours=expires_in_hours)

    share_id = str(uuid.uuid4())
    clean_title = (title or "Well-Being Summary").strip()[:200] or "Well-Being Summary"
    record = {
        "id": share_id,
        "user_id": str(user_id),
        "session_id": clean_session_id,
        "title": clean_title,
        "summary_text": summary_text,
        "expires_at": expires_at_dt.isoformat() if expires_at_dt else None,
        "revoked": False,
        "created_at": now.isoformat(),
    }

    if is_supabase_configured():
        try:
            res = _get_share_db_client().table("shared_summaries").insert(record).execute()
            if res.data:
                record = res.data[0]
        except Exception as exc:
            _raise_share_db_error("create", exc)

    _IN_MEMORY_SHARES[share_id] = record
    token = create_share_token(share_id=share_id, expires_at=expires_at_dt)

    return {
        **record,
        "token": token,
        "share_url": f"/share/{token}",
    }


def list_user_shares(user_id: str) -> List[Dict[str, Any]]:
    """Return share links owned by the authenticated user, newest first."""
    records: List[Dict[str, Any]] = []
    if is_supabase_configured():
        try:
            res = (
                _get_share_db_client()
                .table("shared_summaries")
                .select("*")
                .eq("user_id", str(user_id))
                .order("created_at", desc=True)
                .execute()
            )
            return res.data or []
        except Exception as exc:
            _raise_share_db_error("list", exc)

    records = [
        r for r in _IN_MEMORY_SHARES.values()
        if str(r.get("user_id")) == str(user_id)
    ]
    records.sort(key=lambda r: r.get("created_at", ""), reverse=True)
    return records


def revoke_share_link(share_id: str, user_id: str) -> Dict[str, Any]:
    """Revoke a share link after verifying UUID format and ownership."""
    if not is_valid_uuid(share_id):
        raise HTTPException(
            status_code=422,
            detail="Invalid share_id UUID format.",
        )

    clean_id = share_id.strip().lower()
    record = get_share_record_by_id(clean_id)
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Shared summary not found.",
        )

    if str(record.get("user_id")) != str(user_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: you do not own this share link.",
        )

    if is_supabase_configured():
        try:
            (
                _get_share_db_client()
                .table("shared_summaries")
                .update({"revoked": True})
                .eq("id", clean_id)
                .eq("user_id", str(user_id))
                .execute()
            )
        except Exception as exc:
            _raise_share_db_error("revoke", exc)

    record["revoked"] = True
    _IN_MEMORY_SHARES[clean_id] = record
    return record
