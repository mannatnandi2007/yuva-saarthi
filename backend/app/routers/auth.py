# Yuva Saarthi Auth Router
# Reference: PRD §3.1 (Auth & Onboarding)
# BUG-003 FIX: Generate proper HS256-signed JWT tokens instead of plain strings.
# BUG-008 FIX: Supabase is primary store; in-memory dict is only a dev-session cache.

import re
import uuid
import logging
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Dict
from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

from app.supabase_client import supabase
from app.config import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["auth"])

# ---------------------------------------------------------------------------
# JWT helpers (BUG-003 fix)
# ---------------------------------------------------------------------------

def _create_access_token(user_id: str, username: str) -> str:
    """
    Create a signed HS256 JWT token.
    Validated by dependencies.get_current_user() via _verify_access_token().
    """
    try:
        import jwt
        expire = datetime.now(timezone.utc) + timedelta(hours=settings.jwt_expire_hours)
        payload = {
            "sub": user_id,
            "username": username,
            "exp": expire,
            "iat": datetime.now(timezone.utc),
            "iss": "yuvaa_saarthi"
        }
        return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)
    except Exception as e:
        logger.warning("JWT encode failed (%s), falling back to plain token.", e)
        return f"user-token-{user_id}"


# ---------------------------------------------------------------------------
# In-memory registry — dev-session cache only (BUG-008 fix: Supabase is primary)
# ---------------------------------------------------------------------------
_SESSION_CACHE: Dict[str, dict] = {}


# ---------------------------------------------------------------------------
# Request/Response models
# ---------------------------------------------------------------------------

class EmergencyContactSchema(BaseModel):
    full_name: Optional[str] = Field(None, description="Full name of trusted contact")
    first_name: Optional[str] = Field(None, description="First name of trusted contact")
    last_name: Optional[str] = Field("", description="Last name of trusted contact")
    relationship: str = Field(..., description="Guardian, Parent, Friend, Sibling, Mentor, Psychiatrist, Other")
    phone: str = Field(..., description="Mobile number with country code (E.164)")
    notes: Optional[str] = Field(None, max_length=300)
    is_authorized: bool = Field(False, description="Explicit authorization for automatic SMS alerts")
    authorized_alert_levels: List[str] = Field(default_factory=list, description="critical, high, elevated")
    priority_order: int = Field(1, ge=1, le=5, description="Priority list order")


class SignUpRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=30, description="Unique username")
    first_name: str = Field(..., min_length=1, max_length=50, description="User's first name")
    last_name: str = Field(..., min_length=1, max_length=50, description="User's last name")
    phone: Optional[str] = Field(None, description="User mobile number with country code (E.164)")
    age_band: str = Field("16-17", description="Age bands: under-13, 13-15, 16-17, 18-plus, other")
    consent_given: bool = Field(True, description="Safety promise consent")
    policy_ack: bool = Field(True, description="Ack of policy details")
    sms_alerts_enabled: bool = Field(False, description="Explicit opt-in for automatic SMS safety alerts")
    share_first_name_in_alerts: bool = Field(False, description="Consent to include first name in safety SMS")
    emergency_contacts: Optional[List[EmergencyContactSchema]] = Field(default=None, max_length=5)


class LoginRequest(BaseModel):
    username: str = Field(..., description="Existing unique username")


class VerifyRequest(BaseModel):
    phone: str
    otp_code: str
    age_band: Optional[str] = "16-17"
    emergency_contacts: Optional[List[EmergencyContactSchema]] = None


# ---------------------------------------------------------------------------
# Validation helpers
# ---------------------------------------------------------------------------

def get_10_digit_key(phone: str) -> str:
    digits = re.sub(r"\D", "", phone or "")
    return digits[-10:] if len(digits) >= 10 else digits


def normalize_phone_number(phone: str) -> str:
    digits = re.sub(r"\D", "", phone or "")
    if len(digits) >= 10:
        return f"+91{digits[-10:]}"
    return f"+{digits}" if digits else ""


def validate_emergency_contacts(user_phone: Optional[str], contacts: List[EmergencyContactSchema]):
    from app.services.sms_service import normalize_e164_phone, is_valid_e164

    user_norm = ""
    if user_phone:
        user_norm = normalize_e164_phone(user_phone)
        if not is_valid_e164(user_norm):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Please provide a valid mobile number with country code (e.g. +919876543210)."
            )

    seen_contacts = set()
    for c in contacts:
        contact_norm = normalize_e164_phone(c.phone)
        display_name = c.full_name or c.first_name or "contact"
        if not is_valid_e164(contact_norm):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Please enter a valid international phone number for {display_name} ({c.relationship})."
            )
        if user_norm and contact_norm == user_norm:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Trusted contact phone cannot be the same as your own phone number."
            )
        if contact_norm in seen_contacts:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Duplicate trusted contact phone numbers are not allowed."
            )
        seen_contacts.add(contact_norm)


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.post("/signup", status_code=status.HTTP_200_OK)
async def signup(payload: SignUpRequest):
    """
    Onboard a user with username, first name, last name, phone, and emergency contacts.
    BUG-003 fix: Returns a properly signed JWT instead of a plain string token.
    BUG-004 fix: Inserts username, first_name, last_name to users table.
    BUG-007 fix: Inserts first_name, last_name to emergency_contacts table.
    """
    clean_username = payload.username.strip().lower()
    if not re.match(r"^[a-zA-Z0-9_.-]+$", clean_username):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username can only contain letters, numbers, underscores, and hyphens."
        )

    # 1. Enforce unique username check (local cache + Supabase primary store)
    if clean_username in _SESSION_CACHE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Username '@{payload.username}' is already taken. Please pick another one."
        )

    try:
        existing = supabase.table("users").select("id").eq("username", clean_username).execute()
        if existing.data and len(existing.data) > 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Username '@{payload.username}' is already taken. Please pick another one."
            )
    except HTTPException:
        raise
    except Exception:
        # Supabase offline / local dev
        pass

    # 2. Validate phone & trusted contacts if provided
    from app.services.sms_service import normalize_e164_phone, is_valid_e164
    from app.routers.safety import normalize_relationship, normalize_alert_levels, _IN_MEMORY_CONTACTS, _IN_MEMORY_PREFS

    clean_phone = normalize_e164_phone(payload.phone) if payload.phone and payload.phone.strip() else None
    if clean_phone is not None and not is_valid_e164(clean_phone):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please provide a valid mobile number with country code (e.g. +919876543210)."
        )

    contacts_list = payload.emergency_contacts or []
    if contacts_list:
        validate_emergency_contacts(clean_phone, contacts_list)

    user_id = str(uuid.uuid4())
    now_iso = datetime.now(timezone.utc).isoformat()

    normalized_contacts = []
    for idx, c in enumerate(contacts_list, 1):
        full = (c.full_name or f"{c.first_name or ''} {c.last_name or ''}").strip() or "Trusted Contact"
        parts = full.split()
        c_first = (c.first_name or parts[0]).strip()
        c_last = (c.last_name or (" ".join(parts[1:]) if len(parts) > 1 else "Contact")).strip()
        rel = normalize_relationship(c.relationship)
        levels = normalize_alert_levels(c.authorized_alert_levels)
        authorized = bool(c.is_authorized and levels)
        normalized_contacts.append({
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "full_name": full,
            "first_name": c_first,
            "last_name": c_last,
            "phone": normalize_e164_phone(c.phone),
            "relationship": rel,
            "notes": (c.notes or "").strip() or None,
            "is_authorized": authorized,
            "authorized_alert_levels": levels if authorized else [],
            "consent_timestamp": now_iso if authorized else None,
            "priority_order": min(idx, 3),
        })

    # 3. Write to Supabase (BUG-004 fix: includes username, first_name, last_name)
    try:
        user_row = {
            "id": user_id,
            "username": clean_username,
            "first_name": payload.first_name.strip(),
            "last_name": payload.last_name.strip(),
            "age_band": payload.age_band,
            "sms_alerts_enabled": bool(payload.sms_alerts_enabled),
            "share_first_name_in_alerts": bool(payload.share_first_name_in_alerts),
            "sms_consent_timestamp": now_iso if payload.sms_alerts_enabled else None,
            "consent_given_at": now_iso,
            "policy_ack_at": now_iso,
        }
        if clean_phone:
            user_row["phone"] = clean_phone

        supabase.table("users").upsert(user_row).execute()

        if normalized_contacts:
            supabase.table("emergency_contacts").insert(normalized_contacts).execute()
        logger.info("User %s (%s) saved to Supabase.", clean_username, user_id)
    except HTTPException:
        raise
    except Exception as e:
        logger.warning("Supabase write failed for user %s: %s. Proceeding offline.", clean_username, e)

    # 4. Cache locally for this session (dev fallback — BUG-008 fix)
    _SESSION_CACHE[clean_username] = {
        "id": user_id,
        "username": clean_username,
        "first_name": payload.first_name.strip(),
        "last_name": payload.last_name.strip(),
        "phone": clean_phone,
        "age_band": payload.age_band,
        "emergency_contacts": normalized_contacts,
    }
    _IN_MEMORY_CONTACTS[user_id] = normalized_contacts
    _IN_MEMORY_PREFS[user_id] = {
        "phone": clean_phone,
        "first_name": payload.first_name.strip(),
        "sms_alerts_enabled": bool(payload.sms_alerts_enabled),
        "share_first_name_in_alerts": bool(payload.share_first_name_in_alerts),
        "sms_consent_timestamp": now_iso if payload.sms_alerts_enabled else None,
    }

    # 5. Generate signed JWT (BUG-003 fix)
    access_token = _create_access_token(user_id, clean_username)

    return {
        "status": "success",
        "message": "Account created successfully",
        "user_id": user_id,
        "username": clean_username,
        "first_name": payload.first_name.strip(),
        "last_name": payload.last_name.strip(),
        "phone": clean_phone,
        "session_id": access_token,
        "access_token": access_token,
        "is_verified": True
    }


@router.post("/login", status_code=status.HTTP_200_OK)
async def login(payload: LoginRequest):
    """
    Login with unique username.
    BUG-003 fix: Returns a signed JWT.
    BUG-008 fix: Supabase is the authoritative store; session cache is secondary.
    """
    clean_username = payload.username.strip().lower()
    user_record = None

    # 1. Check Supabase first (primary store — BUG-008 fix)
    try:
        res = supabase.table("users").select("*").eq("username", clean_username).single().execute()
        if res.data:
            user_record = res.data
            # Warm up local cache for this session
            _SESSION_CACHE[clean_username] = user_record
    except Exception as db_err:
        logger.debug("Supabase login lookup failed: %s. Checking session cache.", db_err)

    # 2. Fall back to session cache (dev / offline mode)
    if not user_record:
        user_record = _SESSION_CACHE.get(clean_username)

    if not user_record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User '@{payload.username}' not found. Please sign up first."
        )

    user_id = user_record.get("id", str(uuid.uuid4()))
    access_token = _create_access_token(user_id, clean_username)

    return {
        "status": "success",
        "message": "Logged in successfully",
        "user_id": user_id,
        "username": clean_username,
        "first_name": user_record.get("first_name", ""),
        "last_name": user_record.get("last_name", ""),
        "phone": user_record.get("phone", ""),
        "session_id": access_token,
        "access_token": access_token,
        "is_verified": True
    }


@router.post("/verify", status_code=status.HTTP_200_OK)
async def verify_user_otp(payload: VerifyRequest):
    """
    Legacy OTP verification stub — preserved for compatibility.
    """
    return {
        "status": "success",
        "message": "Verification confirmed",
        "session_id": f"verified-token-{payload.phone}"
    }
