/**
 * Yuva Saarthi — Mood Check-in
 * Liquid Glass 1-10 selector, optional emotion, optional note,
 * real database history, and 7-day trend only when actual entries exist.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Check, Activity } from 'lucide-react';
import { moodApi } from '../api/client.js';

const EMOTIONS = ['calm', 'hopeful', 'tired', 'anxious', 'stressed', 'lonely', 'sad', 'overwhelmed'];

export default function DailyCheckin() {
  const [score, setScore] = useState(6);
  const [emotion, setEmotion] = useState('calm');
  const [notes, setNotes] = useState('');
  const [history, setHistory] = useState([]);
  const [summary, setSummary] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const loadMoodData = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');
    try {
      const [histRes, sumRes] = await Promise.all([
        moodApi.getHistory(14),
        moodApi.getWeeklySummary(),
      ]);
      setHistory(Array.isArray(histRes.data) ? histRes.data : []);
      setSummary(sumRes.data || null);
    } catch {
      setErrorMsg('Could not load mood history right now.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMoodData();
  }, [loadMoodData]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      await moodApi.checkin({
        score,
        emotion: emotion || 'neutral',
        tags: [],
        notes: notes.trim() || undefined,
      });
      setNotes('');
      setStatusMsg('Mood check-in saved.');
      await loadMoodData();
    } catch {
      setErrorMsg('Failed to save check-in. Please ensure you are signed in.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fluid-enter" style={{ maxWidth: '1040px', margin: '0 auto', padding: '24px 20px 56px' }}>
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ fontSize: '1.8rem', marginBottom: '6px' }}>Mood Check-in</h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.94rem' }}>
          Take ten seconds to check in with yourself. Your entries stay private to your account.
        </p>
      </div>

      <div className="ys-grid">
        <form onSubmit={handleSubmit} className="glass-card span-6" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.9rem', marginBottom: '10px' }}>
              How are you feeling right now? <strong style={{ color: 'var(--primary)' }}>{score}/10</strong>
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '8px' }}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => {
                const selected = score === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setScore(val)}
                    style={{
                      padding: '11px 0',
                      borderRadius: 'var(--radius-sm)',
                      border: selected ? '1px solid var(--primary)' : '1px solid var(--border)',
                      background: selected
                        ? 'linear-gradient(135deg, var(--primary) 0%, var(--primary-deep) 100%)'
                        : 'var(--surface-2)',
                      color: selected ? '#FFFFFF' : 'var(--text)',
                      fontWeight: 700,
                      fontSize: '0.92rem',
                      boxShadow: selected ? '0 4px 14px rgba(65, 105, 225, 0.25)' : 'var(--glass-highlight)',
                    }}
                  >
                    {val}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontWeight: 600, fontSize: '0.9rem', marginBottom: '8px' }}>
              Emotion (optional)
            </label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px' }}>
              {EMOTIONS.map((em) => {
                const selected = emotion === em;
                return (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setEmotion(selected ? '' : em)}
                    style={{
                      padding: '6px 13px',
                      borderRadius: 'var(--radius-pill)',
                      border: selected ? '1px solid var(--primary)' : '1px solid var(--border)',
                      background: selected ? 'var(--primary-soft)' : 'var(--surface-2)',
                      color: selected ? 'var(--primary)' : 'var(--text)',
                      fontSize: '0.82rem',
                      fontWeight: selected ? 600 : 500,
                      textTransform: 'capitalize',
                    }}
                  >
                    {em}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="mood-note" style={{ display: 'block', fontWeight: 600, fontSize: '0.9rem', marginBottom: '8px' }}>
              Personal note (optional)
            </label>
            <textarea
              id="mood-note"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Anything you want to remember about today..."
              className="glass-input"
              style={{ resize: 'vertical' }}
            />
          </div>

          {statusMsg && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--success)', fontSize: '0.86rem', fontWeight: 600 }}>
              <Check size={16} />
              <span>{statusMsg}</span>
            </div>
          )}
          {errorMsg && <div style={{ color: 'var(--danger)', fontSize: '0.86rem' }}>{errorMsg}</div>}

          <button type="submit" disabled={isSaving} className="btn-primary">
            {isSaving ? 'Saving...' : 'Save Check-in'}
          </button>
        </form>

        <div className="glass-card span-6" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Activity size={18} color="var(--primary)" />
            <h2 style={{ fontSize: '1.08rem' }}>7-Day Trend &amp; History</h2>
          </div>

          {isLoading ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Loading your entries...</p>
          ) : !summary || summary.total_entries === 0 || history.length === 0 ? (
            <div className="glass-subtle" style={{ padding: '20px', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              No mood check-ins recorded yet. Submit your first check-in to see your real 7-day trend here.
            </div>
          ) : (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
                <div className="glass-subtle" style={{ padding: '12px' }}>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>7-Day Avg</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--primary)' }}>
                    {summary.average_score}/10
                  </div>
                </div>
                <div className="glass-subtle" style={{ padding: '12px' }}>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Trend</div>
                  <div style={{ fontSize: '1.02rem', fontWeight: 600, textTransform: 'capitalize' }}>
                    {summary.trend}
                  </div>
                </div>
                <div className="glass-subtle" style={{ padding: '12px' }}>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Entries</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 700 }}>{summary.total_entries}</div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'flex-end', gap: '8px', height: '92px', paddingTop: '8px' }}>
                {history.slice(-7).map((item) => (
                  <div key={item.id} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', height: '100%', justifyContent: 'flex-end' }}>
                    <div
                      title={`${item.score}/10 (${item.emotion})`}
                      style={{
                        width: '100%',
                        maxWidth: '30px',
                        height: `${Math.max(14, item.score * 8)}%`,
                        borderRadius: '8px 8px 3px 3px',
                        background: 'linear-gradient(180deg, var(--primary) 0%, var(--primary-deep) 100%)',
                      }}
                    />
                    <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)' }}>{item.score}</span>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '220px', overflowY: 'auto' }}>
                {[...history].reverse().slice(0, 6).map((item) => (
                  <div
                    key={item.id}
                    className="glass-subtle"
                    style={{
                      padding: '10px 12px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: '10px',
                      fontSize: '0.86rem',
                    }}
                  >
                    <div>
                      <strong style={{ textTransform: 'capitalize' }}>{item.emotion}</strong>
                      {item.notes && <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: '2px' }}>{item.notes}</div>}
                    </div>
                    <div style={{ fontWeight: 700, color: 'var(--primary)', whiteSpace: 'nowrap' }}>
                      {item.score}/10
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
