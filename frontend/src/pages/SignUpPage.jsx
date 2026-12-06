/**
 * Yuva Saarthi — Dedicated Sign Up Page (No Sidebar)
 * Supports user phone (E.164), multiple trusted contacts with explicit per-contact
 * alert authorization, and DPDP consent.
 */

import React, { useState } from 'react';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import apiClient from '../api/client.js';
import ThemeToggle from '../components/ThemeToggle.jsx';

const RELATIONSHIPS = ['Guardian', 'Parent', 'Friend', 'Sibling', 'Mentor', 'Psychiatrist'];
const ALERT_LEVELS = [
  { id: 'critical', label: 'Critical (Imminent)' },
  { id: 'high', label: 'High (Self-Harm)' },
  { id: 'elevated', label: 'Elevated (Unstable Pattern)' },
];

const normalizeE164 = (raw) => {
  const s = (raw || '').trim();
  if (!s) return '';
  if (s.startsWith('+')) {
    return `+${s.slice(1).replace(/\D/g, '')}`;
  }
  const digits = s.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('0')) return `+91${digits.slice(1)}`;
  if (digits.length === 10) return `+91${digits}`;
  return digits.length >= 7 ? `+${digits}` : '';
};

const isValidE164 = (p) => /^\+[1-9]\d{6,14}$/.test(p || '');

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
  const [trustedContacts, setTrustedContacts] = useState([
    {
      full_name: '',
      phone: '',
      relationship: 'Parent',
      notes: '',
    },
  ]);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const addTrustedContact = () => {
    if (trustedContacts.length >= 5) return;
    setTrustedContacts((prev) => [
      ...prev,
      {
        full_name: '',
        phone: '',
        relationship: 'Friend',
        notes: '',
      },
    ]);
  };

  const removeTrustedContact = (idx) => {
    if (trustedContacts.length <= 1) return;
    setTrustedContacts((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateTrustedContact = (idx, field, value) => {
    setTrustedContacts((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      return next;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!consentAccepted) {
      setError('Please accept the privacy and safety consent to continue.');
      return;
    }

    const normUserPhone = normalizeE164(phone);
    if (!isValidE164(normUserPhone)) {
      setError('Please enter your mobile number with country code (e.g. +919876543210).');
      return;
    }

    if (trustedContacts.length < 1) {
      setError('Please add at least one trusted contact phone number.');
      return;
    }

    const seenPhones = new Set();
    const preparedContacts = [];
    for (let i = 0; i < trustedContacts.length; i++) {
      const c = trustedContacts[i];
      if (!c.full_name.trim()) {
        setError(`Please enter the full name for trusted contact #${i + 1}.`);
        return;
      }
      const normCPhone = normalizeE164(c.phone);
      if (!isValidE164(normCPhone)) {
        setError(`Please enter a valid international phone number for ${c.full_name}.`);
        return;
      }
      if (normCPhone === normUserPhone) {
        setError(`Trusted contact "${c.full_name}" cannot use your own phone number.`);
        return;
      }
      if (seenPhones.has(normCPhone)) {
        setError(`Duplicate phone number detected for trusted contact "${c.full_name}".`);
        return;
      }
      seenPhones.add(normCPhone);
      preparedContacts.push({
        full_name: c.full_name.trim(),
        phone: normCPhone,
        relationship: c.relationship,
        notes: c.notes?.trim() || null,
        is_authorized: true,
        authorized_alert_levels: ['critical', 'high', 'elevated'],
        priority_order: i + 1,
      });
    }

    setIsSubmitting(true);
    try {
      const res = await apiClient.post('/auth/signup', {
        username: username.trim(),
        first_name: firstName.trim(),
        last_name: lastName.trim() || 'Student',
        phone: normUserPhone,
        age_band: '18-plus',
        consent_given: true,
        policy_ack: true,
        sms_alerts_enabled: true,
        share_first_name_in_alerts: true,
        emergency_contacts: preparedContacts,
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
        <div className="glass-panel" style={{ width: '100%', maxWidth: '540px', padding: '30px' }}>
          <h1 style={{ fontSize: '1.55rem', marginBottom: '6px' }}>Create your safe space</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginBottom: '20px' }}>
            Set up your private profile and optional trusted contacts.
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
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '4px' }}>
                Your mobile number (with country code)
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+919876543210"
                className="glass-input"
              />
            </div>

            {/* Required Trusted Contacts */}
            <div className="glass-subtle" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.84rem', fontWeight: 700 }}>Trusted Contacts (At least 1 required)</span>
                <button
                  type="button"
                  onClick={addTrustedContact}
                  className="btn-glass"
                  style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                >
                  <Plus size={13} />
                  <span>Add Contact</span>
                </button>
              </div>
              <p style={{ margin: 0, fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                Safety SMS alerts are enabled automatically for your trusted contacts during high-risk crises (never sharing private chat messages). You can adjust or revoke this anytime in Settings.
              </p>

              {trustedContacts.map((c, idx) => (
                <div key={idx} className="glass-card" style={{ padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: '0.8rem' }}>Trusted Contact #{idx + 1}</strong>
                    {trustedContacts.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeTrustedContact(idx)}
                        style={{ background: 'transparent', border: 'none', color: 'var(--danger)', cursor: 'pointer' }}
                        aria-label={`Remove trusted contact ${idx + 1}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <input
                      type="text"
                      required
                      placeholder="Full name"
                      value={c.full_name}
                      onChange={(e) => updateTrustedContact(idx, 'full_name', e.target.value)}
                      className="glass-input"
                    />
                    <input
                      type="tel"
                      required
                      placeholder="+919811122233"
                      value={c.phone}
                      onChange={(e) => updateTrustedContact(idx, 'phone', e.target.value)}
                      className="glass-input"
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <select
                      value={c.relationship}
                      onChange={(e) => updateTrustedContact(idx, 'relationship', e.target.value)}
                      className="glass-input"
                    >
                      {RELATIONSHIPS.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Notes (optional)"
                      value={c.notes}
                      onChange={(e) => updateTrustedContact(idx, 'notes', e.target.value)}
                      className="glass-input"
                    />
                  </div>
                </div>
              ))}
            </div>

            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '4px' }}>
              <input
                type="checkbox"
                checked={consentAccepted}
                onChange={(e) => setConsentAccepted(e.target.checked)}
                style={{ marginTop: '3px' }}
              />
              <span>
                I understand Yuva Saarthi is an AI support companion (not medical care), stores my chats and mood logs privately, and only sends safety SMS alerts to contacts I explicitly authorize.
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
