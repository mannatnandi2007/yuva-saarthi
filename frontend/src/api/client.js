/**
 * Yuva Saarthi — Resilient API Client
 * Phase 4: Cold-start tolerance, auth interceptor, and retry helpers.
 */

import axios from 'axios';
import { storage } from '../utils/storage.js';

const DEFAULT_API_HOST = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || `http://${DEFAULT_API_HOST}:8000`;

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Attach token and user context dynamically on every request
apiClient.interceptors.request.use((config) => {
  try {
    const rawSession = storage.getSync('user_session') || storage.getSync('supabase.auth.token');
    if (rawSession) {
      const parsed = typeof rawSession === 'string' && rawSession.startsWith('{')
        ? JSON.parse(rawSession)
        : null;
      const token = parsed?.access_token || parsed?.session_id;
      if (token && token.length > 20) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      // Send X-Dev-User-Id header ONLY during local development (Phase 6 / 8 security requirement)
      if (import.meta.env.DEV && parsed?.user_id) {
        config.headers['X-Dev-User-Id'] = parsed.user_id;
      }
    }
    // Dev fallback: if no token present in local dev, provide dev token to prevent 401 unauthenticated drops
    if (!config.headers.Authorization && import.meta.env.DEV) {
      config.headers.Authorization = 'Bearer dev-test-token-12345';
      if (!config.headers['X-Dev-User-Id']) {
        config.headers['X-Dev-User-Id'] = '00000000-0000-0000-0000-000000000001';
      }
    }
  } catch (err) {
    // Non-fatal if parsing session fails
  }
  return config;
});

// Response interceptor with exponential backoff retry for network/5xx cold-start drops
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config;
    if (!config || !config.retry) {
      return Promise.reject(error);
    }

    config.__retryCount = config.__retryCount || 0;
    if (config.__retryCount >= (config.retryCount || 2)) {
      return Promise.reject(error);
    }

    config.__retryCount += 1;
    const backoffDelay = (config.retryDelay || 1000) * Math.pow(2, config.__retryCount - 1);
    await new Promise((resolve) => setTimeout(resolve, backoffDelay));
    return apiClient(config);
  }
);

/**
 * Ping backend on startup to detect and handle cold-start instances (e.g. Render/HuggingFace/Fly).
 * @param {Function} onStatusChange Callback (status: 'checking' | 'warming' | 'ready' | 'error')
 */
export async function pingBackendWarmup(onStatusChange) {
  if (onStatusChange) onStatusChange('checking');
  const maxAttempts = 3;
  let delay = 1000;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      if (attempt > 1 && onStatusChange) {
        onStatusChange('warming');
      }
      const res = await axios.get(`${API_BASE_URL}/`, { timeout: 10000 });
      if (res.status === 200) {
        if (onStatusChange) onStatusChange('ready');
        return true;
      }
    } catch (err) {
      if (attempt === maxAttempts) {
        if (onStatusChange) onStatusChange('error');
        return false;
      }
      await new Promise((resolve) => setTimeout(resolve, delay));
      delay *= 1.5;
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// Psychiatrist Features API Endpoints
// ---------------------------------------------------------------------------

export const moodApi = {
  checkin: (payload) => apiClient.post('/mood/checkin', payload),
  getWeeklySummary: () => apiClient.get('/mood/weekly-summary'),
  getHistory: (days = 14) => apiClient.get(`/mood/history?days=${days}`),
};

export const usersApi = {
  getMe: () => apiClient.get('/users/me'),
  getContacts: () => apiClient.get('/contacts'),
};

export const settingsApi = {
  exportData: () => apiClient.get('/settings/export-data'),
  deleteData: (confirm) => apiClient.post('/settings/delete-data', { confirm_delete: confirm }),
};

export const healthApi = {
  getDbStatus: () => apiClient.get('/health/db'),
  getLlmStatus: () => apiClient.get('/health/llm'),
};

export const shareApi = {
  generateSummary: (payload = {}) => apiClient.post('/share/summary/generate', payload),
  createShareLink: (payload) => apiClient.post('/share/summary', payload),
  listShares: () => apiClient.get('/share'),
  revokeShare: (shareId) => apiClient.delete(`/share/${encodeURIComponent(shareId)}`),
  getPublicSummary: (token) =>
    axios.get(`${API_BASE_URL}/share/${encodeURIComponent(token)}`, { timeout: 15000 }),
};

export const safetyApi = {
  getContacts: () => apiClient.get('/safety/contacts'),
  addContact: (payload) => apiClient.post('/safety/contacts', payload),
  updateContact: (contactId, payload) => apiClient.put(`/safety/contacts/${encodeURIComponent(contactId)}`, payload),
  deleteContact: (contactId) => apiClient.delete(`/safety/contacts/${encodeURIComponent(contactId)}`),
  getPreferences: () => apiClient.get('/safety/preferences'),
  updatePreferences: (payload) => apiClient.put('/safety/preferences', payload),
  getAlerts: () => apiClient.get('/safety/alerts'),
  getGatewayStatus: () => apiClient.get('/safety/gateway-status'),
  sendTestSms: (payload = {}) => apiClient.post('/safety/test-sms', payload),
};

export default apiClient;
