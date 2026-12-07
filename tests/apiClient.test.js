import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { apiClient, ApiError } from '../src/services/apiClient.js';

// Minimal localStorage polyfill for Node unit test environment
const store = new Map();
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, val) => store.set(key, String(val)),
  removeItem: (key) => store.delete(key),
  clear: () => store.clear(),
};

describe('MkV Fetch API Client (REST Contract)', () => {
  it('fetches campaigns list via GET /campaigns', async () => {
    const campaigns = await apiClient.get('/campaigns');
    assert.ok(Array.isArray(campaigns));
    assert.ok(campaigns.length >= 5);
  });

  it('creates and deletes a campaign via POST and DELETE', async () => {
    const created = await apiClient.post('/campaigns', {
      name: 'Lab6_Test_Campaign',
      platform: 'Meta Ads',
      budget: 120,
      roasTarget: 4.1,
    });
    assert.equal(created.name, 'Lab6_Test_Campaign');
    assert.equal(created.budget, 120);

    const remaining = await apiClient.delete(`/campaigns/${created.id}`);
    assert.equal(remaining.some((c) => c.id === created.id), false);
  });

  it('authenticates user and issues session token via POST /auth/login', async () => {
    const res = await apiClient.post('/auth/login', {
      email: 'mykhailo.bahyn@student.uzhnu.edu.ua',
      token: 'mkv_live_token_sec_991823',
    });
    assert.equal(res.user.isLoggedIn, true);
    assert.ok(res.token.startsWith('mkv_jwt_'));
  });

  it('rejects unknown endpoints with structured ApiError 404', async () => {
    await assert.rejects(
      () => apiClient.get('/non-existent-endpoint'),
      (err) => err instanceof ApiError && err.status === 404
    );
  });
});
