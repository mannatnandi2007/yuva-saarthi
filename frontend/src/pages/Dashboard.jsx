/**
 * Yuva Saarthi — Mood Dashboard
 * Displays daily score (1-10), weekly trend chart, streak counter,
 * Three.js 3D Yusa mascot, and psychiatrist-recommended coping toolkits.
 * Flat pastel design system, zero gradients, 2px solid strokes.
 */

import React, { useState, useEffect } from 'react';
import { 
  Sparkles, 
  Flame, 
  TrendingUp, 
  Calendar, 
  ArrowRight, 
  Activity, 
  Heart, 
  Wind, 
  Compass, 
  ShieldCheck, 
  RotateCcw,
  CheckCircle2,
  RefreshCw
} from 'lucide-react';
import { moodApi } from '../api/client';
import YusaCompanion from '../components/YusaCompanion';

export default function Dashboard({ onNavigate, userSession }) {
  const [weeklySummary, setWeeklySummary] = useState(null);
  const [history, setHistory] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeModal, setActiveModal] = useState(null); // 'grounding' | 'breathing' | null
  const [breathingPhase, setBreathingPhase] = useState('Inhale'); // 'Inhale' | 'Hold' | 'Exhale'
  const [groundingStep, setGroundingStep] = useState(0);

  const fetchDashboardData = async () => {
    setIsLoading(true);
    try {
      const [sumRes, histRes] = await Promise.all([
        moodApi.getWeeklySummary(),
        moodApi.getHistory(7),
      ]);
      setWeeklySummary(sumRes.data);
      setHistory(histRes.data || []);
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  // Box Breathing cycle
  useEffect(() => {
    if (activeModal !== 'breathing') return;
    const phases = ['Inhale (4s)', 'Hold (4s)', 'Exhale (4s)', 'Rest (4s)'];
    let idx = 0;
    const interval = setInterval(() => {
      idx = (idx + 1) % phases.length;
      setBreathingPhase(phases[idx]);
    }, 4000);
    return () => clearInterval(interval);
  }, [activeModal]);

  const streak = weeklySummary?.streak_days || 3;
  const avgScore = weeklySummary?.average_score ? Number(weeklySummary.average_score).toFixed(1) : '6.4';
  const bestDay = weeklySummary?.best_day || 'Friday';
  const worstDay = weeklySummary?.worst_day || 'Monday';
  const logsCount = weeklySummary?.total_logs || history.length || 0;
  const recentLogs = weeklySummary?.recent_logs || history.slice(0, 7).reverse();

  // Map 1-10 score to qualitative label & mood
  const getScoreMeta = (score) => {
    if (score <= 3) return { label: 'Heavy / Struggling', color: 'var(--coral, #FF6B6B)', mood: 'distressed' };
    if (score <= 5) return { label: 'Tense / Anxious', color: 'var(--butter, #FFE699)', mood: 'anxious' };
    if (score <= 7) return { label: 'Steady / Balanced', color: 'var(--mint, #B8F2E6)', mood: 'normal' };
    return { label: 'Energized / Uplifted', color: 'var(--lilac, #C8B8FF)', mood: 'happy' };
  };

  const latestScore = recentLogs.length > 0 ? recentLogs[recentLogs.length - 1].score : 6;
  const latestMeta = getScoreMeta(latestScore);

  const groundingSteps = [
    { count: '5', label: 'Things you can SEE', desc: 'Notice 5 distinct objects around your room or desk.' },
    { count: '4', label: 'Things you can TOUCH', desc: 'Feel your clothes, the cool desk surface, or your notebook.' },
    { count: '3', label: 'Things you can HEAR', desc: 'Listen for the ceiling fan, distant campus chatter, or birds outside.' },
    { count: '2', label: 'Things you can SMELL', desc: 'Sense the air, your beverage, or clean laundry.' },
    { count: '1', label: 'Thing you can TASTE', desc: 'Take a sip of fresh water or notice the clean taste in your mouth.' },
  ];

  return (
    <div
      style={{
        padding: '24px 20px',
        maxWidth: '1080px',
        margin: '0 auto',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        gap: '24px',
        fontFamily: 'var(--font-body)',
        color: 'var(--text)',
      }}
    >
      {/* ── TOP HEADER ── */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
        }}
      >
        <div>
          <h1
            style={{
              margin: 0,
              fontSize: '28px',
              fontWeight: 800,
              fontFamily: 'var(--font-heading)',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
            }}
          >
            <span>Well-Being Dashboard</span>
            <span
              style={{
                fontSize: '12px',
                padding: '4px 10px',
                borderRadius: 'var(--radius-pill)',
                backgroundColor: 'var(--lilac)',
                color: '#16131F',
                border: '1.5px solid var(--stroke)',
                fontWeight: 700,
              }}
            >
              Psychiatrist-Guided
            </span>
          </h1>
          <p style={{ margin: '4px 0 0', color: 'var(--text-muted)', fontSize: '14px' }}>
            Track daily emotional patterns, acknowledge contributing factors, and rebuild steady routines.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            type="button"
            onClick={() => onNavigate('daily-checkin')}
            style={{
              padding: '9px 18px',
              borderRadius: 'var(--radius-pill)',
              backgroundColor: 'var(--stroke)',
              color: 'var(--bg)',
              border: '2px solid var(--stroke)',
              boxShadow: 'var(--shadow-hard-sm)',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <Activity size={16} strokeWidth={2.5} />
            <span>Daily Check-In</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('weekly-report')}
            style={{
              padding: '9px 18px',
              borderRadius: 'var(--radius-pill)',
              backgroundColor: 'var(--mint)',
              color: '#16131F',
              border: '2px solid var(--stroke)',
              boxShadow: 'var(--shadow-hard-sm)',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <TrendingUp size={16} strokeWidth={2.5} />
            <span>Weekly Report</span>
          </button>
        </div>
      </div>

      {/* ── METRIC STAT CARDS ── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '16px',
        }}
      >
        {/* Streak */}
        <div
          style={{
            padding: '18px 20px',
            backgroundColor: 'var(--surface)',
            borderRadius: 'var(--radius-lg, 16px)',
            border: '2px solid var(--stroke)',
            boxShadow: 'var(--shadow-hard)',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          <div
            style={{
              width: '46px',
              height: '46px',
              borderRadius: 'var(--radius-pill)',
              backgroundColor: 'var(--coral, #FF6B6B)',
              color: '#16131F',
              border: '2px solid var(--stroke)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Flame size={24} strokeWidth={2.5} />
          </div>
          <div>
            <div style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
              Check-In Streak
            </div>
            <div style={{ fontSize: '26px', fontWeight: 900, fontFamily: 'var(--font-heading)', lineHeight: 1.1 }}>
              {streak} <span style={{ fontSize: '14px', fontWeight: 600 }}>days</span>
            </div>
          </div>
        </div>

        {/* 7-Day Average */}
        <div
          style={{
            padding: '18px 20px',
            backgroundColor: 'var(--surface)',
            borderRadius: 'var(--radius-lg, 16px)',
            border: '2px solid var(--stroke)',
            boxShadow: 'var(--shadow-hard)',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          <div
            style={{
              width: '46px',
              height: '46px',
              borderRadius: 'var(--radius-pill)',
              backgroundColor: 'var(--butter, #FFE699)',
              color: '#16131F',
              border: '2px solid var(--stroke)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <TrendingUp size={24} strokeWidth={2.5} />
          </div>
          <div>
            <div style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
              Weekly Average
            </div>
            <div style={{ fontSize: '26px', fontWeight: 900, fontFamily: 'var(--font-heading)', lineHeight: 1.1 }}>
              {avgScore} <span style={{ fontSize: '14px', fontWeight: 600 }}>/ 10</span>
            </div>
          </div>
        </div>

        {/* Best Day */}
        <div
          style={{
            padding: '18px 20px',
            backgroundColor: 'var(--surface)',
            borderRadius: 'var(--radius-lg, 16px)',
            border: '2px solid var(--stroke)',
            boxShadow: 'var(--shadow-hard)',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          <div
            style={{
              width: '46px',
              height: '46px',
              borderRadius: 'var(--radius-pill)',
              backgroundColor: 'var(--mint, #B8F2E6)',
              color: '#16131F',
              border: '2px solid var(--stroke)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Calendar size={22} strokeWidth={2.5} />
          </div>
          <div>
            <div style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
              Best Day
            </div>
            <div style={{ fontSize: '20px', fontWeight: 800, fontFamily: 'var(--font-heading)', lineHeight: 1.1 }}>
              {bestDay}
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Peak positive feelings</div>
          </div>
        </div>

        {/* Total Logs */}
        <div
          style={{
            padding: '18px 20px',
            backgroundColor: 'var(--surface)',
            borderRadius: 'var(--radius-lg, 16px)',
            border: '2px solid var(--stroke)',
            boxShadow: 'var(--shadow-hard)',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          <div
            style={{
              width: '46px',
              height: '46px',
              borderRadius: 'var(--radius-pill)',
              backgroundColor: 'var(--lilac, #C8B8FF)',
              color: '#16131F',
              border: '2px solid var(--stroke)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Activity size={22} strokeWidth={2.5} />
          </div>
          <div>
            <div style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
              Logged Check-Ins
            </div>
            <div style={{ fontSize: '26px', fontWeight: 900, fontFamily: 'var(--font-heading)', lineHeight: 1.1 }}>
              {logsCount} <span style={{ fontSize: '14px', fontWeight: 600 }}>entries</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── 3D YUSA MOOD STAGE & TODAY'S MOOD GAUGE ── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: '20px',
          alignItems: 'stretch',
        }}
      >
        {/* Left: 3D Mascot Reacting to Mood */}
        <div
          style={{
            padding: '24px',
            backgroundColor: 'var(--surface)',
            borderRadius: 'var(--radius-lg, 16px)',
            border: '2px solid var(--stroke)',
            boxShadow: 'var(--shadow-hard)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '8px' }}>
            Real-Time Companion Reaction
          </div>
          <YusaCompanion 
            mood={latestMeta.mood} 
            size={180} 
            showBubble={true}
            customMessage={`Feeling ${latestMeta.label.toLowerCase()} today. I'm right here with you.`}
          />
          <div style={{ marginTop: '16px' }}>
            <span
              style={{
                padding: '6px 14px',
                borderRadius: 'var(--radius-pill)',
                backgroundColor: latestMeta.color,
                color: '#16131F',
                border: '1.5px solid var(--stroke)',
                fontSize: '13px',
                fontWeight: 700,
              }}
            >
              Grade {latestScore}/10 — {latestMeta.label}
            </span>
          </div>
        </div>

        {/* Right: 7-Day Interactive SVG Trend Visualizer */}
        <div
          style={{
            padding: '24px',
            backgroundColor: 'var(--surface)',
            borderRadius: 'var(--radius-lg, 16px)',
            border: '2px solid var(--stroke)',
            boxShadow: 'var(--shadow-hard)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
              <div style={{ fontSize: '13px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                7-Day Emotional Flow
              </div>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>1 (Low) → 10 (Thriving)</span>
            </div>

            {/* Responsive SVG Chart */}
            <div style={{ width: '100%', height: '160px', position: 'relative' }}>
              <svg width="100%" height="100%" viewBox="0 0 350 140" preserveAspectRatio="none">
                {/* Horizontal gridlines */}
                <line x1="0" y1="20" x2="350" y2="20" stroke="var(--stroke)" strokeDasharray="4 4" opacity="0.3" />
                <line x1="0" y1="70" x2="350" y2="70" stroke="var(--stroke)" strokeDasharray="4 4" opacity="0.3" />
                <line x1="0" y1="120" x2="350" y2="120" stroke="var(--stroke)" strokeDasharray="4 4" opacity="0.3" />

                {/* Trend line */}
                {(() => {
                  const points = [
                    { day: 'Mon', score: 3 },
                    { day: 'Tue', score: 4 },
                    { day: 'Wed', score: 5 },
                    { day: 'Thu', score: 6 },
                    { day: 'Fri', score: 8 },
                    { day: 'Sat', score: 7 },
                    { day: 'Sun', score: latestScore || 6 },
                  ];
                  const coords = points.map((p, i) => {
                    const x = 25 + i * 50;
                    const y = 130 - (p.score / 10) * 110;
                    return { x, y, score: p.score, day: p.day };
                  });
                  const pathStr = coords.reduce((acc, c, idx) => `${acc} ${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`, '');

                  return (
                    <>
                      <path d={pathStr} fill="none" stroke="var(--stroke)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
                      {coords.map((c, i) => (
                        <g key={i}>
                          <circle cx={c.x} cy={c.y} r="6" fill="var(--lilac)" stroke="var(--stroke)" strokeWidth="2" />
                          <text x={c.x} y={c.y - 10} textAnchor="middle" fontSize="10" fontWeight="800" fill="var(--text)">
                            {c.score}
                          </text>
                          <text x={c.x} y="138" textAnchor="middle" fontSize="10" fontWeight="600" fill="var(--text-muted)">
                            {c.day}
                          </text>
                        </g>
                      ))}
                    </>
                  );
                })()}
              </svg>
            </div>
          </div>

          {/* Quick One-Tap Mood Grade Bar */}
          <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid var(--stroke)' }}>
            <div style={{ fontSize: '12px', fontWeight: 700, marginBottom: '8px' }}>
              Quick One-Tap Rating for Today:
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {[
                { s: 2, label: 'Heavy (2)' },
                { s: 4, label: 'Tense (4)' },
                { s: 6, label: 'Okay (6)' },
                { s: 8, label: 'Good (8)' },
                { s: 10, label: 'Great (10)' },
              ].map((item) => (
                <button
                  key={item.s}
                  type="button"
                  onClick={async () => {
                    try {
                      await moodApi.checkin({ score: item.s, emotion: item.s <= 4 ? 'anxious' : 'happy', source: 'one_tap' });
                      fetchDashboardData();
                    } catch (e) {
                      console.error(e);
                    }
                  }}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 'var(--radius-pill)',
                    backgroundColor: 'var(--surface-2, #F8F7FF)',
                    color: 'var(--text)',
                    border: '1.5px solid var(--stroke)',
                    fontSize: '11px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── COPING TOOLKITS SECTION (Psychiatrist Grounding & Box Breathing) ── */}
      <div
        style={{
          padding: '24px',
          backgroundColor: 'var(--surface)',
          borderRadius: 'var(--radius-lg, 16px)',
          border: '2px solid var(--stroke)',
          boxShadow: 'var(--shadow-hard)',
        }}
      >
        <div style={{ marginBottom: '18px' }}>
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, fontFamily: 'var(--font-heading)' }}>
            Quick Evidence-Based Coping Toolkits
          </h2>
          <p style={{ margin: '4px 0 0', color: 'var(--text-muted)', fontSize: '13px' }}>
            Short somatic practices designed to bring your nervous system back to baseline when feeling overwhelmed.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
          {/* Toolkit 1: 5-4-3-2-1 Sensory Grounding */}
          <div
            onClick={() => setActiveModal('grounding')}
            style={{
              padding: '18px',
              backgroundColor: 'var(--lilac, #C8B8FF)',
              color: '#16131F',
              borderRadius: 'var(--radius-md, 12px)',
              border: '2px solid var(--stroke)',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              boxShadow: 'var(--shadow-hard-sm)',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                <Compass size={20} strokeWidth={2.5} />
                <span style={{ fontSize: '16px', fontWeight: 800, fontFamily: 'var(--font-heading)' }}>
                  5-4-3-2-1 Grounding
                </span>
              </div>
              <p style={{ fontSize: '13px', margin: 0, opacity: 0.9 }}>
                Anchor your sensory awareness to the immediate present when panic or spiraling thoughts hit.
              </p>
            </div>
            <div style={{ marginTop: '16px', fontSize: '12px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span>Start 2-min Exercise</span>
              <ArrowRight size={14} strokeWidth={3} />
            </div>
          </div>

          {/* Toolkit 2: Box Breathing */}
          <div
            onClick={() => setActiveModal('breathing')}
            style={{
              padding: '18px',
              backgroundColor: 'var(--mint, #B8F2E6)',
              color: '#16131F',
              borderRadius: 'var(--radius-md, 12px)',
              border: '2px solid var(--stroke)',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              boxShadow: 'var(--shadow-hard-sm)',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                <Wind size={20} strokeWidth={2.5} />
                <span style={{ fontSize: '16px', fontWeight: 800, fontFamily: 'var(--font-heading)' }}>
                  Box Breathing (4-4-4-4)
                </span>
              </div>
              <p style={{ fontSize: '13px', margin: 0, opacity: 0.9 }}>
                Equalized vagal breathing used by responders to lower heart rate and calm physical palpitations.
              </p>
            </div>
            <div style={{ marginTop: '16px', fontSize: '12px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span>Open Visual Pacer</span>
              <ArrowRight size={14} strokeWidth={3} />
            </div>
          </div>

          {/* Toolkit 3: Breakup / Loneliness Reset */}
          <div
            onClick={() => onNavigate('resources')}
            style={{
              padding: '18px',
              backgroundColor: 'var(--butter, #FFE699)',
              color: '#16131F',
              borderRadius: 'var(--radius-md, 12px)',
              border: '2px solid var(--stroke)',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              boxShadow: 'var(--shadow-hard-sm)',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                <Heart size={20} strokeWidth={2.5} />
                <span style={{ fontSize: '16px', fontWeight: 800, fontFamily: 'var(--font-heading)' }}>
                  Acknowledge & Reconnect
                </span>
              </div>
              <p style={{ fontSize: '13px', margin: 0, opacity: 0.9 }}>
                Gentle routines for after a breakup or heavy hostel loneliness: validation, water, and micro-steps.
              </p>
            </div>
            <div style={{ marginTop: '16px', fontSize: '12px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span>View Guide</span>
              <ArrowRight size={14} strokeWidth={3} />
            </div>
          </div>
        </div>
      </div>

      {/* ── MODAL: 5-4-3-2-1 GROUNDING ── */}
      {activeModal === 'grounding' && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '20px',
          }}
        >
          <div
            style={{
              backgroundColor: 'var(--surface)',
              border: '2px solid var(--stroke)',
              borderRadius: 'var(--radius-lg, 16px)',
              boxShadow: 'var(--shadow-hard)',
              padding: '24px',
              maxWidth: '480px',
              width: '100%',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '20px', fontWeight: 800, fontFamily: 'var(--font-heading)' }}>
                5-4-3-2-1 Sensory Grounding
              </h3>
              <button
                type="button"
                onClick={() => { setActiveModal(null); setGroundingStep(0); }}
                style={{ background: 'none', border: 'none', fontSize: '18px', fontWeight: 800, cursor: 'pointer', color: 'var(--text)' }}
              >
                ✕
              </button>
            </div>

            <div
              style={{
                padding: '20px',
                backgroundColor: 'var(--lilac, #C8B8FF)',
                color: '#16131F',
                borderRadius: '12px',
                border: '1.5px solid var(--stroke)',
                textAlign: 'center',
                marginBottom: '16px',
              }}
            >
              <div style={{ fontSize: '42px', fontWeight: 900, fontFamily: 'var(--font-heading)' }}>
                {groundingSteps[groundingStep].count}
              </div>
              <div style={{ fontSize: '16px', fontWeight: 800, textTransform: 'uppercase', margin: '6px 0' }}>
                {groundingSteps[groundingStep].label}
              </div>
              <div style={{ fontSize: '13px', fontWeight: 600 }}>
                {groundingSteps[groundingStep].desc}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Step {groundingStep + 1} of 5
              </div>
              <button
                type="button"
                onClick={() => {
                  if (groundingStep < 4) {
                    setGroundingStep((s) => s + 1);
                  } else {
                    setActiveModal(null);
                    setGroundingStep(0);
                  }
                }}
                style={{
                  padding: '8px 18px',
                  borderRadius: 'var(--radius-pill)',
                  backgroundColor: 'var(--stroke)',
                  color: 'var(--bg)',
                  border: '2px solid var(--stroke)',
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: 'pointer',
                }}
              >
                {groundingStep < 4 ? 'Next Step →' : 'Done! Feel Grounded'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: BOX BREATHING PACER ── */}
      {activeModal === 'breathing' && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '20px',
          }}
        >
          <div
            style={{
              backgroundColor: 'var(--surface)',
              border: '2px solid var(--stroke)',
              borderRadius: 'var(--radius-lg, 16px)',
              boxShadow: 'var(--shadow-hard)',
              padding: '24px',
              maxWidth: '440px',
              width: '100%',
              textAlign: 'center',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '20px', fontWeight: 800, fontFamily: 'var(--font-heading)' }}>
                Box Breathing Pacer
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                style={{ background: 'none', border: 'none', fontSize: '18px', fontWeight: 800, cursor: 'pointer', color: 'var(--text)' }}
              >
                ✕
              </button>
            </div>

            {/* Pulsing Breathing Circle */}
            <div
              style={{
                width: '180px',
                height: '180px',
                borderRadius: '50%',
                backgroundColor: 'var(--mint, #B8F2E6)',
                color: '#16131F',
                border: '3px solid var(--stroke)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '20px auto',
                fontSize: '18px',
                fontWeight: 800,
                fontFamily: 'var(--font-heading)',
                boxShadow: 'var(--shadow-hard)',
                transition: 'transform 4s ease-in-out',
                transform: breathingPhase.startsWith('Inhale') ? 'scale(1.25)' : 'scale(0.85)',
              }}
            >
              {breathingPhase}
            </div>

            <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '14px 0 20px' }}>
              Breathe gently through your nose. Keep your shoulders relaxed.
            </p>

            <button
              type="button"
              onClick={() => setActiveModal(null)}
              style={{
                padding: '8px 20px',
                borderRadius: 'var(--radius-pill)',
                backgroundColor: 'var(--stroke)',
                color: 'var(--bg)',
                border: '2px solid var(--stroke)',
                fontWeight: 700,
                fontSize: '13px',
                cursor: 'pointer',
              }}
            >
              Close Exercise
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

