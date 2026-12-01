/**
 * Yuva Saarthi — Floating Collapsible Liquid-Glass Sidebar
 * Contains ONLY the 7 SRS-defined items:
 * 1. New Chat
 * 2. Mood Check-in
 * 3. Wellness Tools
 * 4. Settings
 * 5. Chat History
 * 6. Appearance Toggle
 * 7. Account / Logout
 */

import React from 'react';
import {
  Plus,
  MessageSquare,
  Activity,
  Sparkles,
  Settings,
  History,
  LogOut,
  LogIn,
  Trash2,
  X,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import ThemeToggle from './ThemeToggle.jsx';

export default function Sidebar({
  isOpen,
  onToggleOpen,
  onClose,
  isMobile,
  currentPage,
  onNavigate,
  sessions = [],
  currentSessionId,
  onNewChat,
  onSelectSession,
  onDeleteSession,
  userSession,
  onLogout,
  isDark,
  onToggleTheme,
}) {
  const navItems = [
    { id: 'mood', label: 'Mood Check-in', icon: Activity },
    { id: 'wellness', label: 'Wellness Tools', icon: Sparkles },
    { id: 'history', label: 'Chat History', icon: History },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const isCollapsedDesktop = !isMobile && !isOpen;

  const containerStyle = isMobile
    ? {
        position: 'fixed',
        top: '12px',
        left: '12px',
        bottom: '12px',
        width: '286px',
        zIndex: 50,
        transform: isOpen ? 'translateX(0)' : 'translateX(-115%)',
        transition: 'transform 340ms var(--ease-fluid)',
        display: 'flex',
        flexDirection: 'column',
        borderRadius: 'var(--radius-xl)',
      }
    : {
        width: isCollapsedDesktop ? '76px' : '278px',
        minWidth: isCollapsedDesktop ? '76px' : '278px',
        height: 'calc(100dvh - 24px)',
        position: 'sticky',
        top: '12px',
        margin: '12px 0 12px 12px',
        transition: 'width 320ms var(--ease-fluid), min-width 320ms var(--ease-fluid), border-radius 320ms var(--ease-fluid)',
        display: 'flex',
        flexDirection: 'column',
        borderRadius: isCollapsedDesktop ? 'var(--radius-xl)' : 'var(--radius-lg)',
        overflow: 'hidden',
      };

  return (
    <>
      {isMobile && isOpen && (
        <div
          onClick={onClose}
          aria-hidden="true"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(13, 19, 34, 0.42)',
            backdropFilter: 'blur(4px)',
            zIndex: 40,
          }}
        />
      )}

      <aside className="glass-panel" style={containerStyle} aria-label="Primary navigation">
        {/* Header / Brand + Collapse Toggle */}
        <div
          style={{
            padding: isCollapsedDesktop ? '14px 12px' : '16px 16px 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: isCollapsedDesktop ? 'center' : 'space-between',
            borderBottom: '1px solid var(--border)',
          }}
        >
          {!isCollapsedDesktop && (
            <button
              type="button"
              onClick={() => {
                onNavigate(userSession ? 'dashboard' : 'landing');
                if (isMobile) onClose();
              }}
              style={{
                background: 'transparent',
                border: 'none',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                padding: 0,
                textAlign: 'left',
              }}
            >
              <img
                src="/favicon.png"
                alt="Yuva Saarthi"
                style={{
                  width: '34px',
                  height: '34px',
                  objectFit: 'contain',
                  background: 'transparent',
                }}
              />
              <span style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text)' }}>
                Yuva Saarthi
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={isMobile ? onClose : onToggleOpen}
            aria-label={isCollapsedDesktop ? 'Expand sidebar' : 'Collapse sidebar'}
            title={isCollapsedDesktop ? 'Expand sidebar' : 'Collapse sidebar'}
            className="btn-glass"
            style={{ padding: '7px', borderRadius: '10px' }}
          >
            {isMobile ? <X size={16} /> : isCollapsedDesktop ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
        </div>

        {/* 1. New Chat */}
        <div style={{ padding: isCollapsedDesktop ? '12px 10px 6px' : '14px 14px 8px' }}>
          <button
            type="button"
            onClick={() => {
              onNewChat?.();
              onNavigate('chat');
              if (isMobile) onClose();
            }}
            title="New Chat"
            className="btn-primary"
            style={{
              width: '100%',
              padding: isCollapsedDesktop ? '11px 0' : '11px 14px',
              borderRadius: 'var(--radius-md)',
            }}
          >
            <Plus size={17} />
            {!isCollapsedDesktop && <span>New Chat</span>}
          </button>
        </div>

        {/* 2–4. Core Navigation */}
        <nav
          style={{
            padding: isCollapsedDesktop ? '6px 10px' : '6px 14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
          }}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = currentPage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                onClick={() => {
                  onNavigate(item.id);
                  if (isMobile) onClose();
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: isCollapsedDesktop ? 'center' : 'flex-start',
                  gap: '10px',
                  padding: isCollapsedDesktop ? '10px 0' : '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  border: active ? '1px solid var(--border)' : '1px solid transparent',
                  background: active ? 'var(--primary-soft)' : 'transparent',
                  color: active ? 'var(--primary)' : 'var(--text)',
                  fontWeight: active ? 600 : 500,
                  fontSize: '0.88rem',
                  textAlign: 'left',
                }}
              >
                <Icon size={17} style={{ flexShrink: 0 }} />
                {!isCollapsedDesktop && <span>{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* 5. Recent Chat History */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: isCollapsedDesktop ? '10px' : '12px 14px',
            marginTop: '6px',
            borderTop: '1px solid var(--border)',
          }}
        >
          {!isCollapsedDesktop && (
            <>
              <div
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.07em',
                  color: 'var(--text-muted)',
                  marginBottom: '8px',
                  paddingLeft: '4px',
                }}
              >
                Recent Chats
              </div>

              {!userSession ? (
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', padding: '4px' }}>
                  Sign in to save your chat history.
                </p>
              ) : sessions.length === 0 ? (
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', padding: '4px' }}>
                  No conversations yet.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {sessions.slice(0, 10).map((s) => {
                    const isActive = currentPage === 'chat' && currentSessionId === s.id;
                    return (
                      <div
                        key={s.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          borderRadius: 'var(--radius-sm)',
                          background: isActive ? 'var(--primary-soft)' : 'transparent',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSelectSession?.(s.id);
                            onNavigate('chat');
                            if (isMobile) onClose();
                          }}
                          style={{
                            flex: 1,
                            minWidth: 0,
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            padding: '8px 10px',
                            background: 'transparent',
                            border: 'none',
                            color: isActive ? 'var(--primary)' : 'var(--text)',
                            fontSize: '0.84rem',
                            fontWeight: isActive ? 600 : 400,
                            textAlign: 'left',
                          }}
                        >
                          <MessageSquare size={14} style={{ flexShrink: 0 }} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {s.title || 'Conversation'}
                          </span>
                        </button>
                        {onDeleteSession && (
                          <button
                            type="button"
                            aria-label="Delete conversation"
                            onClick={() => onDeleteSession(s.id)}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              padding: '6px 7px',
                              color: 'var(--text-muted)',
                              display: 'inline-flex',
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* Account / Logout (Theme toggle removed from sidebar) */}
        <div
          style={{
            padding: isCollapsedDesktop ? '12px 10px' : '12px 14px',
            borderTop: '1px solid var(--border)',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            alignItems: isCollapsedDesktop ? 'center' : 'stretch',
          }}
        >

          {userSession ? (
            isCollapsedDesktop ? (
              <button
                type="button"
                onClick={onLogout}
                title="Log out"
                aria-label="Log out"
                className="btn-glass"
                style={{ padding: '8px', borderRadius: '10px' }}
              >
                <LogOut size={15} />
              </button>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {userSession.first_name || userSession.username || 'Student'}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    @{userSession.username || 'user'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  className="btn-glass"
                  style={{ padding: '7px 11px', borderRadius: '10px', fontSize: '0.8rem' }}
                >
                  <LogOut size={14} />
                  <span>Logout</span>
                </button>
              </div>
            )
          ) : (
            <button
              type="button"
              onClick={() => {
                onNavigate('auth');
                if (isMobile) onClose();
              }}
              title="Sign In"
              className="btn-glass"
              style={{
                width: isCollapsedDesktop ? '42px' : '100%',
                padding: isCollapsedDesktop ? '9px 0' : '9px 12px',
                borderRadius: 'var(--radius-sm)',
                fontSize: '0.85rem',
                fontWeight: 600,
              }}
            >
              <LogIn size={15} />
              {!isCollapsedDesktop && <span>Sign In</span>}
            </button>
          )}
        </div>
      </aside>
    </>
  );
}
