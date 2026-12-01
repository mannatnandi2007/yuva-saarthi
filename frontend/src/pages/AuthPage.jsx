/**
 * Yuva Saarthi — Liquid Glass Authentication (Login & Signup)
 * Preserves DPDP consent and emergency contact requirements.
 */

import React, { useState } from 'react';
import apiClient from '../api/client.js';

export default function AuthPage({ onAuthSuccess }) {
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      if (mode === 'login') {
        const res = await apiClient.post('/auth/login', {
          username: username.trim(),
        });
        onAuthSuccess?.(res.data);
      } else {
        if (!consentAccepted) {
          setError('Please accept the privacy and safety consent to continue.');
          setIsSubmitting(false);
          return;
        }
        const parts = contactName.trim().split(/\s+/);
        const cFirst = parts[0] || 'Parent';
        const cLast = parts.slice(1).join(' ') || 'Guardian';

        const res = await apiClient.post('/auth/signup', {
          username: username.trim(),
          first_name: firstName.trim(),
          last_name: lastName.trim() || 'Student',
          phone: phone.trim(),
          age_band: '18-24',
          emergency_contacts: [
            {
              first_name: cFirst,
              last_name: cLast,
              phone: contactPhone.trim(),
              relationship: 'parent',
              priority_order: 1,
            },
          ],
        });
        onAuthSuccess?.(res.data);
      }
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setError(typeof detail === 'string' ? detail : 'Authentication failed. Please check your details.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fluid-enter" style={{ maxWidth: '470px', width: '100%', margin: '36px auto', padding: '0 20px' }}>
      <div className="glass-panel" style={{ padding: '28px' }}>
        <div
          className="glass-subtle"
          style={{ display: 'flex', gap: '6px', marginBottom: '22px', padding: '4px', borderRadius: 'var(--radius-sm)' }}
        >
          <button
            type="button"
            onClick={() => { setMode('login'); setError(''); }}
            style={{
              flex: 1,
              padding: '9px',
              borderRadius: '9px',
              border: 'none',
              background: mode === 'login' ? 'var(--surface)' : 'transparent',
              boxShadow: mode === 'login' ? 'var(--shadow-glass)' : 'none',
              fontWeight: 600,
              fontSize: '0.88rem',
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => { setMode('signup'); setError(''); }}
            style={{
              flex: 1,
              padding: '9px',
              borderRadius: '9px',
              border: 'none',
              background: mode === 'signup' ? 'var(--surface)' : 'transparent',
              boxShadow: mode === 'signup' ? 'var(--shadow-glass)' : 'none',
              fontWeight: 600,
              fontSize: '0.88rem',
            }}
          >
            Create Account
          </button>
        </div>

        <h1 style={{ fontSize: '1.45rem', marginBottom: '6px' }}>
          {mode === 'login' ? 'Welcome back' : 'Create your safe space'}
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginBottom: '18px' }}>
          {mode === 'login'
            ? 'Enter your username to continue your conversations.'
            : 'Set up your profile and a trusted emergency contact.'}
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

          {mode === 'signup' && (
            <>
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

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '4px' }}>Your phone (+91...)</label>
                <input type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+919876543210" className="glass-input" />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '4px' }}>Emergency contact</label>
                  <input type="text" required value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Parent / Guardian" className="glass-input" />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '4px' }}>Contact phone</label>
                  <input type="tel" required value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} placeholder="+919811122233" className="glass-input" />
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
                  I understand Yuva Saarthi is an AI support companion (not medical care), stores my chats and mood logs privately, and may alert my emergency contact only in severe self-harm crisis when calling is enabled.
                </span>
              </label>
            </>
          )}

          {error && <div style={{ color: 'var(--danger)', fontSize: '0.84rem', fontWeight: 500 }}>{error}</div>}

          <button type="submit" disabled={isSubmitting} className="btn-primary" style={{ marginTop: '6px' }}>
            {isSubmitting ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  );
}
