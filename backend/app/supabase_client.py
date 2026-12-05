import base64
import json
import os
import time
import logging
from typing import Dict, Any, List, Optional, Tuple
from urllib.parse import urlparse

import httpx
from supabase import create_client, Client
from app.config import settings

logger = logging.getLogger(__name__)

_PLACEHOLDER_PREFIXES = ("your-", "placeholder")
_CACHE_TTL_OK_SECONDS = 15.0
_CACHE_TTL_FAIL_SECONDS = 5.0

_supabase_reachable = None
_supabase_checked_at = 0.0

_REQUIRED_TABLES = (
    "users",
    "emergency_contacts",
    "sessions",
    "messages",
    "mood_logs",
    "risk_events",
    "alert_attempts",
    "rag_documents",
    "shared_summaries",
)


def _is_placeholder_or_empty(value: str) -> bool:
    cleaned = (value or "").strip()
    if not cleaned:
        return True
    lower = cleaned.lower()
    if "placeholder" in lower or "your-project" in lower:
        return True
    return any(lower.startswith(prefix) for prefix in _PLACEHOLDER_PREFIXES)


def _normalize_supabase_url(url: str) -> str:
    cleaned = (url or "").strip().rstrip("/")
    if cleaned.endswith("/rest/v1"):
        cleaned = cleaned[:-len("/rest/v1")].rstrip("/")
    return cleaned


def _resolve_credentials() -> Tuple[str, str]:
    url = _normalize_supabase_url(settings.supabase_url)
    key = (settings.supabase_key or "").strip()

    if _is_placeholder_or_empty(url):
        env_url = _normalize_supabase_url(os.environ.get("SUPABASE_URL", ""))
        if not _is_placeholder_or_empty(env_url):
            url = env_url

    if _is_placeholder_or_empty(key):
        env_key = (os.environ.get("SUPABASE_KEY", "") or "").strip()
        if not _is_placeholder_or_empty(env_key):
            key = env_key

    return url, key


def _has_valid_credentials(url: str, key: str) -> bool:
    if _is_placeholder_or_empty(url) or _is_placeholder_or_empty(key):
        return False
    parsed = urlparse(url)
    return parsed.scheme in ("http", "https") and bool(parsed.hostname)


def _is_service_role_key(key: str) -> bool:
    cleaned = (key or "").strip()
    if _is_placeholder_or_empty(cleaned):
        return False
    if cleaned.startswith("sb_secret_"):
        return True
    if cleaned.count(".") == 2:
        try:
            payload_b64 = cleaned.split(".")[1]
            payload_b64 += "=" * (-len(payload_b64) % 4)
            payload = json.loads(base64.urlsafe_b64decode(payload_b64).decode("utf-8"))
            return payload.get("role") == "service_role"
        except Exception:
            return False
    return False


def _resolve_service_key() -> str:
    cfg_service = (getattr(settings, "supabase_service_role_key", None) or "").strip()
    if not _is_placeholder_or_empty(cfg_service):
        return cfg_service

    env_service = (os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "") or "").strip()
    if not _is_placeholder_or_empty(env_service):
        return env_service

    _, key = _resolve_credentials()
    if _is_service_role_key(key):
        return key
    return ""


def is_service_role_configured() -> bool:
    url, _ = _resolve_credentials()
    service_key = _resolve_service_key()
    return _has_valid_credentials(url, service_key) and _is_service_role_key(service_key)


def _sanitize_error(err: Any, url: str = "", key: str = "", service_key: str = "") -> str:
    msg = str(err or "")
    parsed = urlparse(url) if url else None
    host = parsed.hostname if parsed else None
    if url:
        msg = msg.replace(url, "<supabase-url>")
    if host:
        msg = msg.replace(host, "<supabase-host>")
    if key and len(key) > 6:
        msg = msg.replace(key, "<supabase-key>")
    if service_key and len(service_key) > 6:
        msg = msg.replace(service_key, "<supabase-service-key>")
    return msg


def _rest_headers(key: str) -> Dict[str, str]:
    headers = {"apikey": key}
    if key.count(".") == 2:
        headers["Authorization"] = f"Bearer {key}"
    return headers


def reset_supabase_reachability_cache() -> None:
    global _supabase_reachable, _supabase_checked_at
    _supabase_reachable = None
    _supabase_checked_at = 0.0


def is_supabase_configured(force_refresh: bool = False) -> bool:
    global _supabase_reachable, _supabase_checked_at

    if os.environ.get("OFFLINE_MODE", "").lower() in ("true", "1", "yes"):
        _supabase_reachable = False
        _supabase_checked_at = time.monotonic()
        return False

    url, key = _resolve_credentials()
    if not _has_valid_credentials(url, key):
        _supabase_reachable = False
        _supabase_checked_at = time.monotonic()
        return False

    now = time.monotonic()
    if not force_refresh and _supabase_reachable is not None:
        ttl = _CACHE_TTL_OK_SECONDS if _supabase_reachable else _CACHE_TTL_FAIL_SECONDS
        if (now - _supabase_checked_at) < ttl:
            return _supabase_reachable

    try:
        resp = httpx.get(
            f"{url}/rest/v1/users?select=id&limit=0",
            headers=_rest_headers(key),
            timeout=5.0,
        )
        # 200 OK or 404/400 (table missing or PostgREST reachable) still means REST endpoint is reachable;
        # 401/403 means invalid key or forbidden.
        reachable = resp.status_code in (200, 204, 404)
        _supabase_reachable = reachable
        _supabase_checked_at = now
        return reachable
    except Exception as exc:
        logger.debug("Supabase reachability probe failed: %s", _sanitize_error(exc, url, key))
        _supabase_reachable = False
        _supabase_checked_at = now
        return False


def check_supabase_health() -> Dict[str, Any]:
    """
    Perform a live, read-only health check against Supabase without exposing any
    URLs, hostnames, API keys, or user records.
    """
    if os.environ.get("OFFLINE_MODE", "").lower() in ("true", "1", "yes"):
        return {
            "status": "unconfigured",
            "configured": False,
            "connected": False,
            "service_role_configured": False,
            "missing_tables": [],
            "missing_columns": [],
            "missing_rpcs": [],
            "restricted_objects": [],
            "tables": {},
            "message": "Cloud database checks are disabled (OFFLINE_MODE is enabled).",
        }

    url, key = _resolve_credentials()
    service_key = _resolve_service_key()
    has_service_role = _is_service_role_key(service_key)

    if not _has_valid_credentials(url, key):
        return {
            "status": "unconfigured",
            "configured": False,
            "connected": False,
            "service_role_configured": has_service_role,
            "missing_tables": [],
            "missing_columns": [],
            "missing_rpcs": [],
            "restricted_objects": [],
            "tables": {},
            "message": "Supabase URL or API key is missing or still set to a placeholder.",
        }

    probe_key = service_key if has_service_role else key
    headers = _rest_headers(probe_key)
    tables_status: Dict[str, str] = {}
    missing_tables: List[str] = []
    missing_columns: List[str] = []
    missing_rpcs: List[str] = []
    restricted_objects: List[str] = []

    try:
        with httpx.Client(timeout=6.0) as client:
            # 1. Probe Auth/GoTrue health endpoint
            auth_resp = client.get(f"{url}/auth/v1/health", headers={"apikey": key})
            if auth_resp.status_code >= 500:
                return {
                    "status": "unreachable",
                    "configured": True,
                    "connected": False,
                    "service_role_configured": has_service_role,
                    "missing_tables": [],
                    "missing_columns": [],
                    "missing_rpcs": [],
                    "restricted_objects": [],
                    "tables": {},
                    "message": f"Supabase Auth service returned HTTP {auth_resp.status_code}.",
                }

            # 2. Read-only probe of required tables (limit=0 returns zero rows)
            for table in _REQUIRED_TABLES:
                r = client.get(f"{url}/rest/v1/{table}?select=id&limit=0", headers=headers)
                if r.status_code == 200:
                    tables_status[table] = "ok"
                elif r.status_code in (401, 403):
                    if table == "shared_summaries" and not has_service_role:
                        tables_status[table] = "restricted_requires_service_key"
                        restricted_objects.append("shared_summaries (requires backend SUPABASE_SERVICE_ROLE_KEY)")
                    else:
                        return {
                            "status": "unreachable",
                            "configured": True,
                            "connected": False,
                            "service_role_configured": has_service_role,
                            "missing_tables": [],
                            "missing_columns": [],
                            "missing_rpcs": [],
                            "restricted_objects": [],
                            "tables": {},
                            "message": f"Supabase rejected the configured API key (HTTP {r.status_code}).",
                        }
                else:
                    code = None
                    try:
                        code = r.json().get("code")
                    except Exception:
                        pass
                    if code == "PGRST205" or r.status_code == 404:
                        tables_status[table] = "missing"
                        missing_tables.append(table)
                    elif code == "42501" and table == "shared_summaries" and not has_service_role:
                        tables_status[table] = "restricted_requires_service_key"
                        restricted_objects.append("shared_summaries (requires backend SUPABASE_SERVICE_ROLE_KEY)")
                    else:
                        tables_status[table] = f"error:{code or r.status_code}"

            # 3. Read-only probe for sessions.heading column
            col_resp = client.get(f"{url}/rest/v1/sessions?select=heading&limit=0", headers=headers)
            if col_resp.status_code != 200:
                missing_columns.append("sessions.heading")

            # 4. Read-only probe for match_rag_documents RPC
            rpc_resp = client.post(
                f"{url}/rest/v1/rpc/match_rag_documents",
                headers={**headers, "Content-Type": "application/json"},
                json={"query_embedding": [0.0] * 384, "match_count": 1},
            )
            if rpc_resp.status_code != 200:
                rpc_code = None
                try:
                    rpc_code = rpc_resp.json().get("code")
                except Exception:
                    pass
                if rpc_resp.status_code in (401, 403) or rpc_code == "42501":
                    if not has_service_role:
                        restricted_objects.append("match_rag_documents (requires backend SUPABASE_SERVICE_ROLE_KEY)")
                    else:
                        missing_rpcs.append("match_rag_documents")
                else:
                    missing_rpcs.append("match_rag_documents")

    except Exception as exc:
        safe_err = _sanitize_error(exc, url, key, service_key)
        return {
            "status": "unreachable",
            "configured": True,
            "connected": False,
            "service_role_configured": has_service_role,
            "missing_tables": [],
            "missing_columns": [],
            "missing_rpcs": [],
            "restricted_objects": [],
            "tables": {},
            "message": f"Could not connect to Supabase: {safe_err}",
        }

    # Update short-lived reachability cache now that live probe succeeded
    global _supabase_reachable, _supabase_checked_at
    _supabase_reachable = True
    _supabase_checked_at = time.monotonic()

    if missing_tables or missing_columns or missing_rpcs or restricted_objects:
        gaps = []
        if missing_tables:
            gaps.append(f"tables ({', '.join(missing_tables)})")
        if missing_columns:
            gaps.append(f"columns ({', '.join(missing_columns)})")
        if missing_rpcs:
            gaps.append(f"RPCs ({', '.join(missing_rpcs)})")
        if restricted_objects:
            gaps.append(f"service-role required ({', '.join(restricted_objects)})")
        return {
            "status": "degraded",
            "configured": True,
            "connected": True,
            "service_role_configured": has_service_role,
            "missing_tables": missing_tables,
            "missing_columns": missing_columns,
            "missing_rpcs": missing_rpcs,
            "restricted_objects": restricted_objects,
            "tables": tables_status,
            "message": f"Connected to Supabase, but attention needed: {'; '.join(gaps)}.",
        }

    return {
        "status": "connected",
        "configured": True,
        "connected": True,
        "service_role_configured": has_service_role,
        "missing_tables": [],
        "missing_columns": [],
        "missing_rpcs": [],
        "restricted_objects": [],
        "tables": tables_status,
        "message": "Connected to Supabase cloud database and all required tables/RPCs are available.",
    }


def get_supabase_client() -> Client:
    url, key = _resolve_credentials()
    if not _has_valid_credentials(url, key):
        url = "https://placeholder.supabase.co"
        key = "placeholder-key"
    return create_client(url, key)


def get_supabase_service_client() -> Optional[Client]:
    """
    Return a backend-only Supabase client authenticated with the service-role /
    secret key when configured; returns None if only an anon/publishable key exists.
    """
    url, _ = _resolve_credentials()
    service_key = _resolve_service_key()
    if not _has_valid_credentials(url, service_key) or not _is_service_role_key(service_key):
        return None
    return create_client(url, service_key)


supabase = get_supabase_client()
