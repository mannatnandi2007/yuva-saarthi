# Software Requirements Specification (SRS)
## Yuva Saarthi — Youth Mental Wellness & Emotional Support MVP

**Document Version:** 2.0.0 (Post-Rescue MVP)  
**Date:** 2026-12-02  
**Project:** Yuva Saarthi (`yuva_saarthi`)  

---

## 1. Introduction

### 1.1 Purpose
This Software Requirements Specification (SRS) defines the functional, non-functional, safety, privacy, and deployment requirements for **Yuva Saarthi**, an AI-powered emotional support companion for Indian youth and college students.

> **Core Value Proposition:** A safe space to talk, understand what you're feeling, and figure out your next step.

### 1.2 Scope
The Yuva Saarthi MVP consists of:
1. **Personalized AI Conversation (English & Hinglish):** Contextual, non-robotic emotional support powered by a live LLM cascade (Gemini primary, Groq fallback) orchestrated through LangGraph (`StateGraph`).
2. **Real RAG Grounding:** Semantic retrieval over curated WHO and ICMR mental wellness documents (`docs/rag_documents/`) using `all-MiniLM-L6-v2` embeddings with a `0.25` cosine similarity relevance threshold and Supabase `pgvector` support.
3. **Crisis Tripwire & Escalation:** Hybrid keyword + LLM risk evaluation on every incoming message, 1-step conditional bypass to `escalation_node`, verified Indian helpline surfacing (`14416`, `1800-599-0019`, `1098`, `112`), and honest dry-run vs. live Bland AI calling (`ENABLE_REAL_CALLS=false` by default).
4. **Simple Mood Check-in & Real History:** 1–10 rating, optional emotion, and optional note with real database/session persistence and a 7-day trend shown only when actual data exists.
5. **Practical Wellness Tools:** 5-4-3-2-1 sensory grounding, a 4-4-6 breathing pacer, and context-specific next steps from chat.
6. **Calm, Responsive Web & Android UI:** Collapsible sidebar navigation, Royal Blue (`#4169E1`) light and deep-navy dark themes with fluid circular View Transition morphing, and Capacitor Android support.

### 1.3 Definitions & Acronyms
| Term | Definition |
| :--- | :--- |
| **SRS** | Software Requirements Specification |
| **RAG** | Retrieval-Augmented Generation |
| **DPDP Act** | Digital Personal Data Protection Act (India) |
| **Dry-Run Mode** | Default safe mode (`ENABLE_REAL_CALLS=false`) that logs escalation events as `escalation_simulated` without placing outbound phone calls |

---

## 2. Overall Description

### 2.1 System Architecture
- **Frontend (`frontend/`):** React 18 + Vite SPA with Capacitor 8 (`@capacitor/core`, `@capacitor/app`, `@capacitor/preferences`, `@capacitor/status-bar`). Configured for Vercel static hosting (`frontend/vercel.json`).
- **Backend (`backend/`):** FastAPI (`app/main.py`, v1.2.0) running a 10-node LangGraph `StateGraph`, `httpx` async LLM clients (Gemini -> Groq -> local degraded fallback), `sentence-transformers` (`all-MiniLM-L6-v2`) RAG retriever, and Bland AI telephony service. Configured for Render (`render.yaml`).
- **Database (`supabase/migrations/`):** Supabase PostgreSQL + `pgvector` schema with automatic in-memory fallback when Supabase is unreachable or unconfigured.

### 2.2 User Classes
1. **Student / Youth User:** Chats in English or Hinglish, logs mood check-ins, uses grounding/breathing tools, and manages privacy/data export.
2. **Emergency Contact / Guardian:** Designated during signup with explicit consent; contacted only when high-risk escalation triggers and `ENABLE_REAL_CALLS=true`.

### 2.3 Constraints & Clinical Boundaries
- The system **must never** diagnose medical conditions or prescribe medication.
- The system **must never** claim a real phone call was placed when `ENABLE_REAL_CALLS=false`.
- The system **must never** fabricate RAG source attributions when no relevant document chunks pass the similarity threshold.
- Demo/test routes (`ENABLE_DEMO_ROUTES`) are disabled by default in production (`backend/app/config.py`).

---

## 3. LangGraph Workflow & State (`backend/app/graph/`)

### 3.1 Typed State (`YuvaSaarthiState` in `state.py`)
- **Conversation:** `user_id`, `session_id`, `messages`, `current_input`
- **Assessment:** `emotion`, `mood_score` (`1–10`), `likely_causes` (1–3 hypotheses)
- **Safety:** `risk_level` (`none | low | medium | high`), `risk_category` (`none | self_harm | abuse | distress`), `risk_rationale`, `requires_escalation`, `escalation_interrupted`, `action_taken`
- **Guidance & Output:** `retrieved_context`, `assessment_state`, `breakup_or_grief_flow`, `referral`, `forward_plan`, `confirmation_question`, `response`, `heading`, `degraded`, `llm_provider`

### 3.2 Nodes & Conditional Routing (`workflow.py`, `nodes.py`)
1. `crisis_guard` *(Always first from `START`)*: Checks explicit self-harm/abuse terms before benign colloquial hyperbole filters, then runs contextual LLM classification.
   - Conditional edge `route_after_crisis_guard`: `risk_level == "high"` routes in **1 step** to `escalation_node` -> `END`.
2. `emotion_analysis` -> `mood_scoring` -> `cause_inference` -> `rag_retrieval` -> `assessment_dialogue` -> `referral_router` -> `response_composer` -> `memory_writer` -> `END`.
3. `escalation_node`: Enforces §3.4a abuse bypass (never alerts personal contacts in domestic abuse), surfaces Indian helplines, logs audit records, and sets `action_taken` to `"escalation_simulated"` in dry-run mode or `"call_placed"` only if a live Bland AI call actually succeeded.

---

## 4. Functional Requirements

### 4.1 Conversational AI Support (`POST /chat`)
- **FR-1.1:** Support natural English and Hinglish conversation while preserving multi-turn history (last 12 turns) and cross-session rolling summaries.
- **FR-1.2:** Dynamically generate empathetic, situation-specific responses via Gemini (`gemini-2.5-flash`) with Groq fallback (`qwen/qwen3.8-27b`), never hardcoding canned replies as live AI.
- **FR-1.3:** Frame inferred causes as hypotheses (`likely_causes`) and ask a plain-language confirmation question rather than diagnosing.
- **FR-1.4:** Suggest 1–2 realistic micro-steps (`forward_plan`) that also sync to the Wellness Tools "Next Steps" view.

### 4.2 Retrieval-Augmented Generation (`folder_rag_service.py`, `rag_service.py`)
- **FR-2.1:** Extract, chunk, and embed documents in `docs/rag_documents/` (`ICMR_Anxiety_and_OCD.pdf`, `ICMR_Depression.pdf`, `WHO_Doing_What_Matters_in_Times_of_Stress.pdf`, `WHO_Psychological_First_Aid.pdf`, `WHO_Psychological_Self_Help_Interventions.pdf`).
- **FR-2.2:** Load `all-MiniLM-L6-v2` with `local_files_only=True` first to avoid offline startup hangs, and filter chunks below cosine similarity `0.25`.
- **FR-2.3:** Support `POST /rag/ingest`, `POST /rag/retrieve`, `GET /rag/files`, and `POST /rag/scan`.

### 4.3 Crisis Detection & Escalation (`crisis_guard_node`, `/risk/check`, `/escalation/trigger`)
- **FR-3.1:** Screen every message for suicidal ideation, self-harm, severe distress, and abuse without flagging benign colloquial idioms.
- **FR-3.2:** Immediately interrupt normal chat generation on high risk and display clickable Indian helpline links (`Tele-MANAS 14416`, `KIRAN 1800-599-0019`, `Childline 1098`, `Emergency 112`).
- **FR-3.3:** Dispatch Bland AI sequential escalation only when `ENABLE_REAL_CALLS=true` and valid `BLAND_AI_KEY` + consented contacts exist; otherwise log dry-run status transparently.

### 4.4 Mood Check-in (`POST /mood/checkin`, `GET /mood/history`, `GET /mood/weekly-summary`)
- **FR-4.1:** Allow users to submit a 1–10 mood rating, optional emotion tag, and optional note.
- **FR-4.2:** Display real history and a 7-day bar trend only when `total_entries > 0`; otherwise render an informative empty state.

### 4.5 Practical Wellness Tools (`WellnessTools.jsx`)
- **FR-5.1:** Interactive 5-4-3-2-1 sensory grounding stepper.
- **FR-5.2:** Interactive 4-4-6 guided breathing pacer with animated rhythm.
- **FR-5.3:** Personalized "Next Steps" list populated from the latest chat response's `forward_plan`.

### 4.6 Authentication, Chat History & Settings
- **FR-6.1:** Sign up (`POST /auth/signup`) with inline DPDP consent and emergency contact, sign in (`POST /auth/login`), and JWT session persistence.
- **FR-6.2:** Collapsible sidebar (`Sidebar.jsx`) containing only: **New Chat**, **Mood Check-in**, **Wellness Tools**, **Settings**, **Chat History** (open/delete sessions), **Appearance Toggle**, and **Account/Logout**.
- **FR-6.3:** Export user data as JSON (`GET /settings/export-data`) and permanently delete user data (`POST /settings/delete-data`).

---

## 5. UI/UX & Theme Requirements

### 5.1 Design Tokens (`frontend/src/styles/tokens.css`)
- **Light Mode:** Background `#FFFFFF`, Secondary Surface `#F5F8FF`, Border `#E4EAF5`, Primary Royal Blue `#4169E1`, Deep Blue `#2447B8`, Text `#172033`, Muted `#68758B`.
- **Dark Mode:** Background `#0D1322`, Card Surface `#141C30`, Secondary Surface `#1B2640`, Border `#253352`, Primary `#5B82F6`, Text `#EEF3FF`, Muted `#98A6C4`.

### 5.2 Motion & Accessibility (`frontend/src/index.css`, `useTheme.js`)
- Light/Dark preference persists in `localStorage` (`yuva_theme`), defaults to OS preference on first visit, and loads synchronously in `index.html` before first paint.
- Theme toggling triggers a ~520ms circular fluid reveal (`::view-transition-new(root)`) originating from the toggle button.
- Subtle squash-and-stretch on buttons and staged fluid entrances on pages/bubbles, strictly honoring `@media (prefers-reduced-motion: reduce)`.

---

## 6. External Interfaces

### 6.1 Backend API Endpoints (`backend/app/main.py`)
- **Health:** `GET /`, `GET /health/llm`
- **Auth & Users:** `POST /auth/signup`, `POST /auth/login`, `POST /auth/verify`, `GET /users/me`, `GET /contacts`
- **Chat & Sessions:** `POST /chat`, `GET /sessions`, `POST /sessions`, `DELETE /sessions/{session_id}`, `DELETE /sessions`, `POST /chat/sessions/batch-delete`, `GET /chat/history/{session_id}`, `DELETE /chat/history/{session_id}`, `GET /sessions/{session_id}/messages`
- **Mood:** `POST /mood/checkin`, `GET /mood/weekly-summary`, `GET /mood/history`
- **Safety & RAG:** `POST /risk/check`, `POST /escalation/trigger`, `POST /rag/ingest`, `POST /rag/retrieve`, `GET /rag/files`, `POST /rag/scan`
- **Privacy:** `GET /settings/export-data`, `POST /settings/delete-data`

### 6.2 Database Tables (`supabase/migrations/`)
`users`, `emergency_contacts`, `sessions`, `messages`, `mood_logs`, `risk_events`, `alert_attempts`, `rag_documents`.

---

## 7. Deployment & Verification

### 7.1 Deployment Configuration
- **Backend:** [render.yaml](file:///c:/Users/nandi/Desktop/Projects/yuva_saarthi/render.yaml) (`uvicorn app.main:app --host 0.0.0.0 --port $PORT`, health check `/`).
- **Frontend:** [frontend/vercel.json](file:///c:/Users/nandi/Desktop/Projects/yuva_saarthi/frontend/vercel.json) (`npm run build` -> `dist/`, SPA rewrite).
- **Environment Templates:** [backend/.env.example](file:///c:/Users/nandi/Desktop/Projects/yuva_saarthi/backend/.env.example) and [frontend/.env.example](file:///c:/Users/nandi/Desktop/Projects/yuva_saarthi/frontend/.env.example) (`VITE_API_BASE_URL`).

### 7.2 Verification Criteria
- `backend\.venv\Scripts\python.exe -m pytest tests/test_langgraph_pipeline.py -v` passes all 12 tests.
- `cd frontend; npm run build` produces `dist/` cleanly with zero errors.
- Active `SUPABASE_URL`, `SUPABASE_KEY`, `GEMINI_API_KEY` / `GROQ_API_KEY`, `JWT_SECRET`, and `VITE_API_BASE_URL` are set in production environment variables.
