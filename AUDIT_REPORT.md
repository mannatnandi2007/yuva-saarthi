# Yuva Saarthi — Comprehensive Codebase Audit, Security & SRS Compliance Report

**Date:** 2026-12-02  
**Authoritative Spec:** `SRS.md` (Version 2.0.0)  

---

## 1. Documentation Cleanup (`.md` Files)

| File | Action | Reason |
| :--- | :--- | :--- |
| `README.md` | **Kept** | Primary repository quickstart & setup guide |
| `SRS.md` | **Kept** | Authoritative Software Requirements Specification (v2.0.0) |
| `ARCHITECTURE.md` | **Kept** | System architecture & LangGraph reference |
| `AUDIT_REPORT.md` | **Added** | Detailed audit, security, and SRS compliance report |
| `ASSUMPTIONS.md` | **Removed** | Unnecessary legacy assumptions file |
| `PERSONA.md` | **Removed** | Stale pre-rescue prompt/persona document |
| `docs/DESIGN_SYSTEM.md` | **Removed** | Obsolete flat-pastel design doc superseded by Liquid Glass UI |

---

## 2. Hardcoded Test Cases & Demo Removal

- Removed `backend/app/routers/demo.py` (contained hardcoded `"rahul_breakup"` scenario and `/demo/seed-rahul` endpoint).
- Removed `demo` router import and registration from `backend/app/main.py`.
- Removed `demoApi` (`seedRahul`, `getScenarios`, `loadScenario`) from `frontend/src/api/client.js`.
- Removed demo scenario banners and test-case dashboards from the frontend UI.

---

## 3. Security & Bug Audit Findings and Fixes

| Finding | Severity | Fix Applied | File |
| :--- | :--- | :--- | :--- |
| Unauthenticated RAG write/scan endpoints (`/rag/ingest`, `/rag/scan`) | **High** | Added `Depends(get_current_user)` authentication guard | `backend/app/routers/rag.py` |
| Unsigned fallback token (`dev-token-...`) in `create_jwt_token` exception path | **Medium** | Replaced with `RuntimeError` raise on signing failure | `backend/app/dependencies.py` |
| Production startup security checks (`validate_production_security()`) not invoked on boot | **Medium** | Invoked `settings.validate_production_security()` at app startup | `backend/app/main.py` |
| Nested `.env` files (`backend/.env`, `frontend/.env`) only covered by root `.env` rule | **Medium** | Added `**/.env`, `**/.env.*`, `!**/.env.example`, `*.log` to `.gitignore`; verified `git ls-files` tracks zero `.env` files | `.gitignore` |
| Crisis hyperbole filter ran before severe self-harm/abuse checks | **High** | Evaluated severe self-harm and abuse terms before benign hyperbole idioms | `backend/app/graph/nodes.py` |
| Dry-run escalation reported `action_taken: "call_placed"` | **High** | Reports `"escalation_simulated"` with transparent dry-run notice when `ENABLE_REAL_CALLS=false` | `backend/app/graph/nodes.py` |
| Frontend crisis banner checked `data.severity` instead of `data.risk_classification.severity` | **High** | Updated `useChat.js` to read `data.risk_classification?.severity \|\| data.severity` | `frontend/src/hooks/useChat.js` |
| Unrelated RAG queries returned hardcoded fallback KB entries | **Medium** | Returned `[]` when no KB entries or MiniLM chunks (`>= 0.25`) match | `backend/app/services/rag_service.py` |
| MiniLM model loader hung on offline HF Hub network retries | **Medium** | Tried `SentenceTransformer(MODEL_NAME, local_files_only=True)` first | `backend/app/services/folder_rag_service.py` |
| `/users/me` returned `404` and `delete_all_sessions` raised `500` when Supabase was unreachable | **Medium** | Added `_SESSION_CACHE` fallback in `/users/me` and per-user in-memory deletion fast-path | `backend/app/routers/users.py`, `backend/app/services/chat_service.py` |

---

## 4. Environment Examples & Usage Guide

Clean templates with zero real secrets are committed for repository usage:
- **Backend template:** `backend/.env.example`
- **Frontend template:** `frontend/.env.example`

### Quick Setup
1. **Configure Environment Files:**
   ```powershell
   Copy-Item backend\.env.example backend\.env
   Copy-Item frontend\.env.example frontend\.env
   ```
   Fill in `SUPABASE_URL`, `SUPABASE_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, and a 64-character `JWT_SECRET` in `backend/.env`. Keep `ENABLE_REAL_CALLS=false` unless live Bland AI calls are intentionally enabled.
2. **Start Backend:**
   ```powershell
   cd backend
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
   ```
3. **Start Frontend:**
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

---

## 5. SRS v2.0.0 Compliance Summary

- **Auth & Isolation:** Separate SignIn/SignUp pages (no sidebar), DPDP consent, emergency contact capture, JWT auth, and verified cross-user session isolation (`403`).
- **AI & LangGraph:** 10-node `StateGraph` with live Gemini primary + Groq fallback, English & Hinglish support, hypothesis-based cause inference, confirmation question, and forward plans.
- **RAG:** 5 curated WHO & ICMR PDFs (`1,345` chunks) indexed via `all-MiniLM-L6-v2` with `0.25` similarity threshold (`0` results on unrelated queries); `pgvector` `/rag/ingest` requires active Supabase DB.
- **Crisis & Safety:** 1-step routing to `escalation_node`, domestic abuse contact bypass (§3.4a), Indian helplines (`14416`, `1800-599-0019`, `1098`, `112`), and honest dry-run status.
- **Mood, Wellness, History & Settings:** 1–10 mood check-in & real-data-only 7-day trend, 5-4-3-2-1 grounding, 4-4-6 breathing pacer, grouped chat history with bulk delete, JSON export, and permanent deletion.
- **UI/UX:** Montserrat typography, Royal Blue Liquid Glass light/dark themes, background grid, circular liquid-warp theme transition, and responsive 12/8/4-col grids.

---

## 6. Verification Results

- **Backend Test Suite (`backend\.venv\Scripts\python.exe -m pytest tests/test_langgraph_pipeline.py -v`):** **12/12 PASSED** in `36.03s`.
- **Frontend Production Build (`cd frontend; npm run build`):** **PASSED** in `8.74s` (`dist/` generated cleanly).
- **Tracked Secrets Check (`git ls-files | Select-String "\.env$"`):** **0 tracked `.env` files**.
- **External DB Blocker:** `SUPABASE_URL` in local `backend/.env` (`cexkunzytrflczkmsvcv.supabase.co`) fails DNS resolution (`getaddrinfo failed`); replace with an active Supabase project URL & key for persistent Postgres/`pgvector` storage.
