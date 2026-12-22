// Unified Backend Client: Firebase (Auth + Cloud Firestore) / REST Fetch API / Local Mock Fallback
import { mockApi } from './mockApi.js';
import { getBackendMode, firebaseConfig } from './firebase.js';
import { firebaseAuthService } from './firebaseAuth.js';
import { firebaseDbService } from './firebaseDb.js';

export const AUTH_TOKEN_KEY = 'mkv_auth_token_v1';
const API_BASE_URL = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL) || '';

export class ApiError extends Error {
  constructor(message, status = 500, endpoint = '') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.endpoint = endpoint;
  }
}

export function getAuthToken() {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setAuthToken(token) {
  try {
    if (token) {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch (err) {
    console.error('Token storage error:', err);
  }
}

async function resolveFirebase(endpoint, method, body) {
  // Campaigns Cloud Firestore endpoints
  if (endpoint === '/campaigns' && method === 'GET') {
    return firebaseDbService.getCampaigns();
  }
  if (endpoint === '/campaigns' && method === 'POST') {
    return firebaseDbService.addCampaign(body);
  }
  if (endpoint === '/campaigns/live-tick' && method === 'POST') {
    return firebaseDbService.simulateLiveTick();
  }
  if (endpoint === '/campaigns/auto-rules' && method === 'POST') {
    return firebaseDbService.applyAutoRules(body);
  }

  const toggleMatch = endpoint.match(/^\/campaigns\/(\d+)\/toggle$/);
  if (toggleMatch && method === 'PATCH') {
    return firebaseDbService.toggleCampaign(Number(toggleMatch[1]));
  }

  const dupMatch = endpoint.match(/^\/campaigns\/(\d+)\/duplicate$/);
  if (dupMatch && method === 'POST') {
    return firebaseDbService.duplicateCampaign(Number(dupMatch[1]));
  }

  const itemMatch = endpoint.match(/^\/campaigns\/(\d+)$/);
  if (itemMatch && method === 'PATCH') {
    return firebaseDbService.updateCampaign(Number(itemMatch[1]), body);
  }
  if (itemMatch && method === 'DELETE') {
    return firebaseDbService.deleteCampaign(Number(itemMatch[1]));
  }

  // Creative Studio Cloud Firestore endpoints
  if (endpoint === '/storyboard' && method === 'GET') {
    return firebaseDbService.getStoryboard();
  }
  if (endpoint === '/storyboard/generate' && method === 'POST') {
    return firebaseDbService.generateStoryboard(body);
  }
  if (endpoint === '/storyboard/scenes' && method === 'POST') {
    return firebaseDbService.addCustomScene(body);
  }

  // Fatigue Monitor Cloud Firestore endpoints
  if (endpoint === '/fatigue' && method === 'GET') {
    return firebaseDbService.getFatigueData();
  }
  if (endpoint === '/fatigue/rotate-hook' && method === 'POST') {
    return firebaseDbService.rotateHook(body?.selectedVariant, body?.creativeId);
  }
  if (endpoint === '/fatigue/creatives' && method === 'POST') {
    return firebaseDbService.addCreativeToFatigue(body);
  }

  // Firebase Authentication endpoints
  if (endpoint === '/auth/me' && method === 'GET') {
    return firebaseAuthService.getCurrentUser();
  }
  if (endpoint === '/auth/login' && method === 'POST') {
    return firebaseAuthService.loginWithEmail(body?.email || '', body?.token || body?.password || '');
  }
  if (endpoint === '/auth/register' && method === 'POST') {
    return firebaseAuthService.registerWithEmail(
      body?.email || '',
      body?.token || body?.password || '',
      body?.name || ''
    );
  }
  if (endpoint === '/auth/oauth' && method === 'POST') {
    if (String(body?.provider || '').toLowerCase() === 'google') {
      return firebaseAuthService.loginWithGoogle();
    }
    throw new ApiError(
      'У Firebase Console активовано вхід через Email/Password та Google. Використайте ці методи.',
      400,
      endpoint
    );
  }
  if (endpoint === '/auth/logout' && method === 'POST') {
    return firebaseAuthService.logout();
  }
  if (endpoint === '/auth/forgot-password' && method === 'POST') {
    return firebaseAuthService.resetPassword(body?.email || '');
  }

  throw new ApiError(`Unsupported endpoint: ${method} ${endpoint}`, 404, endpoint);
}

async function resolveFallback(endpoint, method, body) {
  // Campaigns REST endpoints
  if (endpoint === '/campaigns' && method === 'GET') {
    return mockApi.getCampaigns();
  }
  if (endpoint === '/campaigns' && method === 'POST') {
    return mockApi.addCampaign(body);
  }
  if (endpoint === '/campaigns/live-tick' && method === 'POST') {
    return mockApi.simulateLiveTick();
  }
  if (endpoint === '/campaigns/auto-rules' && method === 'POST') {
    return mockApi.applyAutoRules(body);
  }

  const toggleMatch = endpoint.match(/^\/campaigns\/(\d+)\/toggle$/);
  if (toggleMatch && method === 'PATCH') {
    return mockApi.toggleCampaign(Number(toggleMatch[1]));
  }

  const dupMatch = endpoint.match(/^\/campaigns\/(\d+)\/duplicate$/);
  if (dupMatch && method === 'POST') {
    return mockApi.duplicateCampaign(Number(dupMatch[1]));
  }

  const itemMatch = endpoint.match(/^\/campaigns\/(\d+)$/);
  if (itemMatch && method === 'PATCH') {
    return mockApi.updateCampaign(Number(itemMatch[1]), body);
  }
  if (itemMatch && method === 'DELETE') {
    return mockApi.deleteCampaign(Number(itemMatch[1]));
  }

  // Creative Studio REST endpoints
  if (endpoint === '/storyboard' && method === 'GET') {
    return mockApi.getStoryboard();
  }
  if (endpoint === '/storyboard/generate' && method === 'POST') {
    return mockApi.generateStoryboard(body);
  }
  if (endpoint === '/storyboard/scenes' && method === 'POST') {
    return mockApi.addCustomScene(body);
  }

  // Fatigue Monitor REST endpoints
  if (endpoint === '/fatigue' && method === 'GET') {
    return mockApi.getFatigueData();
  }
  if (endpoint === '/fatigue/rotate-hook' && method === 'POST') {
    return mockApi.rotateHook(body?.selectedVariant, body?.creativeId);
  }
  if (endpoint === '/fatigue/creatives' && method === 'POST') {
    return mockApi.addCreativeToFatigue(body);
  }

  // Auth REST endpoints
  if (endpoint === '/auth/me' && method === 'GET') {
    return mockApi.getUser();
  }
  if (endpoint === '/auth/login' && method === 'POST') {
    const user = await mockApi.login(body?.email || 'mykhailo.bahyn@student.uzhnu.edu.ua');
    const sessionToken = `mkv_jwt_${btoa(`${user.email}:${Date.now()}`).replace(/=+$/, '')}`;
    return { user, token: sessionToken };
  }
  if (endpoint === '/auth/register' && method === 'POST') {
    const user = await mockApi.login(body?.email || 'mykhailo.bahyn@student.uzhnu.edu.ua');
    const sessionToken = `mkv_jwt_${btoa(`${user.email}:${Date.now()}`).replace(/=+$/, '')}`;
    return { user: { ...user, name: body?.name || user.name }, token: sessionToken };
  }
  if (endpoint === '/auth/oauth' && method === 'POST') {
    const email = `user_${String(body?.provider || 'google').toLowerCase()}@business.mkv`;
    const user = await mockApi.login(email);
    const sessionToken = `mkv_jwt_${btoa(`${user.email}:${Date.now()}`).replace(/=+$/, '')}`;
    return { user, token: sessionToken };
  }
  if (endpoint === '/auth/logout' && method === 'POST') {
    const user = await mockApi.logout();
    return { user, token: null };
  }
  if (endpoint === '/auth/forgot-password' && method === 'POST') {
    await new Promise((r) => setTimeout(r, 250));
    return { sent: true, email: body?.email };
  }

  throw new ApiError(`Unsupported endpoint: ${method} ${endpoint}`, 404, endpoint);
}

export function getBackendInfo() {
  const mode = getBackendMode();
  return {
    mode,
    projectId: firebaseConfig.projectId,
    label:
      mode === 'firebase'
        ? `Firebase Cloud (${firebaseConfig.projectId})`
        : mode === 'rest'
          ? 'Custom REST API'
          : 'Local Mock Storage',
  };
}

export async function apiRequest(endpoint, { method = 'GET', body, headers = {}, signal, timeoutMs = 8000 } = {}) {
  const upperMethod = method.toUpperCase();
  const token = getAuthToken();
  const mode = getBackendMode();

  if (signal?.aborted) {
    throw new ApiError('Запит було скасовано.', 499, endpoint);
  }

  // Mode 1: Custom REST Backend via Fetch API
  if (mode === 'rest' && API_BASE_URL) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const onExternalAbort = () => controller.abort();
    if (signal) {
      if (signal.aborted) controller.abort();
      else signal.addEventListener('abort', onExternalAbort, { once: true });
    }

    try {
      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: upperMethod,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...headers,
        },
        body: body !== undefined && upperMethod !== 'GET' ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new ApiError(
          payload?.message || `HTTP Error ${response.status}`,
          response.status,
          endpoint
        );
      }
      return payload;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (error.name === 'AbortError') {
        throw new ApiError('Запит було скасовано або перевищено час очікування.', 408, endpoint);
      }
      return resolveFallback(endpoint, upperMethod, body);
    } finally {
      clearTimeout(timeoutId);
      if (signal) signal.removeEventListener('abort', onExternalAbort);
    }
  }

  // Mode 2: Firebase Cloud Backend (Firebase Auth + Cloud Firestore)
  if (mode === 'firebase') {
    try {
      return await resolveFirebase(endpoint, upperMethod, body);
    } catch (error) {
      // Never swallow auth validation/credential errors or 404 errors into mock fallback
      if (endpoint.startsWith('/auth/') || error instanceof ApiError) {
        throw error;
      }
      console.warn(`[Firebase Fallback] ${upperMethod} ${endpoint}:`, error?.message || error);
      return resolveFallback(endpoint, upperMethod, body);
    }
  }

  // Mode 3: Standalone Local Mock Storage (used in Node unit tests or offline mode)
  return resolveFallback(endpoint, upperMethod, body);
}

export const apiClient = {
  get: (endpoint, options = {}) => apiRequest(endpoint, { ...options, method: 'GET' }),
  post: (endpoint, body, options = {}) => apiRequest(endpoint, { ...options, method: 'POST', body }),
  patch: (endpoint, body, options = {}) => apiRequest(endpoint, { ...options, method: 'PATCH', body }),
  delete: (endpoint, options = {}) => apiRequest(endpoint, { ...options, method: 'DELETE' }),
};
