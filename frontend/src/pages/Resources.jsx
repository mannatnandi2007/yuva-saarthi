/**
 * Yuva Saarthi — Mental Health Resources & Helplines Directory
 * Tiered referral system matching psychiatrist recommendations:
 * Mild (Self-Help) → Moderate (Campus Counsellor) → Severe (Psychiatrists) → Crisis (Helplines).
 */

import React from 'react';
import { ArrowLeft, Phone, Shield, ExternalLink, Heart, BookOpen, Compass, AlertTriangle, Users } from 'lucide-react';

export default function Resources({ onNavigate }) {
  const verifiedHelplines = [
    {
      name: 'Tele-MANAS (Govt of India)',
      number: '14416',
      badge: '24/7 Toll-Free & Confidential',
      desc: 'National tele-mental health programme covering 20+ Indian languages. Free psychiatric and counselling assistance.',
      color: 'var(--mint, #B8F2E6)',
    },
    {
      name: 'KIRAN National Mental Health',
      number: '1800-599-0019',
      badge: '24/7 Free Helpline',
      desc: 'Ministry of Social Justice & Empowerment helpline providing psychological first-aid, crisis management, and emotional support.',
      color: 'var(--lilac, #C8B8FF)',
    },
    {
      name: 'Childline India (Under 18 / Youth)',
      number: '1098',
      badge: '24/7 Emergency Response',
      desc: 'Immediate protective and safety intervention for youth facing domestic violence, abuse, or acute crisis.',
      color: 'var(--butter, #FFE699)',
    },
    {
      name: 'National Emergency Helpline',
      number: '112',
      badge: 'All-India Emergency',
      desc: 'Immediate medical ambulance, police dispatch, and disaster response nationwide.',
      color: 'var(--coral, #FF6B6B)',
    },
  ];

  return (
    <div
      style={{
        padding: '24px 20px',
        maxWidth: '920px',
        margin: '0 auto',
        width: '100%',
        fontFamily: 'var(--font-body)',
        color: 'var(--text)',
      }}
    >
      {/* Back button */}
      <button
        type="button"
        onClick={() => onNavigate('dashboard')}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '6px 14px',
          borderRadius: 'var(--radius-pill)',
          border: '1.5px solid var(--stroke)',
          backgroundColor: 'var(--surface)',
          color: 'var(--text)',
          fontSize: '13px',
          fontWeight: 600,
          cursor: 'pointer',
          marginBottom: '20px',
        }}
      >
        <ArrowLeft size={14} strokeWidth={2.5} />
        <span>Back to Dashboard</span>
      </button>

      {/* Header */}
      <div style={{ marginBottom: '28px' }}>
        <div
          style={{
            display: 'inline-flex',
            padding: '4px 10px',
            borderRadius: 'var(--radius-pill)',
            backgroundColor: 'var(--mint)',
            color: '#16131F',
            border: '1.5px solid var(--stroke)',
            fontSize: '11px',
            fontWeight: 800,
            textTransform: 'uppercase',
            marginBottom: '8px',
          }}
        >
          Verified Indian Support Services
        </div>
        <h1 style={{ margin: '0 0 6px', fontSize: '28px', fontWeight: 900, fontFamily: 'var(--font-heading)' }}>
          Support & Mental Health Resources
        </h1>
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '14px' }}>
          Free, non-judgmental, and confidential support lines across India. Reaching out is a sign of strength, never weakness.
        </p>
      </div>

      {/* ── CRISIS TIER: VERIFIED HELPLINES ── */}
      <div style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '18px', fontWeight: 800, fontFamily: 'var(--font-heading)', margin: '0 0 14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertTriangle size={20} color="var(--coral, #FF6B6B)" />
          <span>Immediate Crisis & Emergency Lines</span>
        </h2>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
          {verifiedHelplines.map((line, idx) => (
            <div
              key={idx}
              style={{
                backgroundColor: 'var(--surface)',
                borderRadius: 'var(--radius-lg, 16px)',
                border: '2px solid var(--stroke)',
                boxShadow: 'var(--shadow-hard)',
                padding: '20px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                  <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 800, fontFamily: 'var(--font-heading)' }}>
                    {line.name}
                  </h3>
                  <span
                    style={{
                      fontSize: '10px',
                      fontWeight: 800,
                      padding: '2px 8px',
                      borderRadius: 'var(--radius-pill)',
                      backgroundColor: line.color,
                      color: '#16131F',
                      border: '1px solid var(--stroke)',
                    }}
                  >
                    {line.badge}
                  </span>
                </div>
                <p style={{ margin: '0 0 14px', fontSize: '12px', color: 'var(--text-muted)', lineHeight: '1.5' }}>
                  {line.desc}
                </p>
              </div>

              <a
                href={`tel:${line.number.replace(/-/g, '')}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  padding: '10px 16px',
                  backgroundColor: 'var(--stroke)',
                  color: 'var(--bg)',
                  borderRadius: 'var(--radius-pill)',
                  textDecoration: 'none',
                  fontWeight: 800,
                  fontSize: '14px',
                  border: '2px solid var(--stroke)',
                  boxShadow: 'var(--shadow-hard-sm)',
                }}
              >
                <Phone size={16} strokeWidth={2.5} />
                <span>Call {line.number}</span>
              </a>
            </div>
          ))}
        </div>
      </div>

      {/* ── MODERATE TIER: CAMPUS COUNSELLOR DIRECTORY ── */}
      <div
        style={{
          marginBottom: '32px',
          padding: '24px',
          backgroundColor: 'var(--surface)',
          borderRadius: 'var(--radius-lg, 16px)',
          border: '2px solid var(--stroke)',
          boxShadow: 'var(--shadow-hard)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
          <Users size={22} strokeWidth={2.5} />
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, fontFamily: 'var(--font-heading)' }}>
            Campus Counselling Center
          </h2>
        </div>
        <p style={{ margin: '0 0 16px', fontSize: '14px', lineHeight: '1.6', color: 'var(--text)' }}>
          Most Indian universities and colleges provide free on-campus counselling sessions. These sessions are 
          strictly confidential and will <strong>never</strong> appear on your academic transcript or grade card.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
          <div style={{ padding: '12px', backgroundColor: 'var(--surface-2, #F8F7FF)', borderRadius: '8px', border: '1px solid var(--stroke)' }}>
            <div style={{ fontWeight: 800, fontSize: '13px' }}>1. Total Confidentiality</div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>What you share stays inside the room.</div>
          </div>
          <div style={{ padding: '12px', backgroundColor: 'var(--surface-2, #F8F7FF)', borderRadius: '8px', border: '1px solid var(--stroke)' }}>
            <div style={{ fontWeight: 800, fontSize: '13px' }}>2. No Clinical Jargon</div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Focus on practical steps and venting.</div>
          </div>
          <div style={{ padding: '12px', backgroundColor: 'var(--surface-2, #F8F7FF)', borderRadius: '8px', border: '1px solid var(--stroke)' }}>
            <div style={{ fontWeight: 800, fontSize: '13px' }}>3. Free for Students</div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Covered entirely by student services.</div>
          </div>
        </div>
      </div>

      {/* ── MILD TIER: SELF-HELP GUIDES ── */}
      <div
        style={{
          padding: '24px',
          backgroundColor: 'var(--surface)',
          borderRadius: 'var(--radius-lg, 16px)',
          border: '2px solid var(--stroke)',
          boxShadow: 'var(--shadow-hard)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
          <BookOpen size={22} strokeWidth={2.5} />
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800, fontFamily: 'var(--font-heading)' }}>
            Psychiatrist-Curated Recovery Playbooks
          </h2>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div
            style={{
              padding: '16px',
              backgroundColor: 'var(--lilac, #C8B8FF)',
              color: '#16131F',
              borderRadius: '12px',
              border: '1.5px solid var(--stroke)',
            }}
          >
            <div style={{ fontWeight: 800, fontSize: '15px', marginBottom: '4px' }}>
              💔 The Breakup & Loneliness Recovery Protocol
            </div>
            <div style={{ fontSize: '13px', lineHeight: '1.5' }}>
              1. <strong>Acknowledge the physical void:</strong> Your appetite, sleep, and routine will feel disrupted. That is neurobiology, not personal failure.<br />
              2. <strong>One micro-routine per morning:</strong> Open your hostel window, drink fresh water, and step outside for 5 minutes of sunlight.<br />
              3. <strong>Low-friction reconnection:</strong> Send one short text to a trusted friend or classmate ("Hey, chai pe chalte hain?"). You don't have to talk about the breakup unless you want to.
            </div>
          </div>

          <div
            style={{
              padding: '16px',
              backgroundColor: 'var(--butter, #FFE699)',
              color: '#16131F',
              borderRadius: '12px',
              border: '1.5px solid var(--stroke)',
            }}
          >
            <div style={{ fontWeight: 800, fontSize: '15px', marginBottom: '4px' }}>
              📚 Exam & Placement Panic Grounding
            </div>
            <div style={{ fontSize: '13px', lineHeight: '1.5' }}>
              1. <strong>Separate panic from capability:</strong> A racing heart is adrenaline trying to help, but misfiring.<br />
              2. <strong>25-minute Pomodoro sprints:</strong> Commit to just 25 minutes of reading without thinking about the outcome.<br />
              3. <strong>Sleep hygiene:</strong> 6 hours of continuous sleep beats 2 extra hours of frantic all-nighter cramming every single time.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
