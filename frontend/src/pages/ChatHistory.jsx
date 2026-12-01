/**
 * Yuva Saarthi — Chat History Page
 * Grouped conversations (Today, Yesterday, This Week, Earlier)
 * with open, single delete, multi-select bulk delete, and empty state.
 */

import React, { useState } from 'react';
import { MessageSquare, Trash2, CheckSquare, Square, Plus } from 'lucide-react';

function formatTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export default function ChatHistory({
  sessions = [],
  groupedSessions,
  currentSessionId,
  onSelectSession,
  onDeleteSession,
  onBulkDeleteSessions,
  onNewChat,
}) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [isDeleting, setIsDeleting] = useState(false);

  const toggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBulkDelete = async () => {
    if (!selectedIds.length || !onBulkDeleteSessions) return;
    setIsDeleting(true);
    try {
      await onBulkDeleteSessions(selectedIds);
      setSelectedIds([]);
    } finally {
      setIsDeleting(false);
    }
  };

  const groups = [
    { label: 'Today', items: groupedSessions?.today || [] },
    { label: 'Yesterday', items: groupedSessions?.yesterday || [] },
    { label: 'This Week', items: groupedSessions?.thisWeek || [] },
    { label: 'Earlier', items: groupedSessions?.earlier || [] },
  ].filter((g) => g.items.length > 0);

  return (
    <div className="fluid-enter" style={{ maxWidth: '940px', margin: '0 auto', padding: '24px 20px 56px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '24px' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', marginBottom: '4px' }}>Chat History</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.92rem' }}>
            Revisit past conversations or remove sessions anytime.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={handleBulkDelete}
              disabled={isDeleting}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '10px 14px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--danger-border)',
                background: 'var(--danger-soft)',
                color: 'var(--danger)',
                fontWeight: 600,
                fontSize: '0.86rem',
              }}
            >
              <Trash2 size={15} />
              <span>{isDeleting ? 'Deleting...' : `Delete Selected (${selectedIds.length})`}</span>
            </button>
          )}
          <button type="button" onClick={onNewChat} className="btn-primary">
            <Plus size={16} />
            <span>New Chat</span>
          </button>
        </div>
      </div>

      {sessions.length === 0 ? (
        <div className="glass-card" style={{ padding: '36px 24px', textAlign: 'center' }}>
          <p style={{ color: 'var(--text-muted)', marginBottom: '16px', fontSize: '0.95rem' }}>
            No conversations yet. Start a new chat whenever you feel ready.
          </p>
          <button type="button" onClick={onNewChat} className="btn-primary">
            Start a conversation
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {groups.map((group) => (
            <section key={group.label}>
              <h2 style={{ fontSize: '0.82rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--text-muted)', marginBottom: '10px' }}>
                {group.label}
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {group.items.map((s) => {
                  const isSelected = selectedIds.includes(s.id);
                  const isCurrent = currentSessionId === s.id;
                  return (
                    <div
                      key={s.id}
                      className="glass-card glass-card-interactive"
                      style={{
                        padding: '14px 16px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px',
                        borderColor: isCurrent ? 'var(--primary)' : undefined,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: 0 }}>
                        <button
                          type="button"
                          onClick={() => toggleSelect(s.id)}
                          aria-label="Select session"
                          style={{ background: 'transparent', border: 'none', color: isSelected ? 'var(--primary)' : 'var(--text-muted)', display: 'inline-flex' }}
                        >
                          {isSelected ? <CheckSquare size={17} /> : <Square size={17} />}
                        </button>

                        <button
                          type="button"
                          onClick={() => onSelectSession?.(s.id)}
                          style={{
                            flex: 1,
                            minWidth: 0,
                            background: 'transparent',
                            border: 'none',
                            textAlign: 'left',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px',
                          }}
                        >
                          <MessageSquare size={16} color="var(--primary)" style={{ flexShrink: 0 }} />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 600, fontSize: '0.94rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {s.title || 'Conversation'}
                            </div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                              {formatTime(s.updated_at || s.created_at)}
                            </div>
                          </div>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onDeleteSession?.(s.id)}
                        aria-label="Delete conversation"
                        className="btn-glass"
                        style={{ padding: '7px 10px', borderRadius: '10px', color: 'var(--text-muted)' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
