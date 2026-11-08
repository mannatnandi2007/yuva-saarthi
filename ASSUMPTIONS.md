# ASSUMPTIONS & DESIGN DECISIONS — YUVAA Saarthi

This document records architectural decisions, default configurations, and practical assumptions made during the autonomous build of YUVAA Saarthi.

---

## 1. LLM Models & Mock Fallback
- **Primary Model:** Google Gemini (`gemini-2.5-flash` / `gemini-3.8-flash`) via `GEMINI_API_KEY`.
- **Fallback Model:** Groq Cloud (`llama-3.3-70b-versatile` or `qwen/qwen3.8-27b`) via `GROQ_API_KEY`.
- **Offline / Zero-Key Mock Fallback:** If neither API key is provided, or if network/quota is exhausted, the application runs on a deterministic, high-quality local mock engine. Every feature (mood scoring 1-10, cause inference, PHQ-9/GAD-7 dialogue, referral routing, breakup healing, and crisis escalation) works 100% locally for development, offline demos, and grading.

## 2. Telephony & Outbound Calls (Bland AI)
- **Default Mode:** `ENABLE_REAL_CALLS=false` (DRY-RUN mode).
- In dry-run mode, all outbound call triggers are safely simulated and logged to the `alert_attempts` audit table without spending telephony credits or dialing phone numbers.
- Setting `ENABLE_REAL_CALLS=true` and configuring `BLAND_AI_KEY` enables live outbound phone calls.
- **Rule §3.4a (Abuse Bypass):** Under domestic violence or abuse disclosures, personal emergency contacts are **never** called, regardless of `ENABLE_REAL_CALLS`. In-app emergency helpline guidance (Childline 1098 & KIRAN) is provided instead.

## 3. LangGraph & State Persistence
- **StateGraph:** Orchestrates all conversation turns with typed state `YuvaSaarthiState`.
- **Checkpointer:** `MemorySaver` (in-memory) is used as the default thread-safe checkpointer with fallback persistence to Supabase `sessions` and `messages` tables. This guarantees instant cross-session memory without requiring a dedicated remote Redis or Postgres replication instance.
- **Human-in-the-Loop Interrupt:** Before triggering an outbound emergency contact call, the graph exposes an interruption flag (`escalation_interrupted=True`). The user is given an in-app de-escalation / helpline interface to confirm or cancel the alert.

## 4. Psychiatrist-Recommended Clinical Framework
- **Non-Diagnostic Principle:** The application strictly acts as an empathetic well-being companion, **never** a licensed medical diagnostician or psychiatrist.
- **Cause Inference:** Always phrased as an open hypothesis (e.g. *"It sounds like the exam pressure and hostel distance might be weighing on you. Does this resonate?"*), never a clinical diagnosis.
- **PHQ-9 / GAD-7 Adaptation:** Clinical criteria (sleep disruption, anhedonia, excessive worry, fatigue) are translated into warm, conversational Hinglish/English questions without clinical intimidation.
- **Confirmation Invariant:** Every assessment summary asks the user: *"Does this sound right to you?"* to foster emotional self-awareness and agency.
- **Mood Grading (1–10):**
  - **8–10:** Optimal / Good (celebrate, reinforce positive habits)
  - **6–7:** Mild Distress (self-help: 5-4-3-2-1 grounding, Pomodoro, sleep hygiene)
  - **4–5:** Moderate Distress (campus counsellor / student well-being cell referral)
  - **2–3:** Severe / Persistent (psychiatrist / clinical helpline: Tele-MANAS, KIRAN)
  - **1:** Acute Crisis (immediate crisis escalation + verified national helplines)

## 5. Verified Indian Crisis Helplines
All national crisis numbers have been verified according to the Ministry of Health & Family Welfare (MoHFW) and Dept of Empowerment of Persons with Disabilities:
- **Tele-MANAS:** `14416` or `1800-891-4416` (24x7, Toll-Free, Comprehensive Mental Health Care)
- **KIRAN Mental Health Helpline:** `1800-599-0019` (24x7, 13 Languages, Govt of India)
- **Childline / POCSO Support:** `1098` (Emergency Helpline for youth and minors)
- **National Emergency Number:** `112` (Police, Ambulance, Fire)

## 6. Privacy & DPDP Act Compliance
- **Data Minimization:** Only conversation history, user preferences, emergency contacts, and mood entries are stored.
- **Consent:** Explicit consent collected at signup detailing when emergency contacts may be alerted.
- **Right to Erasure & Export:** `POST /settings/delete-data` purges all user data; `GET /settings/export-data` exports a machine-readable JSON archive.

## 7. Demo Mode & Rahul Scenario
- A dedicated **Demo Mode** banner is available on every page.
- One-click **"Load Rahul Scenario"** pre-seeds:
  - User: Rahul (20, college student, Engineering)
  - Recent event: Breakup after a 2-year relationship, living in a college hostel, feeling lonely and unable to concentrate
  - Mood score: 3/10 (Persistent sadness & isolation)
  - Causes: Breakup grief, social withdrawal, loss of daily routine
  - Flow: Acknowledge & move-forward roadmap with campus counseling referral

