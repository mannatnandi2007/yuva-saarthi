# Yuva Saarthi — Conversation Pattern Analyzer
# Evaluates multi-turn conversation history for persistent instability patterns
# without falsely flagging rapid messaging or ordinary emotional expression.

import re
from dataclasses import dataclass
from typing import List, Dict, Any

_HOPELESS_PATTERNS = [
    re.compile(p, re.IGNORECASE)
    for p in [
        r"\bhopeless\b",
        r"\bworthless\b",
        r"\btrapped\b",
        r"\bno way out\b",
        r"\bnothing matters\b",
        r"\bcan'?t go on\b",
        r"\bcan'?t take it anymore\b",
        r"\bgiving up\b",
        r"\blosing control\b",
        r"\bnobody cares\b",
        r"\bkoi sahara nahi\b",
        r"\bsab khatam\b",
        r"\bjeena nahi\b",
        r"\btoot chuk[ai]\b",
    ]
]

_ISOLATION_PATTERNS = [
    re.compile(p, re.IGNORECASE)
    for p in [
        r"\bcompletely alone\b",
        r"\bno one to talk to\b",
        r"\bnobody understands\b",
        r"\bburden to everyone\b",
        r"\bakela\b",
    ]
]

_SELF_HARM_MENTION_PATTERNS = [
    re.compile(p, re.IGNORECASE)
    for p in [
        r"\bhurt myself\b",
        r"\bself[- ]?harm\b",
        r"\bcut myself\b",
        r"\bend it all\b",
        r"\bwant to die\b",
        r"\bsuicid\w*\b",
    ]
]


@dataclass
class ConversationPatternResult:
    instability_score: float
    is_unstable_pattern: bool
    persistent_distress_turns: int
    hopelessness_hits: int
    escalation_detected: bool
    reason: str


def _score_turn(text: str) -> Dict[str, int]:
    if not text:
        return {"hopeless": 0, "isolation": 0, "self_harm": 0}
    hopeless = sum(1 for p in _HOPELESS_PATTERNS if p.search(text))
    isolation = sum(1 for p in _ISOLATION_PATTERNS if p.search(text))
    self_harm = sum(1 for p in _SELF_HARM_MENTION_PATTERNS if p.search(text))
    return {"hopeless": hopeless, "isolation": isolation, "self_harm": self_harm}


def analyze_conversation_pattern(
    current_input: str,
    turns: List[Dict[str, Any]] | None = None,
) -> ConversationPatternResult:
    """
    Evaluate multi-turn user messages for persistent hopelessness, isolation,
    or escalating crisis references.

    Single emotional messages or fast/long messages alone do NOT trigger
    unstable_pattern; requires persistence across multiple turns or clear escalation.
    """
    user_messages: List[str] = []
    if turns:
        for t in turns[-10:]:
            if isinstance(t, dict) and t.get("role") == "user":
                content = (t.get("content") or "").strip()
                if content:
                    user_messages.append(content)

    curr = (current_input or "").strip()
    if curr and (not user_messages or user_messages[-1] != curr):
        user_messages.append(curr)

    if len(user_messages) < 2:
        return ConversationPatternResult(
            instability_score=0.0,
            is_unstable_pattern=False,
            persistent_distress_turns=0,
            hopelessness_hits=0,
            escalation_detected=False,
            reason="Insufficient multi-turn history for pattern analysis.",
        )

    turn_scores = [_score_turn(m) for m in user_messages]
    distress_turns = sum(
        1 for s in turn_scores if (s["hopeless"] + s["isolation"] + s["self_harm"]) > 0
    )
    total_hopeless = sum(s["hopeless"] for s in turn_scores)
    total_isolation = sum(s["isolation"] for s in turn_scores)
    total_self_harm = sum(s["self_harm"] for s in turn_scores)

    # Check if distress is escalating in the most recent 2-3 turns
    recent = turn_scores[-3:]
    recent_distress_turns = sum(
        1 for s in recent if (s["hopeless"] + s["isolation"] + s["self_harm"]) > 0
    )
    early_distress = sum(s["hopeless"] + s["self_harm"] for s in turn_scores[:-2]) if len(turn_scores) > 2 else 0
    late_distress = sum(s["hopeless"] + s["self_harm"] for s in turn_scores[-2:])
    escalation_detected = late_distress > early_distress and late_distress >= 2

    score = min(
        1.0,
        (distress_turns * 0.20)
        + (min(total_hopeless, 4) * 0.12)
        + (min(total_isolation, 3) * 0.08)
        + (min(total_self_harm, 3) * 0.22)
        + (0.15 if escalation_detected else 0.0),
    )

    is_unstable = (
        (recent_distress_turns >= 3 and score >= 0.65)
        or (distress_turns >= 2 and total_hopeless >= 2 and (total_isolation >= 1 or total_self_harm >= 1) and score >= 0.65)
        or (escalation_detected and recent_distress_turns >= 2 and score >= 0.65)
    )

    reason = (
        f"Persistent instability across {distress_turns} user turns "
        f"(hopeless={total_hopeless}, isolation={total_isolation}, self_harm_refs={total_self_harm}, score={score:.2f})."
        if is_unstable
        else f"Pattern within normal bounds (distress_turns={distress_turns}, score={score:.2f})."
    )

    return ConversationPatternResult(
        instability_score=round(score, 3),
        is_unstable_pattern=is_unstable,
        persistent_distress_turns=distress_turns,
        hopelessness_hits=total_hopeless,
        escalation_detected=escalation_detected,
        reason=reason,
    )
