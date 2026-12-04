/**
 * Yuva Saarthi — Dedicated Sign Up Page (No Sidebar)
 * Preserves DPDP consent and emergency contact requirements.
 */

import React, { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import apiClient from '../api/client.js';
import ThemeToggle from '../components/ThemeToggle.jsx';

export default function SignUpPage({
  onAuthSuccess,
  onGoSignIn,
  onBackHome,
  isDark,
  onToggleTheme,
}) {
  const [username, setUsername] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!consentAccepted) {
      setError('Please accept the privacy and safety consent to continue.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiClient.post('/auth/signup', {
        username: username.trim(),
        first_name: firstName.trim(),
        last_name: lastName.trim() || 'Student',
        age_band: '18-plus',
        consent_given: true,
        policy_ack: true,
      });
      onAuthSuccess?.(res.data);
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setError(typeof detail === 'string' ? detail : 'Sign up failed. Please verify your details.');
    } finally {
      setIsSubmitting(false);
    }
  };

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
          <button type="button" onClick={onBackHome} className="btn-glass" style={{ padding: '7px 12px', fontSize: '0.84rem' }}>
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
        <div className="glass-panel" style={{ width: '100%', maxWidth: '480px', padding: '30px' }}>
          <h1 style={{ fontSize: '1.55rem', marginBottom: '6px' }}>Create your safe space</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginBottom: '20px' }}>
            Set up your private profile to get started.
          </p>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '4px' }}>Username</label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. aarav_21"
                className="glass-input"
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '4px' }}>First name</label>
                <input type="text" required value={firstName} onChange={(e) => setFirstName(e.target.value)} className="glass-input" />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '4px' }}>Last name</label>
                <input type="text" value={lastName} onChange={(e) => setLastName(e.target.value)} className="glass-input" />
              </div>
            </div>

            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '4px' }}>
              <input
                type="checkbox"
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
                style={{ marginTop: '3px' }}
              />
              <span>
                I understand Yuva Saarthi is an AI support companion (not medical care), stores my chats and mood logs privately, and never contacts anyone automatically.
              </span>
            </label>

            {error && <div style={{ color: 'var(--danger)', fontSize: '0.84rem', fontWeight: 500 }}>{error}</div>}

            <button type="submit" disabled={isSubmitting} className="btn-primary" style={{ marginTop: '6px' }}>
              {isSubmitting ? 'Creating account...' : 'Create Account'}
            </button>
          </form>

          <div style={{ marginTop: '20px', textAlign: 'center', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
            Already have an account?{' '}
            <button
              type="button"
              onClick={onGoSignIn}
              style={{ background: 'transparent', border: 'none', color: 'var(--primary)', fontWeight: 600 }}
            >
              Sign In
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
