import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUDGET_MAX_INR,
  BUDGET_MIN_INR,
  formatINR,
  formatINRCompact,
  formatINRPdf,
  parseBudgetINR,
} from './currency';
import { DEFAULT_CUSTOMER_FILTERS, filterAndSortCustomers } from './filtering';
import {
  DEFAULT_OPTIMIZER_CONSTRAINTS,
  DEFAULT_RETENTION_OFFERS,
  generateTelcoDataset,
} from '../data/telcoDataset';
import {
  computeConfusionMatrix,
  computeOptimalProfitThreshold,
  evaluateModels,
  getCityRiskBreakdown,
} from './mlEngine';
import {
  computeBudgetFrontier,
  getOfferTotalCost,
  runOfferOptimization,
  simulateOfferForCustomer,
} from './optimizer';
import {
  computeRequiredSampleSize,
  computeTwoProportionTest,
  generateSeedCampaigns,
} from './abTesting';
import {
  buildAllCampaignsCsvContent,
  buildAssignmentsCsvContent,
  buildCampaignCsvContent,
  buildFilteredCustomersCsvContent,
} from './exportReports';

const sampleCustomers = generateTelcoDataset(400, 12345);

test('INR currency formatting uses Indian numbering and PDF-safe prefix', () => {
  assert.equal(formatINR(124500), '₹1,24,500');
  assert.equal(formatINR(-4500), '-₹4,500');
  assert.equal(formatINR(50000, true), '+₹50,000');
  assert.equal(formatINRCompact(250000), '₹2.50 L');
  assert.equal(formatINRCompact(15000000), '₹1.50 Cr');
  assert.equal(formatINRPdf(250000), 'INR 2,50,000');
});

test('parseBudgetINR handles raw digits, commas, suffixes, bounds, and invalid input', () => {
  assert.equal(parseBudgetINR('400000'), 400000);
  assert.equal(parseBudgetINR('₹3,50,000'), 350000);
  assert.equal(parseBudgetINR('INR 2,75,500'), 275500);
  assert.equal(parseBudgetINR('4.5L'), 450000);
  assert.equal(parseBudgetINR('3.25 lakhs'), 325000);
  assert.equal(parseBudgetINR('80k'), 80000);
  assert.equal(parseBudgetINR('1.5Cr'), BUDGET_MAX_INR);
  assert.equal(parseBudgetINR('500'), BUDGET_MIN_INR);
  assert.equal(parseBudgetINR(''), null);
  assert.equal(parseBudgetINR('abc'), null);
  assert.equal(parseBudgetINR('-50000'), null);
  assert.equal(parseBudgetINR('0'), null);
});

test('telco dataset generator is deterministic and priced in INR', () => {
  const a = generateTelcoDataset(50, 99);
  const b = generateTelcoDataset(50, 99);
  assert.deepEqual(a[0], b[0]);
  assert.ok(a.every((c) => c.monthlyChargesINR >= 299 && c.monthlyChargesINR <= 2499));
  assert.ok(a.every((c) => c.tenureMonths >= 1 && c.tenureMonths <= 72));
  assert.ok(a.every((c) => c.churnProb >= 0 && c.churnProb <= 1));
});

test('customer advanced filtering slices by contract, tenure, risk score, city, and AutoPay', () => {
  const filtered = filterAndSortCustomers(sampleCustomers, {
    ...DEFAULT_CUSTOMER_FILTERS,
    contracts: ['Month-to-month'],
    tenureMin: 6,
    tenureMax: 24,
    riskMin: 40,
    riskMax: 90,
    autoPayFilter: 'Manual',
  });

  assert.ok(filtered.length > 0);
  for (const c of filtered) {
    assert.equal(c.contract, 'Month-to-month');
    assert.equal(c.autoPay, false);
    assert.ok(c.tenureMonths >= 6 && c.tenureMonths <= 24);
    assert.ok(c.churnProb >= 0.4 && c.churnProb <= 0.9);
  }
});

test('model evaluation returns PR-AUC, ROC curve, calibration bins, profit threshold, and city risk', () => {
  const evaluation = evaluateModels(sampleCustomers);
  assert.ok(evaluation.prAuc > 0.3 && evaluation.prAuc <= 1);
  assert.ok(evaluation.rocAuc > 0.5 && evaluation.rocAuc <= 1);
  assert.ok(evaluation.rocCurve.length >= 10);
  assert.equal(evaluation.calibrationCurve.length, 8);
  assert.ok(evaluation.qiniCurve.length >= 10);
  assert.equal(evaluation.xLearnerDeciles.length, 10);

  const cm = computeConfusionMatrix(sampleCustomers, 0.5);
  assert.equal(cm.tp + cm.fp + cm.tn + cm.fn, sampleCustomers.length);

  const optThr = computeOptimalProfitThreshold(sampleCustomers, 8500, 650);
  assert.ok(optThr.threshold >= 0.1 && optThr.threshold <= 0.9);
  assert.ok(optThr.maxNetProfitINR > 0);

  const cities = getCityRiskBreakdown(sampleCustomers);
  assert.ok(cities.length >= 5);
  assert.ok(cities[0].revenueAtRiskINR >= cities[cities.length - 1].revenueAtRiskINR);
});

test('offer optimizer strictly enforces budget, cost caps, per-offer recipient caps, and What-If sim', () => {
  const cappedOffers = DEFAULT_RETENTION_OFFERS.map((o, idx) =>
    idx === 1 ? { ...o, maxRecipients: 25 } : o,
  );
  const strictConstraints = {
    ...DEFAULT_OPTIMIZER_CONSTRAINTS,
    totalBudgetINR: 90000,
    maxCostPerCustomerINR: 800,
  };
  const result = runOfferOptimization(sampleCustomers, cappedOffers, strictConstraints);

  assert.ok(result.budgetUsedINR <= strictConstraints.totalBudgetINR);
  assert.ok(result.customersTargeted > 0);
  assert.ok(result.channelBreakdown.length > 0);
  for (const assign of result.assignments) {
    assert.ok(assign.totalOutlayINR <= strictConstraints.maxCostPerCustomerINR);
  }
  const fiberRow = result.offerBreakdown.find((b) => b.offerId === cappedOffers[1].id);
  assert.ok(fiberRow && fiberRow.assignedCount <= 25);

  const sim = simulateOfferForCustomer(sampleCustomers[0], DEFAULT_RETENTION_OFFERS[0], 'x-learner');
  assert.equal(sim.totalOutlayINR, getOfferTotalCost(DEFAULT_RETENTION_OFFERS[0]));
  assert.ok(sim.newRetentionProb >= 0.02 && sim.newRetentionProb <= 0.98);

  const frontier = computeBudgetFrontier(sampleCustomers, DEFAULT_RETENTION_OFFERS, strictConstraints);
  assert.equal(frontier.length, 7);
});

test('A/B test significance, sample size calculator, and CSV exporters behave accurately', () => {
  const sig = computeTwoProportionTest(500, 390, 500, 330);
  assert.ok(sig.absoluteLiftPp > 10);
  assert.ok(sig.pValue < 0.01);
  assert.equal(sig.isSignificant, true);

  const ssSmall = computeRequiredSampleSize({
    baselineRetentionPercent: 60,
    mdePp: 5,
    alpha: 0.05,
    power: 0.8,
    treatmentSplitPercent: 50,
    avgOfferCostINR: 550,
    availablePanelSize: 1200,
  });
  const ssLarge = computeRequiredSampleSize({
    baselineRetentionPercent: 60,
    mdePp: 10,
    alpha: 0.05,
    power: 0.8,
    treatmentSplitPercent: 50,
    avgOfferCostINR: 550,
    availablePanelSize: 1200,
  });
  assert.ok(ssSmall.totalSampleSize > ssLarge.totalSampleSize);
  assert.ok(ssSmall.estimatedBudgetINR > 0);

  const campaigns = generateSeedCampaigns(
    sampleCustomers,
    DEFAULT_RETENTION_OFFERS,
    DEFAULT_OPTIMIZER_CONSTRAINTS,
  );
  assert.equal(campaigns.length, 3);
  assert.ok(buildCampaignCsvContent(campaigns[0]).includes('INR'));
  assert.ok(buildAllCampaignsCsvContent(campaigns).includes('Campaign ID'));

  const opt = runOfferOptimization(
    sampleCustomers,
    DEFAULT_RETENTION_OFFERS,
    DEFAULT_OPTIMIZER_CONSTRAINTS,
  );
  const assignMap = new Map(opt.assignments.map((a) => [a.customerId, a]));
  assert.ok(buildAssignmentsCsvContent(opt.assignments).includes('Expected ROI (%)'));
  assert.ok(
    buildFilteredCustomersCsvContent(sampleCustomers.slice(0, 10), 'x-learner', assignMap).includes(
      'Subscriber ID',
    ),
  );
});
