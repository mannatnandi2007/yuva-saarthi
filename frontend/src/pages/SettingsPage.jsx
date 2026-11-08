/**
 * Yuva Saarthi — Privacy, DPDP Act & Account Settings Page
 * Implements DPDP Act principles: informed consent, data minimization,
 * one-click JSON data export, and permanent data wipe.
 */

import React, { useState } from 'react';
import { ArrowLeft, Shield, Download, Trash2, CheckCircle2, AlertTriangle, Lock, EyeOff } from 'lucide-react';
import { settingsApi } from '../api/client';

export default function SettingsPage({ onNavigate, userSession, onLogout }) {
  const [isExporting, setIsExporting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [exportSuccess, setExportSuccess] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [deleteSuccess, setDeleteSuccess] = useState(false);

  const handleExportData = async () => {
    setIsExporting(true);
    try {
      const res = await settingsApi.exportData();
      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(res.data, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', dataStr);
      downloadAnchor.setAttribute('download', `yuva_saarthi_data_export_${Date.now()}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      setExportSuccess(true);
      setTimeout(() => setExportSuccess(false), 3000);
    } catch (err) {
      console.error('Data export failed:', err);
    } finally {
      setIsExporting(false);
    }
  };

  const handleDeleteData = async () => {
    if (!deleteConfirm) {
      setDeleteConfirm(true);
      return;
    }
    setIsDeleting(true);
    try {
      await settingsApi.deleteData(true);
      setDeleteSuccess(true);
      setTimeout(() => {
        if (onLogout) onLogout();
      }, 2000);
    } catch (err) {
      console.error('Delete data failed:', err);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      style={{
        padding: '24px 20px',
        maxWidth: '760px',
        margin: '0 auto',
        width: '100%',
        fontFamily: 'var(--font-body)',
        color: 'var(--text)',
      }}
    >
      {/* Back to Dashboard */}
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

      {/* Main Settings Card */}
      <div
        style={{
          backgroundColor: 'var(--surface)',
          borderRadius: 'var(--radius-lg, 16px)',
          border: '2px solid var(--stroke)',
          boxShadow: 'var(--shadow-hard)',
          padding: '30px',
          display: 'flex',
          flexDirection: 'column',
          gap: '28px',
        }}
      >
        <div>
          <div
            style={{
              display: 'inline-flex',
              padding: '4px 10px',
              borderRadius: 'var(--radius-pill)',
              backgroundColor: 'var(--lilac)',
              color: '#16131F',
              border: '1.5px solid var(--stroke)',
              fontSize: '11px',
              fontWeight: 800,
              textTransform: 'uppercase',
              marginBottom: '8px',
            }}
          >
            Digital Personal Data Protection (DPDP) Act 2023
          </div>
          <h1 style={{ margin: '0 0 6px', fontSize: '26px', fontWeight: 900, fontFamily: 'var(--font-heading)' }}>
            Privacy, Consent & Data Rights
          </h1>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '14px' }}>
            You have full ownership and sovereignty over your emotional check-ins, messages, and contact details.
          </p>
        </div>

        {/* DPDP Disclosures */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
          <div style={{ padding: '16px', backgroundColor: 'var(--surface-2, #F8F7FF)', borderRadius: '12px', border: '1.5px solid var(--stroke)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <Lock size={16} strokeWidth={2.5} />
              <div style={{ fontWeight: 800, fontSize: '13px' }}>Encrypted at Rest</div>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', lineHeight: '1.5' }}>
              All chat transcripts and mood logs are encrypted. No data is ever sold to third parties.
            </div>
          </div>

          <div style={{ padding: '16px', backgroundColor: 'var(--surface-2, #F8F7FF)', borderRadius: '12px', border: '1.5px solid var(--stroke)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <EyeOff size={16} strokeWidth={2.5} />
              <div style={{ fontWeight: 800, fontSize: '13px' }}>Strict Purpose Limitation</div>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', lineHeight: '1.5' }}>
              Your data is solely used to provide personalized, empathetic well-being guidance and safety alerts.
            </div>
          </div>

          <div style={{ padding: '16px', backgroundColor: 'var(--surface-2, #F8F7FF)', borderRadius: '12px', border: '1.5px solid var(--stroke)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <Shield size={16} strokeWidth={2.5} />
              <div style={{ fontWeight: 800, fontSize: '13px' }}>Rule §3.4a Abuse Safe Harbor</div>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', lineHeight: '1.5' }}>
              If domestic violence or abuse is detected, parental contacts are bypassed completely to keep you safe.
            </div>
          </div>
        </div>

        {/* Section: Export Data */}
        <div style={{ padding: '20px', borderRadius: '12px', border: '1.5px solid var(--stroke)', backgroundColor: 'var(--surface-2, #F8F7FF)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
            <div>
              <div style={{ fontSize: '16px', fontWeight: 800, fontFamily: 'var(--font-heading)' }}>
                Download Your Data (JSON Export)
              </div>
              <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '2px' }}>
                Receive a clean, portable machine-readable copy of all your session transcripts and mood history.
              </div>
            </div>

            <button
              type="button"
              onClick={handleExportData}
              disabled={isExporting}
              style={{
                padding: '9px 18px',
                borderRadius: 'var(--radius-pill)',
                backgroundColor: exportSuccess ? 'var(--mint, #B8F2E6)' : 'var(--stroke)',
                color: exportSuccess ? '#16131F' : 'var(--bg)',
                border: '2px solid var(--stroke)',
                fontWeight: 700,
                fontSize: '13px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              {exportSuccess ? <CheckCircle2 size={16} strokeWidth={2.5} /> : <Download size={16} strokeWidth={2.5} />}
              <span>{exportSuccess ? 'Downloaded!' : isExporting ? 'Exporting...' : 'Export My Data'}</span>
            </button>
          </div>
        </div>

        {/* Section: Right to Erasure / Permanent Deletion */}
        <div style={{ padding: '20px', borderRadius: '12px', border: '2px solid var(--coral, #FF6B6B)', backgroundColor: 'var(--surface)' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--coral, #FF6B6B)' }}>
              <AlertTriangle size={18} strokeWidth={2.5} />
              <span style={{ fontSize: '16px', fontWeight: 800, fontFamily: 'var(--font-heading)' }}>
                Right to Erasure (Permanent Wipe)
              </span>
            </div>
            <p style={{ margin: '8px 0 16px', fontSize: '13px', color: 'var(--text-muted)', lineHeight: '1.5' }}>
              Under the DPDP Act, you can permanently delete all chat messages, mood check-ins, and emergency contacts. 
              This action is immediate and non-recoverable.
            </p>

            {deleteSuccess ? (
              <div style={{ padding: '12px', backgroundColor: 'var(--mint)', color: '#16131F', borderRadius: '8px', fontWeight: 700, fontSize: '13px' }}>
                ✓ All user records, mood logs, and sessions have been permanently purged from our database. Signing out...
              </div>
            ) : deleteConfirm ? (
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={handleDeleteData}
                  disabled={isDeleting}
                  style={{
                    padding: '8px 18px',
                    borderRadius: 'var(--radius-pill)',
                    backgroundColor: 'var(--coral, #FF6B6B)',
                    color: '#ffffff',
                    border: '2px solid var(--stroke)',
                    fontWeight: 800,
                    fontSize: '13px',
                    cursor: 'pointer',
                  }}
                >
                  {isDeleting ? 'Deleting...' : 'Yes, Permanently Delete Everything'}
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteConfirm(false)}
                  style={{
                    padding: '8px 16px',
                    borderRadius: 'var(--radius-pill)',
                    backgroundColor: 'var(--surface)',
                    color: 'var(--text)',
                    border: '1.5px solid var(--stroke)',
                    fontSize: '13px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setDeleteConfirm(true)}
                style={{
                  padding: '9px 18px',
                  borderRadius: 'var(--radius-pill)',
                  backgroundColor: 'var(--surface)',
                  color: 'var(--coral, #FF6B6B)',
                  border: '2px solid var(--coral, #FF6B6B)',
                  fontWeight: 800,
                  fontSize: '13px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Trash2 size={16} strokeWidth={2.5} />
                <span>Request Complete Account & Data Deletion</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

