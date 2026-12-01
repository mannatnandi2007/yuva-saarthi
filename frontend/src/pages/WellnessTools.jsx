/**
 * Yuva Saarthi — Practical Wellness Tools
 * 1. 5-4-3-2-1 Grounding Exercise (stepper + progress bar)
 * 2. 4-4-6 Breathing Exercise (animated circle + clear timing)
 * 3. Personalized Next Steps (interactive completion states)
 */

import React, { useState, useEffect } from 'react';
import { Wind, Compass, CheckCircle2, Play, Pause, RotateCcw, Check } from 'lucide-react';

const GROUNDING_STEPS = [
  { count: 5, sense: 'See', prompt: 'Look around and notice 5 things you can see right now.' },
  { count: 4, sense: 'Touch', prompt: 'Notice 4 physical sensations you can feel (feet on the floor, clothes, chair).' },
  { count: 3, sense: 'Hear', prompt: 'Listen for 3 distinct sounds in your environment.' },
  { count: 2, sense: 'Smell', prompt: 'Notice 2 scents around you, or recall 2 familiar scents.' },
  { count: 1, sense: 'Breathe', prompt: 'Take 1 slow, steady breath in and let your shoulders drop.' },
];

const BREATH_PHASES = [
  { label: 'Inhale slowly', seconds: 4, scale: 1.25 },
  { label: 'Hold gently', seconds: 4, scale: 1.25 },
  { label: 'Exhale completely', seconds: 6, scale: 0.90 },
];

export default function WellnessTools({ latestNextSteps = [], onOpenChat }) {
  const [groundStep, setGroundStep] = useState(0);
  const [breathRunning, setBreathRunning] = useState(false);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(BREATH_PHASES[0].seconds);
  const [completedSteps, setCompletedSteps] = useState([]);

  useEffect(() => {
    if (!breathRunning) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;
        const nextIdx = (phaseIdx + 1) % BREATH_PHASES.length;
        setPhaseIdx(nextIdx);
        return BREATH_PHASES[nextIdx].seconds;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [breathRunning, phaseIdx]);

  const toggleStepDone = (idx) => {
    setCompletedSteps((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const currentPhase = BREATH_PHASES[phaseIdx];
  const currentGround = GROUNDING_STEPS[groundStep];
  const progressPct = ((groundStep + 1) / GROUNDING_STEPS.length) * 100;

  return (
    <div className="fluid-enter" style={{ maxWidth: '1080px', margin: '0 auto', padding: '24px 20px 56px' }}>
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ fontSize: '1.8rem', marginBottom: '6px' }}>Wellness Tools</h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.94rem' }}>
          Simple, practical exercises for moments when your thoughts feel loud or overwhelming.
        </p>
      </div>

      <div className="ys-grid">
        {/* 1. 5-4-3-2-1 Grounding (6 cols) */}
        <section className="glass-reflective span-6" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px', minHeight: '320px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '38px', height: '38px', borderRadius: '11px', background: 'var(--primary-soft)', color: 'var(--primary)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
              <Compass size={18} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.06rem' }}>5-4-3-2-1 Grounding</h2>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Step {groundStep + 1} of {GROUNDING_STEPS.length}
              </span>
            </div>
          </div>

          <div style={{ width: '100%', height: '6px', borderRadius: 'var(--radius-pill)', background: 'var(--surface-2)', overflow: 'hidden' }}>
            <div
              style={{
                width: `${progressPct}%`,
                height: '100%',
                background: 'linear-gradient(90deg, var(--primary) 0%, var(--primary-deep) 100%)',
                transition: 'width 280ms var(--ease-fluid)',
              }}
            />
          </div>

          <div className="glass-subtle" style={{ padding: '18px', minHeight: '132px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <div style={{ fontSize: '1.55rem', fontWeight: 700, color: 'var(--primary)', marginBottom: '6px' }}>
              {currentGround.count} — {currentGround.sense}
            </div>
            <p style={{ fontSize: '0.92rem' }}>{currentGround.prompt}</p>
          </div>

          <div style={{ display: 'flex', gap: '8px', marginTop: 'auto' }}>
            <button
              type="button"
              onClick={() => setGroundStep((s) => Math.max(0, s - 1))}
              disabled={groundStep === 0}
              className="btn-glass"
              style={{ padding: '9px 14px', fontSize: '0.85rem' }}
            >
              Back
            </button>
            <button
              type="button"
              onClick={() => setGroundStep((s) => (s + 1 < GROUNDING_STEPS.length ? s + 1 : 0))}
              className="btn-primary"
              style={{ flex: 1, padding: '9px 14px', fontSize: '0.85rem' }}
            >
              {groundStep + 1 < GROUNDING_STEPS.length ? 'Next Sense' : 'Start Over'}
            </button>
          </div>
        </section>

        {/* 2. 4-4-6 Breathing (6 cols) */}
        <section className="glass-reflective span-6" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '14px', minHeight: '320px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '38px', height: '38px', borderRadius: '11px', background: 'var(--primary-soft)', color: 'var(--primary)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
              <Wind size={18} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.06rem' }}>4-4-6 Breathing</h2>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>4s inhale · 4s hold · 6s exhale</span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '18px 0', gap: '14px', flex: 1 }}>
            <div
              style={{
                width: '112px',
                height: '112px',
                borderRadius: '50%',
                background: 'var(--primary-soft)',
                border: '2px solid var(--primary)',
                boxShadow: '0 0 28px var(--primary-soft)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                transform: `scale(${breathRunning ? currentPhase.scale : 1})`,
                transition: `transform ${currentPhase.seconds}s cubic-bezier(0.37, 0, 0.63, 1)`,
              }}
            >
              <span style={{ fontSize: '1.45rem', fontWeight: 700, color: 'var(--primary)' }}>
                {secondsLeft}s
              </span>
            </div>
            <div style={{ fontSize: '0.94rem', fontWeight: 600 }}>
              {breathRunning ? currentPhase.label : 'Ready when you are'}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setBreathRunning((r) => !r)}
              className="btn-primary"
              style={{ flex: 1, padding: '9px 14px', fontSize: '0.85rem' }}
            >
              {breathRunning ? <Pause size={15} /> : <Play size={15} />}
              <span>{breathRunning ? 'Pause' : 'Start'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setBreathRunning(false);
                setPhaseIdx(0);
                setSecondsLeft(BREATH_PHASES[0].seconds);
              }}
              aria-label="Reset breathing pacer"
              className="btn-glass"
              style={{ padding: '9px 12px' }}
            >
              <RotateCcw size={15} />
            </button>
          </div>
        </section>

        {/* 3. Personalized Next Steps (12 cols) */}
        <section className="glass-reflective span-12" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '38px', height: '38px', borderRadius: '11px', background: 'var(--primary-soft)', color: 'var(--primary)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
              <CheckCircle2 size={18} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.06rem' }}>Personalized Next Steps</h2>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>From your latest conversation</span>
            </div>
          </div>

          {latestNextSteps && latestNextSteps.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {latestNextSteps.map((step, i) => {
                const done = completedSteps.includes(i);
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => toggleStepDone(i)}
                    className="glass-subtle"
                    style={{
                      padding: '12px',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '10px',
                      textAlign: 'left',
                      fontSize: '0.88rem',
                      opacity: done ? 0.65 : 1,
                    }}
                  >
                    <span
                      style={{
                        width: '20px',
                        height: '20px',
                        borderRadius: '6px',
                        border: done ? 'none' : '1.5px solid var(--primary)',
                        background: done ? 'var(--primary)' : 'transparent',
                        color: '#FFFFFF',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        marginTop: '1px',
                      }}
                    >
                      {done && <Check size={13} />}
                    </span>
                    <span style={{ textDecoration: done ? 'line-through' : 'none' }}>{step}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="glass-subtle" style={{ padding: '18px', fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              <p style={{ marginBottom: '14px' }}>
                No personalized next steps yet. Start a conversation so Yuva Saarthi can suggest small steps tailored to your situation.
              </p>
              {onOpenChat && (
                <button type="button" onClick={onOpenChat} className="btn-primary" style={{ padding: '8px 14px', fontSize: '0.84rem' }}>
                  Go to Chat
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
