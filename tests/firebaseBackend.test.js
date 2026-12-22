import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { firebaseConfig, isFirebaseConfigured, getBackendMode } from '../src/services/firebase.js';
import {
  GUEST_USER,
  mapFirebaseUser,
  formatFirebaseAuthError,
} from '../src/services/firebaseAuth.js';
import { apiClient, getBackendInfo } from '../src/services/apiClient.js';

// Minimal localStorage polyfill for Node unit test environment
const store = new Map();
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, val) => store.set(key, String(val)),
  removeItem: (key) => store.delete(key),
  clear: () => store.clear(),
};

describe('MkV Firebase Backend Layer (Config, Auth Mapper & API Contract)', () => {
  it('validates Firebase web configuration for mkv-sales-manager project', () => {
    assert.equal(isFirebaseConfigured(firebaseConfig), true);
    assert.equal(firebaseConfig.projectId, 'mkv-sales-manager');
    assert.equal(firebaseConfig.authDomain, 'mkv-sales-manager.firebaseapp.com');
    assert.equal(isFirebaseConfigured({ apiKey: 'your_api_key_here', projectId: 'x', appId: 'y' }), false);
  });

  it('defaults to isolated mock mode in Node unit tests and exposes backend metadata', () => {
    assert.equal(getBackendMode(), 'mock');
    const info = getBackendInfo();
    assert.equal(info.projectId, 'mkv-sales-manager');
    assert.ok(typeof info.label === 'string' && info.label.length > 0);
  });

  it('maps Firebase User object and null state cleanly', () => {
    assert.deepEqual(mapFirebaseUser(null), GUEST_USER);

    const mapped = mapFirebaseUser({
      uid: 'uid_abc_123',
      email: 'mykhailo.bahyn@student.uzhnu.edu.ua',
      displayName: 'Михайло Багин',
      providerData: [{ providerId: 'password' }],
    });
    assert.equal(mapped.uid, 'uid_abc_123');
    assert.equal(mapped.name, 'Михайло Багин');
    assert.equal(mapped.isLoggedIn, true);
    assert.equal(mapped.provider, 'password');
  });

  it('translates Firebase Auth error codes into localized Ukrainian messages', () => {
    assert.match(formatFirebaseAuthError({ code: 'auth/invalid-credential' }), /Невірна електронна пошта/);
    assert.match(formatFirebaseAuthError({ code: 'auth/email-already-in-use' }), /вже існує/);
    assert.match(formatFirebaseAuthError({ code: 'auth/weak-password' }), /щонайменше 6 символів/);
    assert.match(formatFirebaseAuthError({ code: 'auth/operation-not-allowed' }), /Firebase Console/);
  });

  it('supports registration and OAuth contracts through unified apiClient', async () => {
    const reg = await apiClient.post('/auth/register', {
      email: 'new.targetologist@student.uzhnu.edu.ua',
      token: 'secure_pass_2026',
      name: 'Новий Таргетолог',
    });
    assert.equal(reg.user.isLoggedIn, true);
    assert.equal(reg.user.name, 'Новий Таргетолог');
    assert.ok(reg.token.startsWith('mkv_jwt_'));

    const oauth = await apiClient.post('/auth/oauth', { provider: 'Google' });
    assert.equal(oauth.user.isLoggedIn, true);
    assert.ok(oauth.token.startsWith('mkv_jwt_'));
  });
});
