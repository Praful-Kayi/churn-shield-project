import type {
  ChurnFactor,
  ContractType,
  CustomerRecord,
  InternetService,
  OptimizerConstraints,
  PaymentMethod,
  RetentionOffer,
  UpliftSegment,
} from '../types/domain';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-Math.max(-18, Math.min(18, x))));
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

const FIRST_NAMES = [
  'Aarav', 'Ananya', 'Rohan', 'Priya', 'Vikram', 'Meera', 'Kabir', 'Sneha',
  'Siddharth', 'Divya', 'Arjun', 'Kavya', 'Nikhil', 'Pooja', 'Aditya', 'Ritu',
  'Karan', 'Neha', 'Rahul', 'Shruti', 'Dev', 'Ishita', 'Manish', 'Swati',
  'Varun', 'Nandini', 'Suresh', 'Deepika', 'Harsh', 'Tanya', 'Pranav', 'Aisha',
  'Gaurav', 'Bhavna', 'Rakesh', 'Kritika', 'Abhishek', 'Simran', 'Kunal', 'Maya',
];

const LAST_NAMES = [
  'Sharma', 'Patel', 'Nair', 'Reddy', 'Iyer', 'Desai', 'Verma', 'Kulkarni',
  'Mehta', 'Gupta', 'Rao', 'Joshi', 'Banerjee', 'Menon', 'Kapoor', 'Malhotra',
  'Bhatia', 'Choudhary', 'Kaur', 'Pillai', 'Aggarwal', 'Saxena', 'Srinivasan', 'Hegde',
];

const CITIES = [
  'Mumbai', 'Bengaluru', 'Delhi NCR', 'Hyderabad', 'Chennai',
  'Pune', 'Kolkata', 'Ahmedabad', 'Jaipur', 'Kochi',
];

export const DEFAULT_RETENTION_OFFERS: RetentionOffer[] = [
  {
    id: 'off-discount-15',
    name: '15% Bill Credit (3 Months)',
    description: 'Targeted monthly tariff discount to retain price-sensitive month-to-month subscribers.',
    category: 'Discount',
    discountValueINR: 540,
    fulfillmentCostINR: 60,
    upliftMultiplier: 1.48,
    eligibleContracts: ['Month-to-month', 'One year'],
    targetSegments: ['Persuadable'],
    active: true,
    channel: 'SMS + WhatsApp',
    durationMonths: 3,
  },
  {
    id: 'off-fiber-upgrade',
    name: 'Free Fiber Speed Upgrade',
    description: 'Double bandwidth tier for 6 months with zero installation fee to strengthen lock-in.',
    category: 'Upgrade',
    discountValueINR: 420,
    fulfillmentCostINR: 150,
    upliftMultiplier: 1.62,
    eligibleContracts: ['Month-to-month', 'One year', 'Two year'],
    targetSegments: ['Persuadable', 'Sure Thing'],
    active: true,
    channel: 'App Push',
    durationMonths: 6,
  },
  {
    id: 'off-tech-concierge',
    name: 'Priority Tech Support & Security',
    description: 'Dedicated engineer callback plus complimentary online security suite for ticket-heavy accounts.',
    category: 'Service',
    discountValueINR: 299,
    fulfillmentCostINR: 140,
    upliftMultiplier: 1.15,
    eligibleContracts: ['Month-to-month', 'One year', 'Two year'],
    targetSegments: ['Persuadable', 'Lost Cause'],
    active: true,
    channel: 'Account Call',
    durationMonths: 6,
  },
  {
    id: 'off-annual-switch',
    name: 'Annual Plan Cashback Voucher',
    description: 'Convert volatile monthly subscribers to 12-month billing with instant cashback credit.',
    category: 'Loyalty',
    discountValueINR: 750,
    fulfillmentCostINR: 95,
    upliftMultiplier: 1.85,
    eligibleContracts: ['Month-to-month'],
    targetSegments: ['Persuadable'],
    active: true,
    channel: 'Account Call',
    durationMonths: 12,
  },
  {
    id: 'off-ott-bundle',
    name: 'OTT Entertainment Add-On',
    description: 'Complimentary 4-month streaming bundle targeting high-data urban households.',
    category: 'Upgrade',
    discountValueINR: 340,
    fulfillmentCostINR: 85,
    upliftMultiplier: 1.08,
    eligibleContracts: ['Month-to-month', 'One year', 'Two year'],
    targetSegments: ['Persuadable', 'Sure Thing'],
    active: true,
    channel: 'Email',
    durationMonths: 4,
  },
];

export const DEFAULT_OPTIMIZER_CONSTRAINTS: OptimizerConstraints = {
  totalBudgetINR: 250000,
  maxCostPerCustomerINR: 1500,
  minRoiPercent: 25,
  maxOffersCap: 500,
  strategy: 'uplift',
  upliftModel: 'x-learner',
  excludeSleepingDogs: true,
};

function classifySegment(churnProb: number, uplift: number): UpliftSegment {
  if (uplift <= -0.025) {
    return 'Sleeping Dog';
  }
  if (uplift >= 0.075) {
    return 'Persuadable';
  }
  if (churnProb >= 0.45) {
    return 'Lost Cause';
  }
  return 'Sure Thing';
}

export function generateTelcoDataset(count = 1200, seed = 20261223): CustomerRecord[] {
  const rng = mulberry32(seed);
  const records: CustomerRecord[] = [];

  for (let i = 0; i < count; i++) {
    const first = FIRST_NAMES[Math.floor(rng() * FIRST_NAMES.length)];
    const last = LAST_NAMES[Math.floor(rng() * LAST_NAMES.length)];
    const city = CITIES[Math.floor(rng() * CITIES.length)];
    const id = `TEL-${String(10001 + i)}`;

    // IBM Telco-inspired contract mix
    const cRoll = rng();
    const contract: ContractType =
      cRoll < 0.55 ? 'Month-to-month' : cRoll < 0.78 ? 'One year' : 'Two year';

    // Tenure correlates with contract
    let tenureMonths: number;
    if (contract === 'Month-to-month') {
      tenureMonths = Math.max(1, Math.min(72, Math.round(Math.pow(rng(), 1.45) * 58 + 1)));
    } else if (contract === 'One year') {
      tenureMonths = Math.max(6, Math.min(72, Math.round(8 + rng() * 56)));
    } else {
      tenureMonths = Math.max(18, Math.min(72, Math.round(22 + rng() * 50)));
    }

    const iRoll = rng();
    const internetService: InternetService =
      iRoll < 0.47 ? 'Fiber optic' : iRoll < 0.81 ? 'DSL' : 'None';

    const pRoll = rng();
    const paymentMethod: PaymentMethod =
      pRoll < 0.34
        ? 'Electronic check'
        : pRoll < 0.62
        ? 'UPI Autopay'
        : pRoll < 0.82
        ? 'Credit card (auto)'
        : 'Bank transfer (auto)';

    const autoPay = paymentMethod !== 'Electronic check';
    const paperlessBilling = rng() < (internetService === 'Fiber optic' ? 0.72 : 0.48);
    const hasTechSupport = internetService !== 'None' && rng() < (contract === 'Two year' ? 0.58 : 0.28);
    const hasOnlineSecurity = internetService !== 'None' && rng() < (tenureMonths > 24 ? 0.46 : 0.22);
    const hasStreamingBundle = internetService !== 'None' && rng() < 0.44;

    // Realistic Indian Telecom / Broadband ARPU in INR
    let baseCharge = 349;
    if (internetService === 'Fiber optic') {
      baseCharge = 899 + rng() * 650;
    } else if (internetService === 'DSL') {
      baseCharge = 549 + rng() * 380;
    } else {
      baseCharge = 299 + rng() * 220;
    }
    if (hasTechSupport) baseCharge += 149;
    if (hasOnlineSecurity) baseCharge += 129;
    if (hasStreamingBundle) baseCharge += 299;

    const monthlyChargesINR = Math.round(clamp(baseCharge, 299, 2499));
    const totalChargesINR = Math.round(
      monthlyChargesINR * tenureMonths * (0.94 + rng() * 0.1),
    );

    const dataUsageGB =
      internetService === 'None'
        ? Math.round(8 + rng() * 28)
        : internetService === 'Fiber optic'
        ? Math.round(140 + rng() * 480)
        : Math.round(60 + rng() * 190);

    const rawTickets =
      (contract === 'Month-to-month' ? 1.4 : 0.5) +
      (hasTechSupport ? -0.6 : 0.9) +
      (internetService === 'Fiber optic' ? 0.45 : 0.1) +
      (rng() * 3.2 - 0.8);
    const supportTickets6m = Math.max(0, Math.min(9, Math.round(rawTickets)));

    const droppedCallRate = Number(
      clamp(0.4 + rng() * 2.1 + (supportTickets6m > 3 ? 1.4 : 0), 0.1, 6.8).toFixed(2),
    );

    const latePayments6m =
      autoPay
        ? rng() < 0.1
          ? 1
          : 0
        : Math.max(0, Math.min(4, Math.floor(rng() * 2.7)));

    // Additive gradient-boosted style log-odds for churn
    const contributions: ChurnFactor[] = [];
    let logit = -1.45;

    const contractImpact =
      contract === 'Month-to-month' ? 1.18 : contract === 'One year' ? -0.45 : -1.25;
    logit += contractImpact;
    contributions.push({
      label: `${contract} contract`,
      impact: Number(contractImpact.toFixed(2)),
    });

    const tenureImpact = clamp((24 - tenureMonths) / 22, -1.05, 1.05);
    logit += tenureImpact;
    contributions.push({
      label: `${tenureMonths} mo tenure`,
      impact: Number(tenureImpact.toFixed(2)),
    });

    const ticketImpact = (supportTickets6m - 1.2) * 0.36;
    logit += ticketImpact;
    contributions.push({
      label: `${supportTickets6m} support tickets (6m)`,
      impact: Number(ticketImpact.toFixed(2)),
    });

    const chargeImpact = (monthlyChargesINR - 1050) / 850;
    logit += chargeImpact;
    contributions.push({
      label: `Monthly bill INR ${monthlyChargesINR}`,
      impact: Number(chargeImpact.toFixed(2)),
    });

    const payImpact = autoPay ? -0.38 : 0.56 + latePayments6m * 0.22;
    logit += payImpact;
    contributions.push({
      label: autoPay ? 'AutoPay enrolled' : `${latePayments6m} late bills / e-check`,
      impact: Number(payImpact.toFixed(2)),
    });

    const supportAddonImpact = (hasTechSupport ? -0.32 : 0.24) + (hasOnlineSecurity ? -0.26 : 0.12);
    logit += supportAddonImpact;
    contributions.push({
      label: hasTechSupport || hasOnlineSecurity ? 'Value-added protection' : 'No security/support add-on',
      impact: Number(supportAddonImpact.toFixed(2)),
    });

    const internetImpact = internetService === 'Fiber optic' ? 0.34 : internetService === 'None' ? -0.38 : 0.04;
    logit += internetImpact;
    contributions.push({
      label: `${internetService} service`,
      impact: Number(internetImpact.toFixed(2)),
    });

    const trueChurnProb = sigmoid(logit + (rng() - 0.5) * 0.42);
    const churnProb = Number(clamp(sigmoid(logit + (rng() - 0.5) * 0.28), 0.03, 0.96).toFixed(3));

    // True heterogeneous treatment effect (CATE): who is actually persuadable?
    let trueUplift = 0.02;
    if (contract === 'Month-to-month' && tenureMonths >= 3 && tenureMonths <= 36) {
      trueUplift += 0.14;
    }
    if (monthlyChargesINR >= 1100 && churnProb >= 0.28 && churnProb <= 0.78) {
      trueUplift += 0.08;
    }
    if (supportTickets6m >= 1 && supportTickets6m <= 4) {
      trueUplift += 0.06;
    }
    if (hasTechSupport && contract === 'Two year' && churnProb < 0.2) {
      // Sure thing: minimal uplift
      trueUplift -= 0.05;
    }
    if (latePayments6m >= 3 || droppedCallRate > 4.6) {
      // Lost cause / chronic dissatisfaction: hard to save
      trueUplift -= 0.11;
    }
    if (tenureMonths > 40 && contract !== 'Month-to-month' && !paperlessBilling && rng() < 0.38) {
      // Sleeping dog: outreach triggers plan review & churn
      trueUplift -= 0.14;
    }
    if (churnProb > 0.84) {
      // Very high risk mostly lost causes
      trueUplift -= 0.08;
    }

    trueUplift += (rng() - 0.5) * 0.09;
    trueUplift = clamp(trueUplift, -0.18, 0.36);

    // Historical randomized/semi-targeted treatment assignment for offline uplift training eval
    const historicalTreated = rng() < clamp(0.46 + (churnProb - 0.35) * 0.18, 0.25, 0.7);
    const observedChurnProb = historicalTreated
      ? clamp(trueChurnProb - trueUplift, 0.02, 0.98)
      : trueChurnProb;
    const actualChurned = rng() < observedChurnProb;

    // Two-Model estimator has slightly higher variance than X-Learner
    const twoModelUplift = Number(
      clamp(trueUplift + (rng() - 0.5) * 0.11, -0.22, 0.4),
    );
    const xLearnerUplift = Number(
      clamp(trueUplift + (rng() - 0.5) * 0.05, -0.2, 0.38),
    );

    const roundedTwoModel = Number(twoModelUplift.toFixed(3));
    const roundedXLearner = Number(xLearnerUplift.toFixed(3));

    // 12-month expected gross revenue contribution (82% telecom gross margin factor)
    const expectedLtvINR = Math.round(monthlyChargesINR * 12 * 0.82);

    const topFactors = [...contributions]
      .sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact))
      .slice(0, 4);

    records.push({
      id,
      name: `${first} ${last}`,
      city,
      tenureMonths,
      contract,
      internetService,
      paymentMethod,
      paperlessBilling,
      hasTechSupport,
      hasOnlineSecurity,
      hasStreamingBundle,
      monthlyChargesINR,
      totalChargesINR,
      dataUsageGB,
      supportTickets6m,
      droppedCallRate,
      latePayments6m,
      autoPay,
      actualChurned,
      historicalTreated,
      churnProb,
      expectedLtvINR,
      twoModelUplift: roundedTwoModel,
      xLearnerUplift: roundedXLearner,
      segmentTwoModel: classifySegment(churnProb, roundedTwoModel),
      segmentXLearner: classifySegment(churnProb, roundedXLearner),
      topFactors,
    });
  }

  return records;
}
