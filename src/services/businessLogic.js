// Domain Business Logic Engine for MkV Sales Manager CRM
// Pure deterministic functions for KPI aggregation, auto-rules evaluation, budget scaling & auth validation

const DATE_RANGE_MULTIPLIERS = {
  Сьогодні: 0.08,
  'Останні 7 днів': 0.28,
  'Останні 30 днів': 1.0,
  'Останні 90 днів': 2.9,
};

export const BUDGET_BOUNDS = {
  MIN: 10,
  MAX: 50000,
};

export function parseMetricNumber(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value == null) return 0;
  const parsed = parseFloat(String(value).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function calculateScaledBudget(currentBudget, percentDelta) {
  const base = parseMetricNumber(currentBudget);
  const next = Math.round(base * (1 + percentDelta / 100));
  return Math.min(BUDGET_BOUNDS.MAX, Math.max(BUDGET_BOUNDS.MIN, next));
}

export function calculatePortfolioMetrics(
  campaigns = [],
  dateRange = 'Останні 30 днів',
  platformFilter = 'all',
  searchQuery = ''
) {
  const query = searchQuery.trim().toLowerCase();
  const filtered = campaigns.filter((c) => {
    const matchesPlatform = platformFilter === 'all' || c.platform === platformFilter;
    const matchesSearch = !query || String(c.name || '').toLowerCase().includes(query);
    return matchesPlatform && matchesSearch;
  });

  const multiplier = DATE_RANGE_MULTIPLIERS[dateRange] ?? 1.0;

  let rawSpend = 0;
  let rawLeads = 0;
  let rawMetaSpend = 0;
  let rawTikTokSpend = 0;
  let weightedRoasSum = 0;

  for (const c of filtered) {
    const spend = parseMetricNumber(c.spend);
    const leads = parseMetricNumber(c.leads);
    const roas = parseMetricNumber(c.roas || 3.5);

    rawSpend += spend;
    rawLeads += leads;
    weightedRoasSum += roas;

    if (c.platform === 'TikTok Ads') {
      rawTikTokSpend += spend;
    } else {
      rawMetaSpend += spend;
    }
  }

  const totalSpend = Math.round(rawSpend * multiplier);
  const totalLeads = Math.round(rawLeads * multiplier);
  const metaSpend = Math.round(rawMetaSpend * multiplier);
  const tikTokSpend = Math.round(rawTikTokSpend * multiplier);
  const avgRoas = filtered.length > 0 ? (weightedRoasSum / filtered.length).toFixed(2) : '0.00';
  const cpl = totalLeads > 0 ? (totalSpend / totalLeads).toFixed(2) : '0.00';
  const estimatedRevenue = Math.round(totalSpend * parseFloat(avgRoas || '0'));

  return {
    filteredCampaigns: filtered,
    activeCount: filtered.filter((c) => c.active).length,
    totalSpend,
    totalLeads,
    metaSpend,
    tikTokSpend,
    avgRoas,
    cpl,
    estimatedRevenue,
    multiplier,
  };
}

export function evaluateAutoRules(
  campaigns = [],
  {
    cpaGuardActive = true,
    roasScalerActive = true,
    cpaLimit = 15.0,
    roasThreshold = 4.0,
    minLeads = 10,
    scalePercent = 20,
  } = {}
) {
  const campaignsToPause = [];
  const campaignsToScale = [];

  for (const c of campaigns) {
    if (!c.active) continue;
    const cpa = parseMetricNumber(c.cpa);
    const roas = parseMetricNumber(c.roas);
    const leads = parseMetricNumber(c.leads);

    if (cpaGuardActive && cpa > cpaLimit) {
      campaignsToPause.push({
        id: c.id,
        name: c.name,
        reason: `CPA $${cpa.toFixed(2)} > $${cpaLimit.toFixed(2)}`,
        dailyBudgetSaved: parseMetricNumber(c.budget),
      });
      continue;
    }

    if (roasScalerActive && roas >= roasThreshold && leads >= minLeads) {
      const nextBudget = calculateScaledBudget(c.budget, scalePercent);
      campaignsToScale.push({
        id: c.id,
        name: c.name,
        prevBudget: parseMetricNumber(c.budget),
        nextBudget,
        reason: `ROAS ${roas.toFixed(2)}x >= ${roasThreshold.toFixed(1)}x`,
      });
    }
  }

  const savedBudgetEstimate = campaignsToPause.reduce((sum, item) => sum + item.dailyBudgetSaved, 0);

  return {
    campaignsToPause,
    campaignsToScale,
    savedBudgetEstimate,
    hasActions: campaignsToPause.length > 0 || campaignsToScale.length > 0,
  };
}

export function calculateFatigueScore(creatives = []) {
  if (!creatives.length) {
    return { score: 0, fatiguedCount: 0, totalWasteWeekly: 0, statusLabel: 'Оптимально' };
  }

  let fatiguedCount = 0;
  let totalWasteWeekly = 0;
  let holdRateSum = 0;

  for (const c of creatives) {
    const hold = parseMetricNumber(c.holdRateNum ?? c.holdRate);
    holdRateSum += hold;
    totalWasteWeekly += parseMetricNumber(c.wasteDrain);
    if (c.status === 'fatigued' || hold < 25) {
      fatiguedCount += 1;
    }
  }

  const avgHold = holdRateSum / creatives.length;
  const fatigueRatio = fatiguedCount / creatives.length;
  const score = Math.min(100, Math.max(8, Math.round(fatigueRatio * 55 + Math.max(0, 45 - avgHold))));
  const statusLabel =
    fatiguedCount === 0 ? 'Оптимально' : score >= 50 ? 'Критичне вигорання' : 'Потребує оптимізації';

  return {
    score,
    fatiguedCount,
    totalWasteWeekly,
    avgHoldRate: `${avgHold.toFixed(1)}%`,
    statusLabel,
  };
}

export function validateAuthCredentials({ email = '', token = '' } = {}) {
  const normalizedEmail = String(email).trim();
  const normalizedToken = String(token).trim();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!emailRegex.test(normalizedEmail)) {
    return { valid: false, error: 'Введіть коректну корпоративну електронну пошту.' };
  }

  if (normalizedToken.length < 6) {
    return { valid: false, error: 'Пароль або API-токен має містити щонайменше 6 символів.' };
  }

  return { valid: true, error: null };
}
