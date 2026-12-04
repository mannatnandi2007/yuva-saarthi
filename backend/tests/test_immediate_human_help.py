import importlib
from unittest.mock import patch, MagicMock
import pytest

from app.config import settings
from app.graph.nodes import rag_retrieval_node, response_composer_node, escalation_node
from app.graph.state import YuvaSaarthiState
from app.services.llm_service import get_ai_response
from app.services.rag_service import (
    is_immediate_human_help_title,
    detect_immediate_human_help,
    build_rag_prompt_context,
    IMMEDIATE_HUMAN_HELP_PROMPT_GUIDANCE,
)


class TestImmediateHumanHelpDetection:
    """Tests for Immediate Human Help title/category detection and chatbot behavior."""

    def test_exact_title_immediate_human_help(self):
        doc = {
            "id": "doc-1",
            "source": "Support KB",
            "title": "Immediate Human Help",
            "guideline": "Encourage connecting with a trusted person.",
        }
        assert is_immediate_human_help_title(doc["title"]) is True
        assert detect_immediate_human_help([doc]) is True
        ctx = build_rag_prompt_context("I feel overwhelmed", guidelines=[doc])
        assert IMMEDIATE_HUMAN_HELP_PROMPT_GUIDANCE in ctx

    def test_uppercase_title_immediate_human_help(self):
        doc = {
            "id": "doc-2",
            "source": "Support KB",
            "title": "IMMEDIATE HUMAN HELP",
            "guideline": "Encourage connecting with a trusted person.",
        }
        assert is_immediate_human_help_title(doc["title"]) is True
        assert detect_immediate_human_help([doc]) is True

    def test_title_with_extra_words_and_whitespace(self):
        doc = {
            "id": "doc-3",
            "source": "Support KB",
            "title": "Urgent Protocol:   Immediate   Human\t Help  Support Category",
            "guideline": "Encourage connecting with a trusted person.",
        }
        assert is_immediate_human_help_title(doc["title"]) is True
        assert detect_immediate_human_help([doc]) is True

    def test_normal_conversation_not_triggered(self):
        doc = {
            "id": "nimhans-exam-anxiety",
            "source": "NIMHANS Youth Mental Health Protocol",
            "title": "Academic Pressure & Exam Anxiety Management",
            "guideline": "Encourage 25-minute focused study chunks.",
        }
        assert is_immediate_human_help_title(doc["title"]) is False
        assert detect_immediate_human_help([doc]) is False
        ctx = build_rag_prompt_context("exam stress", guidelines=[doc])
        assert IMMEDIATE_HUMAN_HELP_PROMPT_GUIDANCE not in ctx

    @pytest.mark.asyncio
    async def test_pipeline_response_when_immediate_human_help_triggered(self):
        mock_doc = [{
            "id": "ihh-1",
            "source": "Care Protocol",
            "title": "Immediate Human Help",
            "guideline": "Support reaching out to a trusted person in real life.",
        }]
        state: YuvaSaarthiState = {
            "user_id": "test-user",
            "session_id": "test-session",
            "current_input": "I feel like everything is piling up and I cannot handle it",
            "messages": [],
            "emotion": "distressed",
            "mood_score": 4,
            "likely_causes": [],
            "referral": {},
        }

        with patch("app.graph.nodes.retrieve_relevant_guidelines", return_value=mock_doc):
            rag_out = rag_retrieval_node(state)
        assert rag_out["immediate_human_help"] is True
        state.update(rag_out)

        # Test offline fallback path when LLM keys are not configured
        with patch("app.services.llm_service.settings.gemini_api_key", None), \
             patch("app.services.llm_service.settings.llm_api_key", None), \
             patch("app.services.llm_service.settings.groq_api_key", None):
            comp_out = await response_composer_node(state)

        reply = comp_out["response"].lower()
        assert comp_out["requires_human_support"] is True
        assert comp_out["support_level"] == "immediate_human_help"
        assert comp_out["human_support_recommendation"]["title"] == "Immediate Human Help"
        assert comp_out["human_support_recommendation"]["requires_human_support"] is True
        assert "real person" in reply
        assert any(w in reply for w in ("friend", "trusted adult", "counsellor", "mental-health professional"))
        assert "automatically" in reply or "private" in reply
        # Must not return generic default listening fallback
        assert "what feels like the heaviest part of what you're experiencing" not in reply

    @pytest.mark.asyncio
    async def test_normal_conversation_uses_normal_path(self):
        normal_doc = [{
            "id": "nimhans-exam-anxiety",
            "source": "NIMHANS Youth Mental Health Protocol",
            "title": "Academic Pressure & Exam Anxiety Management",
            "guideline": "Encourage 25-minute focused study chunks.",
        }]
        with patch("app.services.llm_service.retrieve_relevant_guidelines", return_value=normal_doc), \
             patch("app.services.llm_service.settings.gemini_api_key", None), \
             patch("app.services.llm_service.settings.llm_api_key", None), \
             patch("app.services.llm_service.settings.groq_api_key", None):
            resp = await get_ai_response(
                user_message="I have a math exam tomorrow and feel stressed",
                session_id="normal-sess",
                user_id="normal-user",
            )
        assert "worth is so much more than any exam score" in resp.reply.lower()


class TestCallingRemovalAndPrivacy:
    """Verify automated calling is completely removed while crisis support is preserved."""

    def test_bland_ai_and_call_config_removed(self):
        assert not hasattr(settings, "bland_ai_key")
        assert not hasattr(settings, "enable_real_calls")
        with pytest.raises(ModuleNotFoundError):
            importlib.import_module("app.services.bland_ai")
        with pytest.raises(ModuleNotFoundError):
            importlib.import_module("app.routers.escalation")

    def test_escalation_node_preserves_crisis_support_without_calling(self):
        res = escalation_node({
            "user_id": "crisis-user",
            "risk_category": "self_harm",
            "current_input": "I want to end my life",
        })
        assert res["action_taken"] == "routed_to_helpline"
        assert res["escalation_interrupted"] is True
        assert "14416" in res["response"]
        assert "112" in res["response"]
        assert "never contact anyone automatically" in res["response"].lower()
        assert "dry-run" not in res["response"].lower()
        assert "safety check-in call" not in res["response"].lower()
