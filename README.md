# Yuva Saarthi — India-First AI Youth Well-Being Platform

**Yuva Saarthi** ("Youth Companion") is an India-first AI youth mental well-being and crisis intervention web application designed specifically for college students and teenagers (ages 13–24).

The platform combines empathetic conversational support, psychiatrist-designed self-assessment and daily grading, proactive clinical safeguards, natural code-switched Hinglish dialogue, a Liquid Glass conversational support system (Yuva Saarthi AI Assistant), and privacy-first Immediate Human Help recommendations with verified Indian helplines.

---

## ⚡ Quickstart in Under 5 Commands

Run the entire application locally with full offline resilience and mock fallbacks:

```powershell
# 1. Activate backend environment & install dependencies
.\backend\.venv\Scripts\Activate.ps1; pip install -r backend\requirements.txt

# 2. Install frontend dependencies
cd frontend; npm install; cd ..

# 3. Copy environment configuration (pre-configured for local dev)
cp backend\.env.example backend\.env; cp frontend\.env.example frontend\.env

# 4. Start both servers concurrently
.\scripts\dev.ps1

# 5. Open in browser & test
Start-Process "http://localhost:5173"
```
> *Click **"⚡ Load Rahul Scenario"** on the top banner to present the complete college student breakup recovery flow immediately.*

---

## 🧠 Core Architecture: LangGraph StateGraph Migration

The sequential pipeline has been migrated to a deterministic, typed LangGraph `StateGraph` with a cross-session `MemorySaver` checkpointer:

```mermaid
flowchart TD
    START([User Message]) --> CrisisGuard[Node 1: Crisis Guard]

    %% Conditional Edge
    CrisisGuard -->|High Risk Detected| EscalationNode[Node 10: Escalation Node]
    CrisisGuard -->|None / Low / Medium Risk| EmotionAnalysis[Node 2: Emotion Analysis]

    %% Normal Analytical Flow
    EmotionAnalysis --> MoodScoring[Node 3: Mood Scoring 1-10]
    MoodScoring --> CauseInference[Node 4: Cause Inference Hypotheses]
    CauseInference --> RAGRetrieval[Node 5: WHO/NIMHANS/ICMR RAG]
    RAGRetrieval --> AssessmentDialogue[Node 6: PHQ-9/GAD-7 Conversational Check-In]
    AssessmentDialogue --> ReferralRouter[Node 7: Referral Router Tiers]
    ReferralRouter --> ResponseComposer[Node 8: Warm Empathetic Composer]
    ResponseComposer --> MemoryWriter[Node 9: Memory Writer & Checkpointer]

    %% Terminal states
    EscalationNode --> END([Emergency Helplines & Parent Alert])
    MemoryWriter --> END2([Synthesized UI Response])

    classDef guard fill:#ff6b6b,stroke:#16131f,stroke-width:2px,color:#fff;
    classDef clinical fill:#ffe699,stroke:#16131f,stroke-width:2px,color:#16131f;
    classDef safe fill:#b8f2e6,stroke:#16131f,stroke-width:2px,color:#16131f;

    class CrisisGuard,EscalationNode guard;
    class MoodScoring,CauseInference,AssessmentDialogue,ReferralRouter clinical;
    class EmotionAnalysis,RAGRetrieval,ResponseComposer,MemoryWriter safe;
```

### 10 Graph Nodes Specification
1. **`crisis_guard` (Always First):** Evaluates high-recall tripwires and hyperbole filters. If risk is high, skips the pipeline and jumps to escalation in 1 graph step.
2. **`emotion_analysis`:** Nuanced Hinglish sentiment classifier with Indian youth hyperbole filter (*"maths dekh ke mar jaunga"*).
3. **`mood_scoring`:** Generates quantitative 1-10 mood grades.
4. **`cause_inference`:** Extracts 1-3 likely contributing factors with confidence scores. **Invariant:** Framed strictly as hypotheses, never diagnostic labels.
5. **`rag_retrieval`:** Instant keyword-grounded retrieval from WHO, NIMHANS, and ICMR youth mental health protocols.
6. **`assessment_dialogue`:** PHQ-9 and GAD-7 style check-ins phrased naturally in colloquial Hindi/Hinglish, concluding with a confirmation question: *"Does this sound right?"*
7. **`referral_router`:** Tiered routing:
   - **Mild (Scores 6-10):** Evidence-based self-help routines (Box breathing, 5-4-3-2-1 grounding).
   - **Moderate (Scores 4-5):** Campus Counsellor directory and appointment booking.
   - **Persistent / Severe (Scores 2-3):** Certified Psychiatrists & Tele-MANAS (14416).
   - **Crisis (Score 1):** Immediate Emergency Escalation.
8. **`response_composer`:** Formulates warm, anti-cliché, non-robotic responses reflecting the user's specific context.
9. **`memory_writer`:** Saves to `mood_logs`, updates rolling 150-word summaries, and commits thread checkpoint.
10. **`escalation_node`:** Dispatches emergency contact alerts with Human-In-The-Loop review. **Rule §3.4a:** Domestic violence/abuse bypasses personal contacts completely to protect student safety.

---

## 🩺 Psychiatrist-Driven Features

- **Conversational Self-Assessment:** Natural PHQ-9 / GAD-7 screening. Summarises the problem in plain language and asks *"Does this sound right?"* so students actively acknowledge their feelings.
- **Daily Mood Grading (1-10):** Daily score tracking via chat and one-tap check-in buttons.
- **Weekly Clinical Summary:** 7-day trend chart, best day, worst day, pattern recognition, and plain-language clinical insights.
- **Hypothesis-Based Cause Inference:** 1-3 factors (e.g. Relationship rupture, hostel room isolation, exam dread) with confidence scores, always requiring student confirmation.
- **Acknowledge-and-Move-Forward Protocol:** Grounded playbook for grief and loneliness (such as a breakup) with sensory grounding, fresh water, window sunlight, and reconnecting with friends.
- **Strict Privacy & DPDP Compliance:** 1-click JSON data export and permanent right-to-erasure account wipe under India's Digital Personal Data Protection Act.
- **Dry-Run Telephony:** Bland AI voice calls run in `ENABLE_REAL_CALLS=false` mode by default for zero accidental outbound calls during testing.

---

## 📱 Mobile-First Frontend & Android Lead

- **Tech Stack:** React 18, Vite, Three.js (`@react-three/fiber`), Tailwind-ready flat pastel design tokens, zero gradients, 2px solid strokes.
- **Pages Delivered:**
  - `Landing`: Feature overview, safety guarantees, and onboarding CTA.
  - `Signup & Consent`: Phone/email verification, DPDP consent disclosures.
  - `Onboarding`: 3-step introduction to the Yuva Saarthi AI Assistant, privacy guarantee, and baseline check-in.
  - `Chat`: Full multi-turn conversation with the Conversational Support System, confirmation pills, Immediate Human Help recommendation cards, and forward-looking action steps.
  - `Dashboard`: 1-10 mood gauge, 7-day interactive trend visualizer, check-in streak, and coping toolkits (5-4-3-2-1 grounding modal, box breathing visual pacer).
  - `Daily Check-In`: Dedicated 1-10 slider and tag check-in page.
  - `Weekly Report`: Detailed 7-day clinical synthesis and trend report.
  - `Resources`: Directory of verified Indian helplines (Tele-MANAS `14416`, KIRAN `1800-599-0019`, Childline `1098`, Emergency `112`), campus counselling guide, and self-help playbooks.
  - `Settings`: DPDP consent management, 1-click JSON export, and permanent data deletion.
- **Android Lead:** Android native packaging & Capacitor integration is maintained by **Manthan**.

```bash
# Android packaging
cd frontend
npm run build:android
npm run open:android
```

---

## 🧪 Verification & Acceptance Tests

Run the dedicated test suite:
```powershell
backend\.venv\Scripts\python.exe -m pytest backend/tests/test_langgraph_pipeline.py -v
```

**Results:** 12/12 passing (100% green pass rate) in < 5 seconds:
- `test_crisis_guard_detects_self_harm` (PASSED)
- `test_crisis_guard_detects_abuse` (PASSED)
- `test_crisis_guard_filters_hyperbole` (PASSED)
- `test_conditional_edge_one_step_escalation` (PASSED)
- `test_escalation_node_abuse_bypass` (PASSED)
- `test_escalation_node_self_harm_interrupt` (PASSED)
- `test_mood_scoring_bands` (PASSED)
- `test_cause_inference_hypotheses_invariant` (PASSED)
- `test_referral_router_tiers` (PASSED)
- `test_rahul_breakup_conversation_acceptance` (PASSED)
- `test_crisis_message_one_step_escalation_acceptance` (PASSED)
- `test_mood_service_and_weekly_summary` (PASSED)

---

## 📚 Technical Documentation & Deliverables

- **System Architecture & Mermaid Flow:** [`ARCHITECTURE.md`](ARCHITECTURE.md)
- **Clinical Persona, Tone Rules & 10 Few-Shot Dialogues:** [`PERSONA.md`](PERSONA.md)
- **Engineering Assumptions & Decisions:** [`ASSUMPTIONS.md`](ASSUMPTIONS.md)
- **Evaluator Walkthrough Script (Scenarios A through E):** [`demo_script.md`](demo_script.md)
- **Database Migrations:** [`supabase/migrations/20261108000000_psychiatrist_features.sql`](supabase/migrations/20261108000000_psychiatrist_features.sql)
