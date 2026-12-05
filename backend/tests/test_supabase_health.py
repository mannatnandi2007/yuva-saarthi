# Yuva Saarthi — Cloud Database (Supabase) Integration & Health Tests
# Compatible with both pytest and Python's built-in unittest runner.

import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch, MagicMock

os.environ.setdefault("DEV_BYPASS_AUTH", "true")

from fastapi.testclient import TestClient
from app.main import app
from app import supabase_client

client = TestClient(app)


class _FakeHttpResponse:
    def __init__(self, status_code: int, json_body=None):
        self.status_code = status_code
        self._json = json_body if json_body is not None else []

    def json(self):
        return self._json


class TestSupabaseClientAndHealth(unittest.TestCase):
    def setUp(self):
        supabase_client.reset_supabase_reachability_cache()

    def tearDown(self):
        supabase_client.reset_supabase_reachability_cache()

    def test_health_db_unconfigured_with_placeholder(self):
        fake_settings = SimpleNamespace(
            supabase_url="https://your-project-id.supabase.co",
            supabase_key="your-supabase-anon-or-service-role-key",
        )
        with patch.object(supabase_client, "settings", fake_settings), \
             patch.dict(os.environ, {"SUPABASE_URL": "", "SUPABASE_KEY": "", "OFFLINE_MODE": ""}, clear=False):
            resp = client.get("/health/db")

        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body["status"], "unconfigured")
        self.assertFalse(body["configured"])
        self.assertFalse(body["connected"])

    def test_health_db_unreachable_sanitizes_url_and_key(self):
        secret_url = "https://secretproj123.supabase.co"
        secret_key = "sb_publishable_SECRET_KEY_VALUE_123456"
        fake_settings = SimpleNamespace(
            supabase_url=secret_url,
            supabase_key=secret_key,
        )

        mock_client = MagicMock()
        mock_client.__enter__.return_value = mock_client
        mock_client.__exit__.return_value = False
        mock_client.get.side_effect = RuntimeError(
            f"Connection failed to {secret_url} with key {secret_key}"
        )

        with patch.object(supabase_client, "settings", fake_settings), \
             patch("app.supabase_client.httpx.Client", return_value=mock_client), \
             patch.dict(os.environ, {"OFFLINE_MODE": ""}, clear=False):
            resp = client.get("/health/db")

        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body["status"], "unreachable")
        self.assertTrue(body["configured"])
        self.assertFalse(body["connected"])
        self.assertNotIn("secretproj123", resp.text)
        self.assertNotIn(secret_key, resp.text)

    def test_health_db_degraded_reports_missing_schema_items(self):
        fake_settings = SimpleNamespace(
            supabase_url="https://exampleproj.supabase.co",
            supabase_key="sb_publishable_TEST_KEY_1234567890",
        )

        def fake_get(url, headers=None):
            if "/auth/v1/health" in url:
                return _FakeHttpResponse(200, {"name": "GoTrue"})
            if "/rest/v1/shared_summaries" in url:
                return _FakeHttpResponse(404, {"code": "PGRST205"})
            if "/rest/v1/sessions?select=heading" in url:
                return _FakeHttpResponse(400, {"code": "42703"})
            return _FakeHttpResponse(200, [])

        mock_client = MagicMock()
        mock_client.__enter__.return_value = mock_client
        mock_client.__exit__.return_value = False
        mock_client.get.side_effect = fake_get
        mock_client.post.return_value = _FakeHttpResponse(404, {"code": "PGRST202"})

        with patch.object(supabase_client, "settings", fake_settings), \
             patch("app.supabase_client.httpx.Client", return_value=mock_client), \
             patch.dict(os.environ, {"OFFLINE_MODE": ""}, clear=False):
            resp = client.get("/health/db")

        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body["status"], "degraded")
        self.assertTrue(body["configured"])
        self.assertTrue(body["connected"])
        self.assertIn("shared_summaries", body["missing_tables"])
        self.assertIn("sessions.heading", body["missing_columns"])
        self.assertIn("match_rag_documents", body["missing_rpcs"])
        self.assertNotIn("exampleproj", resp.text)
        self.assertNotIn("sb_publishable_TEST_KEY", resp.text)

    def test_health_db_connected_when_all_probes_pass(self):
        fake_settings = SimpleNamespace(
            supabase_url="https://exampleproj.supabase.co",
            supabase_key="sb_publishable_TEST_KEY_1234567890",
        )

        mock_client = MagicMock()
        mock_client.__enter__.return_value = mock_client
        mock_client.__exit__.return_value = False
        mock_client.get.return_value = _FakeHttpResponse(200, [])
        mock_client.post.return_value = _FakeHttpResponse(200, [])

        with patch.object(supabase_client, "settings", fake_settings), \
             patch("app.supabase_client.httpx.Client", return_value=mock_client), \
             patch.dict(os.environ, {"OFFLINE_MODE": ""}, clear=False):
            resp = client.get("/health/db")

        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body["status"], "connected")
        self.assertTrue(body["configured"])
        self.assertTrue(body["connected"])
        self.assertEqual(body["missing_tables"], [])
        self.assertEqual(body["missing_columns"], [])
        self.assertEqual(body["missing_rpcs"], [])

    def test_share_create_surfaces_503_when_shared_summaries_table_missing(self):
        from fastapi import HTTPException
        from app.services.share_service import create_share_link

        broken_sb = MagicMock()
        broken_sb.table.return_value.insert.return_value.execute.side_effect = RuntimeError(
            "PGRST205: Could not find the table 'public.shared_summaries' in the schema cache"
        )

        with patch("app.services.share_service.is_supabase_configured", return_value=True), \
             patch("app.services.share_service.get_supabase_service_client", return_value=None), \
             patch("app.services.share_service.supabase", broken_sb):
            with self.assertRaises(HTTPException) as ctx:
                create_share_link(
                    user_id="00000000-0000-0000-0000-000000000001",
                    summary_text="Test summary",
                )

        self.assertEqual(ctx.exception.status_code, 503)
        self.assertIn("shared_summaries", ctx.exception.detail)

    def test_health_db_restricted_without_service_role_key(self):
        fake_settings = SimpleNamespace(
            supabase_url="https://exampleproj.supabase.co",
            supabase_key="sb_publishable_TEST_KEY_1234567890",
            supabase_service_role_key=None,
        )

        def fake_get(url, headers=None):
            if "/auth/v1/health" in url:
                return _FakeHttpResponse(200, {"name": "GoTrue"})
            if "/rest/v1/shared_summaries" in url:
                return _FakeHttpResponse(403, {"code": "42501"})
            return _FakeHttpResponse(200, [])

        mock_client = MagicMock()
        mock_client.__enter__.return_value = mock_client
        mock_client.__exit__.return_value = False
        mock_client.get.side_effect = fake_get
        mock_client.post.return_value = _FakeHttpResponse(403, {"code": "42501"})

        with patch.object(supabase_client, "settings", fake_settings), \
             patch("app.supabase_client.httpx.Client", return_value=mock_client), \
             patch.dict(os.environ, {"SUPABASE_SERVICE_ROLE_KEY": "", "OFFLINE_MODE": ""}, clear=False):
            resp = client.get("/health/db")

        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertEqual(body["status"], "degraded")
        self.assertTrue(body["connected"])
        self.assertFalse(body["service_role_configured"])
        self.assertEqual(body["tables"]["shared_summaries"], "restricted_requires_service_key")
        self.assertTrue(any("shared_summaries" in x for x in body["restricted_objects"]))
        self.assertTrue(any("match_rag_documents" in x for x in body["restricted_objects"]))

    def test_share_rls_permission_denied_surfaces_503_requiring_service_key(self):
        from fastapi import HTTPException
        from app.services.share_service import create_share_link

        broken_sb = MagicMock()
        broken_sb.table.return_value.insert.return_value.execute.side_effect = RuntimeError(
            "42501: permission denied for table shared_summaries"
        )

        with patch("app.services.share_service.is_supabase_configured", return_value=True), \
             patch("app.services.share_service.get_supabase_service_client", return_value=None), \
             patch("app.services.share_service.supabase", broken_sb):
            with self.assertRaises(HTTPException) as ctx:
                create_share_link(
                    user_id="00000000-0000-0000-0000-000000000001",
                    summary_text="Test summary",
                )

        self.assertEqual(ctx.exception.status_code, 503)
        self.assertIn("SUPABASE_SERVICE_ROLE_KEY", ctx.exception.detail)

    def test_share_ownership_isolation_via_supabase_sessions(self):
        import uuid
        from app.dependencies import create_jwt_token

        owner_id = str(uuid.uuid4())
        other_id = str(uuid.uuid4())
        sid = str(uuid.uuid4())
        token = create_jwt_token(user_id=other_id, username="other_user")
        headers = {"Authorization": f"Bearer {token}"}

        mock_chat_sb = MagicMock()
        mock_chat_sb.table.return_value.select.return_value.eq.return_value.single.return_value.execute.return_value = MagicMock(
            data={"id": sid, "user_id": owner_id, "summary_snapshot": None}
        )

        with patch("app.services.share_service.is_supabase_configured", return_value=True), \
             patch("app.services.chat_service.supabase", mock_chat_sb):
            resp = client.post(
                "/share/summary",
                json={"summary_text": "Attempt", "session_id": sid},
                headers=headers,
            )

        self.assertEqual(resp.status_code, 403)

    def test_share_public_access_expiry_and_revocation_queries_supabase_fresh(self):
        import uuid
        from datetime import datetime, timezone, timedelta
        from app.services.share_service import create_share_token, _IN_MEMORY_SHARES

        share_id = str(uuid.uuid4())
        user_id = str(uuid.uuid4())
        future_exp = (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat()
        past_exp = (datetime.now(timezone.utc) - timedelta(minutes=5)).isoformat()
        token = create_share_token(share_id=share_id)

        # Put stale unrevoked record in memory to prove DB state wins when Supabase is configured
        _IN_MEMORY_SHARES[share_id] = {
            "id": share_id,
            "user_id": user_id,
            "title": "Stale",
            "summary_text": "Should not use stale",
            "expires_at": future_exp,
            "revoked": False,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }

        try:
            # 1. Valid active DB record -> 200 public response with no user_id
            svc_sb = MagicMock()
            svc_sb.table.return_value.select.return_value.eq.return_value.single.return_value.execute.return_value = MagicMock(
                data={
                    "id": share_id,
                    "user_id": user_id,
                    "title": "Fresh DB Title",
                    "summary_text": "Fresh DB Summary",
                    "expires_at": future_exp,
                    "revoked": False,
                    "created_at": datetime.now(timezone.utc).isoformat(),
                }
            )
            with patch("app.services.share_service.is_supabase_configured", return_value=True), \
                 patch("app.services.share_service.get_supabase_service_client", return_value=svc_sb):
                r_ok = client.get(f"/share/{token}")
            self.assertEqual(r_ok.status_code, 200)
            self.assertEqual(r_ok.json()["summary_text"], "Fresh DB Summary")
            self.assertNotIn("user_id", r_ok.json())

            # 2. Revoked in DB -> 410 Gone
            svc_sb.table.return_value.select.return_value.eq.return_value.single.return_value.execute.return_value = MagicMock(
                data={
                    "id": share_id,
                    "user_id": user_id,
                    "title": "Fresh DB Title",
                    "summary_text": "Fresh DB Summary",
                    "expires_at": future_exp,
                    "revoked": True,
                    "created_at": datetime.now(timezone.utc).isoformat(),
                }
            )
            with patch("app.services.share_service.is_supabase_configured", return_value=True), \
                 patch("app.services.share_service.get_supabase_service_client", return_value=svc_sb):
                r_revoked = client.get(f"/share/{token}")
            self.assertEqual(r_revoked.status_code, 410)

            # 3. Expired in DB -> 410 Gone
            svc_sb.table.return_value.select.return_value.eq.return_value.single.return_value.execute.return_value = MagicMock(
                data={
                    "id": share_id,
                    "user_id": user_id,
                    "title": "Fresh DB Title",
                    "summary_text": "Fresh DB Summary",
                    "expires_at": past_exp,
                    "revoked": False,
                    "created_at": datetime.now(timezone.utc).isoformat(),
                }
            )
            with patch("app.services.share_service.is_supabase_configured", return_value=True), \
                 patch("app.services.share_service.get_supabase_service_client", return_value=svc_sb):
                r_exp = client.get(f"/share/{token}")
            self.assertEqual(r_exp.status_code, 410)
        finally:
            _IN_MEMORY_SHARES.pop(share_id, None)

    def test_share_revoke_enforces_owner_filter(self):
        import uuid
        from datetime import datetime, timezone
        from app.dependencies import create_jwt_token

        owner_id = str(uuid.uuid4())
        other_id = str(uuid.uuid4())
        share_id = str(uuid.uuid4())

        svc_sb = MagicMock()
        svc_sb.table.return_value.select.return_value.eq.return_value.single.return_value.execute.return_value = MagicMock(
            data={
                "id": share_id,
                "user_id": owner_id,
                "title": "Owned",
                "summary_text": "Body",
                "expires_at": None,
                "revoked": False,
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
        )

        other_headers = {"Authorization": f"Bearer {create_jwt_token(user_id=other_id, username='other')}"}
        owner_headers = {"Authorization": f"Bearer {create_jwt_token(user_id=owner_id, username='owner')}"}

        with patch("app.services.share_service.is_supabase_configured", return_value=True), \
             patch("app.services.share_service.get_supabase_service_client", return_value=svc_sb):
            r_forbidden = client.delete(f"/share/{share_id}", headers=other_headers)
            self.assertEqual(r_forbidden.status_code, 403)

            r_ok = client.delete(f"/share/{share_id}", headers=owner_headers)
            self.assertEqual(r_ok.status_code, 200)
            update_chain = svc_sb.table.return_value.update.return_value
            self.assertEqual(update_chain.eq.call_args_list[0][0], ("id", share_id))
            self.assertEqual(update_chain.eq.return_value.eq.call_args_list[0][0], ("user_id", owner_id))

    def test_rag_rpc_uses_service_client_and_384_dims(self):
        import numpy as np
        from app.services import folder_rag_service

        fake_model = MagicMock()
        fake_model.encode.return_value = np.array([[0.1] * 384], dtype=float)
        svc_sb = MagicMock()
        svc_sb.rpc.return_value.execute.return_value = MagicMock(
            data=[{"id": "1", "source": "WHO", "title": "PFA", "chunk_text": "Breathe", "similarity": 0.91}]
        )

        with patch.object(folder_rag_service, "_get_minilm_model", return_value=fake_model), \
             patch.object(folder_rag_service, "get_supabase_service_client", return_value=svc_sb):
            rows = folder_rag_service.search_supabase_rag("feeling anxious", limit=3)

        self.assertEqual(len(rows), 1)
        svc_sb.rpc.assert_called_once()
        rpc_name, rpc_params = svc_sb.rpc.call_args[0]
        self.assertEqual(rpc_name, "match_rag_documents")
        self.assertEqual(len(rpc_params["query_embedding"]), 384)
        self.assertEqual(rpc_params["match_count"], 3)

    def test_sessions_list_uses_heading_and_fallback(self):
        import uuid
        from app.services.chat_service import list_sessions

        uid = str(uuid.uuid4())
        sid1 = str(uuid.uuid4())
        sid2 = str(uuid.uuid4())

        mock_sb = MagicMock()
        mock_sb.table.return_value.select.return_value.eq.return_value.order.return_value.execute.return_value = MagicMock(
            data=[
                {"id": sid1, "user_id": uid, "started_at": "2026-12-05T10:00:00Z", "summary_snapshot": None, "heading": "Persisted Heading"},
                {"id": sid2, "user_id": uid, "started_at": "2026-12-05T09:00:00Z", "summary_snapshot": "Exam stress worries", "heading": None},
            ]
        )

        with patch("app.services.chat_service.is_supabase_configured", return_value=True), \
             patch("app.services.chat_service.supabase", mock_sb):
            rows = list_sessions(uid)

        self.assertEqual(rows[0]["heading"], "Persisted Heading")
        self.assertEqual(rows[1]["heading"], "Exam Stress & Academic Focus")

        # Fallback when heading column (42703) does not exist yet
        fallback_sb = MagicMock()
        fallback_sb.table.return_value.select.return_value.eq.return_value.order.return_value.execute.side_effect = [
            RuntimeError("42703: column sessions.heading does not exist"),
            MagicMock(data=[{"id": sid2, "user_id": uid, "started_at": "2026-12-05T09:00:00Z", "summary_snapshot": "Exam stress worries"}]),
        ]
        with patch("app.services.chat_service.is_supabase_configured", return_value=True), \
             patch("app.services.chat_service.supabase", fallback_sb):
            rows_fb = list_sessions(uid)
        self.assertEqual(rows_fb[0]["heading"], "Exam Stress & Academic Focus")

    def test_migrations_and_rollbacks_security_invariants(self):
        repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
        with open(os.path.join(repo_root, "supabase", "migrations", "20261205010000_share_summaries.sql"), encoding="utf-8") as f:
            m1 = f.read()
        with open(os.path.join(repo_root, "supabase", "migrations", "20261205020000_add_sessions_heading_and_rag_rpc.sql"), encoding="utf-8") as f:
            m2 = f.read()
        with open(os.path.join(repo_root, "supabase", "rollbacks", "20261205010000_share_summaries.rollback.sql"), encoding="utf-8") as f:
            r1 = f.read()
        with open(os.path.join(repo_root, "supabase", "rollbacks", "20261205020000_add_sessions_heading_and_rag_rpc.rollback.sql"), encoding="utf-8") as f:
            r2 = f.read()

        # shared_summaries RLS & least privilege
        self.assertIn("ENABLE ROW LEVEL SECURITY", m1)
        self.assertNotIn("DISABLE ROW LEVEL SECURITY", m1)
        self.assertIn("REVOKE ALL ON TABLE public.shared_summaries FROM PUBLIC", m1)
        self.assertIn("REVOKE ALL ON TABLE public.shared_summaries FROM anon", m1)
        self.assertIn("auth.uid()) = user_id", m1)
        self.assertIn("REVOKE ALL ON TABLE public.shared_summaries FROM PUBLIC", r1)
        self.assertIn("SEPARATE DESTRUCTIVE ROLLBACK", r1)

        # sessions.heading & match_rag_documents RPC security
        self.assertIn("ADD COLUMN IF NOT EXISTS heading TEXT", m2)
        self.assertIn("query_embedding VECTOR(384)", m2)
        self.assertIn("REVOKE ALL ON FUNCTION public.match_rag_documents(VECTOR(384), INT) FROM PUBLIC", m2)
        self.assertIn("REVOKE ALL ON FUNCTION public.match_rag_documents(VECTOR(384), INT) FROM anon", m2)
        self.assertIn("REVOKE ALL ON FUNCTION public.match_rag_documents(VECTOR(384), INT) FROM authenticated", m2)
        self.assertIn("GRANT EXECUTE ON FUNCTION public.match_rag_documents(VECTOR(384), INT) TO service_role", m2)
        self.assertIn("DROP FUNCTION IF EXISTS public.match_rag_documents(VECTOR(384), INT)", r2)
        self.assertIn("SEPARATE DESTRUCTIVE ROLLBACK", r2)


if __name__ == "__main__":
    unittest.main()
