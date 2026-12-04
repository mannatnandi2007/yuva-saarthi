/**
 * Yuva Saarthi — Public Shared Summary Page (No Sidebar, No Auth Required)
 * Renders a read-only shared well-being summary fetched via signed expiring token.
 */

import React, { useState, useEffect } from 'react';
import { ArrowLeft, Share2, Clock, ShieldCheck, AlertCircle } from 'lucide-react';
import { shareApi } from '../api/client.js';
import ThemeToggle from '../components/ThemeToggle.jsx';

function formatDate(iso) {
  if (!iso) return 'Never';
  try {
    return new Date(iso).toLocaleString(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return String(iso);
  }
}

export default function SharedSummaryPage({ token, onGoHome, isDark, onToggleTheme }) {
  const [summaryData, setSummaryData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    if (!token || !token.trim()) {
      setErrorMsg('No share token was provided.');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setErrorMsg('');
    shareApi
      .getPublicSummary(token)
      .then((res) => {
        if (!active) return;
        setSummaryData(res.data);
      })
      .catch((err) => {
        if (!active) return;
        const detail = err?.response?.data?.detail;
        setErrorMsg(typeof detail === 'string' ? detail : 'This shared summary is invalid or has expired.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <header
        className="glass-panel"
        style={{
          height: '58px',
          margin: '12px 16px 0',
          padding: '0 16px',
          borderRadius: 'var(--radius-md)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button type="button" onClick={onGoHome} className="btn-glass" style={{ padding: '7px 12px', fontSize: '0.84rem' }}>
            <ArrowLeft size={15} />
            <span>Home</span>
          </button>
          <img
            src={isDark ? '/logo-dark.png' : '/logo-light.png'}
            alt="Yuva Saarthi"
            style={{
              height: '36px',
              width: 'auto',
              objectFit: 'contain',
              background: 'transparent',
            }}
          />
        </div>
        <ThemeToggle isDark={isDark} onToggle={onToggleTheme} />
      </header>

      <main className="fluid-enter" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px 16px' }}>
        <article
          data-testid="public-shared-summary"
          className="glass-panel"
          style={{ width: '100%', maxWidth: '680px', padding: '32px', display: 'flex', flexDirection: 'column', gap: '18px' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--primary)', fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            <Share2 size={15} />
            <span>Shared Well-Being Summary</span>
          </div>

          {isLoading ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem' }}>Loading shared summary...</p>
          ) : errorMsg ? (
            <div
              role="alert"
              style={{
                padding: '16px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--danger-soft)',
                border: '1px solid var(--danger-border)',
                color: 'var(--danger)',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                fontSize: '0.92rem',
              }}
            >
              <AlertCircle size={18} />
              <span>{errorMsg}</span>
            </div>
          ) : (
            <>
              <h1 style={{ fontSize: '1.65rem', margin: 0 }}>{summaryData?.title || 'Well-Being Summary'}</h1>

              <div
                data-testid="public-summary-text"
                className="glass-subtle"
                style={{
                  padding: '20px',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '0.96rem',
                  lineHeight: 1.7,
                  whiteSpace: 'pre-wrap',
                }}
              >
                {summaryData?.summary_text}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <Clock size={14} />
                  Created: {formatDate(summaryData?.created_at)}
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <Clock size={14} />
                  Expires: {formatDate(summaryData?.expires_at)}
                </span>
              </div>

              <div
                style={{
                  paddingTop: '12px',
                  borderTop: '1px solid var(--border)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '0.82rem',
                  color: 'var(--text-muted)',
                }}
              >
                <ShieldCheck size={16} color="var(--primary)" />
                <span>Read-only snapshot shared via Yuva Saarthi. Personal account identifiers are omitted.</span>
              </div>
            </>
          )}
        </article>
      </main>
    </div>
  );
}
