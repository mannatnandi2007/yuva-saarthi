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
  const [phone, setPhone] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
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
            Set up your profile and a trusted emergency contact.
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
