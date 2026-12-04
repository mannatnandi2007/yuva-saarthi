/**
 * Yuva Saarthi — Animated Liquid-Glass Landing Page
 * Features:
 * 1. Asymmetric 12-col Hero with line-by-line entrance & floating LiquidOrb composition
 * 2. Asymmetric 12-col Bento Grid with custom visual elements per card
 * 3. Scroll-triggered 3-step How It Works timeline
 * 4. Asymmetric Wellness Experience showcase (live 4-4-6 breathing + 5-4-3-2-1 preview)
 * 5. Restrained Safety & Trust editorial band
 * 6. Illuminated Liquid-Glass Final CTA ("Start where you are.")
 */

import React, { useState, useEffect } from 'react';
import {
  ArrowRight,
  ShieldAlert,
  Phone,
  Lock,
  Sparkles,
  BookOpen,
  MessageSquare,
} from 'lucide-react';
import ThemeToggle from '../components/ThemeToggle.jsx';
import LiquidOrb from '../components/LiquidOrb.jsx';
import useScrollReveal from '../hooks/useScrollReveal.js';

function RevealSection({ id, children, style = {} }) {
  const { ref, isVisible } = useScrollReveal(0.12);
  return (
    <section
      id={id}
      ref={ref}
      className={`reveal-section ${isVisible ? 'is-visible' : ''}`}
      style={style}
    >
      {children}
    </section>
  );
}

const TIMELINE_STEPS = [
  {
    num: '01',
    title: "Talk about what's happening.",
    desc: 'Write in English or Hinglish about exam stress, loneliness, family pressure, or anything heavy on your mind.',
  },
  {
    num: '02',
    title: "Understand what you're feeling.",
    desc: 'Unpack possible contributing factors gently as hypotheses—never labels, diagnoses, or generic platitudes.',
  },
  {
    num: '03',
    title: 'Find your next step.',
    desc: 'Leave with one or two realistic actions for today, or immediate human helpline support when needed.',
  },
];

export default function LandingPage({
  onStartChat,
  onOpenSignIn,
  onOpenSignUp,
  isAuthenticated,
  isDark,
  onToggleTheme,
}) {
  const [orbOffset, setOrbOffset] = useState({ x: 0, y: 0 });
  const [breathScale, setBreathScale] = useState(0.92);
  const [breathLabel, setBreathLabel] = useState('Inhale · 4s');

  useEffect(() => {
    const phases = [
      { label: 'Inhale · 4s', scale: 1.18, ms: 4000 },
      { label: 'Hold · 4s', scale: 1.18, ms: 4000 },
      { label: 'Exhale · 6s', scale: 0.90, ms: 6000 },
    ];
    let idx = 0;
    let timer;
    const run = () => {
      const p = phases[idx];
      setBreathLabel(p.label);
      setBreathScale(p.scale);
      timer = setTimeout(() => {
        idx = (idx + 1) % phases.length;
        run();
      }, p.ms);
    };
    run();
    return () => clearTimeout(timer);
  }, []);

  const handleHeroMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 18;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 18;
    setOrbOffset({ x: nx, y: ny });
  };

  const scrollToHowItWorks = () => {
    document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div style={{ width: '100%', overflowX: 'hidden' }}>
      {/* Clean Public Frosted Header (No Sidebar) */}
      <header
        className="glass-frosted"
        style={{
          maxWidth: '1160px',
          width: 'calc(100% - 32px)',
          margin: '14px auto 0',
          padding: '10px 18px',
          borderRadius: 'var(--radius-md)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          position: 'sticky',
          top: '12px',
          zIndex: 30,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontWeight: 700, fontSize: '0.98rem', letterSpacing: '0.04em' }}>
            YUVA SAARTHI
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <ThemeToggle isDark={isDark} onToggle={onToggleTheme} compact />
          {!isAuthenticated ? (
            <>
              <button type="button" onClick={onOpenSignIn} className="btn-glass" style={{ padding: '8px 14px', fontSize: '0.84rem' }}>
                Sign In
              </button>
              <button type="button" onClick={onOpenSignUp} className="btn-primary" style={{ padding: '8px 16px', fontSize: '0.84rem' }}>
                Sign Up
              </button>
            </>
          ) : (
            <button type="button" onClick={onStartChat} className="btn-primary" style={{ padding: '8px 16px', fontSize: '0.84rem' }}>
              Open App
            </button>
          )}
        </div>
      </header>

      {/* ================================================================
          1. ASYMMETRIC 12-COLUMN HERO SECTION
         ================================================================ */}
      <section
        onMouseMove={handleHeroMouseMove}
        style={{ maxWidth: '1160px', margin: '0 auto', padding: '36px 20px 56px' }}
      >
        <div
          className="glass-corner-glow"
          style={{
            padding: 'clamp(26px, 4vw, 48px)',
          }}
        >
          {/* Top Brand Row: Large Logo on Left + Big Bold Highlighted "Stress? Chat with me!" on Right */}
          <div
            className="hero-stagger-1"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '20px',
              marginBottom: '32px',
            }}
          >
            <img
              src={isDark ? '/logo-dark.png' : '/logo-light.png'}
              alt="Yuva Saarthi — Talk, Understand, Heal"
              style={{
                width: '100%',
                maxWidth: '360px',
                height: 'auto',
                objectFit: 'contain',
                background: 'transparent',
                display: 'block',
              }}
            />

            <div
              className="highlight-marker"
              style={{
                fontSize: 'clamp(1.65rem, 3.2vw, 2.55rem)',
                letterSpacing: '-0.025em',
              }}
            >
              Stress? Chat with me!
            </div>
          </div>

          <div className="ys-grid" style={{ alignItems: 'center' }}>
            {/* Left 6 Columns: Editorial Typography */}
            <div className="span-6" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              <h1 style={{ fontSize: 'clamp(2.1rem, 4.1vw, 3.1rem)', lineHeight: 1.14 }}>
                <span className="hero-stagger-2" style={{ display: 'block' }}>You don&apos;t have to</span>
                <span className="hero-stagger-3" style={{ display: 'block' }}>
                  figure everything{' '}
                  <span className="highlight-marker" style={{ padding: '2px 14px 4px', borderRadius: '14px' }}>
                    out alone.
                  </span>
                </span>
              </h1>

              <p
                className="hero-stagger-3"
                style={{
                  fontSize: '1.03rem',
                  color: 'var(--text-muted)',
                  maxWidth: '500px',
                }}
              >
                A safe space to talk in English or Hinglish, understand what you&apos;re feeling without judgment, and take one realistic step forward.
              </p>

              <div className="hero-stagger-4" style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', paddingTop: '4px' }}>
                <button
                  type="button"
                  onClick={isAuthenticated ? onStartChat : onOpenSignUp}
                  className="btn-primary"
                  style={{ padding: '14px 26px', fontSize: '0.96rem' }}
                >
                  <span>Start a conversation</span>
                  <ArrowRight size={17} />
                </button>

                <button
                  type="button"
                  onClick={scrollToHowItWorks}
                  className="btn-glass"
                  style={{ padding: '14px 22px', fontSize: '0.96rem' }}
                >
                  Explore how it works
                </button>
              </div>
            </div>

            {/* Right 6 Columns: Floating Liquid-Glass Composition */}
            <div className="span-6 hero-stagger-5" style={{ position: 'relative', minHeight: '340px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div
                className="glass-liquid"
                style={{
                  width: '100%',
                  minHeight: '320px',
                  padding: '24px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  position: 'relative',
                }}
              >
                <div className="glass-liquid-backdrop" />

                <div style={{ position: 'absolute', top: '-22px', right: '-14px', zIndex: 1 }}>
                  <LiquidOrb size={138} offset={orbOffset} />
                </div>

                <div
                  className="glass-reflective"
                  style={{
                    position: 'relative',
                    zIndex: 2,
                    alignSelf: 'flex-start',
                    padding: '7px 14px',
                    borderRadius: 'var(--radius-pill)',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--primary)' }} />
                  <span>Calm Check-in · English &amp; Hinglish</span>
                </div>

                <div style={{ position: 'relative', zIndex: 2, display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '20px' }}>
                  <div
                    className="glass-frosted"
                    style={{
                      alignSelf: 'flex-end',
                      maxWidth: '84%',
                      padding: '12px 16px',
                      borderRadius: '18px 18px 4px 18px',
                      fontSize: '0.86rem',
                    }}
                  >
                    &ldquo;Kal exam hai aur kuch padha nahi, bahut panic ho raha hai.&rdquo;
                  </div>

                  <div
                    className="glass-reflective"
                    style={{
                      alignSelf: 'flex-start',
                      maxWidth: '90%',
                      padding: '14px 18px',
                      borderRadius: '18px 18px 18px 4px',
                      fontSize: '0.86rem',
                      lineHeight: 1.55,
                    }}
                  >
                    &ldquo;Let&apos;s focus on what&apos;s realistic tonight rather than the whole syllabus. Which subject is it, and what are the 2 highest-weightage topics you can cover first?&rdquo;
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================
          2. ANIMATED ASYMMETRIC BENTO GRID (12-COLUMN)
         ================================================================ */}
      <RevealSection style={{ maxWidth: '1160px', margin: '0 auto', padding: '32px 20px 72px' }}>
        <div style={{ marginBottom: '28px', maxWidth: '620px' }}>
          <div style={{ fontSize: '0.76rem', fontWeight: 700, letterSpacing: '0.14em', color: 'var(--primary)', textTransform: 'uppercase', marginBottom: '8px' }}>
            CAPABILITIES
          </div>
          <h2 style={{ fontSize: 'clamp(1.7rem, 3.2vw, 2.35rem)' }}>
            Thoughtful support, built around real moments.
          </h2>
        </div>

        <div className="ys-grid">
          {/* Card 1 (Featured Large: 7 cols) — Personalized AI Support */}
          <div className="glass-reflective glass-card-interactive span-7" style={{ padding: '26px', minHeight: '230px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '16px' }}>
            <div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: 'var(--primary)', fontWeight: 700, fontSize: '0.84rem', marginBottom: '8px' }}>
                <MessageSquare size={16} />
                <span>Personalized AI Support</span>
              </div>
              <h3 style={{ fontSize: '1.25rem', marginBottom: '6px' }}>Conversations that adapt to you</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', maxWidth: '460px' }}>
                Responds in your register—English or Hinglish—without canned clichés or robotic lectures.
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div className="glass-subtle" style={{ alignSelf: 'flex-end', padding: '8px 14px', fontSize: '0.82rem' }}>
                Hostel mein kaafi akela lag raha hai aaj.
              </div>
              <div className="glass-frosted" style={{ alignSelf: 'flex-start', padding: '8px 14px', fontSize: '0.82rem', borderRadius: '12px' }}>
                Sabke groups ban jaana aur khud ko alag feel karna sach mein heavy hota hai...
              </div>
            </div>
          </div>

          {/* Card 2 (Medium: 5 cols) — Evidence-Informed RAG */}
          <div className="glass-reflective glass-card-interactive span-5" style={{ padding: '26px', minHeight: '230px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '16px' }}>
            <div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: 'var(--primary)', fontWeight: 700, fontSize: '0.84rem', marginBottom: '8px' }}>
                <BookOpen size={16} />
                <span>Evidence-Informed RAG</span>
              </div>
              <h3 style={{ fontSize: '1.15rem', marginBottom: '6px' }}>Grounded in trusted guidance</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                Retrieves relevant WHO and ICMR mental wellness principles using semantic similarity.
              </p>
            </div>
            {/* Connected Document Nodes */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {['WHO PFA', 'ICMR', 'MiniLM Search'].map((node, idx) => (
                <React.Fragment key={node}>
                  <span className="glass-subtle" style={{ padding: '6px 11px', fontSize: '0.78rem', fontWeight: 600 }}>
                    {node}
                  </span>
                  {idx < 2 && <span style={{ width: '16px', height: '1.5px', background: 'var(--primary)', opacity: 0.5 }} />}
                </React.Fragment>
              ))}
            </div>
          </div>

          {/* Card 3 (Medium: 5 cols) — Mood Tracking */}
          <div className="glass-reflective glass-card-interactive span-5" style={{ padding: '26px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '16px' }}>
            <div>
              <h3 style={{ fontSize: '1.15rem', marginBottom: '6px' }}>Mood Check-ins</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                Log 1–10 ratings and notes, and see real trends built strictly from your own entries.
              </p>
            </div>
            {/* Illustrative Curve SVG */}
            <svg viewBox="0 0 260 64" width="100%" height="58" aria-hidden="true">
              <path
                d="M 8 48 C 48 44, 72 22, 112 30 C 152 38, 184 14, 252 18"
                fill="none"
                stroke="var(--primary)"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <circle cx="112" cy="30" r="4.5" fill="var(--primary)" />
              <circle cx="252" cy="18" r="5" fill="var(--primary)" />
            </svg>
          </div>

          {/* Card 4 (Wide: 7 cols) — Grounding Exercises */}
          <div className="glass-reflective glass-card-interactive span-7" style={{ padding: '26px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '20px' }}>
            <div style={{ maxWidth: '380px' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: 'var(--primary)', fontWeight: 700, fontSize: '0.84rem', marginBottom: '8px' }}>
                <Sparkles size={16} />
                <span>Grounding Exercises</span>
              </div>
              <h3 style={{ fontSize: '1.18rem', marginBottom: '6px' }}>Reset in under two minutes</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                Interactive 5-4-3-2-1 sensory grounding and a guided 4-4-6 breathing circle for high-stress moments.
              </p>
            </div>
            <div style={{ position: 'relative', width: '92px', height: '92px', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }} aria-hidden="true">
              <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: '1.5px solid var(--primary)', opacity: 0.35, animation: 'concentricPulse 4s ease-in-out infinite' }} />
              <div style={{ position: 'absolute', inset: '16px', borderRadius: '50%', border: '1.5px solid var(--primary)', opacity: 0.55, animation: 'concentricPulse 4s ease-in-out 0.6s infinite' }} />
              <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: 'var(--primary)' }} />
            </div>
          </div>

          {/* Card 5 (Wide: 8 cols) — Private Chat History */}
          <div className="glass-reflective glass-card-interactive span-8" style={{ padding: '24px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--primary)', fontWeight: 700, fontSize: '0.84rem' }}>
              <Lock size={15} />
              <span>Private Chat History &amp; DPDP Control</span>
            </div>
            <h3 style={{ fontSize: '1.15rem' }}>Your conversations stay yours</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', maxWidth: '540px' }}>
              Revisit grouped sessions across logins, export your complete data as JSON, or permanently delete your history anytime.
            </p>
          </div>

          {/* Card 6 (Support: 4 cols) — Crisis Support (Static, high-clarity safety badge) */}
          <div
            className="glass-frosted span-4"
            style={{
              padding: '24px',
              borderColor: 'var(--danger-border)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--danger)', fontWeight: 700, fontSize: '0.88rem' }}>
              <ShieldAlert size={18} />
              <span>Crisis Support</span>
            </div>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
              Immediate safety routing surfaces Tele-MANAS <strong>14416</strong> and Emergency <strong>112</strong>.
            </p>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 700 }}>
              <Phone size={13} color="var(--danger)" />
              <span>24/7 Verified Helplines</span>
            </div>
          </div>
        </div>
      </RevealSection>

      {/* ================================================================
          3. HOW IT WORKS — ANIMATED 3-STEP TIMELINE
         ================================================================ */}
      <RevealSection id="how-it-works" style={{ maxWidth: '1160px', margin: '0 auto', padding: '40px 20px 72px' }}>
        <div style={{ marginBottom: '32px', maxWidth: '600px' }}>
          <div style={{ fontSize: '0.76rem', fontWeight: 700, letterSpacing: '0.14em', color: 'var(--primary)', textTransform: 'uppercase', marginBottom: '8px' }}>
            HOW IT WORKS
          </div>
          <h2 style={{ fontSize: 'clamp(1.7rem, 3.2vw, 2.3rem)' }}>
            Three calm steps from overwhelm to clarity.
          </h2>
        </div>

        <div className="ys-grid" style={{ position: 'relative' }}>
          {TIMELINE_STEPS.map((step, i) => (
            <div key={step.num} className="glass-reflective span-4" style={{ padding: '26px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span
                  style={{
                    width: '34px',
                    height: '34px',
                    borderRadius: '50%',
                    background: 'var(--primary-soft)',
                    border: '1px solid var(--primary)',
                    color: 'var(--primary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                  }}
                >
                  {step.num}
                </span>
                {i < 2 && (
                  <div style={{ flex: 1, height: '1.5px', background: 'linear-gradient(90deg, var(--primary), transparent)', opacity: 0.45 }} />
                )}
              </div>
              <h3 style={{ fontSize: '1.1rem' }}>{step.title}</h3>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>{step.desc}</p>
            </div>
          ))}
        </div>
      </RevealSection>

      {/* ================================================================
          4. WELLNESS EXPERIENCE SECTION (ASYMMETRIC SPLIT)
         ================================================================ */}
      <RevealSection style={{ maxWidth: '1160px', margin: '0 auto', padding: '24px 20px 72px' }}>
        <div className="ys-grid" style={{ alignItems: 'center' }}>
          <div className="glass-reflective span-6" style={{ padding: '34px 24px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '18px', minHeight: '280px' }}>
            <div
              style={{
                width: '126px',
                height: '126px',
                borderRadius: '50%',
                background: 'var(--primary-soft)',
                border: '2px solid var(--primary)',
                boxShadow: '0 0 36px var(--primary-soft)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transform: `scale(${breathScale})`,
                transition: 'transform 4s cubic-bezier(0.37, 0, 0.63, 1)',
              }}
            >
              <span style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--primary)' }}>
                {breathLabel}
              </span>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
              {['5 See', '4 Touch', '3 Hear', '2 Smell', '1 Breathe'].map((s) => (
                <span key={s} className="glass-subtle" style={{ padding: '4px 10px', fontSize: '0.75rem', fontWeight: 600 }}>
                  {s}
                </span>
              ))}
            </div>
          </div>

          <div className="span-6" style={{ padding: '12px 8px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ fontSize: '0.76rem', fontWeight: 700, letterSpacing: '0.14em', color: 'var(--primary)', textTransform: 'uppercase' }}>
              PRACTICAL WELLNESS
            </div>
            <h2 style={{ fontSize: 'clamp(1.65rem, 3vw, 2.2rem)' }}>
              Tools you can use in the middle of a tough night.
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.96rem' }}>
              When your chest feels tight before an exam or after an argument, you don&apos;t need theory—you need a 4-4-6 breathing rhythm, 5-4-3-2-1 grounding, and one concrete next step.
            </p>
            <div>
              <button
                type="button"
                onClick={isAuthenticated ? onStartChat : onOpenSignUp}
                className="btn-glass"
              >
                <span>Try Wellness Tools</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </RevealSection>

      {/* ================================================================
          5. SAFETY & TRUST SECTION (RESTRAINED EDITORIAL BAND)
         ================================================================ */}
      <RevealSection style={{ maxWidth: '1160px', margin: '0 auto', padding: '12px 20px 56px' }}>
        <div style={{ borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)', padding: '36px 0' }}>
          <div className="ys-grid">
            <div className="span-4">
              <h2 style={{ fontSize: '1.3rem', marginBottom: '8px' }}>Built with clear clinical boundaries.</h2>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                Honest about what AI can and cannot do.
              </p>
            </div>
            <div className="span-8">
              <div className="ys-grid" style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                <div className="span-6">
                  <strong style={{ color: 'var(--text)', display: 'block', marginBottom: '4px' }}>
                    Not medical diagnosis or therapy
                  </strong>
                  Yuva Saarthi never diagnoses mental health conditions or prescribes medication.
                </div>
                <div className="span-6">
                  <strong style={{ color: 'var(--text)', display: 'block', marginBottom: '4px' }}>
                    Transparent crisis escalation
                  </strong>
                  High-risk messages surface Tele-MANAS (14416), KIRAN (1800-599-0019), and 112 immediately, and encourage reaching out to a trusted person in person without ever contacting anyone automatically.
                </div>
              </div>
            </div>
          </div>
        </div>
      </RevealSection>

      {/* ================================================================
          6. FINAL CALL TO ACTION ("Start where you are.")
         ================================================================ */}
      <RevealSection style={{ maxWidth: '1160px', margin: '0 auto', padding: '16px 20px 64px' }}>
        <div
          className="glass-corner-glow"
          style={{
            padding: 'clamp(36px, 5vw, 60px) 24px',
            textAlign: 'center',
            position: 'relative',
          }}
        >
          <div style={{ position: 'relative', zIndex: 2, maxWidth: '580px', margin: '0 auto' }}>
            <h2 style={{ fontSize: 'clamp(1.85rem, 3.6vw, 2.6rem)', marginBottom: '12px' }}>
              Start where you are.
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '1rem', marginBottom: '26px' }}>
              You don&apos;t need to have everything figured out to take the first step.
            </p>
            <button
              type="button"
              onClick={isAuthenticated ? onStartChat : onOpenSignUp}
              className="btn-primary"
              style={{ padding: '14px 28px', fontSize: '0.98rem' }}
            >
              <span>Start a conversation</span>
              <ArrowRight size={17} />
            </button>
          </div>
        </div>
      </RevealSection>

      <footer style={{ padding: '20px', textAlign: 'center', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
        Yuva Saarthi · Tele-MANAS <strong>14416</strong> · KIRAN <strong>1800-599-0019</strong> · Emergency <strong>112</strong>
      </footer>
    </div>
  );
}
