/**
 * Yuva Saarthi — Central Liquid Glass Conversation Interface
 * Supports English & Hinglish, animated typing indicator, contextual next steps,
 * and a clear, non-distorted Crisis & Safety UI when high risk is detected.
 */

import React, { useState, useEffect, useRef } from 'react';
import { Send, AlertTriangle, Phone, RotateCcw, Plus, CheckCircle2 } from 'lucide-react';
import useChat from '../hooks/useChat.js';

const STARTER_PROMPTS = [
  "I'm stressed because my exams are approaching.",
  'Yaar mujhe bahut anxiety ho rahi hai, kuch samajh nahi aa raha.',
  "I've been feeling lonely lately and don't know who to talk to.",
];

const VERIFIED_HELPLINES = [
  { name: 'Tele-MANAS (24/7)', number: '14416' },
  { name: 'KIRAN Mental Health', number: '1800-599-0019' },
  { name: 'Childline India', number: '1098' },
  { name: 'Emergency', number: '112' },
];

export default function Chat({
  currentSessionId,
  onSessionCreated,
  onSessionsRefresh,
  onNewChat,
  onLatestNextSteps,
}) {
  const {
    messages,
    sendMessage,
    isSending,
    isLoadingMessages,
    error,
    degraded,
    activeHelplines,
  } = useChat({
    currentSessionId,
    onSessionCreated,
    onSessionsRefresh,
  });

  const [input, setInput] = useState('');
  const [lastSubmitted, setLastSubmitted] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  useEffect(() => {
    const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
    if (lastAssistant?.forward_plan?.length && onLatestNextSteps) {
      onLatestNextSteps(lastAssistant.forward_plan);
    }
  }, [messages, onLatestNextSteps]);

  const handleSend = async (textToSend) => {
    const text = (textToSend ?? input).trim();
    if (!text || isSending) return;
    setLastSubmitted(text);
    if (textToSend === undefined) setInput('');
    await sendMessage(text);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const helplinesToShow = activeHelplines && activeHelplines.length > 0 ? VERIFIED_HELPLINES : null;

  return (
    <div
      className="fluid-enter"
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: 'calc(100dvh - 76px)',
        maxWidth: '880px',
        width: '100%',
        margin: '0 auto',
        padding: '0 16px',
      }}
    >
      {/* Crisis & Safety UI — Solid, clear, non-distorted, immediate tel: links */}
      {helplinesToShow && (
        <div
          role="alert"
          style={{
            marginTop: '10px',
            padding: '16px 18px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--surface)',
            border: '2px solid var(--danger)',
            boxShadow: 'var(--shadow-glass)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--danger)', fontWeight: 700, fontSize: '0.95rem' }}>
            <AlertTriangle size={18} />
            <span>Immediate Safety Support — Human help is available right now</span>
          </div>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
            If you are in immediate danger or feeling unable to stay safe, please call one of these free, confidential Indian helplines directly:
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {helplinesToShow.map((h) => (
              <a
                key={h.number}
                href={`tel:${h.number}`}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 14px',
                  borderRadius: 'var(--radius-pill)',
                  background: 'var(--danger-soft)',
                  border: '1px solid var(--danger-border)',
                  color: 'var(--text)',
                  textDecoration: 'none',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                }}
              >
                <Phone size={13} color="var(--danger)" />
                <span>{h.name}: {h.number}</span>
              </a>
            ))}
          </div>
        </div>
      )}

      {degraded && (
        <div
          className="glass-subtle"
          style={{
            marginTop: '10px',
            padding: '9px 14px',
            background: 'var(--warning-soft)',
            fontSize: '0.83rem',
          }}
        >
          AI connection was temporarily degraded. Responses may be limited right now.
        </div>
      )}

      {/* Messages Area */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '20px 4px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        {isLoadingMessages ? (
          <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '40px 0', fontSize: '0.9rem' }}>
            Loading conversation...
          </div>
        ) : messages.length === 0 ? (
          <div
            className="glass-panel"
            style={{
              margin: 'auto',
              maxWidth: '560px',
              textAlign: 'center',
              padding: '32px 24px',
            }}
          >
            <h2 style={{ fontSize: '1.5rem', marginBottom: '10px' }}>
              What&apos;s on your mind today?
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.92rem', marginBottom: '22px' }}>
              Write in English or Hinglish. Take your time—there&apos;s no rush and no judgment.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => handleSend(prompt)}
                  className="glass-subtle"
                  style={{
                    padding: '12px 16px',
                    textAlign: 'left',
                    fontSize: '0.88rem',
                    fontWeight: 500,
                  }}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className="bubble-enter"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: isUser ? 'flex-end' : 'flex-start',
                }}
              >
                <div
                  className={isUser ? '' : 'glass-card'}
                  style={{
                    maxWidth: 'min(82%, 640px)',
                    padding: '13px 17px',
                    borderRadius: isUser ? '20px 20px 6px 20px' : '20px 20px 20px 6px',
                    background: isUser
                      ? 'linear-gradient(135deg, var(--primary) 0%, var(--primary-deep) 100%)'
                      : undefined,
                    color: isUser ? '#FFFFFF' : 'var(--text)',
                    boxShadow: isUser ? '0 8px 22px rgba(65, 105, 225, 0.24)' : undefined,
                    fontSize: '0.94rem',
                    lineHeight: 1.62,
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {msg.content}

                  {!isUser && msg.confirmation_question && (
                    <div
                      style={{
                        marginTop: '10px',
                        paddingTop: '10px',
                        borderTop: '1px solid var(--border)',
                        fontSize: '0.86rem',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {msg.confirmation_question}
                    </div>
                  )}

                  {!isUser && msg.forward_plan && msg.forward_plan.length > 0 && (
                    <div
                      className="glass-subtle"
                      style={{
                        marginTop: '10px',
                        padding: '10px 12px',
                        fontSize: '0.83rem',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, color: 'var(--primary)', marginBottom: '6px' }}>
                        <CheckCircle2 size={14} />
                        <span>Small next steps</span>
                      </div>
                      <ul style={{ paddingLeft: '16px', display: 'flex', flexDirection: 'column', gap: '4px', color: 'var(--text-muted)' }}>
                        {msg.forward_plan.map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {!isUser && msg.referral?.resource_name && msg.referral?.tier !== 'self_help' && (
                    <div
                      className="glass-subtle"
                      style={{
                        marginTop: '10px',
                        padding: '9px 12px',
                        fontSize: '0.82rem',
                        color: 'var(--text-muted)',
                      }}
                    >
                      <strong style={{ color: 'var(--text)' }}>{msg.referral.resource_name}</strong>
                      {msg.referral.contact ? ` · ${msg.referral.contact}` : ''}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {isSending && (
          <div
            className="glass-card"
            style={{
              alignSelf: 'flex-start',
              padding: '12px 16px',
              borderRadius: '18px 18px 18px 6px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
            aria-label="Assistant is typing"
          >
            <span className="typing-dot" />
            <span className="typing-dot" />
            <span className="typing-dot" />
          </div>
        )}

        {error && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              padding: '10px 14px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--danger-soft)',
              border: '1px solid var(--danger-border)',
              fontSize: '0.85rem',
            }}
          >
            <span>{error}</span>
            {lastSubmitted && (
              <button
                type="button"
                onClick={() => handleSend(lastSubmitted)}
                className="btn-glass"
                style={{ padding: '6px 10px', fontSize: '0.8rem' }}
              >
                <RotateCcw size={13} />
                <span>Retry</span>
              </button>
            )}
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Floating Glass Input */}
      <div style={{ padding: '8px 0 16px' }}>
        <div
          className="glass-panel"
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            gap: '8px',
            padding: '8px 10px',
            borderRadius: 'var(--radius-lg)',
          }}
        >
          <button
            type="button"
            onClick={onNewChat}
            title="New conversation"
            aria-label="New conversation"
            className="btn-glass"
            style={{ padding: '9px', borderRadius: '12px', flexShrink: 0 }}
          >
            <Plus size={17} />
          </button>

          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isSending}
            placeholder="Share what's on your mind... (Enter to send, Shift+Enter for new line)"
            style={{
              flex: 1,
              resize: 'none',
              border: 'none',
              background: 'transparent',
              outline: 'none',
              fontSize: '0.94rem',
              lineHeight: 1.45,
              padding: '7px 4px',
              maxHeight: '140px',
            }}
          />

          <button
            type="button"
            onClick={() => handleSend()}
            disabled={isSending || !input.trim()}
            aria-label="Send message"
            className="btn-primary"
            style={{ padding: '9px 16px', borderRadius: '12px', flexShrink: 0 }}
          >
            <Send size={15} />
            <span>Send</span>
          </button>
        </div>
      </div>
    </div>
  );
}
