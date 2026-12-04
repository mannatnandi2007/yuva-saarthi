/**
 * Yuva Saarthi — Main Application Shell
 * Public pages (Landing, SignIn, SignUp) render cleanly WITHOUT the sidebar.
 * Authenticated workspace renders with the floating collapsible glass sidebar.
 */

import React, { useState, useEffect } from 'react';
import { Menu } from 'lucide-react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

import useTheme from './hooks/useTheme.js';
import useSessions from './hooks/useSessions.js';
import { pingBackendWarmup } from './api/client.js';
import { storage } from './utils/storage.js';

import Sidebar from './components/Sidebar.jsx';
import ThemeToggle from './components/ThemeToggle.jsx';
import LandingPage from './pages/LandingPage.jsx';
import Dashboard from './pages/Dashboard.jsx';
import SignInPage from './pages/SignInPage.jsx';
import SignUpPage from './pages/SignUpPage.jsx';
import Chat from './pages/Chat.jsx';
import ChatHistory from './pages/ChatHistory.jsx';
import DailyCheckin from './pages/DailyCheckin.jsx';
import WellnessTools from './pages/WellnessTools.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import SharedSummaryPage from './pages/SharedSummaryPage.jsx';

const PAGE_TITLES = {
  dashboard: 'Home',
  chat: 'Conversation',
  history: 'Chat History',
  mood: 'Mood Check-in',
  wellness: 'Wellness Tools',
  settings: 'Settings',
};

const PUBLIC_PAGES = ['landing', 'signin', 'signup', 'public_share'];

function extractShareTokenFromLocation() {
  if (typeof window === 'undefined') return null;
  try {
    const path = window.location.pathname || '';
    if (path.startsWith('/share/')) {
      const raw = path.slice('/share/'.length).replace(/\/+$/, '');
      return raw ? decodeURIComponent(raw) : '';
    }
    const params = new URLSearchParams(window.location.search);
    if (params.has('share')) {
      return params.get('share') || '';
    }
  } catch {
    return null;
  }
  return null;
}

export default function App() {
  const { isDark, toggleTheme } = useTheme();

  const [shareToken, setShareToken] = useState(() => extractShareTokenFromLocation());

  const [userSession, setUserSession] = useState(() => {
    try {
      const saved = storage.getSync('user_session') || storage.getSync('yuvaa_user_session');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [currentPage, setCurrentPage] = useState(() => {
    if (extractShareTokenFromLocation() !== null) {
      return 'public_share';
    }
    try {
      const saved = storage.getSync('user_session') || storage.getSync('yuvaa_user_session');
      return saved ? 'dashboard' : 'landing';
    } catch {
      return 'landing';
    }
  });

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 900 : false
  );
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 900 : true
  );
  const [latestNextSteps, setLatestNextSteps] = useState([]);

  const {
    sessions,
    groupedSessions,
    currentSessionId,
    selectSession,
    startNewChat,
    deleteSession,
    bulkDeleteSessions,
    fetchSessions,
  } = useSessions({ enabled: Boolean(userSession) });

  useEffect(() => {
    const onPopState = () => {
      const tokenFromUrl = extractShareTokenFromLocation();
      if (tokenFromUrl !== null) {
        setShareToken(tokenFromUrl);
        setCurrentPage('public_share');
      } else {
        setShareToken(null);
        setCurrentPage(userSession ? 'dashboard' : 'landing');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [userSession]);

  useEffect(() => {
    const onResize = () => {
      setIsMobile(window.innerWidth < 900);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    pingBackendWarmup(() => {});
  }, []);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      const listener = CapApp.addListener('backButton', ({ canGoBack }) => {
        if (canGoBack) {
          window.history.back();
        } else {
          CapApp.exitApp();
        }
      });
      return () => {
        listener.then((h) => h.remove());
      };
    }
  }, []);

  useEffect(() => {
    if (userSession) {
      storage.setItem('user_session', userSession);
      storage.setItem('yuvaa_user_session', userSession);
    } else {
      storage.removeItem('user_session');
      storage.removeItem('yuvaa_user_session');
    }
  }, [userSession]);

  const handleAuthSuccess = (data) => {
    storage.setItem('user_session', data);
    storage.setItem('yuvaa_user_session', data);
    setUserSession(data);
    setCurrentPage('dashboard');
  };

  const handleLogout = () => {
    storage.removeItem('user_session');
    storage.removeItem('yuvaa_user_session');
    setUserSession(null);
    startNewChat();
    setCurrentPage('landing');
  };

  const handleNavigate = (page) => {
    if (page === 'auth') {
      setCurrentPage('signin');
      return;
    }
    if (!PUBLIC_PAGES.includes(page) && !userSession) {
      setCurrentPage('signin');
      return;
    }
    setCurrentPage(page);
  };

  const handleOpenPublicShare = (token) => {
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', `/share/${encodeURIComponent(token)}`);
    }
    setShareToken(token);
    setCurrentPage('public_share');
  };

  const handleExitPublicShare = () => {
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/');
    }
    setShareToken(null);
    setCurrentPage(userSession ? 'dashboard' : 'landing');
  };

  const isPublicView = PUBLIC_PAGES.includes(currentPage);

  return (
    <>
      {/* Subtle SVG Liquid Displacement Filters (Theme Warp + Level 3 Liquid Glass) */}
      <svg width="0" height="0" style={{ position: 'absolute', pointerEvents: 'none' }} aria-hidden="true">
        <defs>
          <filter id="liquid-theme-warp" x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence
              id="liquid-warp-turb"
              type="fractalNoise"
              baseFrequency="0.015 0.022"
              numOctaves="2"
              seed="7"
              result="noise"
            />
            <feDisplacementMap
              id="liquid-warp-disp"
              in="SourceGraphic"
              in2="noise"
              scale="0"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
          <filter id="liquid-surface-warp">
            <feTurbulence type="fractalNoise" baseFrequency="0.014 0.02" numOctaves="2" seed="3" result="turb">
              <animate
                attributeName="baseFrequency"
                dur="16s"
                values="0.012 0.018;0.018 0.024;0.012 0.018"
                repeatCount="indefinite"
              />
            </feTurbulence>
            <feDisplacementMap in="SourceGraphic" in2="turb" scale="14" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
      </svg>

      {isPublicView ? (
        <div style={{ minHeight: '100dvh', width: '100%' }}>
          {currentPage === 'landing' && (
            <LandingPage
              isAuthenticated={Boolean(userSession)}
              onStartChat={() => handleNavigate('dashboard')}
              onOpenSignIn={() => setCurrentPage('signin')}
              onOpenSignUp={() => setCurrentPage('signup')}
              isDark={isDark}
              onToggleTheme={toggleTheme}
            />
          )}

          {currentPage === 'signin' && (
            <SignInPage
              onAuthSuccess={handleAuthSuccess}
              onGoSignUp={() => setCurrentPage('signup')}
              onBackHome={() => setCurrentPage('landing')}
              isDark={isDark}
              onToggleTheme={toggleTheme}
            />
          )}

          {currentPage === 'signup' && (
            <SignUpPage
              onAuthSuccess={handleAuthSuccess}
              onGoSignIn={() => setCurrentPage('signin')}
              onBackHome={() => setCurrentPage('landing')}
              isDark={isDark}
              onToggleTheme={toggleTheme}
            />
          )}

          {currentPage === 'public_share' && (
            <SharedSummaryPage
              token={shareToken}
              onGoHome={handleExitPublicShare}
              isDark={isDark}
              onToggleTheme={toggleTheme}
            />
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', minHeight: '100dvh', width: '100%' }}>
          <Sidebar
            isOpen={sidebarOpen}
            onToggleOpen={() => setSidebarOpen((v) => !v)}
            onClose={() => setSidebarOpen(false)}
            isMobile={isMobile}
            currentPage={currentPage}
            onNavigate={handleNavigate}
            sessions={sessions}
            currentSessionId={currentSessionId}
            onNewChat={() => {
              startNewChat();
              handleNavigate('chat');
            }}
            onSelectSession={(sid) => {
              selectSession(sid);
              handleNavigate('chat');
            }}
            onDeleteSession={deleteSession}
            userSession={userSession}
            onLogout={handleLogout}
            isDark={isDark}
            onToggleTheme={toggleTheme}
          />

          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <header
              className="glass-panel"
              style={{
                height: '56px',
                margin: '12px 16px 0',
                padding: '0 16px',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                position: 'sticky',
                top: '12px',
                zIndex: 20,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                {isMobile && (
                  <button
                    type="button"
                    onClick={() => setSidebarOpen(true)}
                    aria-label="Open navigation"
                    className="btn-glass"
                    style={{ padding: '7px', borderRadius: '10px' }}
                  >
                    <Menu size={18} />
                  </button>
                )}
                <span style={{ fontWeight: 700, fontSize: '0.96rem', color: 'var(--text)' }}>
                  {PAGE_TITLES[currentPage] || 'Yuva Saarthi'}
                </span>
              </div>

              <ThemeToggle isDark={isDark} onToggle={toggleTheme} compact={isMobile} />
            </header>

            <main style={{ flex: 1, width: '100%' }}>
              {currentPage === 'dashboard' && (
                <Dashboard
                  userSession={userSession}
                  sessions={sessions}
                  latestNextSteps={latestNextSteps}
                  onStartChat={() => {
                    startNewChat();
                    handleNavigate('chat');
                  }}
                  onSelectSession={(sid) => {
                    selectSession(sid);
                    handleNavigate('chat');
                  }}
                  onNavigate={handleNavigate}
                  onOpenPublicShare={handleOpenPublicShare}
                />
              )}

              {currentPage === 'chat' && (
                <Chat
                  currentSessionId={currentSessionId}
                  onSessionCreated={(sid) => {
                    selectSession(sid);
                    fetchSessions();
                  }}
                  onSessionsRefresh={fetchSessions}
                  onNewChat={startNewChat}
                  onLatestNextSteps={setLatestNextSteps}
                />
              )}

              {currentPage === 'history' && (
                <ChatHistory
                  sessions={sessions}
                  groupedSessions={groupedSessions}
                  currentSessionId={currentSessionId}
                  onSelectSession={(sid) => {
                    selectSession(sid);
                    handleNavigate('chat');
                  }}
                  onDeleteSession={deleteSession}
                  onBulkDeleteSessions={bulkDeleteSessions}
                  onNewChat={() => {
                    startNewChat();
                    handleNavigate('chat');
                  }}
                />
              )}

              {currentPage === 'mood' && <DailyCheckin />}

              {currentPage === 'wellness' && (
                <WellnessTools
                  latestNextSteps={latestNextSteps}
                  onOpenChat={() => handleNavigate('chat')}
                />
              )}

              {currentPage === 'settings' && (
                <SettingsPage
                  userSession={userSession}
                  onLogout={handleLogout}
                  isDark={isDark}
                  onToggleTheme={toggleTheme}
                />
              )}
            </main>
          </div>
        </div>
      )}
    </>
  );
}
