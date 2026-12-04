# Yuva Saarthi RAG Knowledge & Retrieval Service
# Reference: PRD §3.5 (RAG Grounding with WHO / NIMHANS / ICMR) & Execution Plan Day 6
# Owned by Mannat (Phase 4: Wire RAG Context into Prompt)

import re
import logging
from typing import List, Dict, Any, Optional

logger = logging.getLogger(__name__)

_IMMEDIATE_HUMAN_HELP_PATTERN = re.compile(r"immediate\s+human\s+help", re.IGNORECASE)

IMMEDIATE_HUMAN_HELP_PROMPT_GUIDANCE = (
    "IMMEDIATE HUMAN HELP RECOMMENDED:\n"
    "A retrieved knowledge-base document, support category, or response indicates 'Immediate Human Help'.\n"
    "- Generate a compassionate, natural, non-generic response tailored to what the user shared.\n"
    "- Gently explain that what they are going through may benefit from support from a real person.\n"
    "- Encourage them to contact someone they trust—such as a friend, trusted adult, counsellor, or mental-health professional.\n"
    "- Offer to help them think through whom they could approach and what they could say.\n"
    "- Do NOT sound robotic, judgmental, alarming, or forceful, and do NOT diagnose the user.\n"
    "- Never imply anyone will be contacted automatically or that private chat messages will be shared; respect privacy and consent.\n"
    "- If the user appears to be in immediate danger, clearly recommend seeking urgent local emergency assistance (112, Tele-MANAS 14416, KIRAN 1800-599-0019) and reaching someone who can physically help them."
)


def is_immediate_human_help_title(value: Optional[str]) -> bool:
    """
    Return True if a title, support category, or response heading contains
    'Immediate Human Help' (case-insensitive, tolerating extra whitespace).
    """
    if not value or not isinstance(value, str):
        return False
    return bool(_IMMEDIATE_HUMAN_HELP_PATTERN.search(value.strip()))


def detect_immediate_human_help(items: Optional[List[Dict[str, Any]]]) -> bool:
    """
    Check retrieved knowledge-base documents, support categories, or response items
    for any title/category/source containing 'Immediate Human Help'.
    """
    if not items:
        return False
    for item in items:
        if not isinstance(item, dict):
            continue
        for field in ("title", "category", "support_category", "source", "filename"):
            if is_immediate_human_help_title(item.get(field)):
                return True
    return False

# Evidence-based mental health knowledge base curated from WHO Adolescent Health,
# NIMHANS Youth Well-being protocols, and ICMR Adolescent Counseling guidelines.
GROUNDED_KNOWLEDGE_BASE: List[Dict[str, Any]] = [
    {
        "id": "nimhans-exam-anxiety",
        "source": "NIMHANS Youth Mental Health Protocol",
        "title": "Academic Pressure & Exam Anxiety Management",
        "keywords": ["exam", "exams", "study", "marks", "test", "padhai", "fail", "pressure", "score", "grades", "percentage", "stress", "maths", "math", "paper"],
        "guideline": (
            "Acknowledge the physical and cognitive symptoms of exam panic without dismissal. "
            "Encourage 25-minute focused study chunks with 5-minute cognitive rest (Pomodoro). "
            "Remind the youth that academic performance does not define their intrinsic self-worth or future potential. "
            "Introduce gentle cognitive reframing: 'One exam is an event, not your entire identity.'"
        )
    },
    {
        "id": "who-crisis-deescalation",
        "source": "WHO Clinical Intervention Guidelines",
        "title": "Acute Crisis & Self-Harm De-escalation Protocol",
        "keywords": ["suicide", "suiciding", "suicidal", "kill myself", "end my life", "want to die", "marna", "jaan de", "hopeless", "give up", "giving up"],
        "guideline": (
            "Provide immediate non-judgmental presence, emotional warmth, and validation. "
            "Never argue, lecture, or minimize psychological pain. "
            "Gently guide the youth toward immediate supportive human connection and verified national crisis helplines (KIRAN 1800-599-0019 or Tele-MANAS 14416)."
        )
    },
    {
        "id": "who-grounding-somatic",
        "source": "WHO Adolescent Psychological First Aid",
        "title": "Acute Sensory Grounding & Somatic Calming",
        "keywords": ["panic", "anxiety", "can't breathe", "heavy", "heart racing", "overwhelmed", "saans", "ghabrahat", "shaking", "crying", "darr"],
        "guideline": (
            "Guide the youth through immediate 5-4-3-2-1 sensory grounding: identify 5 things they see, "
            "4 they can physically touch, 3 they hear, 2 they smell, and 1 slow breath they take. "
            "Suggest the Physiological Sigh: two quick inhales through the nose followed by one long, slow exhale through the mouth to rapidly reset autonomic arousal."
        )
    },
    {
        "id": "icmr-loneliness-isolation",
        "source": "ICMR Youth Counseling Guidelines",
        "title": "Social Isolation, Loneliness & Alienation",
        "keywords": ["alone", "lonely", "akela", "nobody", "friendless", "isolated", "left out", "koi nahi", "abandoned", "ignored"],
        "guideline": (
            "Validate loneliness as a universal human signal for connection rather than personal deficiency. "
            "Advise taking micro-steps toward connection: a brief casual text to an acquaintance, sitting in shared spaces, or engaging in interest-based communities. "
            "Emphasize self-compassion practices to decouple solitude from unworthiness."
        )
    },
    {
        "id": "nimhans-family-conflict",
        "source": "NIMHANS Adolescent Interpersonal Guidelines",
        "title": "Family Discord, Parental Expectations & Boundary Setting",
        "keywords": ["parents", "papa", "mummy", "family", "ghar", "expectation", "shouting", "fight", "taunt", "compare", "sharma ji"],
        "guideline": (
            "Acknowledge intergenerational cultural friction and high parental expectations common in Indian households. "
            "Encourage emotional de-escalation: taking a pause before reacting in heat. "
            "Recommend 'I-statements' (e.g., 'Jab comparisons hote hain, mujhe bohot pressure feel hota hai') over confrontational accusations. "
            "Help youth identify what is within their circle of control versus their parents' emotional responses."
        )
    },
    {
        "id": "who-emotional-regulation",
        "source": "WHO Adolescent Health & Well-being",
        "title": "Distress Tolerance & Emotional Regulation",
        "keywords": ["sad", "crying", "depressed", "hopeless", "low", "mood", "dukhi", "rona", "broken", "empty", "overthinking"],
        "guideline": (
            "Practice emotional naming: naming an emotion ('name it to tame it') reduces amygdala reactivity. "
            "Encourage non-judgmental acceptance of difficult feelings: emotions are waves that peak and subside within 90 seconds if not fed by ruminative spirals. "
            "Suggest physical transition: washing face with cold water, stepping outside, or drinking warm water."
        )
    }
]


def retrieve_relevant_guidelines(query_text: str, limit: int = 2) -> List[Dict[str, Any]]:
    """
    Retrieve relevant guideline chunks using local document RAG,
    Supabase pgvector search, and the curated knowledge base as fallback.
    Supports English, Hindi, and Hinglish queries.
    """
    if not query_text:
        return GROUNDED_KNOWLEDGE_BASE[:limit]

    # --- Priority 1: Search local document files using MiniLM ---
    try:
        from app.services.folder_rag_service import search_folder_rag
        folder_matches = search_folder_rag(query_text, limit=limit)

        if folder_matches:
            for m in folder_matches:
                if "guideline" not in m and "chunk_text" in m:
                    m["guideline"] = m["chunk_text"]

            logger.debug(
                "Retrieved %d chunks from local document folder for query '%s...'",
                len(folder_matches),
                query_text[:30]
            )
            return folder_matches

    except Exception as e:
        logger.debug("Folder RAG search skipped: %s", e)

    # --- Priority 2: Search Supabase using pgvector ---
    try:
        from app.services.folder_rag_service import search_supabase_rag

        db_results = search_supabase_rag(query_text, limit=limit)

        if db_results:
            for row in db_results:
                if "guideline" not in row and "chunk_text" in row:
                    row["guideline"] = row["chunk_text"]

            logger.debug(
                "Retrieved %d chunks from Supabase pgvector for query '%s...'",
                len(db_results),
                query_text[:30]
            )
            return db_results

    except Exception as e:
        logger.debug(
            "Supabase pgvector retrieval failed (%s); using in-memory KB.",
            e
        )

    # --- Priority 3: Curated in-memory knowledge base ---
    query_lower = query_text.lower()
    query_tokens = set(re.findall(r"\b\w+\b", query_lower))

    scored_entries = []

    for item in GROUNDED_KNOWLEDGE_BASE:
        score = 0.0

        for kw in item["keywords"]:
            if kw in query_lower:
                score += 2.0
            elif kw in query_tokens:
                score += 1.5

        if any(token in item["title"].lower() for token in query_tokens):
            score += 1.0

        if score > 0:
            scored_entries.append((score, item))

    scored_entries.sort(key=lambda x: x[0], reverse=True)

    if scored_entries:
        results = [entry[1] for entry in scored_entries[:limit]]
    else:
        results = []

    logger.debug(
        "Retrieved %d RAG in-memory chunks for query: '%s...'",
        len(results),
        query_text[:30]
    )

    return results


def build_rag_prompt_context(
    query_text: str,
    guidelines: Optional[List[Dict[str, Any]]] = None,
    limit: int = 3,
) -> str:
    """
    Format retrieved clinical guidelines into a clean prompt injection block.
    Injected into the system prompt to ground companion replies.
    """
    if guidelines is None:
        guidelines = retrieve_relevant_guidelines(query_text, limit=limit)
    if not guidelines:
        return ""

    context_lines = [
        "EVIDENCE-BASED COUNSELING GUIDELINES (WHO / NIMHANS / ICMR):",
        "Incorporate principles from these clinical guidelines gently and conversationally (do not quote verbatim):"
    ]
    for idx, g in enumerate(guidelines, 1):
        source = g.get("source", "Clinical Reference")
        title = g.get("title", "Guideline")
        text = g.get("guideline") or g.get("chunk_text") or ""
        if text:
            context_lines.append(f"{idx}. [{source} — {title}]: {text}")

    if detect_immediate_human_help(guidelines):
        context_lines.append("")
        context_lines.append(IMMEDIATE_HUMAN_HELP_PROMPT_GUIDANCE)

    return "\n".join(context_lines)
