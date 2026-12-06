/**
 * Yuva Saarthi — Message Bubble Component
 * User message (--lilac) and Assistant message (--surface)
 * 2px stroke, 20px radius, hard offset shadow, zero gradients.
 */

import React from 'react';
import { MOOD_META, normalizeMood } from '../../utils/emotionEngine.js';

export function MessageBubble({ message, isLatest = false }) {
  const isUser = message.role === 'user';
  const moodKey = message.mood ? normalizeMood(message.mood) : null;
  const moodMeta = moodKey ? MOOD_META[moodKey] : null;

  const timeString = message.created_at
    ? new Date(message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '';

  return (
    <div
      className={`message-bubble-row ${isUser ? 'user-row' : 'assistant-row'}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: isUser ? 'flex-end' : 'flex-start',
        marginBottom: '16px',
        width: '100%',
      }}
    >
      <div
        className={`message-bubble ${isUser ? 'user-bubble' : 'assistant-bubble'}`}
        style={{
          maxWidth: '82%',
          padding: '12px 18px',
          borderRadius: 'var(--radius-lg)',
          backgroundColor: isUser ? 'var(--lilac)' : 'var(--surface)',
          // Pastel-filled elements always use #16131F text in both themes
          color: isUser ? '#16131F' : 'var(--text)',
          border: 'var(--border-width) solid var(--stroke)',
          boxShadow: 'var(--shadow-hard)',
          fontSize: '15px',
          lineHeight: '1.55',
          fontFamily: 'var(--font-body)',
          wordBreak: 'break-word',
          whiteSpace: 'pre-wrap',
          position: 'relative',
        }}
      >
        {message.content}

        {/* Contributing Factors Hypotheses */}
        {!isUser && message.likely_causes && message.likely_causes.length > 0 && (
          <div
            style={{
              marginTop: '10px',
              padding: '8px 12px',
              backgroundColor: 'var(--surface-2, #F8F7FF)',
              borderRadius: 'var(--radius-md, 10px)',
              border: '1.5px solid var(--stroke)',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '4px' }}>
              Potential Contributing Factors (Hypotheses)
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {message.likely_causes.map((c, i) => (
                <div key={i} style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text)' }}>
                  <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: 'var(--lilac, #C8B8FF)', border: '1px solid var(--stroke)' }} />
                  <span>{c.factor || c}</span>
                  {c.confidence && (
                    <span style={{ fontSize: '10px', opacity: 0.7 }}>({Math.round(c.confidence * 100)}% match)</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Forward-Looking Plan / Micro-Steps */}
        {!isUser && message.forward_plan && message.forward_plan.length > 0 && (
          <div
            style={{
              marginTop: '10px',
              padding: '8px 12px',
              backgroundColor: 'var(--mint, #B8F2E6)',
              color: '#16131F',
              borderRadius: 'var(--radius-md, 10px)',
              border: '1.5px solid var(--stroke)',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', marginBottom: '4px' }}>
              Gentle Next Steps for Today
            </div>
            <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '12px', fontWeight: 600 }}>
              {message.forward_plan.map((step, idx) => (
                <li key={idx} style={{ marginBottom: '2px' }}>{step}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Immediate Human Help Card (structured flag or case-insensitive title match) */}
        {!isUser && (() => {
          const titlePattern = /immediate\s+human\s+help/i;
          const rec = message.human_support_recommendation || null;
          const ref = message.referral || null;
          const isImmediateHumanHelp = Boolean(
            message.requires_human_support ||
            message.support_level === 'immediate_human_help' ||
            rec?.requires_human_support ||
            ref?.requires_human_support ||
            titlePattern.test(rec?.title || '') ||
            titlePattern.test(ref?.title || '')
          );

          if (isImmediateHumanHelp) {
            const avoidHousehold = Boolean(rec?.avoid_household_contacts || ref?.avoid_household_contacts);
            const recommendationText =
              rec?.recommendation ||
              ref?.recommendation ||
              'Connecting with a real person you trust or a qualified mental-health professional can help you right now.';
            const helplines = [
              { name: 'Tele-MANAS', number: '14416', purpose: '24/7 Free Govt Mental Health Support' },
              { name: 'KIRAN', number: '1800-599-0019', purpose: '24/7 Confidential Helpline' },
              { name: 'Childline', number: '1098', purpose: 'Youth Emergency Support' },
              { name: 'Emergency', number: '112', purpose: 'Urgent Local Assistance' },
            ];

            return (
              <div
                role="region"
                aria-label="Immediate Human Help"
                style={{
                  marginTop: '12px',
                  padding: '12px 14px',
                  backgroundColor: 'var(--butter, #FFE699)',
                  color: '#16131F',
                  borderRadius: 'var(--radius-md, 10px)',
                  border: '2px solid var(--stroke)',
                }}
              >
                <div style={{ fontSize: '12px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                  Immediate Human Help
                </div>
                <div style={{ fontSize: '12.5px', fontWeight: 600, marginTop: '4px', lineHeight: 1.45 }}>
                  {recommendationText}
                </div>
                <div style={{ fontSize: '11.5px', marginTop: '6px', lineHeight: 1.4 }}>
                  {avoidHousehold
                    ? 'Your safety comes first: reach out to confidential helplines or a safe person outside your household. Nothing is shared automatically.'
                    : 'You stay in full control of what you share—reach out to a trusted friend, trusted adult, campus counsellor, or use a verified helpline below:'}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                  {helplines.map((h) => (
                    <a
                      key={h.number}
                      href={`tel:${h.number.replace(/[^0-9]/g, '')}`}
                      title={h.purpose}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '4px 10px',
                        borderRadius: 'var(--radius-pill)',
                        backgroundColor: '#ffffff',
                        color: '#16131F',
                        border: '1.5px solid var(--stroke)',
                        fontSize: '11px',
                        fontWeight: 700,
                        textDecoration: 'none',
                      }}
                    >
                      <span>{h.name}: {h.number}</span>
                    </a>
                  ))}
                </div>
              </div>
            );
          }

          if (ref && ref.tier && ref.tier !== 'self_help') {
            return (
              <div
                style={{
                  marginTop: '10px',
                  padding: '10px 12px',
                  backgroundColor: ref.tier === 'escalation' ? 'var(--coral, #FF6B6B)' : 'var(--butter, #FFE699)',
                  color: '#16131F',
                  borderRadius: 'var(--radius-md, 10px)',
                  border: '1.5px solid var(--stroke)',
                }}
              >
                <div style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase' }}>
                  {ref.tier === 'escalation' ? '⚠️ Emergency Resource' : '🌱 Professional Support Referral'}
                </div>
                <div style={{ fontSize: '12px', fontWeight: 600, marginTop: '2px' }}>
                  {ref.recommendation}
                </div>
                {ref.contact && (
                  <div style={{ fontSize: '11px', fontWeight: 700, marginTop: '4px', padding: '3px 8px', backgroundColor: '#ffffff', borderRadius: '4px', border: '1px solid var(--stroke)' }}>
                    📞 {ref.contact}
                  </div>
                )}
              </div>
            );
          }

          return null;
        })()}

        {/* Transparent Safety SMS Notification Status */}
        {!isUser && message.safety_alert_status && message.safety_alert_status.alert_triggered && (
          <div
            role="status"
            style={{
              marginTop: '8px',
              padding: '8px 12px',
              borderRadius: 'var(--radius-md, 10px)',
              border: '1.5px solid var(--stroke)',
              backgroundColor: 'var(--surface-2)',
              fontSize: '11.5px',
              lineHeight: 1.4,
              color: 'var(--text)',
            }}
          >
            <strong>Trusted Contact Safety Alert:</strong>{' '}
            {message.safety_alert_status.any_accepted
              ? 'A privacy-preserving safety SMS alert was submitted to your authorized trusted contact(s) without sharing your chat messages.'
              : 'Attempted to notify your authorized trusted contact(s), but the SMS gateway could not deliver right now. Please reach out to a trusted person or helpline directly.'}
          </div>
        )}

        {/* Confirmation Question Pill */}
        {!isUser && message.confirmation_question && (
          <div
            style={{
              marginTop: '10px',
              padding: '6px 12px',
              backgroundColor: 'var(--butter, #FFE699)',
              color: '#16131F',
              borderRadius: 'var(--radius-pill)',
              border: '1.5px solid var(--stroke)',
              fontSize: '12px',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <span>💬</span>
            <span>{message.confirmation_question}</span>
          </div>
        )}

        {/* Assistant Mood Badge if present */}
        {!isUser && moodMeta && moodKey !== 'normal' && (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              marginTop: '6px',
              padding: '2px 8px',
              borderRadius: 'var(--radius-pill)',
              backgroundColor: moodMeta.color,
              border: '1px solid var(--stroke)',
              fontSize: '11px',
              fontWeight: 700,
              color: '#16131F',
              fontFamily: 'var(--font-body)',
            }}
          >
            <span>{moodMeta.emoji}</span>
            <span>{moodMeta.label}</span>
          </div>
        )}
      </div>

      {/* Timestamp */}
      {timeString && (
        <span
          style={{
            fontSize: '11px',
            color: 'var(--text-muted)',
            marginTop: '4px',
            padding: '0 4px',
            fontFamily: 'var(--font-body)',
          }}
        >
          {timeString}
        </span>
      )}
    </div>
  );
}

export default MessageBubble;
