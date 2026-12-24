import type {
  ABCampaign,
  OptimizerConstraints,
  RetentionOffer,
  SavedScenario,
} from '../types/domain';

const KEYS = {
  offers: 'churnshield_offers_v1',
  constraints: 'churnshield_constraints_v1',
  campaigns: 'churnshield_campaigns_v1',
  scenarios: 'churnshield_scenarios_v1',
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or sandbox errors gracefully
  }
}

export function loadSavedOffers(fallback: RetentionOffer[]): RetentionOffer[] {
  const loaded = safeRead<RetentionOffer[]>(KEYS.offers, fallback);
  if (!Array.isArray(loaded) || loaded.length === 0) return fallback;
  return loaded;
}

export function saveOffers(offers: RetentionOffer[]): void {
  safeWrite(KEYS.offers, offers);
}

export function loadSavedConstraints(fallback: OptimizerConstraints): OptimizerConstraints {
  const loaded = safeRead<Partial<OptimizerConstraints>>(KEYS.constraints, fallback);
  return {
    totalBudgetINR: typeof loaded.totalBudgetINR === 'number' ? loaded.totalBudgetINR : fallback.totalBudgetINR,
    maxCostPerCustomerINR:
      typeof loaded.maxCostPerCustomerINR === 'number'
        ? loaded.maxCostPerCustomerINR
        : fallback.maxCostPerCustomerINR,
    minRoiPercent: typeof loaded.minRoiPercent === 'number' ? loaded.minRoiPercent : fallback.minRoiPercent,
    maxOffersCap: typeof loaded.maxOffersCap === 'number' ? loaded.maxOffersCap : fallback.maxOffersCap,
    strategy: loaded.strategy ?? fallback.strategy,
    upliftModel: loaded.upliftModel ?? fallback.upliftModel,
    excludeSleepingDogs:
      typeof loaded.excludeSleepingDogs === 'boolean'
        ? loaded.excludeSleepingDogs
        : fallback.excludeSleepingDogs,
  };
}

export function saveConstraints(constraints: OptimizerConstraints): void {
  safeWrite(KEYS.constraints, constraints);
}

export function loadSavedCampaigns(fallback: ABCampaign[]): ABCampaign[] {
  const loaded = safeRead<ABCampaign[]>(KEYS.campaigns, fallback);
  if (!Array.isArray(loaded) || loaded.length === 0) return fallback;
  return loaded;
}

export function saveCampaigns(campaigns: ABCampaign[]): void {
  safeWrite(KEYS.campaigns, campaigns);
}

export function loadSavedScenarios(fallback: SavedScenario[] = []): SavedScenario[] {
  const loaded = safeRead<SavedScenario[]>(KEYS.scenarios, fallback);
  if (!Array.isArray(loaded)) return fallback;
  return loaded;
}

export function saveScenarios(scenarios: SavedScenario[]): void {
  safeWrite(KEYS.scenarios, scenarios);
}
