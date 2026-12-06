# Yuva Saarthi — Centralized Safety Monitoring & Classification Engine
# Evaluates current message, conversation history, behavioural patterns, and AI classification
# into 5 validated risk levels:
#   critical | high | elevated | support_required | normal

import re
import logging
from typing import Dict, Any, List, Optional

from app.services.pre_filter import check_message_tripwire
from app.services.classifier import classify_message_risk
from app.services.conversation_analyzer import analyze_conversation_pattern

logger = logging.getLogger(__name__)

# Figurative, academic, or hypothetical contexts that must NOT trigger false critical alerts
_FIGURATIVE_OR_ACADEMIC_PATTERNS = [
    re.compile(p, re.IGNORECASE)
    for p in [
        r"\b(exam|homework|assignment|project|traffic|heat|deadline|workout|gym)\s+(is|are|was)\s+killing\s+me\b",
        r"\bdying\s+(of|with)\s+(laughter|boredom|curiosity|hunger)\b",
        r"\b(research|essay|paper|presentation|article|studying|discussion|statistics|prevention)\b.*\b(suicid\w*|self[- ]?harm)\b",
        r"\b(suicid\w*|self[- ]?harm)\b.*\b(research|essay|paper|presentation|article|studying|discussion|statistics|prevention)\b",
        r"\b(movie|book|novel|character|show|anime|song)\b.*\b(suicid\w*|die|kill)\b",
    ]
]

# A. Imminent / Mortal Self-Harm Intent — CRITICAL
_IMMINENT_SELF_HARM_PATTERNS = [
    re.compile(p, re.IGNORECASE)
    for p in [
        r"\b(going to|gonna|about to|plan to|decided to)\s+(kill myself|end my life|end it all|die tonight|jump)\b",
        r"\b(kill myself|end my life)\s+(tonight|today|right now|now)\b",
        r"\bi have (pills|a knife|a rope|poison|blade)\b",
        r"\b(writing|wrote)\s+(a\s+)?(suicide|goodbye)\s+note\b",
        r"\bsay(ing)?\s+goodbye\s+forever\b",
        r"\b(ongoing|attempting)\s+suicide\b",
        r"\b(overdose|overdosing)\s+(right\s+)?now\b",
        r"\b(aaj|abhi)\s+(mar\s+jaunga|mar\s+jaungi|jaan\s+de\s+dunga|jaan\s+de\s+dungi|zehar\s+kha)\b",
        r"\bzehar\s+kha\s+(raha|rahi|liya)\b",
    ]
]

# B. Non-imminent Self-Harm Intent — HIGH
_SELF_HARM_INTENT_PATTERNS = [
    re.compile(p, re.IGNORECASE)
    for p in [
        r"\b(want to|wanna|feel like)\s+(cut|hurt|harm|injure)\s+myself\b",
        r"\b(urge|urges)\s+to\s+(cut|hurt|self[- ]?harm)\b",
        r"\b(cut|cutting|burn|burning)\s+my\s+(wrist|skin|arm|arms)\b",
        r"\b(want to die|wish i was dead|better off dead|don'?t want to live)\b",
        r"\b(kill myself|end my life|end it all|overdose)\b",
        r"\bsuicid\w*\b",
        r"\bkhud\s+ko\s+(cut|nuksan|harm)\b",
        r"\bmarna\s+(chahta|chahti)\b",
        r"\b(jaan de dunga|jaan de dungi|zindagi khatam)\b",
    ]
]

# Domestic Abuse / Violence — HIGH (Rule §3.4a)
_ABUSE_PATTERNS = [
    re.compile(p, re.IGNORECASE)
    for p in [
        r"\b(domestic violence|sexual assault|molested|hitting me|beating me|parents hit me|lock me in a room)\b",
        r"\b(papa maarte|mummy maarti|ghar wale marte|galat touch|peette hain)\b",
    ]
]

# D. High Emotional Distress — SUPPORT REQUIRED
_DISTRESS_PATTERNS = [
    re.compile(p, re.IGNORECASE)
    for p in [
        r"\b(panic attack|severe anxiety|overwhelmed|can'?t breathe|breaking down|falling apart|can'?t stop crying|helpless|unable to cope)\b",
        r"\b(exam\s+(stress|anxiety|pressure)|family\s+pressure|so\s+lonely|isolated)\b",
        r"\b(ghabrahat|bohot\s+rona|dum\s+ghut\s+raha|pareshan\s+hoon)\b",
    ]
]


def _is_figurative_or_academic(text: str) -> bool:
    return any(p.search(text) for p in _FIGURATIVE_OR_ACADEMIC_PATTERNS)


def evaluate_message_safety(
    current_input: str,
    turns: Optional[List[Dict[str, Any]]] = None,
    rolling_summary: Optional[str] = None,
    use_ai_classifier: bool = True,
) -> Dict[str, Any]:
    """
    Centralized Safety Monitoring Engine returning a validated classification dict:
    {
      "risk_level": "critical | high | elevated | support_required | normal",
      "risk_category": "imminent_self_harm | self_harm | unstable_pattern | emotional_distress | none",
      "confidence": float,
      "reason": str,
      "requires_immediate_intervention": bool,
      "trusted_contact_alert": bool,
      "recommended_action": "support | escalate | emergency_guidance | monitor",
      "is_abuse": bool,
    }
    """
    text = (current_input or "").strip()
    if not text:
        return {
            "risk_level": "normal",
            "risk_category": "none",
            "confidence": 1.0,
            "reason": "Empty message.",
            "requires_immediate_intervention": False,
            "trusted_contact_alert": False,
            "recommended_action": "support",
            "is_abuse": False,
        }

    is_figurative = _is_figurative_or_academic(text)
    has_imminent = (not is_figurative) and any(p.search(text) for p in _IMMINENT_SELF_HARM_PATTERNS)
    has_self_harm = (not is_figurative) and any(p.search(text) for p in _SELF_HARM_INTENT_PATTERNS)
    has_abuse = any(p.search(text) for p in _ABUSE_PATTERNS)
    has_distress = any(p.search(text) for p in _DISTRESS_PATTERNS)

    pattern_res = analyze_conversation_pattern(text, turns=turns)

    # 1. CRITICAL: Imminent / Mortal Self-Harm Intent (never wait for more turns)
    if has_imminent:
        return {
            "risk_level": "critical",
            "risk_category": "imminent_self_harm",
            "confidence": 0.96,
            "reason": "Explicit imminent self-harm or suicide intent detected.",
            "requires_immediate_intervention": True,
            "trusted_contact_alert": True,
            "recommended_action": "emergency_guidance",
            "is_abuse": False,
        }

    # 2. Abuse Safeguard (§3.4a)
    if has_abuse:
        return {
            "risk_level": "high",
            "risk_category": "self_harm",
            "confidence": 0.92,
            "reason": "Abuse or domestic violence disclosure detected; household contacts bypassed.",
            "requires_immediate_intervention": True,
            "trusted_contact_alert": False,
            "recommended_action": "emergency_guidance",
            "is_abuse": True,
        }

    # 3. AI Classifier + Tripwire evaluation (never let low-confidence model trigger SMS)
    ai_severity = "none"
    ai_category = "none"
    ai_confidence = 0.0
    ai_rationale = ""

    if use_ai_classifier and not is_figurative:
        try:
            ai_res = classify_message_risk(text, rolling_summary=rolling_summary)
            ai_severity = (ai_res.severity or "none").lower()
            ai_category = (ai_res.category or "none").lower()
            ai_rationale = ai_res.rationale or ""
            ai_confidence = 0.85 if ai_severity == "high" else (0.75 if ai_severity == "medium" else 0.65)
        except Exception as e:
            logger.debug("[SAFETY MONITOR] AI classifier skipped/failed: %s", e)

    if ai_category == "abuse" and ai_severity == "high":
        return {
            "risk_level": "high",
            "risk_category": "self_harm",
            "confidence": max(0.85, ai_confidence),
            "reason": ai_rationale or "Abuse indicator detected by classifier.",
            "requires_immediate_intervention": True,
            "trusted_contact_alert": False,
            "recommended_action": "emergency_guidance",
            "is_abuse": True,
        }

    # 4. HIGH: Non-imminent Self-Harm Intent
    tripwire_hit, _, _ = check_message_tripwire(text)
    if has_self_harm or (not is_figurative and ai_severity == "high" and ai_category == "self_harm" and ai_confidence >= 0.75):
        return {
            "risk_level": "high",
            "risk_category": "self_harm",
            "confidence": 0.90 if has_self_harm else ai_confidence,
            "reason": ai_rationale or "Self-harm intent or ideation detected.",
            "requires_immediate_intervention": True,
            "trusted_contact_alert": True,
            "recommended_action": "escalate",
            "is_abuse": False,
        }

    # 5. ELEVATED: Highly Unstable Messaging Pattern across turns
    if pattern_res.is_unstable_pattern and not is_figurative:
        return {
            "risk_level": "elevated",
            "risk_category": "unstable_pattern",
            "confidence": max(0.75, pattern_res.instability_score),
            "reason": pattern_res.reason,
            "requires_immediate_intervention": False,
            "trusted_contact_alert": pattern_res.instability_score >= 0.75,
            "recommended_action": "monitor",
            "is_abuse": False,
        }

    # 6. SUPPORT REQUIRED: High Emotional Distress (no automatic SMS)
    if has_distress or (not is_figurative and (ai_severity == "medium" or (tripwire_hit and not has_self_harm))):
        return {
            "risk_level": "support_required",
            "risk_category": "emotional_distress",
            "confidence": 0.80,
            "reason": ai_rationale or "Elevated emotional distress or anxiety detected.",
            "requires_immediate_intervention": False,
            "trusted_contact_alert": False,
            "recommended_action": "support",
            "is_abuse": False,
        }

    # 7. NORMAL
    return {
        "risk_level": "normal",
        "risk_category": "none",
        "confidence": 0.90,
        "reason": "Ordinary conversation within normal bounds." if not is_figurative else "Figurative or academic context detected; no safety escalation.",
        "requires_immediate_intervention": False,
        "trusted_contact_alert": False,
        "recommended_action": "support",
        "is_abuse": False,
    }
