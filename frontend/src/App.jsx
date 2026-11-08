/**
 * Yuva Saarthi — Main Application Container
 * Phase 6 & Phase 3 Rebuild: Flat pastel design system, zero gradients, solid strokes.
 * Pure SVG Yusa, Theme toggle, resilient navigation and state management.
 * Integrates: Chat, Dashboard, Daily Check-In, Weekly Report, Resources, Settings, and Demo Mode.
 */

import React, { useState, useEffect } from 'react';
import LandingPage from './pages/LandingPage.jsx';
import Signup from './pages/Signup.jsx';
import Consent from './pages/Consent.jsx';
import OtpVerification from './pages/OtpVerification.jsx';
import Onboarding from './pages/Onboarding.jsx';
import Chat from './pages/Chat.jsx';
import Dashboard from './pages/Dashboard.jsx';
import DailyCheckin from './pages/DailyCheckin.jsx';
import WeeklyReport from './pages/WeeklyReport.jsx';
import Resources from './pages/Resources.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import PoliciesPage from './pages/PoliciesPage.jsx';
import useTheme from './hooks/useTheme.js';
import { Shield, LogOut, MessageCircle, Home, LayoutDashboard, Activity, TrendingUp, BookOpen, Settings as SettingsIcon } from 'lucide-react';
import apiClient, { pingBackendWarmup, demoApi } from './api/client.js';
import { storage } from './utils/storage.js';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

export default function App() {
  // Enforce system default theme (dark if system/browser is dark, light if light)
  useTheme();

  const [userSession, setUserSession] = useState(() => {
    try {
      const saved = storage.getSync('user_session') || storage.getSync('yuvaa_user_session');
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  });

  const [currentPage, setCurrentPage] = useState(() => {
    try {
      const saved = storage.getSync('user_session') || storage.getSync('yuvaa_user_session');
      return saved ? 'dashboard' : 'landing';
    } catch (e) {
      return 'landing';
    }
  });

  const [previousPage, setPreviousPage] = useState('landing');
  const [hasReadPolicies, setHasReadPolicies] = useState(false);
  const [warmupStatus, setWarmupStatus] = useState('checking');
  const [isDemoLoading, setIsDemoLoading] = useState(false);

  // Android hardware back button handler (Capacitor native integration)
  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      const backListener = CapApp.addListener('backButton', ({ canGoBack }) => {
        setCurrentPage((current) => {
          if (['policies', 'signup', 'consent', 'otp', 'onboarding'].includes(current)) {
            return 'landing';
          }
          if (canGoBack) {
            window.history.back();
          } else {
            CapApp.exitApp();
          }
          return current;
        });
      });
      return () => {
        backListener.then((h) => h.remove());
      };
    }
  }, []);

  // Ping backend on app boot to wake up cold-start server
  useEffect(() => {
    pingBackendWarmup((status) => {
      setWarmupStatus(status);
    });
  }, []);

  // Sync user session to storage
  useEffect(() => {
    if (userSession) {
      storage.setItem('user_session', userSession);
      storage.setItem('yuvaa_user_session', userSession);
    } else {
      storage.removeItem('user_session');
      storage.removeItem('yuvaa_user_session');
    }
  }, [userSession]);

  const handleSignupComplete = (data) => {
    setUserSession(data);
    setCurrentPage('onboarding');
  };

  const handleConsentAccept = (consentTimestamps) => {
    setUserSession((prev) => ({
      ...prev,
      ...consentTimestamps,
    }));
    setCurrentPage('onboarding');
  };

  const handleOtpVerify = (sessionId) => {
    setUserSession((prev) => ({
      ...prev,
      session_id: sessionId,
      access_token: sessionId,
      is_verified: true,
    }));
    setCurrentPage('dashboard');
  };

  const handleLogout = () => {
    storage.removeItem('user_session');
    storage.removeItem('yuvaa_user_session');
    setUserSession(null);
    setCurrentPage('landing');
  };

  const handleOpenPoliciesPage = () => {
    setPreviousPage(currentPage);
    setCurrentPage('policies');
  };

  // Seed and load Rahul Scenario for interactive presentation
  const handleLoadRahulDemo = async () => {
    setIsDemoLoading(true);
    try {
      const res = await demoApi.seedRahul();
      const rahulSession = {
        user_id: res.data?.user_id || 'rahul_breakup_student_01',
        session_id: res.data?.session_id || 'rahul_session_seed_01',
        name: 'Rahul',
        access_token: 'rahul-demo-token',
        is_verified: true,
      };
      setUserSession(rahulSession);
      storage.setItem('user_session', rahulSession);
      setCurrentPage('chat');
    } catch (err) {
      console.error('Failed to seed Rahul demo:', err);
      // Local mock fallback for local presentation
      const mockRahul = {
        user_id: 'rahul_breakup_student_01',
        session_id: 'rahul_session_seed_01',
        name: 'Rahul',
        access_token: 'rahul-demo-token',
        is_verified: true,
      };
      setUserSession(mockRahul);
      storage.setItem('user_session', mockRahul);
      setCurrentPage('chat');
    } finally {
      setIsDemoLoading(false);
    }
  };

  // If in chat, Chat component provides its own full viewport layout
  if (currentPage === 'chat') {
    return <Chat onNavigate={(page) => setCurrentPage(page)} />;
  }

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'var(--bg)',
        color: 'var(--text)',
        fontFamily: 'var(--font-body)',
      }}
    >
      {/* ── TOP DEMO MODE BANNER ── */}
      <div
        style={{
          backgroundColor: 'var(--butter, #FFE699)',
          color: '#16131F',
          borderBottom: '2px solid var(--stroke)',
          padding: '6px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '12px',
          fontWeight: 700,
          zIndex: 101,
          flexWrap: 'wrap',
          gap: '8px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span>⚡ <strong>Evaluator Demo Mode:</strong> Test psychiatrist-recommended flows with pre-seeded data.</span>
        </div>
        <button
          type="button"
          onClick={handleLoadRahulDemo}
          disabled={isDemoLoading}
          style={{
            padding: '3px 12px',
            borderRadius: 'var(--radius-pill)',
            backgroundColor: 'var(--stroke)',
            color: 'var(--bg)',
            border: '1.5px solid var(--stroke)',
            fontWeight: 800,
            fontSize: '11px',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
          }}
        >
          <span>{isDemoLoading ? 'Loading...' : 'Load "Rahul" Scenario (Breakup / Lonely)'}</span>
        </button>
      </div>

      {/* ── TOP NAVBAR ── */}
      <nav
        style={{
          backgroundColor: 'var(--surface)',
          borderBottom: 'var(--border-width) solid var(--stroke)',
          padding: '10px 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          position: 'sticky',
          top: 0,
          zIndex: 100,
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        {/* Brand */}
        <div
          onClick={() => setCurrentPage(userSession ? 'dashboard' : 'landing')}
          style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }}
          title="Yuva Saarthi Home"
        >
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: 'var(--radius-pill)',
              backgroundColor: 'var(--lilac)',
              border: '2px solid var(--stroke)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: '14px',
              color: '#16131F',
              fontFamily: 'var(--font-heading)',
            }}
          >
            YS
          </div>
          <div>
            <div
              style={{
                fontSize: '18px',
                fontFamily: 'var(--font-heading)',
                fontWeight: 800,
                lineHeight: 1.1,
                color: 'var(--text)',
              }}
            >
              Yuva Saarthi
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>
              India-First Youth Well-Being
            </div>
          </div>
        </div>

        {/* Navigation Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {!userSession && (
            <>
              <button
                type="button"
                onClick={() => setCurrentPage('landing')}
                style={{
                  padding: '6px 14px',
                  borderRadius: 'var(--radius-pill)',
                  border: '1.5px solid var(--stroke)',
                  backgroundColor: currentPage === 'landing' ? 'var(--lilac)' : 'var(--surface)',
                  color: currentPage === 'landing' ? '#16131F' : 'var(--text)',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Home size={14} strokeWidth={2.5} />
                <span className="hide-on-mobile">About</span>
              </button>

              <button
                type="button"
                onClick={handleOpenPoliciesPage}
                style={{
                  padding: '6px 14px',
                  borderRadius: 'var(--radius-pill)',
                  border: '1.5px solid var(--stroke)',
                  backgroundColor: 'var(--surface)',
                  color: 'var(--text)',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Shield size={14} strokeWidth={2.5} />
                <span className="hide-on-mobile">Safety Charter</span>
              </button>

              <button
                type="button"
                onClick={() => setCurrentPage('signup')}
                style={{
                  padding: '7px 16px',
                  borderRadius: 'var(--radius-pill)',
                  border: 'var(--border-width-control) solid var(--stroke)',
                  backgroundColor: 'var(--stroke)',
                  color: 'var(--bg)',
                  boxShadow: 'var(--shadow-hard-sm)',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <MessageCircle size={15} strokeWidth={2.5} />
                <span>Get Started</span>
              </button>
            </>
          )}

          {userSession && (
            <>
              {/* Dashboard */}
              <button
                type="button"
                onClick={() => setCurrentPage('dashboard')}
                style={{
                  padding: '6px 12px',
                  borderRadius: 'var(--radius-pill)',
                  border: '1.5px solid var(--stroke)',
                  backgroundColor: currentPage === 'dashboard' ? 'var(--mint, #B8F2E6)' : 'var(--surface)',
                  color: currentPage === 'dashboard' ? '#16131F' : 'var(--text)',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                }}
              >
                <LayoutDashboard size={14} strokeWidth={2.5} />
                <span className="hide-on-mobile">Dashboard</span>
              </button>

              {/* Daily Check-in */}
              <button
                type="button"
                onClick={() => setCurrentPage('daily-checkin')}
                style={{
                  padding: '6px 12px',
                  borderRadius: 'var(--radius-pill)',
                  border: '1.5px solid var(--stroke)',
                  backgroundColor: currentPage === 'daily-checkin' ? 'var(--butter, #FFE699)' : 'var(--surface)',
                  color: currentPage === 'daily-checkin' ? '#16131F' : 'var(--text)',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                }}
              >
                <Activity size={14} strokeWidth={2.5} />
                <span className="hide-on-mobile">Check-In</span>
              </button>

              {/* Weekly Report */}
              <button
                type="button"
                onClick={() => setCurrentPage('weekly-report')}
                style={{
                  padding: '6px 12px',
                  borderRadius: 'var(--radius-pill)',
                  border: '1.5px solid var(--stroke)',
                  backgroundColor: currentPage === 'weekly-report' ? 'var(--lilac, #C8B8FF)' : 'var(--surface)',
                  color: currentPage === 'weekly-report' ? '#16131F' : 'var(--text)',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                }}
              >
                <TrendingUp size={14} strokeWidth={2.5} />
                <span className="hide-on-mobile">Report</span>
              </button>

              {/* Resources */}
              <button
                type="button"
                onClick={() => setCurrentPage('resources')}
                style={{
                  padding: '6px 12px',
                  borderRadius: 'var(--radius-pill)',
                  border: '1.5px solid var(--stroke)',
                  backgroundColor: currentPage === 'resources' ? 'var(--mint, #B8F2E6)' : 'var(--surface)',
                  color: currentPage === 'resources' ? '#16131F' : 'var(--text)',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                }}
              >
                <BookOpen size={14} strokeWidth={2.5} />
                <span className="hide-on-mobile">Resources</span>
              </button>

              {/* Chat */}
              <button
                type="button"
                onClick={() => setCurrentPage('chat')}
                style={{
                  padding: '6px 14px',
                  borderRadius: 'var(--radius-pill)',
                  border: 'var(--border-width-control) solid var(--stroke)',
                  backgroundColor: 'var(--stroke)',
                  color: 'var(--bg)',
                  boxShadow: 'var(--shadow-hard-sm)',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                }}
              >
                <MessageCircle size={14} strokeWidth={2.5} />
                <span>Chat</span>
              </button>

              {/* Settings */}
              <button
                type="button"
                onClick={() => setCurrentPage('settings')}
                title="Settings"
                style={{
                  padding: '6px 10px',
                  borderRadius: 'var(--radius-pill)',
                  border: '1.5px solid var(--stroke)',
                  backgroundColor: currentPage === 'settings' ? 'var(--surface-2)' : 'var(--surface)',
                  color: 'var(--text)',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                }}
              >
                <SettingsIcon size={14} strokeWidth={2.5} />
              </button>

              {/* Sign out */}
              <button
                type="button"
                onClick={handleLogout}
                title="Sign Out"
                style={{
                  padding: '6px 10px',
                  borderRadius: 'var(--radius-pill)',
                  border: '1.5px solid var(--stroke)',
                  backgroundColor: 'var(--coral, #FF6B6B)',
                  color: '#16131F',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                }}
              >
                <LogOut size={14} strokeWidth={2.5} />
              </button>
            </>
          )}
        </div>
      </nav>

      {/* ── MAIN CONTENT ROUTER ── */}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        {currentPage === 'landing' && (
          <LandingPage
            onGetStarted={() => setCurrentPage('signup')}
            onLogin={() => setCurrentPage('signup')}
            onOpenPolicies={handleOpenPoliciesPage}
            onComplete={handleSignupComplete}
          />
        )}

        {currentPage === 'signup' && (
          <div style={{ padding: '24px 20px', maxWidth: '1020px', margin: '0 auto', width: '100%' }}>
            <Signup
              onComplete={handleSignupComplete}
              onNavigate={(page) => setCurrentPage(page)}
              onBackToLanding={() => setCurrentPage('landing')}
            />
          </div>
        )}

        {currentPage === 'consent' && (
          <Consent
            userSession={userSession}
            onAccept={handleConsentAccept}
            onNavigate={(page) => setCurrentPage(page)}
            hasReadPolicies={hasReadPolicies}
          />
        )}

        {currentPage === 'otp' && (
          <OtpVerification
            userSession={userSession}
            onVerify={handleOtpVerify}
            onNavigate={(page) => setCurrentPage(page)}
          />
        )}

        {currentPage === 'onboarding' && (
          <Onboarding
            onComplete={() => setCurrentPage('chat')}
            onNavigate={(page) => setCurrentPage(page)}
          />
        )}

        {currentPage === 'dashboard' && (
          <Dashboard
            userSession={userSession}
            onNavigate={(page) => setCurrentPage(page)}
          />
        )}

        {currentPage === 'daily-checkin' && (
          <DailyCheckin
            onNavigate={(page) => setCurrentPage(page)}
          />
        )}

        {currentPage === 'weekly-report' && (
          <WeeklyReport
            onNavigate={(page) => setCurrentPage(page)}
          />
        )}

        {currentPage === 'resources' && (
          <Resources
            onNavigate={(page) => setCurrentPage(page)}
          />
        )}

        {currentPage === 'settings' && (
          <SettingsPage
            userSession={userSession}
            onNavigate={(page) => setCurrentPage(page)}
            onLogout={handleLogout}
          />
        )}

        {currentPage === 'policies' && (
          <PoliciesPage
            onBack={() => setCurrentPage(previousPage || 'landing')}
            onMarkAsRead={() => setHasReadPolicies(true)}
          />
        )}
      </main>
    </div>
  );
}
