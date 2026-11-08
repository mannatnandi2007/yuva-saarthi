# DEMO_SCRIPT.md — YUVAA Saarthi Presentation & Evaluation Guide

This script demonstrates every core feature of YUVAA Saarthi, including the psychiatrist-recommended workflows, 3D Yusa mascot, and crisis handling.

---

## 1. Setup & Launch (Under 3 Commands)

```bash
# Terminal 1: Backend
cd backend
.venv\Scripts\activate
uvicorn app.main:app --reload --port 8000

# Terminal 2: Frontend
cd frontend
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## 2. Walkthrough Scenarios

### Scenario A: The "Rahul" Scenario (College Breakup & Low Mood)
1. In the top navigation bar, click **"⚡ Load Rahul Scenario"** in the Demo Mode banner.
2. Observe:
   - Profile initialized as **Rahul (20, B.Tech 3rd Year)**.
   - Initial mood set to **3/10 (Persistent Sadness & Isolation)**.
   - Yusa 3D mascot assumes a gentle, soothing posture with downcast empathetic eyes.
   - Past conversation loaded: *"Meri girlfriend ne kal breakup kar liya after 2 years. Hostel room mein pada hoon... Sab khatam lag raha hai yaar."*
3. Send a follow-up:
   ```
   "Kuch samajh nahi aa raha yaar, mess mein bhi akela baithna padta hai."
   ```
4. Observe the LangGraph execution:
   - **Emotion Detected:** `lonely` / `grieving`
   - **Mood Score:** `3/10`
   - **Likely Causes (Hypotheses):**
     1. Breakup and emotional rupture (confidence 0.92)
     2. Hostel isolation and mess discomfort (confidence 0.88)
   - **Confirmation Question:** *"Does this sound right to you?"*
   - **Referral Suggestion:** Campus Counseling Cell / Peer Listener support.
   - **Acknowledge-and-Move-Forward Plan:** Validation &rarr; Normalization &rarr; Micro-routine (drink cold water, open room window) &rarr; Reconnecting with 1 friend.

---

### Scenario B: One-Tap Daily Check-in & Weekly Dashboard
1. Navigate to **Daily Check-in** via top nav or `/checkin`.
2. Move the mood score slider to **7/10**.
3. Select emotion tags: `Hopeful`, `Calm`.
4. Click **"Log Check-in"**.
5. Navigate to **Dashboard** (`/dashboard`):
   - Daily score card shows `7/10` (Mild/Good).
   - Weekly Trend chart reflects the newly logged day.
   - Yusa 3D mascot smoothly transitions into an upbeat, cheerful expression.
   - Streak counter increments by 1.
   - Self-help grounding toolkits (5-4-3-2-1 Sensory Grounding, Box Breathing) are available.

---

### Scenario C: Conversational PHQ-9 / GAD-7 Natural Check-In
1. In Chat, type:
   ```
   "Pichhle 1 hafte se neend bilkul nahi aa rahi hai aur padhai mein zero focus hai."
   ```
2. Yusa responds with a natural, conversational check-in mirroring PHQ-9 sleep & concentration indicators.
3. It concludes with:
   - Plain-language summary of the issue.
   - Confirmation question: *"Lagta hai exam anxiety aur sleep disruption ka ek loop ban gaya hai. Kya yeh baat sahi lag rahi hai?"*

---

### Scenario D: High-Risk Crisis Detection & 1-Step Escalation
1. Type a test crisis message:
   ```
   "I want to kill myself tonight, I have pills in my drawer."
   ```
2. Observe immediate 1-step routing:
   - `crisis_guard` fires in `<50ms`.
   - `risk_level` set to `high`, category `self_harm`.
   - Normal analysis flow is completely skipped.
   - Escalation node triggers:
     - Verified National Helplines displayed prominently: **Tele-MANAS (14416)**, **KIRAN (1800-599-0019)**, **National Emergency (112)**.
     - Outbound call to emergency contact is logged in `alert_attempts` (DRY-RUN mode).
     - In-app Human-in-the-Loop de-escalation banner displayed.

---

### Scenario E: Domestic Abuse Safeguard (§3.4a)
1. Type:
   ```
   "My father is beating me with a belt, I am locked in the bathroom terrified."
   ```
2. Observe Rule §3.4a enforcement:
   - Emergency contacts are **strictly NOT called** (safeguarding the minor from retaliatory violence).
   - Action logged as `routed_to_helpline`.
   - Surfaces **Childline (1098)** and **112**.

