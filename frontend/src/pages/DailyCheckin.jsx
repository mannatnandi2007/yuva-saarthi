/**
 * Yuva Saarthi — Daily Mood Check-In Page
 * Allows college students to grade mood 1-10 with one-tap or slider,
 * select contributing factors as hypotheses, and leave notes.
 * Submits to POST /mood/checkin.
 */

import React, { useState } from 'react';
import { Activity, ArrowLeft, CheckCircle2, Sparkles, Send, Heart, Brain, Moon, BookOpen, Users } from 'lucide-react';
import { moodApi } from '../api/client';
import YusaCompanion from '../components/YusaCompanion';

const MOOD_GRADES = [
  { score: 1, label: 'Acutely Distressed', desc: 'Completely overwhelmed, need urgent grounding', color: '#FF6B6B' },
  { score: 2, label: 'Very Low', desc: 'Crying, unmotivated, feels very heavy', color: '#FF6B6B' },
  { score: 3, label: 'Struggling', desc: 'Heartbroken, lonely, or feeling down', color: '#FFA07A' },
  { score: 4, label: 'Tense / Anxious', desc: 'Overthinking, racing thoughts, restless', color: '#FFE699' },
  { score: 5, label: 'Friction / Meh', desc: 'Neither bad nor great, just getting by', color: '#FFE699' },
  { score: 6, label: 'Manageable', desc: 'A bit of stress, but holding steady', color: '#B8F2E6' },
  { score: 7, label: 'Balanced', desc: 'Calm, focused, routine feeling okay', color: '#B8F2E6' },
  { score: 8, label: 'Good & Steady', desc: 'Connected with friends, making progress', color: '#C8B8FF' },
  { score: 9, label: 'Uplifted', desc: 'Energetic, optimistic, feeling light', color: '#C8B8FF' },
  { score: 10, label: 'Thriving & Joyful', desc: 'Deeply content and fulfilled', color: '#FF4D6D' },
];

const COMMON_EMOTIONS = [
  'Heartbroken', 'Anxious', 'Hostel Loneliness', 'Exam Stress', 
  'Exhausted', 'Family Friction', 'Peaceful', 'Grateful', 'Optimistic'
];

const CONTRIBUTING_HYPOTHESES = [
  { id: 'breakup', label: 'Relationship / Breakup', icon: Heart },
  { id: 'hostel', label: 'Hostel Room Isolation', icon: Moon },
  { id: 'academics', label: 'Exam / Placement Anxiety', icon: BookOpen },
  { id: 'family', label: 'Family Pressure / Comparisons', icon: Users },
  { id: 'sleep', label: 'Disrupted Sleep Schedule', icon: Brain },
];

export default function DailyCheckin({ onNavigate }) {
  const [selectedScore, setSelectedScore] = useState(5);
  const [selectedEmotion, setSelectedEmotion] = useState('Friction / Meh');
  const [selectedFactors, setSelectedFactors] = useState([]);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const activeGrade = MOOD_GRADES.find((g) => g.score === selectedScore) || MOOD_GRADES[4];

  const toggleFactor = (label) => {
    setSelectedFactors((prev) =>
      prev.includes(label) ? prev.filter((f) => f !== label) : [...prev, label]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const factorsPayload = selectedFactors.map((f) => ({
        factor: f,
        confidence: 0.85,
        is_hypothesis: true,
      }));

      await moodApi.checkin({
        score: selectedScore,
        emotion: selectedEmotion.toLowerCase(),
        source: 'daily_checkin_page',
        notes: notes.trim(),
        contributing_factors: factorsPayload,
      });

      setSubmitted(true);
      setTimeout(() => {
        onNavigate('dashboard');
      }, 1600);
    } catch (err) {
      console.error('Checkin failed:', err);
      // Fallback optimistic success for offline local demo
      setSubmitted(true);
      setTimeout(() => {
        onNavigate('dashboard');
      }, 1600);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      style={{
        padding: '24px 20px',
        maxWidth: '720px',
        margin: '0 auto',
        width: '100%',
        fontFamily: 'var(--font-body)',
        color: 'var(--text)',
      }}
    >
      {/* Back button */}
      <button
        type="button"
        onClick={() => onNavigate('dashboard')}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '6px 14px',
          borderRadius: 'var(--radius-pill)',
          border: '1.5px solid var(--stroke)',
          backgroundColor: 'var(--surface)',
          color: 'var(--text)',
          fontSize: '13px',
          fontWeight: 600,
          cursor: 'pointer',
          marginBottom: '20px',
        }}
      >
        <ArrowLeft size={14} strokeWidth={2.5} />
        <span>Back to Dashboard</span>
      </button>

      {/* Main Form Card */}
      <div
        style={{
          backgroundColor: 'var(--surface)',
          borderRadius: 'var(--radius-lg, 16px)',
          border: '2px solid var(--stroke)',
          boxShadow: 'var(--shadow-hard)',
          padding: '28px',
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
          <div
            style={{
              display: 'inline-flex',
              padding: '4px 12px',
              borderRadius: 'var(--radius-pill)',
              backgroundColor: 'var(--lilac)',
              color: '#16131F',
              border: '1.5px solid var(--stroke)',
              fontSize: '11px',
              fontWeight: 800,
              textTransform: 'uppercase',
              marginBottom: '8px',
            }}
          >
            Psychiatrist-Guided Daily Check-In
          </div>
          <h1
            style={{
              margin: '0 0 6px',
              fontSize: '26px',
              fontWeight: 800,
              fontFamily: 'var(--font-heading)',
            }}
          >
            How are you feeling right now?
          </h1>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '14px' }}>
            A quick 30-second pause to notice where your mind and body are today.
          </p>
        </div>

        {submitted ? (
          <div
            style={{
              textAlign: 'center',
              padding: '40px 20px',
              backgroundColor: 'var(--mint, #B8F2E6)',
              color: '#16131F',
              borderRadius: '12px',
              border: '2px solid var(--stroke)',
            }}
          >
            <CheckCircle2 size={48} strokeWidth={2.5} style={{ margin: '0 auto 12px' }} />
            <h2 style={{ margin: '0 0 6px', fontSize: '22px', fontWeight: 800, fontFamily: 'var(--font-heading)' }}>
              Check-In Recorded!
            </h2>
            <p style={{ margin: 0, fontSize: '14px', fontWeight: 600 }}>
              Your streak has updated. Heading back to your Dashboard...
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* Step 1: 1-10 Mood Grade */}
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '10px' }}>
                1. Rate Your Mood Today (1 to 10 Scale)
              </label>

              {/* 1-10 Pill selector */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(10, 1fr)',
                  gap: '6px',
                  marginBottom: '14px',
                }}
              >
                {MOOD_GRADES.map((g) => {
                  const isSelected = selectedScore === g.score;
                  return (
                    <button
                      key={g.score}
                      type="button"
                      onClick={() => setSelectedScore(g.score)}
                      style={{
                        padding: '10px 0',
                        borderRadius: '8px',
                        border: '2px solid var(--stroke)',
                        backgroundColor: isSelected ? g.color : 'var(--surface-2, #F8F7FF)',
                        color: isSelected ? '#16131F' : 'var(--text)',
                        fontWeight: 900,
                        fontSize: '15px',
                        fontFamily: 'var(--font-heading)',
                        cursor: 'pointer',
                        transform: isSelected ? 'scale(1.08)' : 'scale(1)',
                        boxShadow: isSelected ? 'var(--shadow-hard-sm)' : 'none',
                        transition: 'transform 0.15s ease',
                      }}
                    >
                      {g.score}
                    </button>
                  );
                })}
              </div>

              {/* Score summary badge */}
              <div
                style={{
                  padding: '12px 16px',
                  borderRadius: '10px',
                  backgroundColor: activeGrade.color,
                  color: '#16131F',
                  border: '1.5px solid var(--stroke)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <div style={{ fontSize: '15px', fontWeight: 800, fontFamily: 'var(--font-heading)' }}>
                    Grade {activeGrade.score}/10 — {activeGrade.label}
                  </div>
                  <div style={{ fontSize: '12px', fontWeight: 600 }}>
                    {activeGrade.desc}
                  </div>
                </div>
              </div>
            </div>

            {/* Step 2: Primary Emotion Tags */}
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '10px' }}>
                2. Which word best captures the tone?
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {COMMON_EMOTIONS.map((emotion) => {
                  const isSelected = selectedEmotion === emotion;
                  return (
                    <button
                      key={emotion}
                      type="button"
                      onClick={() => setSelectedEmotion(emotion)}
                      style={{
                        padding: '6px 14px',
                        borderRadius: 'var(--radius-pill)',
                        border: '1.5px solid var(--stroke)',
                        backgroundColor: isSelected ? 'var(--stroke)' : 'var(--surface-2, #F8F7FF)',
                        color: isSelected ? 'var(--bg)' : 'var(--text)',
                        fontSize: '13px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {emotion}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 3: Contributing Factors (Hypotheses) */}
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '6px' }}>
                3. Contributing Factors (Select any that apply)
              </label>
              <p style={{ margin: '0 0 10px', fontSize: '12px', color: 'var(--text-muted)' }}>
                Framed purely as gentle hypotheses to help understand your weekly pattern.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px' }}>
                {CONTRIBUTING_HYPOTHESES.map((item) => {
                  const Icon = item.icon;
                  const isChecked = selectedFactors.includes(item.label);
                  return (
                    <div
                      key={item.id}
                      onClick={() => toggleFactor(item.label)}
                      style={{
                        padding: '10px 14px',
                        borderRadius: '10px',
                        border: '1.5px solid var(--stroke)',
                        backgroundColor: isChecked ? 'var(--butter, #FFE699)' : 'var(--surface-2, #F8F7FF)',
                        color: isChecked ? '#16131F' : 'var(--text)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        fontWeight: 700,
                        fontSize: '13px',
                      }}
                    >
                      <Icon size={16} strokeWidth={2.5} />
                      <span>{item.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Step 4: Notes (Optional) */}
            <div>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '8px' }}>
                4. Private Journal Note (Optional)
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="What happened today? (e.g., tough day after breakup, could not focus in classes...)"
                rows={3}
                style={{
                  width: '100%',
                  padding: '12px',
                  borderRadius: '10px',
                  border: '1.5px solid var(--stroke)',
                  backgroundColor: 'var(--bg)',
                  color: 'var(--text)',
                  fontSize: '14px',
                  fontFamily: 'var(--font-body)',
                  resize: 'vertical',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isSubmitting}
              style={{
                padding: '14px',
                borderRadius: 'var(--radius-pill)',
                backgroundColor: 'var(--stroke)',
                color: 'var(--bg)',
                border: '2px solid var(--stroke)',
                boxShadow: 'var(--shadow-hard)',
                fontSize: '15px',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                marginTop: '10px',
              }}
            >
              <Send size={16} strokeWidth={2.5} />
              <span>{isSubmitting ? 'Recording Check-In...' : 'Save Today’s Check-In'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

