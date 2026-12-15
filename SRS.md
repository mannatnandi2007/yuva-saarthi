# Software Requirements Specification (SRS)
## Yuva Saarthi — Youth Mental Wellness, Safety Monitoring & Emotional Support Platform

**Document Version:** 3.0.0  
**Date:** 2026-12-07  
**Project:** Yuva Saarthi (`yuva_saarthi`)

---

## 1. Introduction

### 1.1 Purpose
This Software Requirements Specification (SRS) defines the functional, non-functional, safety, privacy, and deployment requirements for **Yuva Saarthi**, an India-first AI-powered emotional support and early-intervention platform for teenagers and college students (ages 13–24).

> **Core Value Proposition:** A safe, private space to talk, understand what you're feeling, connect with real human support when needed, and figure out your next step.

### 1.2 Scope
The Yuva Saarthi platform consists of:
1. **Personalized AI Conversation (English & Hinglish):** Contextual, non-robotic emotional support powered by a live LLM cascade (`gemini-3.8-flash` primary, `gemini-3.5-flash-lite` fallback, Groq `qwen/qwen3.8-27b` fallback, and deterministic local Hinglish fallback) orchestrated through LangGraph (`StateGraph`).
2. **Real RAG Grounding & Immediate Human Help:** Semantic retrieval over curated WHO and ICMR mental wellness documents (`docs/rag_documents/`) using `all-MiniLM-L6-v2` embeddings (`0.25` cosine similarity threshold) and Supabase `pgvector`. Case-insensitive, whitespace-tolerant detection of `Immediate Human Help` triggers dedicated human-support recommendations and structured `requires_human_support` API fields.
3. **Safety Monitoring & Bilingual SMSGate Cloud Alerts:** Multi-level safety classification (`critical`, `high`, `elevated`, `support_required`, `normal`) combining deterministic rules, multi-turn pattern analysis, and AI classification. Dispatches privacy-preserving **English + Hindi** SMS alerts via **SMSGate Cloud** (`https://api.sms-gate.app/3rdparty/v1/messages`) only to explicitly authorized trusted contacts, without automated voice calling.
4. **Simple Mood Check-in & Weekly Clinical Analytics:** 1–10 rating, emotion tags, and notes with database/session persistence and 7-day trend synthesis.
5. **Practical Wellness Tools:** 5-4-3-2-1 sensory grounding, 4-4-6 breathing pacer, and context-specific next steps synced from chat.
6. **Calm, Responsive Web & Android UI:** Liquid Glass and soft-neumorphism design system with Royal Blue (`#4169E1`) light and deep-navy dark themes, fluid View Transition morphing, and Capacitor Android support.

### 1.3 Definitions & Acronyms
| Term | Definition |
| :--- | :--- |
| **SRS** | Software Requirements Specification |
| **RAG** | Retrieval-Augmented Generation |
| **DPDP Act** | Digital Personal Data Protection Act (India) |
| **SMSGate Cloud** | Android SIM-backed HTTP SMS gateway used for privacy-preserving trusted-contact safety alerts |
| **Rule §3.4a** | Abuse-routing safeguard ensuring domestic abuse disclosures never trigger alerts to household/parent/guardian contacts |

---

## 2. Overall Description

### 2.1 System Architecture
- **Frontend (`frontend/`):** React 18 + Vite SPA with Capacitor 8 (`@capacitor/core`, `@capacitor/app`, `@capacitor/preferences`, `@capacitor/status-bar`). Configured for Vercel static hosting (`frontend/vercel.json`) and LAN testing (`API_BASE_URL` resolved dynamically from `window.location.hostname`).
- **Backend (`backend/`):** FastAPI (`app/main.py`, v2.0.0) running a 10-node LangGraph `StateGraph`, `httpx` async LLM clients (`gemini-3.8-flash` → `gemini-3.5-flash-lite` → Groq `qwen/qwen3.8-27b` → deterministic Hinglish fallback), `sentence-transformers` (`all-MiniLM-L6-v2`) RAG retriever, centralized Safety Monitor, Alert Manager, and SMSGate Cloud client.
- **Database (`supabase/migrations/`):** Supabase PostgreSQL + `pgvector` schema with graceful in-memory fallback when offline.

### 2.2 User Classes
1. **Student / Youth User:** Chats in English or Hinglish, logs mood check-ins, uses grounding/breathing tools, configures trusted contacts and SMS consent, and manages DPDP data export/deletion.
2. **Trusted Contact:** Designated during sign-up or in Settings with relationship category (`Guardian`, `Parent`, `Friend`, `Sibling`, `Mentor`, `Psychiatrist`), E.164 phone number, and explicit per-contact alert authorization (`critical`, `high`, `elevated`).

### 2.3 Constraints & Clinical Boundaries
- The system **must never** diagnose medical conditions or prescribe medication.
- The system **must never** place automated outbound voice calls (all Bland AI / Twilio / OpenLine calling integrations are removed).
- The system **must never** include private chat transcripts, exact user messages, or AI diagnoses in SMS alerts.
- The system **must never** notify `Parent` or `Guardian` contacts when domestic abuse is detected (Rule §3.4a).
- The system **must never** fabricate RAG source attributions when no relevant chunks pass the similarity threshold.

---

## 3. LangGraph Workflow & State (`backend/app/graph/`)

### 3.1 Typed State (`YuvaSaarthiState` in `state.py`)
- **Conversation:** `user_id`, `session_id`, `messages`, `current_input`
- **Assessment:** `emotion`, `mood_score` (`1–10`), `likely_causes` (1–3 hypotheses)
- **Safety:** `risk_level` (`none | low | medium | high`), `risk_category` (`none | self_harm | abuse | distress`), `risk_rationale`, `requires_escalation`, `escalation_interrupted`, `action_taken` (`routed_to_helpline | logged_only`)
- **Guidance & Output:** `retrieved_context`, `immediate_human_help`, `requires_human_support`, `support_level`, `human_support_recommendation`, `assessment_state`, `breakup_or_grief_flow`, `referral`, `forward_plan`, `confirmation_question`, `response`, `heading`, `degraded`, `llm_provider`

### 3.2 Nodes & Conditional Routing (`workflow.py`, `nodes.py`)
1. `crisis_guard` *(Always first from `START`)*: Evaluates high-recall English/Hinglish tripwires, hyperbole filters, and contextual LLM classification.
   - Conditional edge `route_after_crisis_guard`: `risk_level == "high"` routes in **1 step** to `escalation_node` → `END`.
2. `emotion_analysis` → `mood_scoring` → `cause_inference` → `rag_retrieval` → `assessment_dialogue` → `referral_router` → `response_composer` → `memory_writer` → `END`.
3. `escalation_node`: Enforces Rule §3.4a abuse bypass, surfaces verified Indian helplines (`Tele-MANAS 14416`, `KIRAN 1800-599-0019`, `Childline 1098`, `Emergency 112`), sets `requires_human_support=True` and `action_taken="routed_to_helpline"`, and sets `degraded=False` (`llm_provider="safety_guard"`).

---

## 4. Functional Requirements

### 4.1 Conversational AI Support (`POST /chat`)
- **FR-1.1:** Support natural English and Hinglish conversation with multi-turn history (last 12 turns) and cross-session rolling summaries.
- **FR-1.2:** Generate empathetic, situation-specific responses via `gemini-3.8-flash` (fallback `gemini-3.5-flash-lite` and Groq `qwen/qwen3.8-27b`).
- **FR-1.3:** Frame inferred causes as hypotheses (`likely_causes`) and ask a plain-language confirmation question rather than diagnosing.
- **FR-1.4:** Suggest 1–2 realistic micro-steps (`forward_plan`) synced to Wellness Tools.

### 4.2 Retrieval-Augmented Generation & Immediate Human Help (`rag_service.py`, `folder_rag_service.py`)
- **FR-2.1:** Extract, chunk, and embed documents in `docs/rag_documents/` (`ICMR_Anxiety_and_OCD.pdf`, `ICMR_Depression.pdf`, `WHO_Doing_What_Matters_in_Times_of_Stress.pdf`, `WHO_Psychological_First_Aid.pdf`, `WHO_Psychological_Self_Help_Interventions.pdf`).
- **FR-2.2:** Filter chunks below cosine similarity `0.25` and support `POST /rag/ingest`, `POST /rag/retrieve`, `GET /rag/files`, and `POST /rag/scan`.
- **FR-2.3:** Detect `Immediate Human Help` (case-insensitive, whitespace-tolerant) in retrieved document titles/categories, triggering dedicated human-support responses (including offline fallback) and rendering a prominent **Immediate Human Help** card in `MessageBubble.jsx`.

### 4.3 Safety Monitoring & Bilingual SMSGate Alerts (`safety_monitor.py`, `conversation_analyzer.py`, `sms_service.py`, `alert_manager.py`)
- **FR-3.1:** Classify messages across `critical`, `high`, `elevated`, `support_required`, and `normal` while filtering figurative expressions (e.g. *"this exam is killing me"*) and academic discussions.
- **FR-3.2:** Analyze multi-turn patterns (`conversation_analyzer.py`) for persistent hopelessness/isolation without falsely flagging rapid messaging.
- **FR-3.3:** Dispatch bilingual (**English + Hindi**) privacy-preserving SMS alerts via **SMSGate Cloud** only when `SMSGATE_ENABLED=true`, `sms_alerts_enabled=true`, and the contact has `is_authorized=true` for that risk level.
- **FR-3.4:** Enforce per-user cooldowns, idempotency, critical escalation override (a new `critical` alert is never suppressed by a prior lower-level alert), and Rule §3.4a abuse bypass.
- **FR-3.5:** Log every SMS attempt in `safety_alert_logs` with masked phone numbers and delivery status (`queued`, `sent`, `delivered`, `failed`, `disabled`).

### 4.4 Mood Check-in & Clinical Sharing (`mood.py`, `share.py`)
- **FR-4.1:** Submit 1–10 mood ratings, emotion tags, and notes (`POST /mood/checkin`, `GET /mood/history`, `GET /mood/weekly-summary`).
- **FR-4.2:** Support optional psychiatrist-shareable summary links (`POST /share/summary/generate`, `POST /share/summary`, `GET /share`, `DELETE /share/{share_id}`).

### 4.5 Practical Wellness Tools (`WellnessTools.jsx`)
- **FR-5.1:** Interactive 5-4-3-2-1 sensory grounding stepper.
- **FR-5.2:** Interactive 4-4-6 guided breathing pacer.
- **FR-5.3:** Personalized "Next Steps" list populated from `forward_plan`.

### 4.6 Authentication, Trusted Contacts & DPDP Settings (`auth.py`, `safety.py`, `settings.py`)
- **FR-6.1:** Sign up (`POST /auth/signup`) with E.164 mobile number and at least one trusted contact (auto-enabling `sms_alerts_enabled` and `share_first_name_in_alerts` with full controls in Settings), duplicate/self-number validation, and HS256 JWT tokens.
- **FR-6.2:** User-scoped Trusted Contact CRUD (`GET/POST /safety/contacts`, `PUT/DELETE /safety/contacts/{id}`), preferences (`GET/PUT /safety/preferences`), alert history (`GET /safety/alerts`), and gateway health (`GET /safety/gateway-status`).
- **FR-6.3:** Export user data as JSON (`GET /settings/export-data`) and permanently delete user data (`POST /settings/delete-data`).

---

## 5. UI/UX & Theme Requirements

- **Light Mode (`tokens.css`):** Background `#FFFFFF`, Secondary Surface `#F5F8FF`, Border `#E4EAF5`, Primary Royal Blue `#4169E1`, Deep Blue `#2447B8`, Text `#172033`, Muted `#68758B`.
- **Dark Mode:** Background `#0D1322`, Card Surface `#141C30`, Secondary Surface `#1B2640`, Border `#253352`, Primary `#5B82F6`, Text `#EEF3FF`, Muted `#98A6C4`.
- Theme preference persists in `localStorage` (`yuva_theme`), uses View Transition circular reveal, and honors `@media (prefers-reduced-motion: reduce)`.

---

## 6. External Interfaces

### 6.1 Backend API Endpoints (`backend/app/main.py`)
- **Health:** `GET /`, `GET /health/llm`, `GET /health/db`
- **Auth & Users:** `POST /auth/signup`, `POST /auth/login`, `POST /auth/verify`, `GET /users/me`, `GET /contacts`
- **Chat & Sessions:** `POST /chat`, `GET /sessions`, `POST /sessions`, `DELETE /sessions/{session_id}`, `DELETE /sessions`, `POST /chat/sessions/batch-delete`, `GET /chat/history/{session_id}`, `DELETE /chat/history/{session_id}`, `GET /sessions/{session_id}/messages`
- **Safety & SMSGate:** `GET/POST /safety/contacts`, `PUT/DELETE /safety/contacts/{contact_id}`, `GET/PUT /safety/preferences`, `GET /safety/alerts`, `GET /safety/gateway-status`, `POST /safety/test-sms`, `POST /risk/check`
- **Mood, RAG, Share & Privacy:** `POST /mood/checkin`, `GET /mood/weekly-summary`, `GET /mood/history`, `POST /rag/ingest`, `POST /rag/retrieve`, `GET /rag/files`, `POST /rag/scan`, `POST /share/summary/generate`, `POST /share/summary`, `GET /share`, `DELETE /share/{share_id}`, `GET /settings/export-data`, `POST /settings/delete-data`

### 6.2 Database Tables (`supabase/migrations/`)
`users`, `emergency_contacts`, `sessions`, `messages`, `mood_logs`, `risk_events`, `safety_alert_logs`, `rag_documents`.

---

## 7. Deployment & Verification
- **Backend:** [render.yaml](file:///c:/Users/nandi/Desktop/Projects/yuva_saarthi/render.yaml) (`uvicorn app.main:app --host 0.0.0.0 --port $PORT`, health check `/`).
- **Frontend:** [frontend/vercel.json](file:///c:/Users/nandi/Desktop/Projects/yuva_saarthi/frontend/vercel.json) (`npm run build` → `dist/`, SPA rewrite).
- **Verification:**
  - `.\backend\.venv\Scripts\python.exe -m pytest backend\tests\test_safety_smsgate.py backend\tests\test_immediate_human_help.py backend\tests\test_escalation_loop.py -v`
  - `cd frontend; npm run build`
