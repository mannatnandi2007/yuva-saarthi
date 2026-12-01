/**
 * Yuva Saarthi — Dedicated Sign In Page (No Sidebar)
 * Consistent Liquid Glass + Montserrat + Royal Blue theme.
 */

import React, { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import apiClient from '../api/client.js';
import ThemeToggle from '../components/ThemeToggle.jsx';

export default function SignInPage({
  onAuthSuccess,
  onGoSignUp,
  onBackHome,
  isDark,
  onToggleTheme,
}) {
  const [username, setUsername] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);
    try {
      const res = await apiClient.post('/auth/login', {
        username: username.trim(),
      });
      onAuthSuccess?.(res.data);
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setError(typeof detail === 'string' ? detail : 'Sign in failed. Please check your username.');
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
        <div className="glass-panel" style={{ width: '100%', maxWidth: '440px', padding: '30px' }}>
          <h1 style={{ fontSize: '1.6rem', marginBottom: '6px' }}>Welcome back</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '22px' }}>
            Sign in with your username to continue your conversations.
          </p>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label htmlFor="signin-username" style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '6px' }}>
                Username
              </label>
              <input
                id="signin-username"
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. aarav_21"
                className="glass-input"
              />
            </div>

            {error && <div style={{ color: 'var(--danger)', fontSize: '0.84rem', fontWeight: 500 }}>{error}</div>}

            <button type="submit" disabled={isSubmitting} className="btn-primary" style={{ marginTop: '4px' }}>
              {isSubmitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <div style={{ marginTop: '20px', textAlign: 'center', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
            New to Yuva Saarthi?{' '}
            <button
              type="button"
              onClick={onGoSignUp}
              style={{ background: 'transparent', border: 'none', color: 'var(--primary)', fontWeight: 600 }}
            >
              Create an account
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
