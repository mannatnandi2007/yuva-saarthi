import os
from supabase import create_client, Client
from app.config import settings

_supabase_reachable = None

def is_supabase_configured() -> bool:
    global _supabase_reachable
    if _supabase_reachable is not None:
        return _supabase_reachable

    if os.environ.get("OFFLINE_MODE", "").lower() in ("true", "1", "yes"):
        _supabase_reachable = False
        return False

    url = settings.supabase_url
    key = settings.supabase_key
    if not url or "placeholder" in url or not key or "placeholder" in key:
        _supabase_reachable = False
        return False

    try:
        import socket
        from urllib.parse import urlparse
        host = urlparse(url).hostname
        if host:
            socket.gethostbyname(host)
            _supabase_reachable = True
            return True
    except Exception:
        _supabase_reachable = False
        return False

    _supabase_reachable = False
    return False

def get_supabase_client() -> Client:
    url: str = settings.supabase_url
    key: str = settings.supabase_key
    
    if url == "https://placeholder.supabase.co" or key == "placeholder-key":
        url = os.environ.get("SUPABASE_URL", url)
        key = os.environ.get("SUPABASE_KEY", key)

    url = (url or "").strip().rstrip("/")
    if url.endswith("/rest/v1"):
        url = url[:-len("/rest/v1")].rstrip("/")

    return create_client(url, (key or "").strip())

supabase = get_supabase_client()
