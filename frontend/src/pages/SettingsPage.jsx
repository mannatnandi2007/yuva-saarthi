/**
 * Yuva Saarthi — Grouped Liquid Glass Settings & DPDP Privacy Controls
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Download, Trash2, Shield, Check, Phone, LogOut, Database, RefreshCw, AlertTriangle, Plus } from 'lucide-react';
import { settingsApi, safetyApi, healthApi } from '../api/client.js';
import { getCloudDbStatusDisplay } from '../utils/cloudDbStatus.js';
import ThemeToggle from '../components/ThemeToggle.jsx';

export default function SettingsPage({ userSession, onLogout, isDark, onToggleTheme }) {
  const [contacts, setContacts] = useState([]);
  const [safetyPrefs, setSafetyPrefs] = useState({
    phone: '',
    sms_alerts_enabled: false,
    share_first_name_in_alerts: false,
    sms_consent_timestamp: null,
  });
  const [alertHistory, setAlertHistory] = useState([]);
  const [gatewayStatus, setGatewayStatus] = useState(null);
  const [newContact, setNewContact] = useState({
    full_name: '',
    phone: '',
    relationship: 'Friend',
    notes: '',
    is_authorized: false,
    authorized_alert_levels: ['critical'],
  });
  const [showAddContact, setShowAddContact] = useState(false);
  const [safetyStatusMsg, setSafetyStatusMsg] = useState('');
  const [safetyErrorMsg, setSafetyErrorMsg] = useState('');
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

  const loadSafetyData = useCallback(() => {
    if (!userSession) return;
    safetyApi.getContacts().then((res) => setContacts(res.data?.contacts || [])).catch(() => {});
    safetyApi.getPreferences().then((res) => {
      if (res.data) {
        setSafetyPrefs({
          phone: res.data.phone || '',
          sms_alerts_enabled: Boolean(res.data.sms_alerts_enabled),
          share_first_name_in_alerts: Boolean(res.data.share_first_name_in_alerts),
          sms_consent_timestamp: res.data.sms_consent_timestamp || null,
        });
      }
    }).catch(() => {});
    safetyApi.getAlerts().then((res) => setAlertHistory(res.data?.alerts || [])).catch(() => {});
    safetyApi.getGatewayStatus().then((res) => setGatewayStatus(res.data || null)).catch(() => {});
  }, [userSession]);

  useEffect(() => {
    loadSafetyData();
  }, [loadSafetyData]);

  const handleSavePreferences = async () => {
    setSafetyErrorMsg('');
    setSafetyStatusMsg('');
    try {
      const res = await safetyApi.updatePreferences({
        phone: safetyPrefs.phone,
        sms_alerts_enabled: safetyPrefs.sms_alerts_enabled,
        share_first_name_in_alerts: safetyPrefs.share_first_name_in_alerts,
        consent_given: safetyPrefs.sms_alerts_enabled,
      });
      setSafetyPrefs((prev) => ({ ...prev, ...res.data }));
      setSafetyStatusMsg('Safety SMS preferences saved.');
    } catch (err) {
      setSafetyErrorMsg(err?.response?.data?.detail || 'Could not save preferences.');
    }
  };

  const handleAddContact = async (e) => {
    e.preventDefault();
    setSafetyErrorMsg('');
    setSafetyStatusMsg('');
    try {
      await safetyApi.addContact(newContact);
      setNewContact({
        full_name: '',
        phone: '',
        relationship: 'Friend',
        notes: '',
        is_authorized: false,
        authorized_alert_levels: ['critical'],
      });
      setShowAddContact(false);
      setSafetyStatusMsg('Trusted contact added.');
      loadSafetyData();
    } catch (err) {
      setSafetyErrorMsg(err?.response?.data?.detail || 'Could not add trusted contact.');
    }
  };

  const handleToggleContactAuth = async (c) => {
    setSafetyErrorMsg('');
    try {
      const nextAuth = !c.is_authorized;
      const levels = nextAuth
        ? (c.authorized_alert_levels && c.authorized_alert_levels.length > 0 ? c.authorized_alert_levels : ['critical'])
        : [];
      await safetyApi.updateContact(c.id, {
        full_name: c.full_name || `${c.first_name || ''} ${c.last_name || ''}`.trim(),
        phone: c.phone,
        relationship: c.relationship || 'Friend',
        notes: c.notes || '',
        is_authorized: nextAuth,
        authorized_alert_levels: levels,
      });
      loadSafetyData();
    } catch (err) {
      setSafetyErrorMsg(err?.response?.data?.detail || 'Could not update contact authorization.');
    }
  };

  const handleDeleteContact = async (id) => {
    setSafetyErrorMsg('');
    try {
      await safetyApi.deleteContact(id);
      loadSafetyData();
    } catch (err) {
      setSafetyErrorMsg(err?.response?.data?.detail || 'Could not remove contact.');
    }
  };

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

      {/* Trusted Contacts & Automated Safety SMS Preferences */}
      <section className="glass-card" style={{ padding: '22px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Phone size={17} color="var(--primary)" />
            <h2 style={{ fontSize: '1.05rem', margin: 0 }}>Trusted Contacts &amp; Safety SMS Alerts</h2>
          </div>
          <button
            type="button"
            onClick={() => setShowAddContact((v) => !v)}
            className="btn-glass"
            style={{ padding: '6px 12px', fontSize: '0.8rem' }}
          >
            <Plus size={14} />
            <span>{showAddContact ? 'Cancel' : 'Add Trusted Contact'}</span>
          </button>
        </div>

        <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', margin: 0 }}>
          Alerts only send when you explicitly enable automatic SMS alerts and authorize a contact. SMS messages never include your chat transcripts or diagnoses. Delivery depends on SMSGate gateway and mobile network availability.
        </p>

        {gatewayStatus && (
          <div className="glass-subtle" style={{ padding: '10px 12px', fontSize: '0.8rem', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
            <span><strong>SMS Gateway (SMSGate):</strong> {gatewayStatus.status}</span>
            <span style={{ color: 'var(--text-muted)' }}>{gatewayStatus.message}</span>
          </div>
        )}

        {/* User Phone & Global SMS Consent */}
        <div className="glass-subtle" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              type="tel"
              placeholder="Your phone (+919876543210)"
              value={safetyPrefs.phone}
              onChange={(e) => setSafetyPrefs((p) => ({ ...p, phone: e.target.value }))}
              className="glass-input"
              style={{ flex: 1, minWidth: '200px' }}
            />
            <button type="button" onClick={handleSavePreferences} className="btn-primary" style={{ padding: '8px 14px', fontSize: '0.82rem' }}>
              Save Safety Settings
            </button>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem' }}>
            <input
              type="checkbox"
              checked={safetyPrefs.sms_alerts_enabled}
              onChange={(e) => setSafetyPrefs((p) => ({ ...p, sms_alerts_enabled: e.target.checked }))}
            />
            <span>I consent to automatic safety SMS alerts to my authorized trusted contacts</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem' }}>
            <input
              type="checkbox"
              checked={safetyPrefs.share_first_name_in_alerts}
              onChange={(e) => setSafetyPrefs((p) => ({ ...p, share_first_name_in_alerts: e.target.checked }))}
            />
            <span>Include my first name in safety SMS alerts</span>
          </label>
        </div>

        {safetyStatusMsg && <div style={{ color: 'var(--success)', fontSize: '0.84rem', fontWeight: 600 }}>{safetyStatusMsg}</div>}
        {safetyErrorMsg && <div style={{ color: 'var(--danger)', fontSize: '0.84rem', fontWeight: 600 }}>{safetyErrorMsg}</div>}

        {showAddContact && (
          <form onSubmit={handleAddContact} className="glass-subtle" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <input
                type="text"
                required
                placeholder="Full name"
                value={newContact.full_name}
                onChange={(e) => setNewContact((c) => ({ ...c, full_name: e.target.value }))}
                className="glass-input"
              />
              <input
                type="tel"
                required
                placeholder="+919811122233"
                value={newContact.phone}
                onChange={(e) => setNewContact((c) => ({ ...c, phone: e.target.value }))}
                className="glass-input"
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <select
                value={newContact.relationship}
                onChange={(e) => setNewContact((c) => ({ ...c, relationship: e.target.value }))}
                className="glass-input"
              >
                {['Guardian', 'Parent', 'Friend', 'Sibling', 'Mentor', 'Psychiatrist'].map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Notes (optional)"
                value={newContact.notes}
                onChange={(e) => setNewContact((c) => ({ ...c, notes: e.target.value }))}
                className="glass-input"
              />
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem' }}>
              <input
                type="checkbox"
                checked={newContact.is_authorized}
                onChange={(e) => setNewContact((c) => ({ ...c, is_authorized: e.target.checked }))}
              />
              <span>Authorize safety SMS alerts for this contact</span>
            </label>
            {newContact.is_authorized && (
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', paddingLeft: '18px' }}>
                {['critical', 'high', 'elevated'].map((lvl) => (
                  <label key={lvl} style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem' }}>
                    <input
                      type="checkbox"
                      checked={newContact.authorized_alert_levels.includes(lvl)}
                      onChange={() =>
                        setNewContact((c) => ({
                          ...c,
                          authorized_alert_levels: c.authorized_alert_levels.includes(lvl)
                            ? c.authorized_alert_levels.filter((x) => x !== lvl)
                            : [...c.authorized_alert_levels, lvl],
                        }))
                      }
                    />
                    <span style={{ textTransform: 'capitalize' }}>{lvl}</span>
                  </label>
                ))}
              </div>
            )}
            <button type="submit" className="btn-primary" style={{ alignSelf: 'flex-start', padding: '8px 14px', fontSize: '0.82rem' }}>
              Save Trusted Contact
            </button>
          </form>
        )}

        {contacts.length === 0 ? (
          <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', margin: 0 }}>
            No trusted contacts configured yet.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {contacts.map((c, idx) => (
              <div key={c.id || idx} className="glass-subtle" style={{ padding: '12px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '0.86rem' }}>
                <div>
                  <strong>{c.full_name || `${c.first_name || ''} ${c.last_name || ''}`.trim()}</strong> ({c.relationship || 'Friend'})
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    {c.phone} • {c.is_authorized ? `Authorized (${(c.authorized_alert_levels || []).join(', ')})` : 'Alerts disabled'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <button
                    type="button"
                    onClick={() => handleToggleContactAuth(c)}
                    className="btn-glass"
                    style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                  >
                    {c.is_authorized ? 'Revoke Alerts' : 'Authorize'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteContact(c.id)}
                    style={{ background: 'transparent', border: 'none', color: 'var(--danger)', cursor: 'pointer' }}
                    aria-label="Remove contact"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {alertHistory.length > 0 && (
          <div style={{ marginTop: '6px' }}>
            <div style={{ fontSize: '0.84rem', fontWeight: 700, marginBottom: '6px' }}>Recent Safety Alert History</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {alertHistory.slice(0, 5).map((a, idx) => (
                <div key={a.id || idx} className="glass-subtle" style={{ padding: '8px 12px', fontSize: '0.78rem', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                  <span><strong>{a.risk_level?.toUpperCase()}</strong> → {a.contact_relationship} ({a.masked_phone})</span>
                  <span style={{ color: a.delivery_status === 'failed' ? 'var(--danger)' : 'var(--text-muted)' }}>
                    Status: {a.delivery_status}
                  </span>
                </div>
              ))}
            </div>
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
