# Yuva Saarthi — India-First AI Youth Well-Being Platform

**Yuva Saarthi** ("Youth Companion") is an India-first AI youth mental well-being and crisis-support web application designed for teenagers and college students (ages 13–24).

It combines empathetic English and Romanized Hinglish conversational support, psychiatrist-designed mood tracking and weekly analytics, WHO/NIMHANS/ICMR RAG grounding, **Immediate Human Help** recommendations with verified Indian helplines, and privacy-preserving bilingual (English + Hindi) trusted-contact SMS alerts via **SMSGate Cloud**.

> Yuva Saarthi is a first-support and early-intervention platform. It is not a diagnostic tool, medical care, or a replacement for emergency services, and it does **not** use automated outbound voice calling.

---

## 📋 Prerequisites

- **Python:** 3.12+
- **Node.js & npm:** Node 18+ (for React 18 + Vite frontend)
- **Supabase Project:** PostgreSQL + `pgvector`
- **LLM API Keys:** Google Gemini API key (`GEMINI_API_KEY`) and Groq API key (`GROQ_API_KEY`)
- **Android Device with Active SIM:** For **SMSGate Cloud** safety SMS alerts

---

## 🚀 End-to-End Setup Guide (Step by Step)

### Step 1: Clone the Repository
```powershell
git clone https://github.com/mannatnandi2007/yuva-saarthi.git
cd yuva_saarthi
```

---

### Step 2: Backend Setup (FastAPI + Virtual Environment)
Create and activate the Python virtual environment inside `backend\.venv`, then install dependencies:

```powershell
python -m venv backend\.venv
.\backend\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
```

Create your backend environment file from the template:
```powershell
Copy-Item backend\.env.example backend\.env
```

Generate a strong `JWT_SECRET` (required for production):
```powershell
.\backend\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_hex(32))"
```

Open `backend\.env` and configure:
```env
ENVIRONMENT=development
JWT_SECRET=<paste-generated-64-char-hex-secret>
JWT_EXPIRE_HOURS=72
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,capacitor://localhost,https://localhost
RATE_LIMIT_PER_MINUTE=30
DEV_BYPASS_AUTH=false

# Supabase (use the base project URL WITHOUT /rest/v1/)
SUPABASE_URL=https://<your-project-id>.supabase.co
SUPABASE_KEY=<your-supabase-service-role-or-anon-key>

# LLM Providers (Primary: Gemini 3.8 Flash, Fallback: Gemini 3.5 Flash Lite + Groq)
GEMINI_API_KEY=<your-gemini-api-key>
GEMINI_MODEL=gemini-3.8-flash
GEMINI_FALLBACK_MODEL=gemini-3.5-flash-lite
GROQ_API_KEY=<your-groq-api-key>
GROQ_MODEL=qwen/qwen3.8-27b
```

---

### Step 3: Supabase Database Setup (Migrations)
In your **Supabase Dashboard → SQL Editor**, run the migrations in `supabase/migrations/` in chronological order:

1. `20260810000000_initial_schema.sql`
2. `20260831000001_add_missing_columns.sql`
3. `20260908000000_change_rag_embedding_dimension.sql`
4. `20261027000000_add_mood_column.sql`
5. `20261027100000_add_alert_channels.sql`
6. `20261108000000_psychiatrist_features.sql`
7. `20261202000000_alert_compatibility.sql`
8. `20261204000000_phase3_knowledge_base_hybrid_rag.sql`
9. `20261204100000_kb_approved_chunk_protection.sql`
10. `20261204200000_kb_age_band_fail_closed.sql`
11. `20261204300000_kb_unknown_age_youngest.sql`
12. `20261205000000_remove_phone_and_guardian_signup.sql`
13. `20261205010000_share_summaries.sql`
14. `20261205020000_add_sessions_heading_and_rag_rpc.sql`
15. `20261206000000_trusted_contacts_smsgate.sql` *(adds `sms_alerts_enabled`, `share_first_name_in_alerts`, `is_authorized`, `authorized_alert_levels`, and `safety_alert_logs`)*

---

### Step 4: SMSGate Cloud Setup (Android SIM SMS Gateway)
SMSGate uses your Android phone's SIM card to send privacy-preserving bilingual (English + Hindi) safety SMS alerts through the SMSGate Cloud API (`https://api.sms-gate.app/3rdparty/v1/messages`).

1. Install the **SMSGate** app on your Android phone (from the official SMSGate releases / docs at `https://docs.sms-gate.app/`).
2. Open the app, grant SMS permissions, and turn **ON** **Cloud Server** mode.
3. Copy the **Username**, **Password**, and **Device ID** shown under **Cloud Server** in the app.
4. Add them to `backend\.env`:
   ```env
   SMSGATE_MODE=cloud
   SMSGATE_USERNAME=<your-cloud-username>
   SMSGATE_PASSWORD=<your-cloud-password>
   SMSGATE_DEVICE_ID=<your-device-id>
   SMSGATE_ENABLED=true
   SMSGATE_TEST_PHONE=+91XXXXXXXXXX
   ```
5. Verify your SMSGate Cloud credentials from PowerShell (read-only check; does not send an SMS):
   ```powershell
   .\backend\.venv\Scripts\python.exe -c "from dotenv import load_dotenv; import os, httpx; load_dotenv('backend/.env'); r = httpx.get('https://api.sms-gate.app/3rdparty/v1/devices', auth=(os.getenv('SMSGATE_USERNAME'), os.getenv('SMSGATE_PASSWORD')), timeout=8.0); print('STATUS:', r.status_code)"
   ```
   Expected output: `STATUS: 200`.

---

### Step 5: Index RAG Knowledge Documents
Index the clinical PDFs in `docs/rag_documents/` for local `all-MiniLM-L6-v2` semantic retrieval:
```powershell
.\scripts\ingest_rag.ps1
```

---

### Step 6: Frontend Setup (React 18 + Vite)
```powershell
cd frontend
npm install
cd ..
```

*(Optional)* If you need a custom backend URL, copy `frontend\.env.example` to `frontend\.env` and set `VITE_API_BASE_URL`. By default, `frontend/src/api/client.js` automatically uses `http://<window.location.hostname>:8000`, so both `localhost` on your PC and your PC's LAN IP on your phone work without manual changes.

---

### Step 7: Run the Application End-to-End
Open **two PowerShell terminals** at the repository root (`c:\Users\nandi\Desktop\Projects\yuva_saarthi`):

**Terminal 1 — Start Backend (`http://localhost:8000`, Swagger UI at `http://localhost:8000/docs`):**
```powershell
.\backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port 8000 --reload
```

**Terminal 2 — Start Frontend (`http://localhost:5173`):**
```powershell
cd frontend
npm run dev -- --host
```

**Accessing from a phone on the same Wi-Fi:**
1. Find your PC's local IPv4 address:
   ```powershell
   ipconfig
   ```
2. Open `http://<YOUR-PC-IP>:5173` in your phone's browser.
3. If Windows Firewall prompts when binding to `0.0.0.0`, allow Python on your Private network.

---

### Step 8: End-to-End Verification Flow
1. Open `http://localhost:5173` and click **Sign Up**.
2. Enter your username, name, your mobile number (e.g. `+919876543210`), and at least one **Trusted Contact** (SMS alerts and first-name sharing are auto-enabled on sign-up and can be modified/revoked anytime in **Settings**).
3. Test normal chat (e.g. `"I have exam stress today"`): receives a Gemini `gemini-3.8-flash` response (no SMS triggered).
4. Test figurative speech (e.g. `"This math exam is killing me"`): no false critical SMS triggered.
5. Test safety SMS alert (e.g. `"I am going to kill myself tonight, I have pills."`):
   - Surfaces verified Indian helplines (`Tele-MANAS 14416`, `KIRAN 1800-599-0019`, `Childline 1098`, `112`) and **Immediate Human Help** card.
   - Dispatches a privacy-preserving **English + Hindi** SMS via SMSGate Cloud to your authorized trusted contact(s) without sharing chat transcripts.
   - Records delivery status in `safety_alert_logs` (visible in **Settings → Recent Safety Alert History**).

---

### Step 9: Run Automated Tests & Production Build

**Backend test suite (Safety, SMSGate, Immediate Human Help, Escalation Safeguards):**
```powershell
.\backend\.venv\Scripts\python.exe -m pytest backend\tests\test_safety_smsgate.py backend\tests\test_immediate_human_help.py backend\tests\test_escalation_loop.py -v
```

**Frontend production build:**
```powershell
cd frontend
npm run build
```

**Android (Capacitor) build:**
```powershell
cd frontend
npm run build:android
npm run open:android
```

---

## 🧠 Architecture & Key Features

- **LangGraph 10-Node Pipeline (`backend/app/graph/`):** `crisis_guard` (1-step bypass to `escalation_node` on high risk) → `emotion_analysis` → `mood_scoring` → `cause_inference` → `rag_retrieval` → `assessment_dialogue` → `referral_router` → `response_composer` → `memory_writer`.
- **Safety Monitoring & Bilingual SMSGate Alerts:** Multi-level classification (`critical`, `high`, `elevated`, `support_required`, `normal`), multi-turn pattern analysis, per-user cooldowns, idempotency, critical escalation override, and **Rule §3.4a** abuse safeguard (never alerts `Parent`/`Guardian` contacts on abuse disclosures).
- **Immediate Human Help Detection:** Case-insensitive, whitespace-tolerant detection of `Immediate Human Help` in RAG titles/categories exposing `requires_human_support`, `support_level`, and `human_support_recommendation` to render a dedicated support card in `MessageBubble.jsx`.
- **Resilient LLM Cascade:** `gemini-3.8-flash` → `gemini-3.5-flash-lite` → Groq `qwen/qwen3.8-27b` → deterministic Hinglish safety fallback with circuit breakers.
- **DPDP Privacy Controls:** 1-click JSON data export (`GET /settings/export-data`) and permanent account deletion (`POST /settings/delete-data`).

---

## 📚 Technical Documentation

- **System Architecture & Mermaid Flow:** [`ARCHITECTURE.md`](ARCHITECTURE.md)
- **Software Requirements Specification:** [`SRS.md`](SRS.md)
- **Database Migrations:** [`supabase/migrations/`](supabase/migrations/20261206000000_trusted_contacts_smsgate.sql)
