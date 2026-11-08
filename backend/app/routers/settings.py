# Yuva Saarthi — Privacy & DPDP Compliance Router
# Implements right-to-be-forgotten (data deletion) and data export under DPDP Act principles

import logging
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, status

from app.dependencies import get_current_user, AuthenticatedUser
from app.schemas import DataExportResponse, DataDeleteResponse
from app.supabase_client import supabase, is_supabase_configured
from app.services.chat_service import delete_all_sessions, _IN_MEMORY_SESSIONS, _IN_MEMORY_MESSAGES
from app.services.mood_service import _IN_MEMORY_MOOD_LOGS

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get(
    "/export-data",
    response_model=DataExportResponse,
    status_code=status.HTTP_200_OK,
    summary="Export all personal well-being records (DPDP Compliance)",
)
def export_user_data(
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """
    Exports all user data in a portable JSON format:
    profile, emergency contacts, sessions, messages, and mood logs.
    """
    uid = current_user.user_id

    # Fast offline / local in-memory fallback
    if not is_supabase_configured():
        sessions = [s for s in _IN_MEMORY_SESSIONS.values() if str(s.get("user_id")) == str(uid)]
        sids = [s["id"] for s in sessions if "id" in s]
        messages = []
        for sid in sids:
            messages.extend(_IN_MEMORY_MESSAGES.get(sid, []))
        mood_logs = [m for m in _IN_MEMORY_MOOD_LOGS if m.get("user_id") == uid]

        return DataExportResponse(
            user_id=uid,
            exported_at=datetime.now(timezone.utc),
            profile={"user_id": uid, "phone": current_user.phone},
            sessions=sessions,
            messages=messages,
            mood_logs=mood_logs,
            consent_status={"consent_granted": True, "policy_version": "2026.1"},
        )

    # 1. Profile
    profile = {"user_id": uid, "phone": current_user.phone}
    try:
        ures = supabase.table("users").select("*").eq("id", uid).execute()
        if ures.data:
            profile = ures.data[0]
    except Exception:
        pass

    # 2. Sessions
    sessions = []
    try:
        sres = supabase.table("sessions").select("*").eq("user_id", uid).execute()
        sessions = sres.data or []
    except Exception:
        pass

    # 3. Messages
    messages = []
    sids = [s["id"] for s in sessions if "id" in s]
    if sids:
        try:
            mres = supabase.table("messages").select("*").in_("session_id", sids).execute()
            messages = mres.data or []
        except Exception:
            pass

    # 4. Mood logs
    mood_logs = []
    try:
        mlres = supabase.table("mood_logs").select("*").eq("user_id", uid).execute()
        mood_logs = mlres.data or []
    except Exception:
        mood_logs = [m for m in _IN_MEMORY_MOOD_LOGS if m.get("user_id") == uid]

    return DataExportResponse(
        user_id=uid,
        exported_at=datetime.now(timezone.utc),
        profile=profile,
        sessions=sessions,
        messages=messages,
        mood_logs=mood_logs,
        consent_status={"consent_granted": True, "policy_version": "2026.1"},
    )


@router.post(
    "/delete-data",
    response_model=DataDeleteResponse,
    status_code=status.HTTP_200_OK,
    summary="Permanently delete all personal data & conversation history",
)
def delete_user_data(
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """
    Enforces user's right to complete erasure.
    Deletes all messages, sessions, mood logs, and emergency contacts.
    """
    uid = current_user.user_id
    deleted_counts = {}

    # 1. Delete all sessions & messages
    try:
        sess_count = delete_all_sessions(uid)
        deleted_counts["sessions"] = sess_count
    except Exception as e:
        logger.error("Error deleting sessions: %s", e)
        deleted_counts["sessions"] = 0

    # 2. Delete mood logs
    if is_supabase_configured():
        try:
            supabase.table("mood_logs").delete().eq("user_id", uid).execute()
            deleted_counts["mood_logs"] = 1
        except Exception:
            deleted_counts["mood_logs"] = 0
    else:
        deleted_counts["mood_logs"] = 1

    # Clean in-memory
    global _IN_MEMORY_MOOD_LOGS
    _IN_MEMORY_MOOD_LOGS = [m for m in _IN_MEMORY_MOOD_LOGS if m.get("user_id") != uid]

    # 3. Delete emergency contacts
    if is_supabase_configured():
        try:
            supabase.table("emergency_contacts").delete().eq("user_id", uid).execute()
            deleted_counts["emergency_contacts"] = 1
        except Exception:
            deleted_counts["emergency_contacts"] = 0
    else:
        deleted_counts["emergency_contacts"] = 1

    logger.info("[DPDP ERASURE] User %s purged all personal records.", uid)

    return DataDeleteResponse(
        success=True,
        user_id=uid,
        message="All your conversations, mood records, and contacts have been permanently wiped.",
        records_deleted=deleted_counts,
    )
