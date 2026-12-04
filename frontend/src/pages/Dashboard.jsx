/**
 * Yuva Saarthi — Authenticated Home / Dashboard
 * Asymmetric 12-column Liquid Glass grid with real mood trend (only if data exists),
 * recent chat history, quick actions, and context-specific next steps.
 */

import React, { useState, useEffect } from 'react';
import {
  MessageCircle,
  Activity,
  Sparkles,
  ArrowRight,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { moodApi } from '../api/client.js';

import LiquidOrb from '../components/LiquidOrb.jsx';
import ShareSummaryCard from '../components/ShareSummaryCard.jsx';
import useScrollReveal from '../hooks/useScrollReveal.js';

function RevealCard({ className = '', style = {}, children }) {
  const { ref, isVisible } = useScrollReveal(0.08);
  return (
    <div ref={ref} className={`reveal-section ${isVisible ? 'is-visible' : ''} ${className}`} style={style}>
      {children}
    </div>
  );
}

function getGreeting() {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function Dashboard({
  userSession,
  sessions = [],
  latestNextSteps = [],
  onStartChat,
  onSelectSession,
  onNavigate,
  onOpenPublicShare,
}) {
  const [summary, setSummary] = useState(null);
  const [history, setHistory] = useState([]);
  const [loadingMood, setLoadingMood] = useState(true);

  useEffect(() => {
    let active = true;
    setLoadingMood(true);
    Promise.all([moodApi.getWeeklySummary(), moodApi.getHistory(7)])
      .then(([sumRes, histRes]) => {
        if (!active) return;
        setSummary(sumRes.data || null);
        setHistory(Array.isArray(histRes.data) ? histRes.data : []);
      })
      .catch(() => {
        if (!active) return;
        setSummary(null);
        setHistory([]);
      })
      .finally(() => {
        if (active) setLoadingMood(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const firstName = userSession?.first_name || userSession?.username || 'there';

  return (
    <div className="fluid-enter" style={{ maxWidth: '1120px', margin: '0 auto', padding: '24px 20px 56px' }}>
      {/* Greeting */}
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ fontSize: 'clamp(1.6rem, 3vw, 2.1rem)', marginBottom: '6px' }}>
          {getGreeting()}, {firstName}
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.96rem' }}>
          A calm space to check in with yourself, reflect, and take one small step forward.
        </p>
      </div>

      {/* Asymmetric 12-Column Grid */}
      <div className="ys-grid">
        {/* Prominent Primary Card: Start a Conversation (7 cols) with Level 3 Liquid Glass & Orb */}
        <section
          className="glass-liquid span-7"
          style={{
            padding: '28px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '20px',
            position: 'relative',
          }}
        >
          <div className="glass-liquid-backdrop" />
          <div style={{ position: 'absolute', top: '-22px', right: '-14px', zIndex: 1 }}>
            <LiquidOrb size={120} />
          </div>
          <div style={{ position: 'relative', zIndex: 2 }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '5px 12px',
                borderRadius: 'var(--radius-pill)',
                background: 'var(--primary-soft)',
                color: 'var(--primary)',
                fontSize: '0.78rem',
                fontWeight: 700,
                marginBottom: '14px',
              }}
            >
              <MessageCircle size={14} />
              <span>AI Companion · English &amp; Hinglish</span>
            </div>
            <h2 style={{ fontSize: '1.45rem', marginBottom: '8px' }}>
              Start a conversation
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.94rem', maxWidth: '480px' }}>
              Share what&apos;s weighing on your mind—academic stress, relationships, loneliness, or overwhelm—and work through it at your own pace.
            </p>
          </div>

          <div style={{ position: 'relative', zIndex: 2 }}>
            <button type="button" onClick={onStartChat} className="btn-primary">
              <span>Open Conversation</span>
              <ArrowRight size={16} />
            </button>
          </div>
        </section>

        {/* Supporting Quick Actions (5 cols stacked) */}
        <div className="span-5" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <button
            type="button"
            onClick={() => onNavigate('mood')}
            className="glass-card glass-card-interactive"
            style={{
              padding: '20px',
              textAlign: 'left',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '14px',
              width: '100%',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div
                style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '13px',
                  background: 'var(--primary-soft)',
                  color: 'var(--primary)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Activity size={20} />
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: '1rem', marginBottom: '2px' }}>Mood Check-in</div>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  Rate your day 1–10 and note how you feel
                </div>
              </div>
            </div>
            <ArrowRight size={17} color="var(--text-muted)" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('wellness')}
            className="glass-card glass-card-interactive"
            style={{
              padding: '20px',
              textAlign: 'left',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '14px',
              width: '100%',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div
                style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '13px',
                  background: 'var(--primary-soft)',
                  color: 'var(--primary)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Sparkles size={20} />
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: '1rem', marginBottom: '2px' }}>Wellness Tools</div>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  5-4-3-2-1 grounding &amp; 4-4-6 breathing pacer
                </div>
              </div>
            </div>
            <ArrowRight size={17} color="var(--text-muted)" />
          </button>
        </div>

        {/* Real Mood Trend Preview (6 cols) */}
        <RevealCard className="glass-card span-6" style={{ padding: '22px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <h2 style={{ fontSize: '1.05rem' }}>7-Day Mood Trend</h2>
            <button
              type="button"
              onClick={() => onNavigate('mood')}
              style={{ background: 'transparent', border: 'none', color: 'var(--primary)', fontSize: '0.84rem', fontWeight: 600 }}
            >
              Log Mood
            </button>
          </div>

          {loadingMood ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>Loading mood data...</p>
          ) : !summary || summary.total_entries === 0 || history.length === 0 ? (
            <div className="glass-subtle" style={{ padding: '18px', fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              No mood check-ins recorded yet. Log a check-in to see your real 7-day trend here.
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', gap: '12px' }}>
                <div className="glass-subtle" style={{ flex: 1, padding: '12px' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Average</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--primary)' }}>
                    {summary.average_score}/10
                  </div>
                </div>
                <div className="glass-subtle" style={{ flex: 1, padding: '12px' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Trend</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 600, textTransform: 'capitalize' }}>
                    {summary.trend}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'flex-end', gap: '8px', height: '76px', paddingTop: '6px' }}>
                {history.slice(-7).map((item) => (
                  <div key={item.id} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', height: '100%', justifyContent: 'flex-end' }}>
                    <div
                      title={`${item.score}/10 (${item.emotion})`}
                      style={{
                        width: '100%',
                        maxWidth: '28px',
                        height: `${Math.max(14, item.score * 8)}%`,
                        borderRadius: '8px 8px 3px 3px',
                        background: 'linear-gradient(180deg, var(--primary) 0%, var(--primary-deep) 100%)',
                      }}
                    />
                    <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)' }}>{item.score}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </RevealCard>

        {/* Recent Chat History (6 cols) */}
        <RevealCard className="glass-card span-6" style={{ padding: '22px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <h2 style={{ fontSize: '1.05rem' }}>Recent Conversations</h2>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              style={{ background: 'transparent', border: 'none', color: 'var(--primary)', fontSize: '0.84rem', fontWeight: 600 }}
            >
              View All
            </button>
          </div>

          {sessions.length === 0 ? (
            <div className="glass-subtle" style={{ padding: '18px', fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              Your past conversations will appear here once you start chatting.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {sessions.slice(0, 3).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSelectSession?.(s.id)}
                  className="glass-subtle"
                  style={{
                    padding: '11px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    textAlign: 'left',
                    width: '100%',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                    <Clock size={15} color="var(--primary)" style={{ flexShrink: 0 }} />
                    <span style={{ fontWeight: 500, fontSize: '0.9rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {s.title || 'Conversation'}
                    </span>
                  </div>
                  <ArrowRight size={14} color="var(--text-muted)" />
                </button>
              ))}
            </div>
          )}
        </RevealCard>

        {/* Share Well-Being Summary (12 cols) */}
        <ShareSummaryCard onOpenPublicShare={onOpenPublicShare} />

        {/* Context-Specific Next Steps (only when available) */}
        {latestNextSteps && latestNextSteps.length > 0 && (
          <section className="glass-card span-12" style={{ padding: '22px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
              <CheckCircle2 size={18} color="var(--primary)" />
              <h2 style={{ fontSize: '1.05rem' }}>Suggested Next Steps from Your Latest Chat</h2>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
              {latestNextSteps.map((step, i) => (
                <div key={i} className="glass-subtle" style={{ padding: '14px', fontSize: '0.9rem' }}>
                  {step}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
