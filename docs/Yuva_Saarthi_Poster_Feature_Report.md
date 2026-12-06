# Yuva Saarthi — Presentation Poster Feature Report

## Overview and Core Purpose

Yuva Saarthi is an India-first artificial intelligence youth mental well-being and crisis intervention platform designed specifically for teenagers and college students. The platform addresses the wide gap in accessible, judgment-free emotional support for young people facing academic pressure, hostel isolation, relationship distress, and family conflict. Unlike generic chatbots or Western wellness applications that miss local cultural context, Yuva Saarthi understands natural code-switched Hinglish alongside English and distinguishes casual student exaggeration from genuine psychological distress.

The system is built as a full-stack web and mobile application. The frontend uses React and Vite with Capacitor packaging for Android, while the backend runs on FastAPI and orchestrates every conversation through a deterministic LangGraph state graph. Data persistence and vector search are powered by Supabase PostgreSQL with pgvector, and language generation relies on Google Gemini with automatic failover to Groq, an optional OpenAI-compatible provider, and a local deterministic Hinglish safety engine.

---

## LangGraph Clinical Orchestration Pipeline

Every user message enters a structured LangGraph workflow rather than a raw prompt wrapper. The pipeline begins with a crisis guard node that evaluates incoming messages using fast keyword tripwires and semantic risk checks. When high risk is detected, the graph immediately bypasses all analytical stages and routes directly to the emergency escalation node in a single step.

For non-crisis conversations, the message flows sequentially through emotion analysis, mood scoring, cause inference, clinical retrieval, conversational assessment, referral routing, response composition, and memory persistence. Emotion analysis interprets Hinglish expressions and filters out everyday hyperbole such as exam exaggeration. Mood scoring assigns a quantitative wellness rating, while cause inference identifies likely contributing stressors—such as academic pressure, social isolation, or relationship conflict—strictly framed as gentle hypotheses rather than medical diagnoses.

The retrieval node pulls evidence-based coping guidance from authoritative World Health Organization and Indian Council of Medical Research clinical manuals. The assessment dialogue node weaves natural depression and anxiety check-in questions into conversation and ends with a collaborative confirmation prompt asking whether the summary resonates with the student. Based on the student's emotional band, the referral router recommends either self-help routines, campus counselling, professional psychiatric care, or emergency crisis support. Finally, the response composer crafts a warm, anti-cliché reply with practical next steps, and the memory writer updates mood logs and a rolling conversation summary.

---

## Conversational Intelligence and Continuity

Yuva Saarthi is designed to feel like a calm, attentive peer companion rather than a robotic assistant. It mirrors the user's preferred language style across English and Romanized Hinglish, reflects their exact concerns, and suggests small, actionable micro-steps such as drinking water, stepping near a window, or reaching out to a trusted friend.

To ensure reliability under heavy load or API outages, the language model layer uses a thread-safe circuit breaker that detects rate limits or repeated server failures and switches seamlessly between Google Gemini, Groq, an optional compatible endpoint, and the offline Hinglish safety engine. Across sessions, the platform maintains a concise rolling summary so students do not have to repeatedly re-explain their background every time they return, and it automatically generates short, descriptive headings for past conversations.

---

## Psychiatrist-Driven Clinical Features

The platform incorporates clinical workflows shaped around youth mental health practices. Students can log their daily mood either naturally during chat conversations or manually through a dedicated one-tap check-in screen with emotion tags and optional notes. A weekly clinical summary aggregates these entries to calculate average mood, directional trend (improving, stable, or declining), best and worst days, check-in streaks, recurring stressor patterns, and a plain-language clinical insight.

For students experiencing acute grief or relationship loss, the assistant follows a structured acknowledge-and-move-forward protocol focused on sensory grounding and gentle daily routines. All care recommendations are tiered so mild distress stays focused on self-help exercises while moderate or severe distress guides the student toward campus counsellors or certified mental health professionals.

---

## Multi-Layer Crisis Detection and Escalation Safeguards

Safety is enforced through multiple overlapping layers. A fast pre-filter scans for English and Romanized Hinglish expressions of self-harm, domestic violence, and severe distress, working together with semantic classification to prevent false alarms on harmless slang.

When high-severity domestic abuse is detected, the platform enforces a strict abuse-routing safeguard: personal or parental emergency contacts are completely bypassed so that alerting an abusive household member never puts the student in greater danger. Instead, the system surfaces confidential national helplines immediately and logs the event safely.

For non-abuse high-risk crises, the escalation engine contacts the student's prioritized emergency contacts sequentially via Bland AI voice calls, stopping as soon as a contact answers, with safe dry-run mode enabled by default during development. A provider-agnostic notification service also supports SMS through Fast2SMS, Telegram bot alerts, and email notifications, protected by per-user rate limiting and event deduplication. Every risk detection and alert attempt is recorded in dedicated audit tables.

---

## Evidence-Based Clinical Knowledge Engine

The retrieval-augmented generation system grounds companion advice in five authoritative clinical documents from the World Health Organization and the Indian Council of Medical Research covering stress management, psychological first aid, self-help interventions, depression, and anxiety. Document chunks are embedded into vector representations and stored in Supabase using pgvector similarity search, with automatic fallback to local folder scanning and a curated in-memory knowledge base whenever the database is unavailable.

---

## Frontend Experience and Practical Wellness Tools

The user interface follows a Liquid Glass and soft neumorphism design language centered around a royal blue palette with both light and deep-navy dark themes, enhanced by subtle ambient glass orbs and fluid SVG visual filters. At the heart of the companion experience is Yusa, a pure SVG mascot whose colors, eyes, brows, and gentle breathing animation respond in real time to the user's detected emotional state.

Students navigate cleanly between public onboarding pages and an authenticated workspace featuring a home dashboard, multi-turn chat interface with a high-contrast emergency helpline banner, searchable chat history with single and batch deletion, daily mood check-ins, and privacy settings. A dedicated wellness tools section offers an interactive five-sense sensory grounding stepper, an animated paced breathing guide with play, pause, and reset controls, and an interactive checklist synced with personalized next steps from recent chats. Verified Indian helplines—including Tele-MANAS, KIRAN, Childline, and national emergency services—are accessible for immediate dialing.

---

## Privacy, Security, and Reliability

Yuva Saarthi is engineered around India's Digital Personal Data Protection principles. Users can export their complete personal record—including profile details, chat sessions, messages, mood logs, and consent status—in a portable JSON file with a single click, or permanently erase all personal conversation history, mood records, and emergency contacts from both the database and in-memory caches.

Authentication supports signed session tokens alongside Supabase token verification, enforcing strict per-user ownership across every endpoint. Production startup checks block weak secrets or development auth bypasses, while a sliding-window rate limiter and strict cross-origin rules protect chat endpoints across web and native Android clients. Every stateful service degrades gracefully to in-memory storage when offline, and automated test suites verify API contracts, LangGraph routing, model failover, mood analytics, session management, multi-channel notifications, and security controls.
