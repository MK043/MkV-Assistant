import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseMetricNumber,
  calculatePortfolioMetrics,
  evaluateAutoRules,
  calculateScaledBudget,
  calculateFatigueScore,
  validateAuthCredentials,
} from '../src/services/businessLogic.js';

const sampleCampaigns = [
  { id: 1, name: 'EcoCream_Broad', platform: 'Meta Ads', budget: 150, spend: 4000, leads: 400, cpa: 10.0, roas: 4.2, active: true },
  { id: 2, name: 'TikTok_Spark', platform: 'TikTok Ads', budget: 100, spend: 2000, leads: 200, cpa: 10.0, roas: 4.5, active: true },
  { id: 3, name: 'HighCPA_Leak', platform: 'Meta Ads', budget: 80, spend: 900, leads: 45, cpa: 20.0, roas: 1.7, active: true },
  { id: 4, name: 'Paused_Old', platform: 'TikTok Ads', budget: 50, spend: 500, leads: 25, cpa: 20.0, roas: 1.5, active: false },
];

describe('MkV Business Logic Engine', () => {
  it('parses metric strings and numbers safely', () => {
    assert.equal(parseMetricNumber('$18.90'), 18.9);
    assert.equal(parseMetricNumber('4.20x'), 4.2);
    assert.equal(parseMetricNumber(150), 150);
    assert.equal(parseMetricNumber(null), 0);
  });

  it('calculates portfolio KPIs with platform and date range filters', () => {
    const all30 = calculatePortfolioMetrics(sampleCampaigns, 'Останні 30 днів', 'all');
    assert.equal(all30.totalSpend, 7400);
    assert.equal(all30.totalLeads, 670);
    assert.equal(all30.metaSpend, 4900);
    assert.equal(all30.tikTokSpend, 2500);
    assert.equal(all30.cpl, '11.04');

    const metaOnly = calculatePortfolioMetrics(sampleCampaigns, 'Останні 30 днів', 'Meta Ads');
    assert.equal(metaOnly.totalSpend, 4900);
    assert.equal(metaOnly.totalLeads, 445);
  });

  it('evaluates CPA Guard and ROAS Scaler auto-rules accurately', () => {
    const result = evaluateAutoRules(sampleCampaigns, {
      cpaGuardActive: true,
      roasScalerActive: true,
      cpaLimit: 15,
      roasThreshold: 4.0,
      minLeads: 10,
      scalePercent: 20,
    });

    assert.deepEqual(result.campaignsToPause.map((c) => c.id), [3]);
    assert.deepEqual(result.campaignsToScale.map((c) => c.id), [1, 2]);
    assert.equal(result.campaignsToScale[0].nextBudget, 180);
    assert.equal(result.campaignsToScale[1].nextBudget, 120);
    assert.equal(result.savedBudgetEstimate, 80);
  });

  it('clamps scaled budgets within safe media-buying bounds', () => {
    assert.equal(calculateScaledBudget(100, 20), 120);
    assert.equal(calculateScaledBudget(10, -50), 10);
    assert.equal(calculateScaledBudget(49000, 10), 50000);
  });

  it('computes creative fatigue score and weekly budget drain', () => {
    const creatives = [
      { id: 1, holdRateNum: 45, wasteDrain: 0, status: 'effective' },
      { id: 2, holdRateNum: 15, wasteDrain: 280, status: 'fatigued' },
    ];
    const summary = calculateFatigueScore(creatives);
    assert.equal(summary.fatiguedCount, 1);
    assert.equal(summary.totalWasteWeekly, 280);
    assert.equal(summary.statusLabel, 'Потребує оптимізації');
    assert.ok(summary.score > 20);
  });

  it('validates corporate auth credentials strictly', () => {
    assert.equal(validateAuthCredentials({ email: 'bad-email', token: '123456' }).valid, false);
    assert.equal(validateAuthCredentials({ email: 'user@uzhnu.edu.ua', token: '123' }).valid, false);
    assert.equal(validateAuthCredentials({ email: 'user@uzhnu.edu.ua', token: 'mkv_live_token_123' }).valid, true);
  });
});
