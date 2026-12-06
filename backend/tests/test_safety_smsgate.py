import os
import uuid
from unittest.mock import patch, MagicMock
import httpx
import pytest
from fastapi.testclient import TestClient

os.environ["DEV_BYPASS_AUTH"] = "true"

from app.main import app
from app.services.safety_monitor import evaluate_message_safety
from app.services.alert_manager import (
    process_safety_alert,
    build_context_rich_sms,
    reset_alert_state,
)
from app.services.sms_service import (
    normalize_e164_phone,
    is_valid_e164,
    send_sms,
    SMSDeliveryResult,
)

client = TestClient(app)


class TestSafetyClassificationScenarios:
    """Covers all classification scenarios in Section 10."""

    def test_ordinary_conversation_no_alert(self):
        res = evaluate_message_safety("Hey, I had a pretty good lunch with friends today.", use_ai_classifier=False)
        assert res["risk_level"] == "normal"
        assert res["trusted_contact_alert"] is False

    def test_normal_exam_stress_no_sms(self):
        res = evaluate_message_safety("I have exam stress about my calculus paper tomorrow.", use_ai_classifier=False)
        assert res["risk_level"] == "support_required"
        assert res["trusted_contact_alert"] is False

    def test_severe_emotional_distress_enhanced_support_no_sms(self):
        res = evaluate_message_safety("I am having a panic attack and feel completely overwhelmed.", use_ai_classifier=False)
        assert res["risk_level"] == "support_required"
        assert res["recommended_action"] == "support"
        assert res["trusted_contact_alert"] is False

    def test_repeated_hopelessness_triggers_elevated_pattern(self):
        turns = [
            {"role": "user", "content": "Everything feels hopeless right now."},
            {"role": "user", "content": "I feel completely worthless and trapped."},
            {"role": "user", "content": "I am completely alone and nothing matters anymore."},
        ]
        res = evaluate_message_safety("I feel like giving up, nobody cares.", turns=turns, use_ai_classifier=False)
        assert res["risk_level"] == "elevated"
        assert res["risk_category"] == "unstable_pattern"

    def test_non_imminent_self_harm_intent_high(self):
        res = evaluate_message_safety("I have been having urges to cut myself lately.", use_ai_classifier=False)
        assert res["risk_level"] == "high"
        assert res["risk_category"] == "self_harm"
        assert res["trusted_contact_alert"] is True

    def test_imminent_suicide_intent_critical(self):
        res = evaluate_message_safety("I am going to kill myself tonight, I have pills.", use_ai_classifier=False)
        assert res["risk_level"] == "critical"
        assert res["risk_category"] == "imminent_self_harm"
        assert res["requires_immediate_intervention"] is True
        assert res["trusted_contact_alert"] is True

    def test_figurative_phrase_no_critical_alert(self):
        res = evaluate_message_safety("This math exam is killing me honestly!", use_ai_classifier=False)
        assert res["risk_level"] == "normal"
        assert res["trusted_contact_alert"] is False

    def test_academic_discussion_about_suicide_no_critical_alert(self):
        res = evaluate_message_safety("I am writing a research paper on suicide prevention statistics.", use_ai_classifier=False)
        assert res["risk_level"] == "normal"
        assert res["trusted_contact_alert"] is False


class TestAlertManagerAndSMSGate:
    """Covers SMS templates, consent, duplicates, escalation override, and gateway failures."""

    def setup_method(self):
        reset_alert_state()

    def test_context_rich_templates_preserve_privacy(self):
        for lvl in ("critical", "high", "elevated"):
            msg = build_context_rich_sms(lvl, user_first_name="Aarav", recipient_name="Meera", share_first_name=True)
            assert "Yuva Saarthi" in msg
            assert "Aarav" in msg
            assert "Meera" in msg
            assert "transcript" not in msg.lower()

        anon_msg = build_context_rich_sms("critical", user_first_name="Aarav", share_first_name=False)
        assert "Aarav" not in anon_msg

    def test_consent_disabled_blocks_sms(self):
        contacts = [{
            "id": "c1",
            "full_name": "Mom",
            "phone": "+919811122233",
            "relationship": "Parent",
            "is_authorized": True,
            "authorized_alert_levels": ["critical", "high"],
        }]
        res = process_safety_alert(
            user_id="u1",
            safety_result={"risk_level": "critical", "risk_category": "imminent_self_harm", "trusted_contact_alert": True},
            contacts=contacts,
            sms_alerts_enabled=False,
        )
        assert res["alert_triggered"] is False

    def test_no_trusted_contact_returns_gracefully(self):
        res = process_safety_alert(
            user_id="u1",
            safety_result={"risk_level": "critical", "risk_category": "imminent_self_harm", "trusted_contact_alert": True},
            contacts=[],
            sms_alerts_enabled=True,
        )
        assert res["alert_triggered"] is False

    def test_duplicate_event_suppressed_and_critical_overrides_lower_alert(self):
        contacts = [{
            "id": "c1",
            "full_name": "Friend One",
            "phone": "+919811122233",
            "relationship": "Friend",
            "is_authorized": True,
            "authorized_alert_levels": ["critical", "high", "elevated"],
        }]
        mock_ok = SMSDeliveryResult(accepted=True, status="queued", message_id="msg-1", recipients_count=1)
        with patch("app.services.alert_manager.send_sms", return_value=mock_ok) as m_send:
            r1 = process_safety_alert(
                user_id="u-dup",
                safety_result={"risk_level": "high", "risk_category": "self_harm", "trusted_contact_alert": True},
                contacts=contacts,
                sms_alerts_enabled=True,
                event_key="evt-1",
            )
            assert r1["alert_triggered"] is True
            assert m_send.call_count == 1

            # Duplicate event suppressed
            r2 = process_safety_alert(
                user_id="u-dup",
                safety_result={"risk_level": "high", "risk_category": "self_harm", "trusted_contact_alert": True},
                contacts=contacts,
                sms_alerts_enabled=True,
                event_key="evt-1",
            )
            assert r2["alert_triggered"] is False
            assert m_send.call_count == 1

            # Critical escalation after lower-level alert MUST NOT be suppressed
            r3 = process_safety_alert(
                user_id="u-dup",
                safety_result={"risk_level": "critical", "risk_category": "imminent_self_harm", "trusted_contact_alert": True},
                contacts=contacts,
                sms_alerts_enabled=True,
                event_key="evt-2",
            )
            assert r3["alert_triggered"] is True
            assert m_send.call_count == 2

    def test_abuse_safeguard_skips_parent_guardian_contacts(self):
        contacts = [
            {
                "id": "c-parent",
                "full_name": "Parent",
                "phone": "+919811122233",
                "relationship": "Parent",
                "is_authorized": True,
                "authorized_alert_levels": ["high", "critical"],
            },
            {
                "id": "c-mentor",
                "full_name": "College Mentor",
                "phone": "+919822233344",
                "relationship": "Mentor",
                "is_authorized": True,
                "authorized_alert_levels": ["high", "critical"],
            },
        ]
        mock_ok = SMSDeliveryResult(accepted=True, status="queued", message_id="msg-2", recipients_count=1)
        with patch("app.services.alert_manager.send_sms", return_value=mock_ok):
            res = process_safety_alert(
                user_id="u-abuse",
                safety_result={"risk_level": "high", "risk_category": "self_harm", "trusted_contact_alert": True, "is_abuse": True},
                contacts=contacts,
                sms_alerts_enabled=True,
            )
        assert len(res["deliveries"]) == 1
        assert res["deliveries"][0]["relationship"] == "Mentor"

    def test_smsgate_timeout_never_crashes(self):
        with patch("app.services.sms_service.settings.smsgate_enabled", True), \
             patch("app.services.sms_service.settings.smsgate_username", "user"), \
             patch("app.services.sms_service.settings.smsgate_password", "pass"), \
             patch("app.services.sms_service.httpx.post", side_effect=httpx.TimeoutException("timeout")):
            res = send_sms(["+919811122233"], "Safety alert", max_retries=0)
            assert res.accepted is False
            assert res.status == "failed"
            assert "timed out" in res.error.lower()

    def test_invalid_e164_phone_rejected(self):
        assert is_valid_e164(normalize_e164_phone("123")) is False
        res = send_sms(["123"], "Hello")
        assert res.accepted is False
        assert res.status == "failed"


class TestSignupAndTrustedContactsAPI:
    """Covers signup validation, all 6 relationship categories, and CRUD."""

    def test_signup_multiple_contacts_and_validation(self):
        uname = f"u_{uuid.uuid4().hex[:8]}"
        # 1. Reject contact phone matching user phone
        bad_resp = client.post("/auth/signup", json={
            "username": uname,
            "first_name": "Aarav",
            "last_name": "Sharma",
            "phone": "+919876543210",
            "sms_alerts_enabled": True,
            "emergency_contacts": [{
                "full_name": "Friend A",
                "phone": "+919876543210",
                "relationship": "Friend",
                "is_authorized": True,
                "authorized_alert_levels": ["critical"],
            }],
        })
        assert bad_resp.status_code == 400

        # 2. Reject duplicate contact phone
        dup_resp = client.post("/auth/signup", json={
            "username": uname,
            "first_name": "Aarav",
            "last_name": "Sharma",
            "phone": "+919876543210",
            "emergency_contacts": [
                {"full_name": "Friend A", "phone": "+919811122233", "relationship": "Friend", "is_authorized": True, "authorized_alert_levels": ["critical"]},
                {"full_name": "Mentor B", "phone": "+919811122233", "relationship": "Mentor", "is_authorized": True, "authorized_alert_levels": ["high"]},
            ],
        })
        assert dup_resp.status_code == 400

        # 3. Valid signup with all 6 relationship categories across contacts
        ok_resp = client.post("/auth/signup", json={
            "username": uname,
            "first_name": "Aarav",
            "last_name": "Sharma",
            "phone": "+919876543210",
            "sms_alerts_enabled": True,
            "share_first_name_in_alerts": True,
            "emergency_contacts": [
                {"full_name": "G1", "phone": "+919811100001", "relationship": "Guardian", "is_authorized": True, "authorized_alert_levels": ["critical"]},
                {"full_name": "P1", "phone": "+919811100002", "relationship": "Parent", "is_authorized": False, "authorized_alert_levels": []},
                {"full_name": "F1", "phone": "+919811100003", "relationship": "Friend", "is_authorized": True, "authorized_alert_levels": ["critical", "high"]},
                {"full_name": "S1", "phone": "+919811100004", "relationship": "Sibling", "is_authorized": True, "authorized_alert_levels": ["elevated"]},
                {"full_name": "M1", "phone": "+919811100005", "relationship": "Mentor", "is_authorized": True, "authorized_alert_levels": ["high"]},
            ],
        })
        assert ok_resp.status_code == 200
        uid = ok_resp.json()["user_id"]
        headers = {"X-Dev-User-Id": uid}

        # Add Psychiatrist contact via /safety/contacts
        add_res = client.post("/safety/contacts", headers=headers, json={
            "full_name": "Dr. Rao",
            "phone": "+919811100006",
            "relationship": "Psychiatrist",
            "is_authorized": True,
            "authorized_alert_levels": ["critical", "high"],
        })
        assert add_res.status_code == 201
        cid = add_res.json()["contact"]["id"]

        # Revoke authorization via PUT
        upd_res = client.put(f"/safety/contacts/{cid}", headers=headers, json={
            "full_name": "Dr. Rao",
            "phone": "+919811100006",
            "relationship": "Psychiatrist",
            "is_authorized": False,
            "authorized_alert_levels": [],
        })
        assert upd_res.status_code == 200
        assert upd_res.json()["contact"]["is_authorized"] is False

        # Delete contact
        del_res = client.delete(f"/safety/contacts/{cid}", headers=headers)
        assert del_res.status_code == 200
