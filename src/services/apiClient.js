// Fetch-based HTTP Client with Bearer Token Auth & Standalone Mock Fallback
import { mockApi } from './mockApi.js';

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

export async function apiRequest(endpoint, { method = 'GET', body, headers = {}, signal, timeoutMs = 8000 } = {}) {
  const upperMethod = method.toUpperCase();
  const token = getAuthToken();

  // Execute real network fetch when backend API base URL is configured
  if (API_BASE_URL) {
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
      // Graceful fallback to local mock store when remote server is offline
      return resolveFallback(endpoint, upperMethod, body);
    } finally {
      clearTimeout(timeoutId);
      if (signal) signal.removeEventListener('abort', onExternalAbort);
    }
  }

  // Standalone mode (no remote backend): honor AbortSignal & execute REST contract via mock store
  if (signal?.aborted) {
    throw new ApiError('Запит було скасовано.', 499, endpoint);
  }
  return resolveFallback(endpoint, upperMethod, body);
}

export const apiClient = {
  get: (endpoint, options = {}) => apiRequest(endpoint, { ...options, method: 'GET' }),
  post: (endpoint, body, options = {}) => apiRequest(endpoint, { ...options, method: 'POST', body }),
  patch: (endpoint, body, options = {}) => apiRequest(endpoint, { ...options, method: 'PATCH', body }),
  delete: (endpoint, options = {}) => apiRequest(endpoint, { ...options, method: 'DELETE' }),
};
