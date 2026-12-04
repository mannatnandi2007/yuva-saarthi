# Yuva Saarthi — Share Summary White-Box & Black-Box Boundary Tests
# Covers:
# 1. White-Box: Every if/else branch in token validation and expiration logic.
# 2. Black-Box Boundaries: Empty strings, 1-char min, 10,000-char max, 10,001-char overflow,
#    and invalid UUID formats across generate/create/revoke endpoints.

import os
import uuid
from datetime import datetime, timezone, timedelta

from unittest.mock import patch
import jwt
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

os.environ["DEV_BYPASS_AUTH"] = "true"

from app.main import app
from app.config import settings
from app.dependencies import create_jwt_token
from app.services.chat_service import _IN_MEMORY_SESSIONS
from app.services.share_service import (
    _IN_MEMORY_SHARES,
    is_valid_uuid,
    is_share_link_expired,
    create_share_token,
    validate_share_token,
    create_share_link,
    revoke_share_link,
)

client = TestClient(app)


@pytest.fixture(autouse=True)
def clean_in_memory_stores():
    _IN_MEMORY_SHARES.clear()
    with patch("app.services.share_service.is_supabase_configured", return_value=False), \
         patch("app.services.mood_service.is_supabase_configured", return_value=False), \
         patch("app.services.chat_service.is_supabase_configured", return_value=False):
        yield
    _IN_MEMORY_SHARES.clear()


def _auth_headers(user_id: str) -> dict:
    token = create_jwt_token(user_id=user_id, username=f"user_{user_id[:6]}")
    return {"Authorization": f"Bearer {token}"}


# ===========================================================================
# 1. WHITE-BOX TESTS — Expiration & Token Validation Branch Coverage
# ===========================================================================


class TestShareExpirationWhiteBox:
    def test_none_expires_at_never_expires(self):
        assert is_share_link_expired(None) is False

    def test_future_aware_datetime_not_expired(self):
        now = datetime(2026, 12, 5, 12, 0, 0, tzinfo=timezone.utc)
        future = now + timedelta(seconds=1)
        assert is_share_link_expired(future, now=now) is False

    def test_past_aware_datetime_is_expired(self):
        now = datetime(2026, 12, 5, 12, 0, 0, tzinfo=timezone.utc)
        past = now - timedelta(seconds=1)
        assert is_share_link_expired(past, now=now) is True

    def test_exact_boundary_datetime_is_expired(self):
        now = datetime(2026, 12, 5, 12, 0, 0, tzinfo=timezone.utc)
        assert is_share_link_expired(now, now=now) is True

    def test_naive_datetimes_normalized_to_utc(self):
        now_naive = datetime(2026, 12, 5, 12, 0, 0)
        future_naive = datetime(2026, 12, 5, 13, 0, 0)
        past_naive = datetime(2026, 12, 5, 11, 0, 0)
        assert is_share_link_expired(future_naive, now=now_naive) is False
        assert is_share_link_expired(past_naive, now=now_naive) is True

    def test_iso_string_with_z_suffix_branches(self):
        now = datetime(2026, 12, 5, 12, 0, 0, tzinfo=timezone.utc)
        assert is_share_link_expired("2026-12-05T13:00:00Z", now=now) is False
        assert is_share_link_expired("2026-12-05T11:00:00Z", now=now) is True

    def test_iso_string_naive_branch(self):
        now = datetime(2026, 12, 5, 12, 0, 0, tzinfo=timezone.utc)
        assert is_share_link_expired("2026-12-05T13:00:00", now=now) is False
        assert is_share_link_expired("2026-12-05T11:00:00", now=now) is True

    def test_empty_or_whitespace_string_fails_closed(self):
        assert is_share_link_expired("") is True
        assert is_share_link_expired("   ") is True

    def test_malformed_iso_string_fails_closed(self):
        assert is_share_link_expired("not-a-timestamp") is True

    def test_unexpected_type_fails_closed(self):
        assert is_share_link_expired(1234567890) is True  # type: ignore[arg-type]


class TestShareTokenValidationWhiteBox:
    def test_empty_none_or_whitespace_token_raises_400(self):
        for bad in ("", "   ", None):
            with pytest.raises(HTTPException) as exc:
                validate_share_token(bad)  # type: ignore[arg-type]
            assert exc.value.status_code == 400

    def test_malformed_or_wrong_secret_jwt_raises_401(self):
        with pytest.raises(HTTPException) as exc1:
            validate_share_token("not.a.jwt")
        assert exc1.value.status_code == 401

        wrong_sig = jwt.encode(
            {"sub": str(uuid.uuid4()), "purpose": "share_summary"},
            "wrong-secret-key-at-least-32-chars",
            algorithm="HS256",
        )
        with pytest.raises(HTTPException) as exc2:
            validate_share_token(wrong_sig)
        assert exc2.value.status_code == 401

    def test_wrong_purpose_token_raises_403(self):
        auth_jwt = create_jwt_token(user_id=str(uuid.uuid4()), username="tester")
        with pytest.raises(HTTPException) as exc:
            validate_share_token(auth_jwt)
        assert exc.value.status_code == 403

    def test_invalid_uuid_in_sub_raises_400(self):
        bad_sub_token = jwt.encode(
            {"sub": "not-a-valid-uuid", "purpose": "share_summary"},
            settings.jwt_secret,
            algorithm=settings.jwt_algorithm,
        )
        with pytest.raises(HTTPException) as exc:
            validate_share_token(bad_sub_token)
        assert exc.value.status_code == 400

    def test_missing_record_raises_404(self):
        token = create_share_token(share_id=str(uuid.uuid4()))
        with pytest.raises(HTTPException) as exc:
            validate_share_token(token)
        assert exc.value.status_code == 404

    def test_revoked_record_raises_410(self):
        uid = str(uuid.uuid4())
        created = create_share_link(user_id=uid, summary_text="Valid text", expires_in_hours=24)
        revoke_share_link(share_id=created["id"], user_id=uid)

        with pytest.raises(HTTPException) as exc:
            validate_share_token(created["token"])
        assert exc.value.status_code == 410
        assert "revoked" in exc.value.detail.lower()

    def test_expired_record_timestamp_raises_410(self):
        uid = str(uuid.uuid4())
        created = create_share_link(user_id=uid, summary_text="Expiring text", expires_in_hours=1)
        future_now = datetime.now(timezone.utc) + timedelta(hours=2)

        with pytest.raises(HTTPException) as exc:
            validate_share_token(created["token"], now=future_now)
        assert exc.value.status_code == 410
        assert "expired" in exc.value.detail.lower()

    def test_record_without_expires_at_falls_back_to_jwt_exp_expired(self):
        share_id = str(uuid.uuid4())
        past_exp = datetime.now(timezone.utc) - timedelta(minutes=5)
        _IN_MEMORY_SHARES[share_id] = {
            "id": share_id,
            "user_id": str(uuid.uuid4()),
            "title": "Fallback Exp",
            "summary_text": "Summary body",
            "expires_at": None,
            "revoked": False,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        token = create_share_token(share_id=share_id, expires_at=past_exp)

        with pytest.raises(HTTPException) as exc:
            validate_share_token(token)
        assert exc.value.status_code == 410

    def test_record_without_expires_at_with_corrupt_jwt_exp_raises_410(self):
        share_id = str(uuid.uuid4())
        _IN_MEMORY_SHARES[share_id] = {
            "id": share_id,
            "user_id": str(uuid.uuid4()),
            "title": "Corrupt JWT Exp",
            "summary_text": "Summary body",
            "expires_at": None,
            "revoked": False,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        token = jwt.encode(
            {"sub": share_id, "purpose": "share_summary", "exp": "bad-exp-value"},
            settings.jwt_secret,
            algorithm=settings.jwt_algorithm,
        )
        with pytest.raises(HTTPException) as exc:
            validate_share_token(token)
        assert exc.value.status_code == 410

    def test_non_expiring_record_and_token_succeeds(self):
        uid = str(uuid.uuid4())
        created = create_share_link(user_id=uid, summary_text="Always valid", expires_in_hours=None)
        record = validate_share_token(created["token"])
        assert record["id"] == created["id"]
        assert record["summary_text"] == "Always valid"

    def test_valid_future_record_succeeds(self):
        uid = str(uuid.uuid4())
        created = create_share_link(user_id=uid, summary_text="Active summary", expires_in_hours=24)
        record = validate_share_token(created["token"])
        assert record["id"] == created["id"]


# ===========================================================================
# 2. BLACK-BOX BOUNDARY TESTS — Strings, Length Limits, & UUID Formats
# ===========================================================================


class TestShareSummaryBlackBoxBoundaries:
    def test_empty_and_whitespace_summary_rejected(self):
        headers = _auth_headers(str(uuid.uuid4()))

        res_empty = client.post("/share/summary", json={"summary_text": ""}, headers=headers)
        assert res_empty.status_code == 422

        res_ws = client.post("/share/summary", json={"summary_text": "   \n\t  "}, headers=headers)
        assert res_ws.status_code == 422

    def test_one_char_minimum_accepted_and_rendered_publicly(self):
        headers = _auth_headers(str(uuid.uuid4()))

        res = client.post(
            "/share/summary",
            json={"summary_text": "a", "title": "Min", "expires_in_hours": 1},
            headers=headers,
        )
        assert res.status_code == 201
        data = res.json()
        assert data["summary_text"] == "a"

        # Public retrieval requires no Authorization header and exposes no user_id
        pub = client.get(f"/share/{data['token']}")
        assert pub.status_code == 200
        pub_json = pub.json()
        assert pub_json["summary_text"] == "a"
        assert "user_id" not in pub_json

    def test_ten_thousand_char_maximum_accepted(self):
        headers = _auth_headers(str(uuid.uuid4()))
        max_text = "x" * 10000

        res = client.post(
            "/share/summary",
            json={"summary_text": max_text, "expires_in_hours": 720},
            headers=headers,
        )
        assert res.status_code == 201
        token = res.json()["token"]

        pub = client.get(f"/share/{token}")
        assert pub.status_code == 200
        assert len(pub.json()["summary_text"]) == 10000

    def test_ten_thousand_one_char_overflow_rejected(self):
        headers = _auth_headers(str(uuid.uuid4()))
        overflow_text = "x" * 10001

        res = client.post(
            "/share/summary",
            json={"summary_text": overflow_text},
            headers=headers,
        )
        assert res.status_code == 422

    @pytest.mark.parametrize(
        "bad_uuid",
        [
            "",
            "   ",
            "not-a-uuid",
            "12345",
            "00000000-0000-0000-0000-00000000000g",
            "00000000000000000000000000000001",  # missing hyphens
        ],
    )
    def test_invalid_uuid_formats_rejected(self, bad_uuid: str):
        headers = _auth_headers(str(uuid.uuid4()))

        res_create = client.post(
            "/share/summary",
            json={"summary_text": "Valid summary", "session_id": bad_uuid},
            headers=headers,
        )
        assert res_create.status_code == 422

        res_gen = client.post(
            "/share/summary/generate",
            json={"session_id": bad_uuid},
            headers=headers,
        )
        assert res_gen.status_code == 422

        if bad_uuid.strip():
            res_del = client.delete(f"/share/{bad_uuid}", headers=headers)
            assert res_del.status_code == 422

        assert is_valid_uuid(bad_uuid) is False

    def test_expiry_hours_boundaries(self):
        headers = _auth_headers(str(uuid.uuid4()))

        assert client.post(
            "/share/summary",
            json={"summary_text": "ok", "expires_in_hours": 0},
            headers=headers,
        ).status_code == 422

        assert client.post(
            "/share/summary",
            json={"summary_text": "ok", "expires_in_hours": 721},
            headers=headers,
        ).status_code == 422

    def test_cross_user_isolation_on_session_and_revoke(self):
        owner_id = str(uuid.uuid4())
        other_id = str(uuid.uuid4())
        sid = str(uuid.uuid4())
        _IN_MEMORY_SESSIONS[sid] = {
            "id": sid,
            "user_id": owner_id,
            "started_at": datetime.now(timezone.utc).isoformat(),
        }
        try:
            # Other user cannot attach owner's session_id
            res = client.post(
                "/share/summary",
                json={"summary_text": "Attempt", "session_id": sid},
                headers=_auth_headers(other_id),
            )
            assert res.status_code == 403

            # Owner creates share link, other user cannot revoke it
            created = client.post(
                "/share/summary",
                json={"summary_text": "Owner summary", "session_id": sid},
                headers=_auth_headers(owner_id),
            )
            assert created.status_code == 201
            share_id = created.json()["id"]

            revoke_other = client.delete(f"/share/{share_id}", headers=_auth_headers(other_id))
            assert revoke_other.status_code == 403

            revoke_owner = client.delete(f"/share/{share_id}", headers=_auth_headers(owner_id))
            assert revoke_owner.status_code == 200
        finally:
            _IN_MEMORY_SESSIONS.pop(sid, None)
