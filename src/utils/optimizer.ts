import type {
  BudgetFrontierPoint,
  ChannelBreakdownRow,
  CustomerRecord,
  OfferAllocationBreakdown,
  OfferAssignment,
  OptimizationSummary,
  OptimizerConstraints,
  RetentionOffer,
  UpliftModelType,
} from '../types/domain';
import { formatINRCompact } from './currency';

export function getOfferTotalCost(offer: RetentionOffer): number {
  return Math.max(0, offer.discountValueINR + offer.fulfillmentCostINR);
}

export function computeOfferAffinity(customer: CustomerRecord, offer: RetentionOffer): number {
  if (offer.category === 'Service') {
    return customer.supportTickets6m >= 3 ? 1.48 : customer.hasTechSupport ? 0.65 : 0.92;
  }
  if (offer.category === 'Discount') {
    return customer.monthlyChargesINR >= 1200 ? 1.42 : customer.latePayments6m >= 1 ? 1.24 : 0.96;
  }
  if (offer.category === 'Upgrade') {
    return customer.internetService === 'Fiber optic' || customer.hasStreamingBundle
      ? 1.38
      : customer.dataUsageGB >= 150
      ? 1.22
      : 0.85;
  }
  if (offer.category === 'Loyalty') {
    return customer.contract === 'Month-to-month' &&
      customer.tenureMonths >= 6 &&
      customer.tenureMonths <= 30
      ? 1.65
      : 0.95;
  }
  return 1.0;
}

/**
 * Interactive single-subscriber What-If offer simulation for the Customer Detail Drawer.
 */
export function simulateOfferForCustomer(
  customer: CustomerRecord,
  offer: RetentionOffer,
  upliftModel: UpliftModelType = 'x-learner',
): {
  totalOutlayINR: number;
  baseRetentionProb: number;
  newRetentionProb: number;
  expectedSavedProb: number;
  expectedSavedRevenueINR: number;
  expectedNetValueINR: number;
  expectedRoiPercent: number;
  eligibleContract: boolean;
  eligibleSegment: boolean;
  affinity: number;
} {
  const upliftScore =
    upliftModel === 'x-learner' ? customer.xLearnerUplift : customer.twoModelUplift;
  const segment =
    upliftModel === 'x-learner' ? customer.segmentXLearner : customer.segmentTwoModel;
  const affinity = computeOfferAffinity(customer, offer);
  const totalOutlayINR = getOfferTotalCost(offer);
  const rawLift = upliftScore * offer.upliftMultiplier * affinity;
  const expectedSavedProb = Math.max(-0.15, Math.min(customer.churnProb, 0.48, rawLift));
  const baseRetentionProb = Math.max(0.02, 1 - customer.churnProb);
  const newRetentionProb = Math.max(0.02, Math.min(0.98, baseRetentionProb + expectedSavedProb));
  const expectedSavedRevenueINR = Math.round(expectedSavedProb * customer.expectedLtvINR);
  const expectedNetValueINR = expectedSavedRevenueINR - totalOutlayINR;
  const expectedRoiPercent =
    totalOutlayINR > 0 ? Number(((expectedNetValueINR / totalOutlayINR) * 100).toFixed(1)) : 0;

  return {
    totalOutlayINR,
    baseRetentionProb,
    newRetentionProb,
    expectedSavedProb,
    expectedSavedRevenueINR,
    expectedNetValueINR,
    expectedRoiPercent,
    eligibleContract: offer.eligibleContracts.includes(customer.contract),
    eligibleSegment: offer.targetSegments.includes(segment),
    affinity: Number(affinity.toFixed(2)),
  };
}

interface CandidateAssignment extends OfferAssignment {
  priorityScore: number;
}

export function runOfferOptimization(
  customers: CustomerRecord[],
  offers: RetentionOffer[],
  constraints: OptimizerConstraints,
): OptimizationSummary {
  const activeOffers = offers.filter((o) => o.active);
  const offerCapMap = new Map<string, number>();
  for (const o of activeOffers) {
    if (typeof o.maxRecipients === 'number' && o.maxRecipients >= 0) {
      offerCapMap.set(o.id, Math.floor(o.maxRecipients));
    }
  }

  const totalBudgetINR = Math.max(0, constraints.totalBudgetINR);
  const maxCostPerCustomerINR = Math.max(0, constraints.maxCostPerCustomerINR);
  const maxOffersCap = Math.max(0, Math.floor(constraints.maxOffersCap));

  const allCandidates: CandidateAssignment[] = [];
  let eligiblePopulation = 0;

  for (const customer of customers) {
    const upliftScore =
      constraints.upliftModel === 'x-learner'
        ? customer.xLearnerUplift
        : customer.twoModelUplift;
    const segment =
      constraints.upliftModel === 'x-learner'
        ? customer.segmentXLearner
        : customer.segmentTwoModel;

    if (constraints.excludeSleepingDogs && segment === 'Sleeping Dog') {
      continue;
    }

    let hasAnyEligibleOffer = false;

    for (const offer of activeOffers) {
      if (!offer.eligibleContracts.includes(customer.contract)) continue;
      if (!offer.targetSegments.includes(segment)) continue;

      const totalOutlayINR = getOfferTotalCost(offer);
      if (totalOutlayINR <= 0) continue;
      if (maxCostPerCustomerINR > 0 && totalOutlayINR > maxCostPerCustomerINR) continue;

      const cap = offerCapMap.get(offer.id);
      if (cap !== undefined && cap <= 0) continue;

      hasAnyEligibleOffer = true;

      const affinity = computeOfferAffinity(customer, offer);
      const rawLift = upliftScore * offer.upliftMultiplier * affinity;
      const expectedSavedProb = Math.max(-0.15, Math.min(customer.churnProb, 0.48, rawLift));
      const expectedSavedRevenueINR = expectedSavedProb * customer.expectedLtvINR;
      const expectedNetValueINR = expectedSavedRevenueINR - totalOutlayINR;
      const expectedRoiPercent =
        totalOutlayINR > 0 ? (expectedNetValueINR / totalOutlayINR) * 100 : 0;

      if (constraints.strategy === 'uplift' && expectedRoiPercent < constraints.minRoiPercent) {
        continue;
      }
      if (constraints.strategy === 'uplift' && expectedNetValueINR <= 0) {
        continue;
      }

      let priorityScore = 0;
      if (constraints.strategy === 'uplift') {
        priorityScore = expectedNetValueINR / totalOutlayINR;
      } else if (constraints.strategy === 'churn') {
        priorityScore = customer.churnProb * 100 - totalOutlayINR / 10000;
      } else {
        priorityScore = expectedSavedRevenueINR / Math.sqrt(totalOutlayINR);
      }

      allCandidates.push({
        customerId: customer.id,
        customerName: customer.name,
        city: customer.city,
        contract: customer.contract,
        segment,
        churnProb: customer.churnProb,
        upliftScore,
        offerId: offer.id,
        offerName: offer.name,
        offerChannel: offer.channel,
        offerCostINR: offer.fulfillmentCostINR,
        discountValueINR: offer.discountValueINR,
        totalOutlayINR,
        expectedSavedProb,
        expectedSavedRevenueINR,
        expectedNetValueINR,
        expectedRoiPercent,
        priorityScore,
      });
    }

    if (hasAnyEligibleOffer) {
      eligiblePopulation += 1;
    }
  }

  // Sort globally by priority density so if an offer hits its maxRecipients cap,
  // subscribers seamlessly fall through to their next-best eligible offer.
  allCandidates.sort((a, b) => b.priorityScore - a.priorityScore);

  const assignments: OfferAssignment[] = [];
  const assignedCustomers = new Set<string>();
  const offerUsedCount = new Map<string, number>();
  let budgetUsedINR = 0;

  for (const cand of allCandidates) {
    if (maxOffersCap > 0 && assignments.length >= maxOffersCap) break;
    if (assignedCustomers.has(cand.customerId)) continue;
    if (budgetUsedINR + cand.totalOutlayINR > totalBudgetINR) continue;

    const cap = offerCapMap.get(cand.offerId);
    const usedForOffer = offerUsedCount.get(cand.offerId) ?? 0;
    if (cap !== undefined && usedForOffer >= cap) continue;

    assignedCustomers.add(cand.customerId);
    offerUsedCount.set(cand.offerId, usedForOffer + 1);
    budgetUsedINR += cand.totalOutlayINR;

    const { priorityScore: _ignored, ...clean } = cand;
    assignments.push(clean);
  }

  // Offer-level aggregation
  const breakdownMap = new Map<string, OfferAllocationBreakdown>();
  for (const offer of activeOffers) {
    breakdownMap.set(offer.id, {
      offerId: offer.id,
      offerName: offer.name,
      category: offer.category,
      channel: offer.channel,
      assignedCount: 0,
      maxRecipients: offer.maxRecipients,
      totalSpendINR: 0,
      expectedSavedCustomers: 0,
      expectedIncrementalRevenueINR: 0,
      netValueINR: 0,
      roiPercent: 0,
    });
  }

  const channelMap = new Map<
    RetentionOffer['channel'],
    { recipients: number; totalSpendINR: number; expectedIncrementalRevenueINR: number }
  >();

  let expectedRetainedCustomers = 0;
  let expectedIncrementalRevenueINR = 0;
  let netIncrementalValueINR = 0;
  let wastedSpendPreventedINR = 0;

  for (const a of assignments) {
    expectedRetainedCustomers += Math.max(0, a.expectedSavedProb);
    expectedIncrementalRevenueINR += a.expectedSavedRevenueINR;
    netIncrementalValueINR += a.expectedNetValueINR;

    const b = breakdownMap.get(a.offerId);
    if (b) {
      b.assignedCount += 1;
      b.totalSpendINR += a.totalOutlayINR;
      b.expectedSavedCustomers += Math.max(0, a.expectedSavedProb);
      b.expectedIncrementalRevenueINR += a.expectedSavedRevenueINR;
      b.netValueINR += a.expectedNetValueINR;
    }

    const ch = channelMap.get(a.offerChannel);
    if (ch) {
      ch.recipients += 1;
      ch.totalSpendINR += a.totalOutlayINR;
      ch.expectedIncrementalRevenueINR += a.expectedSavedRevenueINR;
    } else {
      channelMap.set(a.offerChannel, {
        recipients: 1,
        totalSpendINR: a.totalOutlayINR,
        expectedIncrementalRevenueINR: a.expectedSavedRevenueINR,
      });
    }
  }

  for (const c of customers) {
    const seg =
      constraints.upliftModel === 'x-learner' ? c.segmentXLearner : c.segmentTwoModel;
    if (c.churnProb >= 0.48 && seg !== 'Persuadable') {
      if (!assignedCustomers.has(c.id)) {
        wastedSpendPreventedINR += Math.min(720, maxCostPerCustomerINR || 720);
      }
    }
  }

  const offerBreakdown = Array.from(breakdownMap.values())
    .map((b) => ({
      ...b,
      expectedSavedCustomers: Number(b.expectedSavedCustomers.toFixed(1)),
      expectedIncrementalRevenueINR: Math.round(b.expectedIncrementalRevenueINR),
      netValueINR: Math.round(b.netValueINR),
      roiPercent:
        b.totalSpendINR > 0 ? Number(((b.netValueINR / b.totalSpendINR) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.assignedCount - a.assignedCount);

  const channelBreakdown: ChannelBreakdownRow[] = Array.from(channelMap.entries())
    .map(([channel, v]) => ({
      channel,
      recipients: v.recipients,
      totalSpendINR: Math.round(v.totalSpendINR),
      expectedIncrementalRevenueINR: Math.round(v.expectedIncrementalRevenueINR),
      sharePercent:
        assignments.length > 0 ? Number(((v.recipients / assignments.length) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.recipients - a.recipients);

  const portfolioRoiPercent =
    budgetUsedINR > 0 ? (netIncrementalValueINR / budgetUsedINR) * 100 : 0;

  return {
    assignments,
    offerBreakdown,
    channelBreakdown,
    totalBudgetINR,
    budgetUsedINR: Math.round(budgetUsedINR),
    budgetRemainingINR: Math.round(Math.max(0, totalBudgetINR - budgetUsedINR)),
    budgetUtilizationPercent:
      totalBudgetINR > 0 ? Number(((budgetUsedINR / totalBudgetINR) * 100).toFixed(1)) : 0,
    customersTargeted: assignments.length,
    eligiblePopulation,
    expectedRetainedCustomers: Number(expectedRetainedCustomers.toFixed(1)),
    expectedIncrementalRevenueINR: Math.round(expectedIncrementalRevenueINR),
    netIncrementalValueINR: Math.round(netIncrementalValueINR),
    portfolioRoiPercent: Number(portfolioRoiPercent.toFixed(1)),
    avgCostPerTargetedINR:
      assignments.length > 0 ? Math.round(budgetUsedINR / assignments.length) : 0,
    wastedSpendPreventedINR: Math.round(wastedSpendPreventedINR),
  };
}

export function computeBudgetFrontier(
  customers: CustomerRecord[],
  offers: RetentionOffer[],
  baseConstraints: OptimizerConstraints,
): BudgetFrontierPoint[] {
  const maxRef = Math.max(400000, baseConstraints.totalBudgetINR * 1.8);
  const steps = [0.1, 0.22, 0.35, 0.5, 0.65, 0.8, 1.0];

  return steps.map((frac) => {
    const budgetINR = Math.round((maxRef * frac) / 10000) * 10000;
    const upliftRun = runOfferOptimization(customers, offers, {
      ...baseConstraints,
      totalBudgetINR: budgetINR,
      strategy: 'uplift',
    });
    const churnRun = runOfferOptimization(customers, offers, {
      ...baseConstraints,
      totalBudgetINR: budgetINR,
      strategy: 'churn',
      minRoiPercent: -100,
      excludeSleepingDogs: false,
    });

    return {
      budgetINR,
      label: formatINRCompact(budgetINR),
      upliftNetValueINR: upliftRun.netIncrementalValueINR,
      churnNetValueINR: churnRun.netIncrementalValueINR,
      upliftRoiPercent: upliftRun.portfolioRoiPercent,
      churnRoiPercent: churnRun.portfolioRoiPercent,
      targetedCount: upliftRun.customersTargeted,
    };
  });
}
