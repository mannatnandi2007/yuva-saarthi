/**
 * Yuva Saarthi — Share Summary Card
 * Lets authenticated users generate a sanitized well-being summary and create
 * an expiring public share link.
 */

import React, { useState } from 'react';
import { Share2, Sparkles, Link as LinkIcon, Copy, Check, ExternalLink } from 'lucide-react';
import { shareApi } from '../api/client.js';

export default function ShareSummaryCard({ currentSessionId = null, onOpenPublicShare }) {
  const [title, setTitle] = useState('7-Day Well-Being Summary');
  const [summaryText, setSummaryText] = useState('');
  const [expiresInHours, setExpiresInHours] = useState(24);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isCreatingLink, setIsCreatingLink] = useState(false);
  const [createdShare, setCreatedShare] = useState(null);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleGenerate = async () => {
    setIsGenerating(true);
    setErrorMsg('');
    setCreatedShare(null);
    try {
      const payload = currentSessionId ? { session_id: currentSessionId } : {};
      const res = await shareApi.generateSummary(payload);
      setTitle(res.data?.title || 'Well-Being Summary');
      setSummaryText(res.data?.summary_text || '');
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setErrorMsg(typeof detail === 'string' ? detail : 'Could not generate summary right now.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCreateShareLink = async () => {
    const trimmed = summaryText.trim();
    if (!trimmed) {
      setErrorMsg('Please generate or enter a summary before creating a share link.');
      return;
    }
    if (summaryText.length > 10000) {
      setErrorMsg('Summary must be 10,000 characters or fewer.');
      return;
    }

    setIsCreatingLink(true);
    setErrorMsg('');
    setCopied(false);
    try {
      const res = await shareApi.createShareLink({
        title: title.trim() || 'Well-Being Summary',
        summary_text: summaryText,
        expires_in_hours: Number(expiresInHours),
      });
      setCreatedShare(res.data);
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setErrorMsg(typeof detail === 'string' ? detail : 'Could not create share link.');
    } finally {
      setIsCreatingLink(false);
    }
  };

  const fullShareUrl =
    createdShare?.token && typeof window !== 'undefined'
      ? `${window.location.origin}/share/${encodeURIComponent(createdShare.token)}`
      : '';

  const handleCopy = async () => {
    if (!fullShareUrl) return;
    try {
      await navigator.clipboard.writeText(fullShareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section className="glass-card span-12" style={{ padding: '22px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '11px',
              background: 'var(--primary-soft)',
              color: 'var(--primary)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Share2 size={18} />
          </div>
          <div>
            <h2 style={{ fontSize: '1.08rem', margin: 0 }}>Share Well-Being Summary</h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', margin: 0 }}>
              Generate a private snapshot and create an expiring read-only link for a counsellor or trusted adult.
            </p>
          </div>
        </div>

        <button
          type="button"
          data-testid="generate-summary-btn"
          onClick={handleGenerate}
          disabled={isGenerating}
          className="btn-glass"
          style={{ padding: '9px 14px', fontSize: '0.86rem', fontWeight: 600 }}
        >
          <Sparkles size={15} />
          <span>{isGenerating ? 'Generating...' : 'Generate Summary'}</span>
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '10px', alignItems: 'center' }}>
          <input
            type="text"
            aria-label="Summary title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            placeholder="Summary title"
            className="glass-input"
          />
          <select
            aria-label="Link expiration"
            value={expiresInHours}
            onChange={(e) => setExpiresInHours(Number(e.target.value))}
            className="glass-input"
            style={{ width: 'auto', minWidth: '140px' }}
          >
            <option value={1}>Expires in 1 hour</option>
            <option value={24}>Expires in 24 hours</option>
            <option value={168}>Expires in 7 days</option>
          </select>
        </div>

        <textarea
          data-testid="share-summary-textarea"
          aria-label="Summary text"
          rows={4}
          value={summaryText}
          onChange={(e) => setSummaryText(e.target.value)}
          placeholder="Click 'Generate Summary' or write a short reflection to share..."
          className="glass-input"
          style={{ resize: 'vertical', minHeight: '96px', lineHeight: 1.55 }}
        />

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            {summaryText.length} / 10,000 characters
          </span>

          <button
            type="button"
            data-testid="create-share-link-btn"
            onClick={handleCreateShareLink}
            disabled={isCreatingLink || !summaryText.trim()}
            className="btn-primary"
            style={{ padding: '9px 16px', fontSize: '0.88rem' }}
          >
            <LinkIcon size={15} />
            <span>{isCreatingLink ? 'Creating Link...' : 'Create Share Link'}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div role="alert" style={{ color: 'var(--danger)', fontSize: '0.85rem', fontWeight: 500 }}>
          {errorMsg}
        </div>
      )}

      {createdShare?.token && (
        <div
          data-testid="share-link-result"
          className="glass-subtle"
          style={{
            padding: '14px',
            borderRadius: 'var(--radius-md)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--primary)' }}>
            Public Share Link Created
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
            <input
              type="text"
              readOnly
              data-testid="share-link-url"
              aria-label="Generated share link"
              value={fullShareUrl}
              className="glass-input"
              style={{ flex: 1, minWidth: '220px', fontSize: '0.82rem' }}
            />
            <button
              type="button"
              onClick={handleCopy}
              className="btn-glass"
              style={{ padding: '8px 12px', fontSize: '0.82rem' }}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
            <a
              href={fullShareUrl}
              data-testid="open-share-link"
              onClick={(e) => {
                if (onOpenPublicShare) {
                  e.preventDefault();
                  onOpenPublicShare(createdShare.token);
                }
              }}
              className="btn-primary"
              style={{ padding: '8px 12px', fontSize: '0.82rem', textDecoration: 'none' }}
            >
              <ExternalLink size={14} />
              <span>Open Public Page</span>
            </a>
          </div>
        </div>
      )}
    </section>
  );
}
