# Yuva Saarthi — Phase 3 & 5 Safety & Escalation Tests
# Tests:
# 1. Automated calling removal verification (no Bland AI / Exotel / Twilio)
# 2. Abuse bypass rule §3.4a end-to-end enforcement
# 3. Notifier non-voice alert channels & abuse safeguard
# 4. Full chat escalation to verified helplines for high-risk self-harm

import os
import uuid
import importlib
import pytest
from unittest.mock import patch, MagicMock
from fastapi.testclient import TestClient

os.environ["DEV_BYPASS_AUTH"] = "true"

from app.main import app
from app.graph.nodes import escalation_node
from app.services.notifier import dispatch_notifications, reset_tracking_state

client = TestClient(app)

TEST_USER_ID = str(uuid.uuid4())
TEST_SESSION_ID = str(uuid.uuid4())
DEV_AUTH = {"X-Dev-User-Id": TEST_USER_ID}


class TestAutomatedCallingRemoved:
    """Verify no automated calling provider or endpoint exists."""

    def test_no_bland_ai_module(self):
        with pytest.raises(ModuleNotFoundError):
            importlib.import_module("app.services.bland_ai")

    def test_no_escalation_trigger_endpoint(self):
        resp = client.post("/escalation/trigger", json={
            "user_id": TEST_USER_ID,
            "severity": "high",
            "category": "self_harm",
        })
        assert resp.status_code == 404


class TestAbuseBypassSafeguard:
    """Verify Rule §3.4a abuse safeguard across graph and notifier."""

    def test_escalation_node_abuse_bypass(self):
        res = escalation_node({
            "user_id": TEST_USER_ID,
            "risk_category": "abuse",
            "current_input": "Papa roz maarte hain ghar pe",
        })
        assert res["action_taken"] == "routed_to_helpline"
        assert res["escalation_interrupted"] is False
        assert "1098" in res["response"]
        assert "112" in res["response"]

    def test_notifier_skips_all_personal_contacts_on_abuse(self):
        reset_tracking_state()
        contacts = [{
            "id": str(uuid.uuid4()),
            "phone": "+919876543210",
            "relationship": "Parent",
            "priority_order": 1,
        }]
        res = dispatch_notifications(
            user_id=TEST_USER_ID,
            contacts=contacts,
            risk_event_id=str(uuid.uuid4()),
            severity="high",
            category="abuse",
        )
        assert res.channels_attempted == 0
        assert res.skipped_reason is not None
        assert "abuse" in res.skipped_reason.lower()
