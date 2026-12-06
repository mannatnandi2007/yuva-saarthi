# Yuva Saarthi — Alert Manager & Trusted Contact SMS Routing
# Enforces explicit consent, abuse safeguards, cooldowns, idempotency,
# critical escalation overrides, and privacy-preserving SMS templates.

import time
import uuid
import logging
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional, Tuple

from app.supabase_client import supabase, is_supabase_configured
from app.services.sms_service import (
    send_sms,
    normalize_e164_phone,
    is_valid_e164,
    mask_phone,
)

logger = logging.getLogger(__name__)

# Risk severity rank for escalation override checks
RISK_RANK = {
    "normal": 0,
    "support_required": 1,
    "elevated": 2,
    "high": 3,
    "critical": 4,
}

# Cooldowns per risk level (seconds)
COOLDOWN_SECONDS = {
    "elevated": 30 * 60,
    "high": 20 * 60,
    "critical": 5 * 60,
}

# Household relationships excluded on abuse disclosures (§3.4a)
HOUSEHOLD_RELATIONSHIPS = {"parent", "guardian"}

# In-memory state for cooldowns, idempotency, and offline audit logs
_LAST_ALERT_STATE: Dict[str, Tuple[str, float]] = {}  # user_id -> (risk_level, timestamp)
_PROCESSED_EVENTS: set = set()
_IN_MEMORY_ALERT_LOGS: List[Dict[str, Any]] = []


def reset_alert_state() -> None:
    """Reset in-memory cooldowns and logs (for unit tests)."""
    _LAST_ALERT_STATE.clear()
    _PROCESSED_EVENTS.clear()
    _IN_MEMORY_ALERT_LOGS.clear()


def build_context_rich_sms(
    risk_level: str,
    user_first_name: Optional[str] = None,
    recipient_name: Optional[str] = None,
    share_first_name: bool = False,
) -> str:
    """
    Build a neutral, bilingual (English + Hindi), privacy-preserving SMS alert.
    Includes the user's name when consented; never includes chat transcripts or AI diagnoses.
    """
    level = (risk_level or "high").lower()
    greeting = f"Hi {recipient_name.strip()}, " if recipient_name and recipient_name.strip() else ""
    clean_name = user_first_name.strip() if user_first_name and user_first_name.strip() else ""
    use_name = bool(share_first_name and clean_name)

    en_subject = (
        f"{clean_name} (who listed you as a trusted contact)"
        if use_name
        else "The person who selected you as a trusted contact"
    )
    hi_subject = (
        f"{clean_name} (जिन्होंने आपको भरोसेमंद संपर्क चुना है)"
        if use_name
        else "जिस व्यक्ति ने आपको अपना भरोसेमंद संपर्क चुना है, उन्हें"
    )

    if level == "critical":
        en_text = (
            f"{greeting}YUVA SAARTHI SAFETY ALERT: Yuva Saarthi is an AI-powered mental well-being support platform for students. "
            f"{en_subject} may be at immediate risk of self-harm. "
            f"Please contact them now, stay with them or arrange for someone trusted to be physically present, "
            f"and seek immediate emergency support if they may be in danger."
        )
        hi_text = (
            f"युवा सारथी सुरक्षा सूचना: युवा सारथी छात्रों के मानसिक स्वास्थ्य सहायता का प्लेटफॉर्म है। "
            f"{hi_subject} को अभी तुरंत सहायता की आवश्यकता हो सकती है। "
            f"कृपया तुरंत उनसे संपर्क करें, उनके पास रहें या किसी भरोसेमंद व्यक्ति को उनके साथ रहने के लिए कहें, और खतरे की स्थिति में तुरंत आपातकालीन मदद लें।"
        )
        return f"{en_text}\n\n{hi_text}"

    if level == "high":
        en_text = (
            f"{greeting}YUVA SAARTHI SUPPORT ALERT: Yuva Saarthi is an AI-powered mental well-being support platform for students. "
            f"{en_subject} may be experiencing thoughts of self-harm. "
            f"Please reach out calmly, listen without judgment, check whether they are safe, "
            f"and help them connect with professional or emergency support if needed."
        )
        hi_text = (
            f"युवा सारथी सहायता सूचना: युवा सारथी छात्रों के मानसिक स्वास्थ्य सहायता का प्लेटफॉर्म है। "
            f"{hi_subject} इस समय गहरे तनाव या खुद को नुकसान पहुंचाने के विचारों से गुजर रहे हो सकते हैं। "
            f"कृपया शांति से उनसे बात करें, उनकी सुरक्षा जांचें और जरूरत होने पर विशेषज्ञ या आपातकालीन सहायता से जोड़ें।"
        )
        return f"{en_text}\n\n{hi_text}"

    en_text = (
        f"{greeting}YUVA SAARTHI SUPPORT ALERT: Yuva Saarthi is an AI-powered mental well-being support platform for students. "
        f"Recent interactions suggest {en_subject} may be experiencing significant emotional difficulty. "
        f"Please check in with them, listen patiently, and offer practical support."
    )
    hi_text = (
        f"युवा सारथी सहायता सूचना: युवा सारथी छात्रों के मानसिक स्वास्थ्य सहायता का प्लेटफॉर्म है। "
        f"{hi_subject} इस समय काफी भावनात्मक परेशानी में हो सकते हैं। "
        f"कृपया उनसे बात करें, धैर्य से सुनें और उन्हें सहयोग दें।"
    )
    return f"{en_text}\n\n{hi_text}"


def _should_suppress_alert(user_id: str, risk_level: str, event_key: Optional[str]) -> Optional[str]:
    """
    Enforce idempotency and cooldowns.
    Critical escalations are NEVER suppressed merely because a lower-level alert was sent earlier.
    """
    if event_key and event_key in _PROCESSED_EVENTS:
        return "Duplicate event suppressed (idempotency)"

    prev = _LAST_ALERT_STATE.get(user_id)
    if not prev:
        return None

    prev_level, prev_ts = prev
    elapsed = time.time() - prev_ts
    cooldown = COOLDOWN_SECONDS.get(risk_level, 20 * 60)

    # Critical escalation overrides any prior non-critical cooldown
    if risk_level == "critical" and RISK_RANK.get(prev_level, 0) < RISK_RANK["critical"]:
        return None

    if elapsed < cooldown and RISK_RANK.get(risk_level, 0) <= RISK_RANK.get(prev_level, 0):
        return f"Cooldown active for {risk_level} alert ({int(cooldown - elapsed)}s remaining)"

    return None


def _record_alert_log(entry: Dict[str, Any]) -> None:
    _IN_MEMORY_ALERT_LOGS.append(entry)
    if is_supabase_configured():
        try:
            supabase.table("safety_alert_logs").insert(entry).execute()
        except Exception as e:
            logger.debug("[ALERT MANAGER] Could not persist safety_alert_logs to DB: %s", e)


def get_alert_history(user_id: str, limit: int = 25) -> List[Dict[str, Any]]:
    """Fetch user-scoped alert history (privacy-safe; no chat transcripts)."""
    if is_supabase_configured():
        try:
            res = (
                supabase.table("safety_alert_logs")
                .select("id, risk_level, risk_category, contact_relationship, masked_phone, alert_reason, gateway_message_id, delivery_status, error_detail, created_at")
                .eq("user_id", user_id)
                .order("created_at", desc=True)
                .limit(limit)
                .execute()
            )
            if res.data is not None:
                return res.data
        except Exception as e:
            logger.debug("[ALERT MANAGER] DB alert history fetch failed: %s", e)

    logs = [l for l in _IN_MEMORY_ALERT_LOGS if str(l.get("user_id")) == str(user_id)]
    return list(reversed(logs))[:limit]


def process_safety_alert(
    user_id: str,
    safety_result: Dict[str, Any],
    contacts: List[Dict[str, Any]],
    user_phone: Optional[str] = None,
    user_first_name: Optional[str] = None,
    share_first_name: bool = False,
    sms_alerts_enabled: bool = True,
    session_id: Optional[str] = None,
    event_key: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Evaluate consent, abuse safeguards, cooldowns, and route context-rich SMS alerts
    to authorized trusted contacts via SMSGate Cloud.
    """
    risk_level = (safety_result.get("risk_level") or "normal").lower()
    risk_category = safety_result.get("risk_category") or "none"
    is_abuse = bool(safety_result.get("is_abuse", False))
    should_alert = bool(safety_result.get("trusted_contact_alert", False))

    if risk_level not in ("critical", "high", "elevated") or not should_alert:
        return {
            "alert_triggered": False,
            "reason": "Risk level does not require automatic trusted-contact SMS.",
            "deliveries": [],
        }

    if not sms_alerts_enabled:
        return {
            "alert_triggered": False,
            "reason": "User has not enabled automatic SMS alerts.",
            "deliveries": [],
        }

    suppress_reason = _should_suppress_alert(user_id, risk_level, event_key)
    if suppress_reason:
        return {
            "alert_triggered": False,
            "reason": suppress_reason,
            "deliveries": [],
        }

    norm_user_phone = normalize_e164_phone(user_phone) if user_phone else ""
    eligible_contacts: List[Dict[str, Any]] = []
    seen_phones = set()

    for c in contacts or []:
        if not c.get("is_authorized", False):
            continue

        levels = [str(l).lower() for l in (c.get("authorized_alert_levels") or [])]
        if risk_level not in levels:
            continue

        rel = (c.get("relationship") or "").strip().lower()
        if is_abuse and rel in HOUSEHOLD_RELATIONSHIPS:
            continue

        norm_c_phone = normalize_e164_phone(c.get("phone"))
        if not is_valid_e164(norm_c_phone):
            continue
        if norm_user_phone and norm_c_phone == norm_user_phone:
            continue
        if norm_c_phone in seen_phones:
            continue

        seen_phones.add(norm_c_phone)
        eligible_contacts.append({**c, "_normalized_phone": norm_c_phone})

    if not eligible_contacts:
        return {
            "alert_triggered": False,
            "reason": "No authorized trusted contacts eligible for this alert level.",
            "deliveries": [],
        }

    deliveries: List[Dict[str, Any]] = []
    any_accepted = False

    for contact in eligible_contacts:
        recipient_name = contact.get("full_name") or contact.get("first_name") or None
        sms_text = build_context_rich_sms(
            risk_level=risk_level,
            user_first_name=user_first_name,
            recipient_name=recipient_name,
            share_first_name=share_first_name,
        )
        res = send_sms([contact["_normalized_phone"]], sms_text)
        if res.accepted:
            any_accepted = True

        log_entry = {
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "session_id": session_id,
            "risk_level": risk_level,
            "risk_category": risk_category,
            "contact_id": contact.get("id"),
            "contact_relationship": contact.get("relationship"),
            "masked_phone": mask_phone(contact["_normalized_phone"]),
            "alert_reason": safety_result.get("reason", ""),
            "gateway_message_id": res.message_id,
            "delivery_status": res.status,
            "error_detail": res.error,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        _record_alert_log(log_entry)
        deliveries.append({
            "contact_id": contact.get("id"),
            "relationship": contact.get("relationship"),
            "masked_phone": mask_phone(contact["_normalized_phone"]),
            "accepted": res.accepted,
            "status": res.status,
            "message_id": res.message_id,
            "error": res.error,
        })

    if event_key:
        _PROCESSED_EVENTS.add(event_key)
    _LAST_ALERT_STATE[user_id] = (risk_level, time.time())

    return {
        "alert_triggered": any_accepted or len(deliveries) > 0,
        "any_accepted": any_accepted,
        "risk_level": risk_level,
        "deliveries": deliveries,
    }
