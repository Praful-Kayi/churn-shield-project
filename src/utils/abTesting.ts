import type {
  ABCampaign,
  CampaignStatus,
  CampaignTimePoint,
  CustomerRecord,
  OptimizerConstraints,
  RetentionOffer,
  UpliftModelType,
} from '../types/domain';
import { runOfferOptimization } from './optimizer';

/**
 * Standard normal CDF approximation (Abramowitz & Stegun) for two-sided p-value.
 */
function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const prob =
    d *
    t *
    (0.3193815 +
      t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - prob : prob;
}

export interface SampleSizeEstimate {
  totalSampleSize: number;
  treatmentSize: number;
  controlSize: number;
  estimatedBudgetINR: number;
  isFeasibleWithPanel: boolean;
}

/**
 * Two-proportion z-test sample size estimate for unequal allocation ratio.
 */
export function computeRequiredSampleSize(params: {
  baselineRetentionPercent: number;
  mdePp: number;
  alpha: 0.05 | 0.01;
  power: 0.8 | 0.9;
  treatmentSplitPercent: number;
  avgOfferCostINR: number;
  availablePanelSize: number;
}): SampleSizeEstimate {
  const p0 = Math.max(0.05, Math.min(0.95, params.baselineRetentionPercent / 100));
  const delta = Math.max(0.01, Math.min(0.4, params.mdePp / 100));
  const p1 = Math.min(0.98, p0 + delta);
  const split = Math.max(0.2, Math.min(0.8, params.treatmentSplitPercent / 100));
  const k = split / (1 - split); // treatment / control ratio

  const zAlpha = params.alpha === 0.01 ? 2.576 : 1.96;
  const zBeta = params.power === 0.9 ? 1.282 : 0.842;

  const pBar = (k * p1 + p0) / (1 + k);
  const term1 = zAlpha * Math.sqrt(pBar * (1 - pBar) * (1 + 1 / k));
  const term2 = zBeta * Math.sqrt(p1 * (1 - p1) / k + p0 * (1 - p0));
  const nControl = Math.ceil(Math.pow(term1 + term2, 2) / Math.pow(p1 - p0, 2));
  const nTreatment = Math.ceil(nControl * k);
  const totalSampleSize = nControl + nTreatment;
  const estimatedBudgetINR = Math.round(nTreatment * Math.max(0, params.avgOfferCostINR));

  return {
    totalSampleSize,
    treatmentSize: nTreatment,
    controlSize: nControl,
    estimatedBudgetINR,
    isFeasibleWithPanel: totalSampleSize <= params.availablePanelSize,
  };
}

export function computeTwoProportionTest(
  n1: number,
  x1: number,
  n2: number,
  x2: number,
): {
  p1: number;
  p2: number;
  absoluteLiftPp: number;
  relativeLiftPercent: number;
  zScore: number;
  pValue: number;
  confidenceIntervalPp: [number, number];
  isSignificant: boolean;
} {
  const p1 = n1 > 0 ? x1 / n1 : 0; // treatment retention
  const p2 = n2 > 0 ? x2 / n2 : 0; // control retention
  const diff = p1 - p2;
  const pooled = n1 + n2 > 0 ? (x1 + x2) / (n1 + n2) : 0;
  const sePooled = Math.sqrt(
    Math.max(1e-9, pooled * (1 - pooled) * (1 / Math.max(1, n1) + 1 / Math.max(1, n2))),
  );
  const zScore = n1 > 0 && n2 > 0 ? diff / sePooled : 0;
  const pValue = Math.max(0.0001, Math.min(1, 2 * (1 - normalCdf(Math.abs(zScore)))));

  const seUnpooled = Math.sqrt(
    Math.max(
      1e-9,
      (p1 * (1 - p1)) / Math.max(1, n1) + (p2 * (1 - p2)) / Math.max(1, n2),
    ),
  );
  const margin = 1.96 * seUnpooled;

  return {
    p1,
    p2,
    absoluteLiftPp: Number((diff * 100).toFixed(2)),
    relativeLiftPercent: p2 > 0 ? Number(((diff / p2) * 100).toFixed(1)) : 0,
    zScore: Number(zScore.toFixed(2)),
    pValue: Number(pValue.toFixed(4)),
    confidenceIntervalPp: [
      Number(((diff - margin) * 100).toFixed(2)),
      Number(((diff + margin) * 100).toFixed(2)),
    ],
    isSignificant: pValue < 0.05,
  };
}

function buildCampaignTimeline(
  durationWeeks: number,
  treatmentGrossINR: number,
  controlGrossINR: number,
): CampaignTimePoint[] {
  const points: CampaignTimePoint[] = [];
  for (let w = 1; w <= durationWeeks; w++) {
    const progress = w / durationWeeks;
    // Smooth logistic ramp for retention realization over campaign weeks
    const ramp = Math.pow(progress, 0.88);
    const treatmentCumulativeINR = Math.round(treatmentGrossINR * ramp);
    const controlCumulativeINR = Math.round(controlGrossINR * ramp);
    points.push({
      week: `W${w}`,
      treatmentCumulativeINR,
      controlCumulativeINR,
      incrementalINR: treatmentCumulativeINR - controlCumulativeINR,
    });
  }
  return points;
}

export interface SimulateCampaignParams {
  id: string;
  name: string;
  hypothesis: string;
  status: CampaignStatus;
  startDate: string;
  durationWeeks: number;
  treatmentSplitPercent: number;
  budgetAllocatedINR: number;
  upliftModel: UpliftModelType;
  targetSegmentSummary: string;
  strategyLabel: string;
  seedOffset?: number;
}

export function simulateABCampaign(
  customers: CustomerRecord[],
  offers: RetentionOffer[],
  constraints: OptimizerConstraints,
  params: SimulateCampaignParams,
): ABCampaign {
  const opt = runOfferOptimization(customers, offers, {
    ...constraints,
    totalBudgetINR: params.budgetAllocatedINR,
    upliftModel: params.upliftModel,
  });

  // Ensure realistic experiment cohort using targeted + adjacent eligible customers
  const assignedMap = new Map(opt.assignments.map((a) => [a.customerId, a]));
  const cohortBase = customers.filter((c) => {
    if (assignedMap.has(c.id)) return true;
    return c.churnProb >= 0.34;
  });

  const split = Math.max(20, Math.min(80, params.treatmentSplitPercent)) / 100;
  const treatmentPool: CustomerRecord[] = [];
  const controlPool: CustomerRecord[] = [];

  const offset = params.seedOffset ?? 0;
  cohortBase.forEach((c, idx) => {
    const bucket = ((idx * 37 + offset * 13) % 100) / 100;
    if (bucket < split) {
      treatmentPool.push(c);
    } else {
      controlPool.push(c);
    }
  });

  // Compute average treatment metrics on assigned subset
  const tSize = Math.max(1, treatmentPool.length);
  const cSize = Math.max(1, controlPool.length);

  let tRetainedExpected = 0;
  let tSpendINR = 0;
  let tGrossRevenueINR = 0;
  const offerStats = new Map<string, { offerName: string; recipients: number; spendINR: number; incrementalINR: number }>();

  for (const c of treatmentPool) {
    const assign = assignedMap.get(c.id);
    const baselineRetainProb = Math.max(0.05, 1 - c.churnProb);
    const lift = assign ? assign.expectedSavedProb : 0;
    const finalRetainProb = Math.min(0.98, Math.max(0.02, baselineRetainProb + lift));
    tRetainedExpected += finalRetainProb;
    tGrossRevenueINR += finalRetainProb * c.expectedLtvINR;

    if (assign) {
      tSpendINR += assign.totalOutlayINR;
      const incINR = lift * c.expectedLtvINR;
      const existing = offerStats.get(assign.offerId);
      if (existing) {
        existing.recipients += 1;
        existing.spendINR += assign.totalOutlayINR;
        existing.incrementalINR += incINR;
      } else {
        offerStats.set(assign.offerId, {
          offerName: assign.offerName,
          recipients: 1,
          spendINR: assign.totalOutlayINR,
          incrementalINR: incINR,
        });
      }
    }
  }

  let cRetainedExpected = 0;
  let cGrossRevenueINR = 0;
  for (const c of controlPool) {
    const baselineRetainProb = Math.max(0.05, 1 - c.churnProb);
    cRetainedExpected += baselineRetainProb;
    cGrossRevenueINR += baselineRetainProb * c.expectedLtvINR;
  }

  const tRetainedCount = Math.round(tRetainedExpected);
  const cRetainedCount = Math.round(cRetainedExpected);

  const stats = computeTwoProportionTest(tSize, tRetainedCount, cSize, cRetainedCount);

  // Scale control revenue to equal treatment group size for apples-to-apples incremental INR
  const controlRevenuePerCust = cGrossRevenueINR / cSize;
  const scaledControlRevenueINR = controlRevenuePerCust * tSize;
  const incrementalRevenueINR = Math.round(tGrossRevenueINR - scaledControlRevenueINR);
  const incrementalRetainedCustomers = Number(
    ((stats.p1 - stats.p2) * tSize).toFixed(1),
  );
  const roundedSpendINR = Math.round(tSpendINR);
  const netIncrementalProfitINR = incrementalRevenueINR - roundedSpendINR;
  const campaignRoiPercent =
    roundedSpendINR > 0
      ? Number(((netIncrementalProfitINR / roundedSpendINR) * 100).toFixed(1))
      : 0;

  return {
    id: params.id,
    name: params.name,
    hypothesis: params.hypothesis,
    status: params.status,
    startDate: params.startDate,
    durationWeeks: params.durationWeeks,
    strategyLabel: params.strategyLabel,
    upliftModel: params.upliftModel,
    targetSegmentSummary: params.targetSegmentSummary,
    budgetAllocatedINR: params.budgetAllocatedINR,
    treatmentSplitPercent: params.treatmentSplitPercent,
    control: {
      name: 'Control (Holdout)',
      size: cSize,
      retainedCount: cRetainedCount,
      retentionRate: Number((stats.p2 * 100).toFixed(2)),
      churnRate: Number(((1 - stats.p2) * 100).toFixed(2)),
      totalSpendINR: 0,
      grossRevenueINR: Math.round(scaledControlRevenueINR),
      avgOfferCostINR: 0,
    },
    treatment: {
      name: 'Treatment (Uplift-Targeted)',
      size: tSize,
      retainedCount: tRetainedCount,
      retentionRate: Number((stats.p1 * 100).toFixed(2)),
      churnRate: Number(((1 - stats.p1) * 100).toFixed(2)),
      totalSpendINR: roundedSpendINR,
      grossRevenueINR: Math.round(tGrossRevenueINR),
      avgOfferCostINR:
        offerStats.size > 0
          ? Math.round(
              roundedSpendINR /
                Math.max(
                  1,
                  Array.from(offerStats.values()).reduce((s, v) => s + v.recipients, 0),
                ),
            )
          : 0,
    },
    absoluteLiftPp: stats.absoluteLiftPp,
    relativeLiftPercent: stats.relativeLiftPercent,
    incrementalRetainedCustomers,
    incrementalRevenueINR,
    netIncrementalProfitINR,
    campaignRoiPercent,
    zScore: stats.zScore,
    pValue: stats.pValue,
    confidenceIntervalPp: stats.confidenceIntervalPp,
    isStatisticallySignificant: stats.isSignificant,
    timeline: buildCampaignTimeline(
      params.durationWeeks,
      Math.round(tGrossRevenueINR),
      Math.round(scaledControlRevenueINR),
    ),
    offerMix: Array.from(offerStats.values())
      .map((o) => ({
        ...o,
        spendINR: Math.round(o.spendINR),
        incrementalINR: Math.round(o.incrementalINR),
      }))
      .sort((a, b) => b.incrementalINR - a.incrementalINR),
  };
}

export function generateSeedCampaigns(
  customers: CustomerRecord[],
  offers: RetentionOffer[],
  constraints: OptimizerConstraints,
): ABCampaign[] {
  const c1 = simulateABCampaign(customers, offers, constraints, {
    id: 'cmp-q4-xl',
    name: 'Q4 Fiber & Monthly Persuadables',
    hypothesis:
      'Targeting X-Learner Persuadables with capped incentives generates positive incremental revenue while avoiding Sure Thing subsidies.',
    status: 'Completed',
    startDate: '2026-10-12',
    durationWeeks: 8,
    treatmentSplitPercent: 60,
    budgetAllocatedINR: 250000,
    upliftModel: 'x-learner',
    targetSegmentSummary: 'Persuadable · Month-to-month & One year',
    strategyLabel: 'X-Learner Uplift-Optimized',
    seedOffset: 1,
  });

  const c2 = simulateABCampaign(
    customers,
    offers,
    { ...constraints, strategy: 'churn', minRoiPercent: -100, excludeSleepingDogs: false },
    {
      id: 'cmp-std-churn',
      name: 'Baseline: High-Risk Churn Score',
      hypothesis:
        'Benchmark standard churn-probability targeting without uplift filtering to quantify wasted discount spend.',
      status: 'Completed',
      startDate: '2026-09-01',
      durationWeeks: 6,
      treatmentSplitPercent: 50,
      budgetAllocatedINR: 220000,
      upliftModel: 'two-model',
      targetSegmentSummary: 'Top Churn Risk (No uplift filter)',
      strategyLabel: 'Standard Churn Model',
      seedOffset: 4,
    },
  );

  const c3 = simulateABCampaign(customers, offers, { ...constraints, maxCostPerCustomerINR: 1000 }, {
    id: 'cmp-dec-sprint',
    name: 'December Annual Lock-in Sprint',
    hypothesis:
      'Converting mid-tenure monthly subscribers to annual or fiber upgrade plans lowers Q1 post-holiday churn by 4+ pp.',
    status: 'Running',
    startDate: '2026-12-01',
    durationWeeks: 6,
    treatmentSplitPercent: 70,
    budgetAllocatedINR: 180000,
    upliftModel: 'x-learner',
    targetSegmentSummary: 'Persuadable · Tenure 3–36 months',
    strategyLabel: 'X-Learner Value-Weighted',
    seedOffset: 7,
  });

  return [c1, c2, c3];
}
