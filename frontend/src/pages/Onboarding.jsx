/**
 * Yuva Saarthi — Interactive Student Onboarding
 * 3-step introductory flow:
 * 1. Meet Yuva Saarthi AI Assistant
 * 2. Privacy & Safety Guarantee (DPDP Act)
 * 3. Initial Baseline Mood Check-in -> Leads straight to Chat
 */

import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Shield, Heart, Sparkles, MessageCircle, Lock } from 'lucide-react';
import { moodApi } from '../api/client';

export default function Onboarding({ onComplete, onNavigate }) {
  const [step, setStep] = useState(1);
  const [initialMood, setInitialMood] = useState(6);
  const [primaryStressor, setPrimaryStressor] = useState('');

  const stressors = [
    'Recent Relationship Breakup',
    'Hostel Room Loneliness',
    'Exam / Placement Stress',
    'Family Pressure & High Expectations',
    'Just curious & exploring',
  ];

  const handleFinish = async () => {
    try {
      await moodApi.checkin({
        score: initialMood,
        emotion: initialMood <= 4 ? 'anxious' : 'normal',
        source: 'onboarding',
        notes: `Initial onboarding baseline. Primary context: ${primaryStressor || 'Not specified'}`,
      });
    } catch (e) {
      // Non-fatal
    }
    if (onComplete) onComplete({ initialMood, primaryStressor });
    else onNavigate('chat');
  };

  return (
    <div
      style={{
        padding: '30px 20px',
        maxWidth: '680px',
        margin: '0 auto',
        width: '100%',
        fontFamily: 'var(--font-body)',
        color: 'var(--text)',
      }}
    >
      {/* Progress pill indicator */}
      <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', marginBottom: '24px' }}>
        {[1, 2, 3].map((num) => (
          <div
            key={num}
            style={{
              width: '40px',
              height: '8px',
              borderRadius: '4px',
              backgroundColor: step >= num ? 'var(--stroke)' : 'var(--surface-2, #E2DFE8)',
              border: '1px solid var(--stroke)',
              transition: 'background-color 0.2s ease',
            }}
          />
        ))}
      </div>

      <div
        style={{
          backgroundColor: 'var(--surface)',
          borderRadius: 'var(--radius-lg, 16px)',
          border: '2px solid var(--stroke)',
          boxShadow: 'var(--shadow-hard)',
          padding: '32px',
        }}
      >
        {/* STEP 1: Meet Yuva Saarthi AI Assistant */}
        {step === 1 && (
          <div style={{ textAlign: 'center' }}>
            <div
              style={{
                width: '72px',
                height: '72px',
                borderRadius: '20px',
                backgroundColor: 'var(--primary-soft, rgba(59, 130, 246, 0.14))',
                border: '1.5px solid var(--stroke)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 12px',
              }}
            >
              <Sparkles size={32} color="var(--primary, #3B82F6)" />
            </div>

            <h1 style={{ margin: '10px 0 8px', fontSize: '26px', fontWeight: 900, fontFamily: 'var(--font-heading)' }}>
              Welcome to Yuva Saarthi
            </h1>
            <p style={{ margin: '0 auto 24px', maxWidth: '440px', fontSize: '14px', lineHeight: '1.6', color: 'var(--text-muted)' }}>
              College can feel intense — exams, hostel life, breakups, and constant pressure. 
              Yuva Saarthi AI Assistant is your private conversational support system that listens in English and Hinglish without judgment.
            </p>

            <button
              type="button"
              onClick={() => setStep(2)}
              style={{
                padding: '12px 28px',
                borderRadius: 'var(--radius-pill)',
                backgroundColor: 'var(--stroke)',
                color: 'var(--bg)',
                border: '2px solid var(--stroke)',
                boxShadow: 'var(--shadow-hard-sm)',
                fontWeight: 800,
                fontSize: '14px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <span>Next: Privacy Guarantee</span>
              <ArrowRight size={16} strokeWidth={2.5} />
            </button>
          </div>
        )}

        {/* STEP 2: Privacy Guarantee */}
        {step === 2 && (
          <div>
            <div style={{ textAlign: 'center', marginBottom: '20px' }}>
              <div
                style={{
                  width: '50px',
                  height: '50px',
                  borderRadius: '50%',
                  backgroundColor: 'var(--mint, #B8F2E6)',
                  color: '#16131F',
                  border: '2px solid var(--stroke)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 12px',
                }}
              >
                <Shield size={26} strokeWidth={2.5} />
              </div>
              <h2 style={{ margin: '0 0 6px', fontSize: '24px', fontWeight: 900, fontFamily: 'var(--font-heading)' }}>
                Your Privacy is Non-Negotiable
              </h2>
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-muted)' }}>
                Built in strict alignment with India's Digital Personal Data Protection (DPDP) Act 2023.
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '24px' }}>
              <div style={{ padding: '12px 16px', backgroundColor: 'var(--surface-2, #F8F7FF)', borderRadius: '10px', border: '1.5px solid var(--stroke)', fontSize: '13px' }}>
                🔒 <strong>100% Confidential Conversations:</strong> Your daily thoughts and check-ins are encrypted. Nobody on campus has access.
              </div>
              <div style={{ padding: '12px 16px', backgroundColor: 'var(--surface-2, #F8F7FF)', borderRadius: '10px', border: '1.5px solid var(--stroke)', fontSize: '13px' }}>
                📞 <strong>Transparent Escalation Rules:</strong> Emergency contacts are only alerted if an acute life-threatening crisis is detected, with human-in-the-loop review.
              </div>
              <div style={{ padding: '12px 16px', backgroundColor: 'var(--butter, #FFE699)', color: '#16131F', borderRadius: '10px', border: '1.5px solid var(--stroke)', fontSize: '13px' }}>
                🛡️ <strong>Rule §3.4a Abuse Protection:</strong> If domestic violence or physical abuse is detected, personal contacts are bypassed entirely to protect you.
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button
                type="button"
                onClick={() => setStep(1)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                ← Back
              </button>

              <button
                type="button"
                onClick={() => setStep(3)}
                style={{
                  padding: '12px 28px',
                  borderRadius: 'var(--radius-pill)',
                  backgroundColor: 'var(--stroke)',
                  color: 'var(--bg)',
                  border: '2px solid var(--stroke)',
                  boxShadow: 'var(--shadow-hard-sm)',
                  fontWeight: 800,
                  fontSize: '14px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <span>I Understand, Continue</span>
                <ArrowRight size={16} strokeWidth={2.5} />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Initial Baseline Check-in */}
        {step === 3 && (
          <div>
            <div style={{ textAlign: 'center', marginBottom: '20px' }}>
              <h2 style={{ margin: '0 0 6px', fontSize: '24px', fontWeight: 900, fontFamily: 'var(--font-heading)' }}>
                Set Your Baseline Today
              </h2>
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-muted)' }}>
                How is your emotional battery feeling on a 1-10 scale?
              </p>
            </div>

            {/* 1-10 scale pills */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: '6px', marginBottom: '18px' }}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((score) => {
                const isSelected = initialMood === score;
                return (
                  <button
                    key={score}
                    type="button"
                    onClick={() => setInitialMood(score)}
                    style={{
                      padding: '10px 0',
                      borderRadius: '8px',
                      border: '2px solid var(--stroke)',
                      backgroundColor: isSelected ? 'var(--lilac, #C8B8FF)' : 'var(--surface-2, #F8F7FF)',
                      color: isSelected ? '#16131F' : 'var(--text)',
                      fontWeight: 900,
                      fontSize: '15px',
                      fontFamily: 'var(--font-heading)',
                      cursor: 'pointer',
                      transform: isSelected ? 'scale(1.08)' : 'scale(1)',
                    }}
                  >
                    {score}
                  </button>
                );
              })}
            </div>

            {/* Context tag */}
            <div style={{ marginBottom: '24px' }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '8px' }}>
                What’s on your mind today? (Optional)
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {stressors.map((item) => {
                  const isSelected = primaryStressor === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setPrimaryStressor(item)}
                      style={{
                        padding: '6px 14px',
                        borderRadius: 'var(--radius-pill)',
                        border: '1.5px solid var(--stroke)',
                        backgroundColor: isSelected ? 'var(--stroke)' : 'var(--surface-2, #F8F7FF)',
                        color: isSelected ? 'var(--bg)' : 'var(--text)',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button
                type="button"
                onClick={() => setStep(2)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                ← Back
              </button>

              <button
                type="button"
                onClick={handleFinish}
                style={{
                  padding: '12px 28px',
                  borderRadius: 'var(--radius-pill)',
                  backgroundColor: 'var(--stroke)',
                  color: 'var(--bg)',
                  border: '2px solid var(--stroke)',
                  boxShadow: 'var(--shadow-hard-sm)',
                  fontWeight: 800,
                  fontSize: '14px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <span>Enter Safe Space Chat</span>
                <MessageCircle size={16} strokeWidth={2.5} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

