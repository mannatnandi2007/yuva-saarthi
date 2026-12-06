# Yuva Saarthi — SMSGate Cloud API Service
# Official Docs: https://docs.sms-gate.app/integration/api/
# Cloud Endpoint: https://api.sms-gate.app/3rdparty/v1/messages

import re
import time
import logging
from dataclasses import dataclass
from typing import Optional, List, Dict, Any

import httpx

from app.config import settings

logger = logging.getLogger(__name__)

SMSGATE_CLOUD_BASE_URL = "https://api.sms-gate.app/3rdparty/v1"
E164_PATTERN = re.compile(r"^\+[1-9]\d{6,14}$")


@dataclass
class SMSDeliveryResult:
    accepted: bool
    status: str  # 'queued' | 'sent' | 'delivered' | 'failed' | 'disabled' | 'dry_run'
    message_id: Optional[str] = None
    error: Optional[str] = None
    recipients_count: int = 0
    raw_state: Optional[str] = None


def normalize_e164_phone(phone: Optional[str], default_country_code: str = "+91") -> str:
    """
    Normalize a phone number into strict E.164 format (+<country><number>).
    - If it starts with '+', strip non-digits after '+'.
    - If 10 digits without country code, prepend default_country_code (+91).
    - Otherwise return '+' + digits if >= 7 digits, else ''.
    """
    if not phone or not isinstance(phone, str):
        return ""
    stripped = phone.strip()
    if not stripped:
        return ""

    if stripped.startswith("+"):
        digits = re.sub(r"\D", "", stripped[1:])
        return f"+{digits}" if digits else ""

    digits = re.sub(r"\D", "", stripped)
    if len(digits) == 10:
        cc = re.sub(r"\D", "", default_country_code) or "91"
        return f"+{cc}{digits}"
    if 7 <= len(digits) <= 15:
        return f"+{digits}"
    return ""


def is_valid_e164(phone: Optional[str]) -> bool:
    """Validate strict international E.164 phone number format."""
    if not phone or not isinstance(phone, str):
        return False
    return bool(E164_PATTERN.match(phone.strip()))


def mask_phone(phone: Optional[str]) -> str:
    """Return privacy-safe masked phone number for logs and UI."""
    if not phone:
        return "***"
    p = phone.strip()
    if len(p) <= 4:
        return "***"
    return f"{p[:3]}***{p[-4:]}"


def is_smsgate_configured() -> bool:
    """Return True when SMSGate Cloud credentials are present."""
    return bool(
        getattr(settings, "smsgate_username", None)
        and getattr(settings, "smsgate_password", None)
    )


def check_gateway_health(timeout_seconds: float = 5.0) -> Dict[str, Any]:
    """
    Check SMSGate Cloud API connectivity and configuration status.
    Never exposes credentials in the returned dict.
    """
    enabled = bool(getattr(settings, "smsgate_enabled", False))
    configured = is_smsgate_configured()
    mode = getattr(settings, "smsgate_mode", "cloud") or "cloud"
    has_device = bool(getattr(settings, "smsgate_device_id", None))

    if not enabled:
        return {
            "enabled": False,
            "configured": configured,
            "mode": mode,
            "device_configured": has_device,
            "connected": False,
            "status": "disabled",
            "message": "SMSGate is disabled (SMSGATE_ENABLED=false).",
        }

    if not configured:
        return {
            "enabled": True,
            "configured": False,
            "mode": mode,
            "device_configured": has_device,
            "connected": False,
            "status": "misconfigured",
            "message": "SMSGATE_USERNAME or SMSGATE_PASSWORD is missing.",
        }

    try:
        resp = httpx.get(
            f"{SMSGATE_CLOUD_BASE_URL}/devices",
            auth=(settings.smsgate_username, settings.smsgate_password),
            timeout=httpx.Timeout(timeout_seconds, connect=3.0),
        )
        if resp.status_code == 200:
            devices = resp.json() if resp.content else []
            return {
                "enabled": True,
                "configured": True,
                "mode": mode,
                "device_configured": has_device,
                "connected": True,
                "status": "connected",
                "devices_count": len(devices) if isinstance(devices, list) else 1,
                "message": "SMSGate Cloud API reachable.",
            }
        return {
            "enabled": True,
            "configured": True,
            "mode": mode,
            "device_configured": has_device,
            "connected": False,
            "status": "error",
            "message": f"SMSGate API returned HTTP {resp.status_code}.",
        }
    except Exception as e:
        logger.warning("[SMSGATE] Health check failed: %s", type(e).__name__)
        return {
            "enabled": True,
            "configured": True,
            "mode": mode,
            "device_configured": has_device,
            "connected": False,
            "status": "unreachable",
            "message": f"SMSGate unreachable: {type(e).__name__}",
        }


def send_sms(
    phone_numbers: List[str],
    text: str,
    timeout_seconds: float = 8.0,
    max_retries: int = 1,
) -> SMSDeliveryResult:
    """
    Send an SMS via SMSGate Cloud API (POST /3rdparty/v1/messages).
    Validates E.164 phone numbers, handles timeouts/errors safely, and retries transient failures.
    """
    valid_numbers: List[str] = []
    for raw in phone_numbers:
        norm = normalize_e164_phone(raw)
        if is_valid_e164(norm) and norm not in valid_numbers:
            valid_numbers.append(norm)

    if not valid_numbers:
        return SMSDeliveryResult(
            accepted=False,
            status="failed",
            error="No valid E.164 phone numbers provided.",
            recipients_count=0,
        )

    if not text or not text.strip():
        return SMSDeliveryResult(
            accepted=False,
            status="failed",
            error="SMS text cannot be empty.",
            recipients_count=len(valid_numbers),
        )

    if not bool(getattr(settings, "smsgate_enabled", False)):
        logger.info(
            "[SMSGATE DRY-RUN] SMSGATE_ENABLED=false; simulated send to %s",
            [mask_phone(n) for n in valid_numbers],
        )
        return SMSDeliveryResult(
            accepted=False,
            status="disabled",
            error="SMSGate is disabled (SMSGATE_ENABLED=false).",
            recipients_count=len(valid_numbers),
        )

    if not is_smsgate_configured():
        logger.warning("[SMSGATE] Missing SMSGATE_USERNAME or SMSGATE_PASSWORD.")
        return SMSDeliveryResult(
            accepted=False,
            status="failed",
            error="SMSGate credentials are not configured.",
            recipients_count=len(valid_numbers),
        )

    payload: Dict[str, Any] = {
        "phoneNumbers": valid_numbers,
        "textMessage": {"text": text.strip()},
    }
    device_id = getattr(settings, "smsgate_device_id", None)
    if device_id:
        payload["deviceId"] = device_id

    last_error = None
    attempts = max(1, max_retries + 1)

    for attempt in range(attempts):
        try:
            resp = httpx.post(
                f"{SMSGATE_CLOUD_BASE_URL}/messages",
                json=payload,
                auth=(settings.smsgate_username, settings.smsgate_password),
                timeout=httpx.Timeout(timeout_seconds, connect=3.0),
            )
            if resp.status_code in (200, 201, 202):
                data = resp.json() if resp.content else {}
                msg_id = data.get("id") or data.get("messageId")
                state = (data.get("state") or "Pending").lower()
                mapped_status = "delivered" if state == "delivered" else ("sent" if state == "sent" else "queued")
                logger.info(
                    "[SMSGATE] Accepted message_id=%s state=%s recipients=%d",
                    msg_id, state, len(valid_numbers),
                )
                return SMSDeliveryResult(
                    accepted=True,
                    status=mapped_status,
                    message_id=msg_id,
                    recipients_count=len(valid_numbers),
                    raw_state=data.get("state"),
                )

            last_error = f"HTTP {resp.status_code}"
            logger.warning("[SMSGATE] API returned HTTP %d on attempt %d", resp.status_code, attempt + 1)
            if 400 <= resp.status_code < 500:
                break
        except httpx.TimeoutException:
            last_error = "Gateway request timed out"
            logger.warning("[SMSGATE] Request timed out on attempt %d", attempt + 1)
        except Exception as e:
            last_error = f"Gateway error: {type(e).__name__}"
            logger.warning("[SMSGATE] Request error on attempt %d: %s", attempt + 1, type(e).__name__)

        if attempt < attempts - 1:
            time.sleep(0.4)

    return SMSDeliveryResult(
        accepted=False,
        status="failed",
        error=last_error or "Unknown SMSGate failure",
        recipients_count=len(valid_numbers),
    )


def get_message_status(message_id: str, timeout_seconds: float = 5.0) -> Dict[str, Any]:
    """Query SMSGate Cloud API for a previously submitted message's delivery status."""
    if not message_id or not is_smsgate_configured():
        return {"message_id": message_id, "status": "unknown"}

    try:
        resp = httpx.get(
            f"{SMSGATE_CLOUD_BASE_URL}/messages/{message_id}",
            auth=(settings.smsgate_username, settings.smsgate_password),
            timeout=httpx.Timeout(timeout_seconds, connect=3.0),
        )
        if resp.status_code == 200:
            data = resp.json() if resp.content else {}
            return {
                "message_id": message_id,
                "status": (data.get("state") or "unknown").lower(),
                "recipients": data.get("recipients", []),
            }
        return {"message_id": message_id, "status": "unknown", "http_status": resp.status_code}
    except Exception as e:
        return {"message_id": message_id, "status": "unreachable", "error": type(e).__name__}
