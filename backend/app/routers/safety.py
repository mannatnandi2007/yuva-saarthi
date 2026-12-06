# Yuva Saarthi — Safety, Trusted Contacts & SMSGate Routes
# Protected by user-scoped authentication (Depends(get_current_user)).
# Never exposes SMSGate credentials or another user's contacts.

import uuid
import logging
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.config import settings
from app.dependencies import get_current_user, AuthenticatedUser
from app.supabase_client import supabase, is_supabase_configured
from app.services.sms_service import (
    normalize_e164_phone,
    is_valid_e164,
    check_gateway_health,
    send_sms,
)
from app.services.alert_manager import get_alert_history, build_context_rich_sms

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/safety", tags=["safety"])

VALID_RELATIONSHIPS = {
    "guardian": "Guardian",
    "parent": "Parent",
    "friend": "Friend",
    "sibling": "Sibling",
    "mentor": "Mentor",
    "psychiatrist": "Psychiatrist",
    "other": "Other",
}

VALID_ALERT_LEVELS = {"critical", "high", "elevated"}

# In-memory fallbacks when Supabase is offline/unconfigured
_IN_MEMORY_CONTACTS: Dict[str, List[Dict[str, Any]]] = {}  # user_id -> list of contacts
_IN_MEMORY_PREFS: Dict[str, Dict[str, Any]] = {}  # user_id -> prefs dict


def normalize_relationship(rel: Optional[str]) -> str:
    key = (rel or "Other").strip().lower()
    if key not in VALID_RELATIONSHIPS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Relationship must be one of: Guardian, Parent, Friend, Sibling, Mentor, Psychiatrist.",
        )
    return VALID_RELATIONSHIPS[key]


def normalize_alert_levels(levels: Optional[List[str]]) -> List[str]:
    if not levels:
        return []
    normalized = []
    for lvl in levels:
        clean = str(lvl).strip().lower()
        if clean not in VALID_ALERT_LEVELS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Alert levels must be chosen from: critical, high, elevated.",
            )
        if clean not in normalized:
            normalized.append(clean)
    return normalized


class TrustedContactPayload(BaseModel):
    full_name: str = Field(..., min_length=1, max_length=100)
    phone: str = Field(..., min_length=7, max_length=20)
    relationship: str = Field(..., description="Guardian, Parent, Friend, Sibling, Mentor, Psychiatrist")
    notes: Optional[str] = Field(None, max_length=300)
    is_authorized: bool = Field(False, description="Explicit authorization for safety SMS alerts")
    authorized_alert_levels: List[str] = Field(default_factory=list)


class SafetyPreferencesPayload(BaseModel):
    phone: Optional[str] = None
    sms_alerts_enabled: bool = False
    share_first_name_in_alerts: bool = False
    consent_given: bool = False


class TestSMSPayload(BaseModel):
    phone: Optional[str] = None
    risk_level: str = Field("high", description="critical | high | elevated")


def _split_name(full_name: str) -> tuple[str, str]:
    parts = (full_name or "").strip().split()
    if not parts:
        return "Trusted", "Contact"
    if len(parts) == 1:
        return parts[0], ""
    return parts[0], " ".join(parts[1:])


def get_user_contacts_and_prefs(user_id: str) -> tuple[List[Dict[str, Any]], Dict[str, Any]]:
    """Fetch user's trusted contacts and SMS preferences from Supabase or memory."""
    prefs: Dict[str, Any] = dict(_IN_MEMORY_PREFS.get(user_id, {
        "phone": None,
        "first_name": None,
        "sms_alerts_enabled": False,
        "share_first_name_in_alerts": False,
        "sms_consent_timestamp": None,
    }))
    contacts: List[Dict[str, Any]] = list(_IN_MEMORY_CONTACTS.get(user_id, []))

    if is_supabase_configured():
        try:
            ures = (
                supabase.table("users")
                .select("phone, first_name, sms_alerts_enabled, share_first_name_in_alerts, sms_consent_timestamp")
                .eq("id", user_id)
                .single()
                .execute()
            )
            if ures.data:
                prefs.update(ures.data)
        except Exception:
            pass

        try:
            cres = (
                supabase.table("emergency_contacts")
                .select("id, full_name, first_name, last_name, phone, relationship, notes, is_authorized, authorized_alert_levels, consent_timestamp, priority_order")
                .eq("user_id", user_id)
                .order("priority_order", desc=False)
                .execute()
            )
            if cres.data is not None:
                contacts = cres.data
        except Exception:
            try:
                cres = (
                    supabase.table("emergency_contacts")
                    .select("id, first_name, last_name, phone, relationship, priority_order")
                    .eq("user_id", user_id)
                    .order("priority_order", desc=False)
                    .execute()
                )
                if cres.data is not None:
                    contacts = cres.data
            except Exception:
                pass

    return contacts, prefs


def _validate_contact_against_existing(
    norm_phone: str,
    user_phone: Optional[str],
    existing_contacts: List[Dict[str, Any]],
    exclude_contact_id: Optional[str] = None,
) -> None:
    if not is_valid_e164(norm_phone):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter a valid international phone number with country code (e.g. +919876543210).",
        )
    if user_phone:
        norm_user = normalize_e164_phone(user_phone)
        if norm_user and norm_phone == norm_user:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Trusted contact phone number cannot be the same as your own phone number.",
            )
    for c in existing_contacts:
        if exclude_contact_id and str(c.get("id")) == str(exclude_contact_id):
            continue
        if normalize_e164_phone(c.get("phone")) == norm_phone:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A trusted contact with this phone number already exists.",
            )


@router.get("/contacts", status_code=status.HTTP_200_OK)
def list_trusted_contacts(current_user: AuthenticatedUser = Depends(get_current_user)):
    contacts, _ = get_user_contacts_and_prefs(current_user.user_id)
    return {"contacts": contacts}


@router.post("/contacts", status_code=status.HTTP_201_CREATED)
def add_trusted_contact(
    payload: TrustedContactPayload,
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    uid = current_user.user_id
    contacts, prefs = get_user_contacts_and_prefs(uid)
    norm_phone = normalize_e164_phone(payload.phone)
    _validate_contact_against_existing(norm_phone, prefs.get("phone"), contacts)

    rel = normalize_relationship(payload.relationship)
    levels = normalize_alert_levels(payload.authorized_alert_levels)
    if payload.is_authorized and not levels:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Select at least one alert level (critical, high, elevated) when authorizing a contact.",
        )

    first_name, last_name = _split_name(payload.full_name)
    now_iso = datetime.now(timezone.utc).isoformat()
    contact_id = str(uuid.uuid4())
    priority = len(contacts) + 1

    row = {
        "id": contact_id,
        "user_id": uid,
        "full_name": payload.full_name.strip(),
        "first_name": first_name,
        "last_name": last_name or "Contact",
        "phone": norm_phone,
        "relationship": rel,
        "notes": (payload.notes or "").strip() or None,
        "is_authorized": bool(payload.is_authorized),
        "authorized_alert_levels": levels if payload.is_authorized else [],
        "consent_timestamp": now_iso if payload.is_authorized else None,
        "priority_order": min(priority, 3),
    }

    if is_supabase_configured():
        try:
            res = supabase.table("emergency_contacts").insert(row).execute()
            if res.data:
                row = res.data[0]
        except Exception as e:
            logger.warning("[SAFETY] DB insert contact failed, storing in memory: %s", e)

    _IN_MEMORY_CONTACTS.setdefault(uid, []).append(row)
    return {"contact": row}


@router.put("/contacts/{contact_id}", status_code=status.HTTP_200_OK)
def update_trusted_contact(
    contact_id: str,
    payload: TrustedContactPayload,
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    uid = current_user.user_id
    contacts, prefs = get_user_contacts_and_prefs(uid)
    existing = next((c for c in contacts if str(c.get("id")) == str(contact_id)), None)
    if not existing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trusted contact not found.")

    norm_phone = normalize_e164_phone(payload.phone)
    _validate_contact_against_existing(norm_phone, prefs.get("phone"), contacts, exclude_contact_id=contact_id)

    rel = normalize_relationship(payload.relationship)
    levels = normalize_alert_levels(payload.authorized_alert_levels)
    if payload.is_authorized and not levels:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Select at least one alert level (critical, high, elevated) when authorizing a contact.",
        )

    first_name, last_name = _split_name(payload.full_name)
    now_iso = datetime.now(timezone.utc).isoformat()
    updates = {
        "full_name": payload.full_name.strip(),
        "first_name": first_name,
        "last_name": last_name or "Contact",
        "phone": norm_phone,
        "relationship": rel,
        "notes": (payload.notes or "").strip() or None,
        "is_authorized": bool(payload.is_authorized),
        "authorized_alert_levels": levels if payload.is_authorized else [],
        "consent_timestamp": now_iso if payload.is_authorized else None,
        "updated_at": now_iso,
    }

    if is_supabase_configured():
        try:
            supabase.table("emergency_contacts").update(updates).eq("id", contact_id).eq("user_id", uid).execute()
        except Exception as e:
            logger.warning("[SAFETY] DB update contact failed: %s", e)

    updated_contact = {**existing, **updates}
    mem_list = _IN_MEMORY_CONTACTS.get(uid, [])
    replaced = False
    for idx, item in enumerate(mem_list):
        if str(item.get("id")) == str(contact_id):
            mem_list[idx] = updated_contact
            replaced = True
            break
    if not replaced:
        mem_list.append(updated_contact)
        _IN_MEMORY_CONTACTS[uid] = mem_list

    return {"contact": updated_contact}


@router.delete("/contacts/{contact_id}", status_code=status.HTTP_200_OK)
def delete_trusted_contact(
    contact_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    uid = current_user.user_id
    contacts, _ = get_user_contacts_and_prefs(uid)
    if not any(str(c.get("id")) == str(contact_id) for c in contacts):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trusted contact not found.")

    if is_supabase_configured():
        try:
            supabase.table("emergency_contacts").delete().eq("id", contact_id).eq("user_id", uid).execute()
        except Exception as e:
            logger.warning("[SAFETY] DB delete contact failed: %s", e)

    if uid in _IN_MEMORY_CONTACTS:
        _IN_MEMORY_CONTACTS[uid] = [
            c for c in _IN_MEMORY_CONTACTS[uid] if str(c.get("id")) != str(contact_id)
        ]

    return {"success": True, "deleted_id": contact_id}


@router.get("/preferences", status_code=status.HTTP_200_OK)
def get_safety_preferences(current_user: AuthenticatedUser = Depends(get_current_user)):
    _, prefs = get_user_contacts_and_prefs(current_user.user_id)
    return {
        "phone": prefs.get("phone"),
        "sms_alerts_enabled": bool(prefs.get("sms_alerts_enabled", False)),
        "share_first_name_in_alerts": bool(prefs.get("share_first_name_in_alerts", False)),
        "sms_consent_timestamp": prefs.get("sms_consent_timestamp"),
    }


@router.put("/preferences", status_code=status.HTTP_200_OK)
def update_safety_preferences(
    payload: SafetyPreferencesPayload,
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    uid = current_user.user_id
    contacts, current_prefs = get_user_contacts_and_prefs(uid)

    norm_user_phone = None
    if payload.phone is not None and payload.phone.strip():
        norm_user_phone = normalize_e164_phone(payload.phone)
        if not is_valid_e164(norm_user_phone):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Please enter a valid international phone number with country code (e.g. +919876543210).",
            )
        for c in contacts:
            if normalize_e164_phone(c.get("phone")) == norm_user_phone:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Your phone number cannot match any trusted contact's phone number.",
                )

    if payload.sms_alerts_enabled and not payload.consent_given and not current_prefs.get("sms_consent_timestamp"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit consent is required to enable automatic safety SMS alerts.",
        )

    now_iso = datetime.now(timezone.utc).isoformat()
    updates: Dict[str, Any] = {
        "sms_alerts_enabled": bool(payload.sms_alerts_enabled),
        "share_first_name_in_alerts": bool(payload.share_first_name_in_alerts),
    }
    if norm_user_phone is not None:
        updates["phone"] = norm_user_phone
    if payload.sms_alerts_enabled:
        updates["sms_consent_timestamp"] = current_prefs.get("sms_consent_timestamp") or now_iso
    elif payload.consent_given is False:
        updates["sms_consent_timestamp"] = None

    if is_supabase_configured():
        try:
            supabase.table("users").update(updates).eq("id", uid).execute()
        except Exception as e:
            logger.warning("[SAFETY] DB update preferences failed: %s", e)

    merged = {**current_prefs, **updates}
    _IN_MEMORY_PREFS[uid] = merged
    return {
        "phone": merged.get("phone"),
        "sms_alerts_enabled": bool(merged.get("sms_alerts_enabled", False)),
        "share_first_name_in_alerts": bool(merged.get("share_first_name_in_alerts", False)),
        "sms_consent_timestamp": merged.get("sms_consent_timestamp"),
    }


@router.get("/alerts", status_code=status.HTTP_200_OK)
def list_my_safety_alerts(current_user: AuthenticatedUser = Depends(get_current_user)):
    return {"alerts": get_alert_history(current_user.user_id)}


@router.get("/gateway-status", status_code=status.HTTP_200_OK)
def gateway_status(current_user: AuthenticatedUser = Depends(get_current_user)):
    return check_gateway_health()


@router.post("/test-sms", status_code=status.HTTP_200_OK)
def send_test_safety_sms(
    payload: TestSMSPayload,
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """
    Safe demo/test endpoint: sends only to explicitly configured SMSGATE_TEST_PHONE
    (or provided test number when SMSGATE_ENABLED=true). Never sends to real contacts.
    """
    target = normalize_e164_phone(payload.phone or getattr(settings, "smsgate_test_phone", None))
    if not is_valid_e164(target):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Configure SMSGATE_TEST_PHONE or provide a valid E.164 test phone number.",
        )
    text = build_context_rich_sms(risk_level=payload.risk_level)
    res = send_sms([target], f"[TEST] {text}")
    return {
        "accepted": res.accepted,
        "status": res.status,
        "message_id": res.message_id,
        "error": res.error,
    }
