# ARCHITECTURE.md — YUVAA Saarthi LangGraph & Clinical StateGraph Architecture

This document specifies the technical architecture, data flow, graph topology, and security invariants of **YUVAA Saarthi**.

---

## 1. High-Level Architecture Diagram

```mermaid
flowchart TD
    subgraph ClientLayer ["Client Layer (React 18 + Vite / Capacitor Android)"]
        UI_Chat["Chat Interface<br/>(MessageList, Composer, SafetyBanner)"]
        UI_Dash["Mood Dashboard<br/>(Daily Score, Recharts Trend, Streak)"]
        UI_Yusa["Yusa 3D Mascot<br/>(Three.js / React Three Fiber)"]
        UI_Checkin["One-Tap Daily Check-In<br/>(1-10 Dial + Emotion Tags)"]
        UI_Demo["Demo Mode Switcher<br/>('Rahul' Breakup Scenario)"]
    end

    subgraph FastAPILayer ["FastAPI Orchestration Gateway (v1.2.0)"]
        Router_Auth["/auth (JWT + Phone)"]
        Router_Chat["/chat & /sessions"]
        Router_Mood["/mood (Checkin & Weekly Summary)"]
        Router_Demo["/demo (Seeded Rahul Data)"]
        Router_Settings["/settings (DPDP Export & Purge)"]
    end

    subgraph LangGraphEngine ["LangGraph StateGraph Engine (backend/app/graph/)"]
        direction TB
        Node_Crisis{"1. crisis_guard<br/>(Tripwire + Semantic Risk Floor)"}
        Node_Emotion["2. emotion_analysis<br/>(Hinglish & Hyperbole Filter)"]
        Node_Mood["3. mood_scoring<br/>(1-10 Clinical Rating)"]
        Node_Cause["4. cause_inference<br/>(1-3 Hypotheses from User Words)"]
        Node_RAG["5. rag_retrieval<br/>(WHO / NIMHANS / ICMR Guidelines)"]
        Node_Assessment["6. assessment_dialogue<br/>(PHQ-9/GAD-7 & Breakup Flow)"]
        Node_Referral["7. referral_router<br/>(Mild/Mod/Severe Care Routing)"]
        Node_Response["8. response_composer<br/>(Warmth, Confirmation Question, Micro-steps)"]
        Node_Memory["9. memory_writer<br/>(Persists state to DB & Thread Memory)"]
        Node_Escalation["10. escalation_node<br/>(Abuse Bypass & Audit Log)"]

        Node_Crisis -- "risk_level == 'high'" --> Node_Escalation
        Node_Crisis -- "risk_level != 'high'" --> Node_Emotion
        Node_Emotion --> Node_Mood
        Node_Mood --> Node_Cause
        Node_Cause --> Node_RAG
        Node_RAG --> Node_Assessment
        Node_Assessment --> Node_Referral
        Node_Referral --> Node_Response
        Node_Response --> Node_Memory

        Node_Escalation --> HITLInterrupt[["HUMAN-IN-THE-LOOP<br/>Interrupt Before Call"]]
        HITLInterrupt --> BlandAI["Bland AI Telephony<br/>(DRY-RUN / Live)"]
    end

    subgraph PersistenceLayer ["Persistence & External Services"]
        Supabase_DB[("Supabase PostgreSQL<br/>- users<br/>- sessions<br/>- messages<br/>- mood_logs<br/>- risk_events<br/>- alert_attempts")]
        Checkpointer[("MemorySaver / Postgres Checkpointer<br/>(Cross-Session State)")]
        LLM_Gemini["Google Gemini 2.5/3.8 Flash<br/>(Primary Model)"]
        LLM_Groq["Groq Cloud Llama-3.3-70B<br/>(Fallback Model)"]
        Mock_LLM["Offline Local Mock Engine<br/>(Zero-Key Fallback)"]
    end

    UI_Chat --> Router_Chat
    UI_Dash --> Router_Mood
    UI_Checkin --> Router_Mood
    UI_Demo --> Router_Demo

    Router_Chat --> LangGraphEngine
    LangGraphEngine --> Checkpointer
    LangGraphEngine --> Supabase_DB
    LangGraphEngine -.-> LLM_Gemini
    LangGraphEngine -.-> LLM_Groq
    LangGraphEngine -.-> Mock_LLM
```

---

## 2. Typed State Definition (`YuvaSaarthiState`)

The state dictionary is typed and shared across all 10 nodes:

```python
from typing import TypedDict, List, Dict, Any, Optional

class YuvaSaarthiState(TypedDict):
    user_id: str
    session_id: str
    messages: List[Dict[str, str]]
    current_input: str
    emotion: str                    # sad, anxious, lonely, overwhelmed, normal, etc.
    mood_score: int                 # 1 to 10
    risk_level: str                 # none, low, medium, high
    risk_category: str              # none, self_harm, abuse, distress
    risk_rationale: str
    likely_causes: List[Dict[str, Any]] # [{"factor": str, "confidence": float}]
    retrieved_context: List[str]    # Clinical guidelines
    assessment_state: Dict[str, Any]# Natural PHQ-9/GAD-7 dialogue tracking
    breakup_or_grief_flow: Dict[str, Any] # Acknowledge & move forward flow
    referral: Dict[str, Any]        # {"tier": str, "recommendation": str, "resource": str}
    response: str                   # Final response text
    requires_escalation: bool       # High risk flag
    escalation_interrupted: bool    # Human-in-the-loop flag
    confirmation_question: str      # "Does this sound right to you?"
    action_taken: str               # call_placed, routed_to_helpline, logged_only
    degraded: bool                  # Offline fallback indicator
```

---

## 3. Node Specifications & Invariants

| Node | Purpose | Execution Speed | Invariant |
|---|---|---|---|
| **`crisis_guard`** | Pre-filter regex + instant classification. Detects self-harm, suicide, violence. | <50ms | Always runs FIRST. Cannot be bypassed. |
| **`emotion_analysis`** | Extracts nuanced emotion from Hinglish/English. Filters colloquial hyperbole (*"mar jaunga"*) from real crisis. | ~200ms | Context-aware emotional parsing. |
| **`mood_scoring`** | Calculates holistic 1–10 score from user cues and previous turns. | Fast | Integer 1–10 matching clinical severity bands. |
| **`cause_inference`** | Detects 1–3 contributing stressors from user's words. | Fast | Formulated strictly as **hypotheses**, never clinical diagnoses. |
| **`rag_retrieval`** | Injects evidence-based guidance from WHO, NIMHANS, and ICMR. | ~100ms | Non-prescriptive, supportive principles. |
| **`assessment_dialogue`** | Manages PHQ-9 / GAD-7 natural check-ins and breakup recovery milestones. | Fast | Formulates plain-language summary and validation request. |
| **`referral_router`** | Routes to Self-Help (6–7), Campus Counsellor (4–5), Psychiatrist (2–3), or Crisis (1). | Deterministic | Never claims replacement for professional care. |
| **`response_composer`** | Generates empathetic Hinglish/English reply with confirmation question and micro-actions. | ~400ms | Warm, non-cliché, peer tone adhering to `PERSONA.md`. |
| **`memory_writer`** | Persists messages, updates `mood_logs` and session summaries. | Async / DB | Thread-safe cross-session continuity. |
| **`escalation_node`** | Evaluates Rule §3.4a (abuse bypass) and initiates human-in-the-loop interrupt before Bland AI call. | Fast | Abuse cases never call parents. Dry-run by default. |

---

## 4. Database Schema Extensions

### `mood_logs` Table
```sql
CREATE TABLE IF NOT EXISTS mood_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    session_id UUID REFERENCES sessions(id) ON DELETE SET NULL,
    score INT NOT NULL CHECK (score BETWEEN 1 AND 10),
    emotion TEXT NOT NULL,
    contributing_factors JSONB DEFAULT '[]'::jsonb,
    source TEXT NOT NULL CHECK (source IN ('chat', 'one_tap')),
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT timezone('utc', now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_mood_logs_user_created 
    ON mood_logs(user_id, created_at DESC);
```

