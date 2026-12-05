/**
 * Yuva Saarthi — Grouped Liquid Glass Settings & DPDP Privacy Controls
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Download, Trash2, Shield, Check, Phone, LogOut, Database, RefreshCw, AlertTriangle } from 'lucide-react';
import { settingsApi, usersApi, healthApi } from '../api/client.js';
import { getCloudDbStatusDisplay } from '../utils/cloudDbStatus.js';
import ThemeToggle from '../components/ThemeToggle.jsx';

export default function SettingsPage({ userSession, onLogout, isDark, onToggleTheme }) {
  const [contacts, setContacts] = useState([]);
  const [dbStatus, setDbStatus] = useState(null);
  const [dbLoading, setDbLoading] = useState(true);
  const [dbRequestError, setDbRequestError] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [exportMessage, setExportMessage] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const checkCloudDatabase = useCallback(async () => {
    setDbLoading(true);
    setDbRequestError('');
    try {
      const res = await healthApi.getDbStatus();
      setDbStatus(res.data || null);
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setDbStatus(null);
      setDbRequestError(
        typeof detail === 'string'
          ? detail
          : 'Could not reach the backend API to verify Cloud Database status.'
      );
    } finally {
      setDbLoading(false);
    }
  }, []);

  useEffect(() => {
    checkCloudDatabase();
  }, [checkCloudDatabase]);

  useEffect(() => {
    if (!userSession) return;
    usersApi
      .getContacts()
      .then((res) => {
        if (Array.isArray(res.data)) setContacts(res.data);
        else if (Array.isArray(res.data?.contacts)) setContacts(res.data.contacts);
      })
      .catch(() => { });
  }, [userSession]);

  const handleExport = async () => {
    setIsExporting(true);
    setErrorMsg('');
    setExportMessage('');
    try {
      const res = await settingsApi.exportData();
      const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `yuva_saarthi_export_${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setExportMessage('Your data export has downloaded.');
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setErrorMsg(typeof detail === 'string' ? detail : 'Could not export data. Make sure you are signed in.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setIsDeleting(true);
    setErrorMsg('');
    try {
      await settingsApi.deleteData(true);
      onLogout?.();
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setErrorMsg(typeof detail === 'string' ? detail : 'Could not delete account data right now.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="fluid-enter" style={{ maxWidth: '820px', margin: '0 auto', padding: '24px 20px 56px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div>
        <h1 style={{ fontSize: '1.8rem', marginBottom: '6px' }}>Settings &amp; Privacy</h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.94rem' }}>
          Manage appearance, account details, emergency contacts, and your data rights.
        </p>
      </div>

      {/* Appearance */}
      <section className="glass-card" style={{ padding: '22px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
        <div>
          <h2 style={{ fontSize: '1.05rem', marginBottom: '4px' }}>Appearance</h2>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)' }}>
            Switch between airy light mode and deep-navy dark mode.
          </p>
        </div>
        <ThemeToggle isDark={isDark} onToggle={onToggleTheme} />
      </section>

      {/* Account Information */}
      <section className="glass-card" style={{ padding: '22px' }}>
        <h2 style={{ fontSize: '1.05rem', marginBottom: '14px' }}>Account Information</h2>
        {userSession ? (
          <div className="ys-grid" style={{ fontSize: '0.9rem' }}>
            <div className="span-4">
              <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>Name</div>
              <div style={{ fontWeight: 600 }}>{userSession.first_name || 'Student'} {userSession.last_name || ''}</div>
            </div>
            <div className="span-4">
              <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>Username</div>
              <div style={{ fontWeight: 600 }}>@{userSession.username || 'user'}</div>
            </div>
            <div className="span-4">
              <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>Phone</div>
              <div style={{ fontWeight: 600 }}>{userSession.phone || 'Not provided'}</div>
            </div>
          </div>
        ) : (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Not signed in.</p>
        )}
      </section>

      {/* Cloud Database (Supabase) Status */}
      <section className="glass-card" style={{ padding: '22px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Database size={17} color="var(--primary)" />
            <h2 style={{ fontSize: '1.05rem', margin: 0 }}>Cloud Database (Supabase)</h2>
          </div>
          <button
            type="button"
            onClick={checkCloudDatabase}
            disabled={dbLoading}
            className="btn-glass"
            style={{ padding: '6px 12px', fontSize: '0.8rem' }}
          >
            <RefreshCw size={13} />
            <span>{dbLoading ? 'Checking...' : 'Check Status'}</span>
          </button>
        </div>

        {dbLoading && !dbStatus && !dbRequestError ? (
          <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', margin: 0 }}>
            Checking Supabase connectivity...
          </p>
        ) : dbRequestError ? (
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', color: 'var(--danger)', fontSize: '0.86rem' }}>
            <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>{dbRequestError}</span>
          </div>
        ) : dbStatus ? (() => {
          const statusInfo = getCloudDbStatusDisplay(dbStatus);
          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.88rem', fontWeight: 600 }}>
                <span
                  style={{
                    display: 'inline-block',
                    width: '9px',
                    height: '9px',
                    borderRadius: '50%',
                    background: statusInfo.dotColor,
                  }}
                />
                <span>{statusInfo.label}</span>
              </div>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', margin: 0 }}>
                {dbStatus.message}
              </p>
              {statusInfo.hasSchemaGaps && (
                <div className="glass-subtle" style={{ padding: '10px 12px', fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {statusInfo.missingTables.length > 0 && (
                    <div>Missing tables: <code>{statusInfo.missingTables.join(', ')}</code></div>
                  )}
                  {statusInfo.missingColumns.length > 0 && (
                    <div>Missing columns: <code>{statusInfo.missingColumns.join(', ')}</code></div>
                  )}
                  {statusInfo.missingRpcs.length > 0 && (
                    <div>Missing RPCs: <code>{statusInfo.missingRpcs.join(', ')}</code></div>
                  )}
                </div>
              )}
              {statusInfo.isServiceRoleMissing && (
                <div
                  className="glass-subtle"
                  role="alert"
                  style={{ padding: '10px 12px', fontSize: '0.8rem', color: '#b45309', display: 'flex', flexDirection: 'column', gap: '4px' }}
                >
                  <div>
                    <strong>Backend configuration warning:</strong> <code>SUPABASE_SERVICE_ROLE_KEY</code> is not configured in the backend environment.
                  </div>
                  {statusInfo.restrictedObjects.length > 0 && (
                    <div>Restricted features: <code>{statusInfo.restrictedObjects.join(', ')}</code></div>
                  )}
                </div>
              )}
            </div>
          );
        })() : null}
      </section>

      {/* Emergency Contacts */}
      <section className="glass-card" style={{ padding: '22px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <Phone size={17} color="var(--primary)" />
          <h2 style={{ fontSize: '1.05rem' }}>Emergency Contacts</h2>
        </div>
        {contacts.length === 0 ? (
          <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
            Your designated emergency contact from signup is stored safely on your account.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {contacts.map((c, idx) => (
              <div key={c.id || idx} className="glass-subtle" style={{ padding: '12px 14px', display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem' }}>
                <div>
                  <strong>{c.first_name} {c.last_name}</strong> ({c.relationship || 'Guardian'})
                </div>
                <span style={{ color: 'var(--text-muted)' }}>{c.phone}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Privacy & Safety */}
      <section className="glass-card" style={{ padding: '22px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Shield size={17} color="var(--primary)" />
          <h2 style={{ fontSize: '1.05rem' }}>Safety &amp; Escalation Notice</h2>
        </div>
        <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
          Every message is screened for acute self-harm or abuse indicators. When high risk is detected, national helplines (Tele-MANAS 14416, KIRAN 1800-599-0019, Emergency 112) appear immediately and we encourage reaching out to a trusted person in person. Your conversations stay private and we never contact anyone automatically.
        </p>
      </section>

      {/* Data Export, Delete & Logout */}
      <section className="glass-card" style={{ padding: '22px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <h2 style={{ fontSize: '1.05rem' }}>Your Data &amp; Session (DPDP Act)</h2>

        {exportMessage && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--success)', fontSize: '0.86rem', fontWeight: 600 }}>
            <Check size={16} />
            <span>{exportMessage}</span>
          </div>
        )}
        {errorMsg && <div style={{ color: 'var(--danger)', fontSize: '0.86rem' }}>{errorMsg}</div>}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
          <button
            type="button"
            onClick={handleExport}
            disabled={isExporting || !userSession}
            className="btn-glass"
          >
            <Download size={15} />
            <span>{isExporting ? 'Exporting...' : 'Export Data (JSON)'}</span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            disabled={!userSession}
            className="btn-glass"
          >
            <LogOut size={15} />
            <span>Logout</span>
          </button>

          <button
            type="button"
            onClick={handleDelete}
            disabled={isDeleting || !userSession}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 16px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--danger-border)',
              background: confirmDelete ? 'var(--danger)' : 'var(--danger-soft)',
              color: confirmDelete ? '#FFFFFF' : 'var(--danger)',
              fontWeight: 600,
              fontSize: '0.88rem',
            }}
          >
            <Trash2 size={15} />
            <span>{isDeleting ? 'Deleting...' : confirmDelete ? 'Confirm Permanent Delete' : 'Delete All My Data'}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
