export type ContractType = 'Month-to-month' | 'One year' | 'Two year';
export type InternetService = 'Fiber optic' | 'DSL' | 'None';
export type PaymentMethod =
  | 'Electronic check'
  | 'UPI Autopay'
  | 'Credit card (auto)'
  | 'Bank transfer (auto)';

export type UpliftSegment =
  | 'Persuadable'
  | 'Sure Thing'
  | 'Lost Cause'
  | 'Sleeping Dog';

export type UpliftModelType = 'x-learner' | 'two-model';
export type AllocationStrategy = 'uplift' | 'churn' | 'value';

export type NavPage =
  | 'overview'
  | 'customers'
  | 'models'
  | 'optimizer'
  | 'campaigns';

export interface ChurnFactor {
  label: string;
  impact: number; // positive increases churn risk, negative reduces
}

export interface CustomerRecord {
  id: string;
  name: string;
  city: string;
  tenureMonths: number;
  contract: ContractType;
  internetService: InternetService;
  paymentMethod: PaymentMethod;
  paperlessBilling: boolean;
  hasTechSupport: boolean;
  hasOnlineSecurity: boolean;
  hasStreamingBundle: boolean;
  monthlyChargesINR: number;
  totalChargesINR: number;
  dataUsageGB: number;
  supportTickets6m: number;
  droppedCallRate: number;
  latePayments6m: number;
  autoPay: boolean;
  // Historical ground truth for evaluation / simulation
  actualChurned: boolean;
  historicalTreated: boolean;
  // Model outputs
  churnProb: number; // 0..1
  expectedLtvINR: number; // 12-month expected gross margin/revenue value
  twoModelUplift: number; // estimated P(retain|T=1) - P(retain|T=0)
  xLearnerUplift: number; // refined X-Learner CATE
  segmentTwoModel: UpliftSegment;
  segmentXLearner: UpliftSegment;
  topFactors: ChurnFactor[];
}

export interface RetentionOffer {
  id: string;
  name: string;
  description: string;
  category: 'Discount' | 'Upgrade' | 'Service' | 'Loyalty';
  discountValueINR: number; // Value given to customer (discount / credit)
  fulfillmentCostINR: number; // Internal channel/ops cost
  upliftMultiplier: number; // Effectiveness against customer baseline uplift (0.5 - 2.0)
  eligibleContracts: ContractType[];
  targetSegments: UpliftSegment[];
  active: boolean;
  channel: 'App Push' | 'SMS + WhatsApp' | 'Account Call' | 'Email';
  durationMonths: number;
  maxRecipients?: number; // optional per-offer capacity limit
}

export interface SavedScenario {
  id: string;
  name: string;
  createdAt: string;
  constraints: OptimizerConstraints;
  budgetUsedINR: number;
  customersTargeted: number;
  expectedRetainedCustomers: number;
  expectedIncrementalRevenueINR: number;
  netIncrementalValueINR: number;
  portfolioRoiPercent: number;
  avgCostPerTargetedINR: number;
}

export interface OptimizerConstraints {
  totalBudgetINR: number;
  maxCostPerCustomerINR: number;
  minRoiPercent: number;
  maxOffersCap: number;
  strategy: AllocationStrategy;
  upliftModel: UpliftModelType;
  excludeSleepingDogs: boolean;
}

export interface OfferAssignment {
  customerId: string;
  customerName: string;
  city: string;
  contract: ContractType;
  segment: UpliftSegment;
  churnProb: number;
  upliftScore: number;
  offerId: string;
  offerName: string;
  offerChannel: RetentionOffer['channel'];
  offerCostINR: number;
  discountValueINR: number;
  totalOutlayINR: number;
  expectedSavedProb: number;
  expectedSavedRevenueINR: number;
  expectedNetValueINR: number;
  expectedRoiPercent: number;
}

export interface OfferAllocationBreakdown {
  offerId: string;
  offerName: string;
  category: RetentionOffer['category'];
  channel: RetentionOffer['channel'];
  assignedCount: number;
  maxRecipients?: number;
  totalSpendINR: number;
  expectedSavedCustomers: number;
  expectedIncrementalRevenueINR: number;
  netValueINR: number;
  roiPercent: number;
}

export interface ChannelBreakdownRow {
  channel: RetentionOffer['channel'];
  recipients: number;
  totalSpendINR: number;
  expectedIncrementalRevenueINR: number;
  sharePercent: number;
}

export interface OptimizationSummary {
  assignments: OfferAssignment[];
  offerBreakdown: OfferAllocationBreakdown[];
  channelBreakdown: ChannelBreakdownRow[];
  totalBudgetINR: number;
  budgetUsedINR: number;
  budgetRemainingINR: number;
  budgetUtilizationPercent: number;
  customersTargeted: number;
  eligiblePopulation: number;
  expectedRetainedCustomers: number;
  expectedIncrementalRevenueINR: number;
  netIncrementalValueINR: number;
  portfolioRoiPercent: number;
  avgCostPerTargetedINR: number;
  wastedSpendPreventedINR: number;
}

export interface BudgetFrontierPoint {
  budgetINR: number;
  label: string;
  upliftNetValueINR: number;
  churnNetValueINR: number;
  upliftRoiPercent: number;
  churnRoiPercent: number;
  targetedCount: number;
}

export interface CurvePoint {
  x: number;
  y: number;
  baseline?: number;
  secondary?: number;
}

export interface CalibrationBin {
  bin: string;
  avgPredicted: number; // %
  actualChurn: number; // %
  count: number;
}

export interface ConfusionMatrix {
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  precision: number;
  recall: number;
  f1: number;
  accuracy: number;
}

export interface FeatureImportance {
  feature: string;
  importance: number;
  direction: 'Increases Risk' | 'Reduces Risk';
}

export interface DecileLiftRow {
  decile: number;
  label: string;
  count: number;
  treatedChurnRate: number;
  controlChurnRate: number;
  upliftRate: number;
  cumulativeUpliftGain: number;
}

export interface ModelEvaluation {
  prAuc: number;
  rocAuc: number;
  brierScore: number;
  baselineChurnRate: number;
  prCurve: CurvePoint[];
  rocCurve: CurvePoint[];
  calibrationCurve: CalibrationBin[];
  featureImportances: FeatureImportance[];
  twoModelQiniCoefficient: number;
  xLearnerQiniCoefficient: number;
  qiniCurve: { fraction: number; xLearner: number; twoModel: number; churnModel: number; random: number }[];
  twoModelDeciles: DecileLiftRow[];
  xLearnerDeciles: DecileLiftRow[];
}

export type CampaignStatus = 'Completed' | 'Running' | 'Draft';

export interface ABVariantMetrics {
  name: string;
  size: number;
  retainedCount: number;
  retentionRate: number;
  churnRate: number;
  totalSpendINR: number;
  grossRevenueINR: number;
  avgOfferCostINR: number;
}

export interface CampaignTimePoint {
  week: string;
  treatmentCumulativeINR: number;
  controlCumulativeINR: number;
  incrementalINR: number;
}

export interface ABCampaign {
  id: string;
  name: string;
  hypothesis: string;
  status: CampaignStatus;
  startDate: string;
  durationWeeks: number;
  strategyLabel: string;
  upliftModel: UpliftModelType;
  targetSegmentSummary: string;
  budgetAllocatedINR: number;
  treatmentSplitPercent: number;
  control: ABVariantMetrics;
  treatment: ABVariantMetrics;
  // Derived experiment stats
  absoluteLiftPp: number;
  relativeLiftPercent: number;
  incrementalRetainedCustomers: number;
  incrementalRevenueINR: number;
  netIncrementalProfitINR: number;
  campaignRoiPercent: number;
  zScore: number;
  pValue: number;
  confidenceIntervalPp: [number, number];
  isStatisticallySignificant: boolean;
  timeline: CampaignTimePoint[];
  offerMix: { offerName: string; recipients: number; spendINR: number; incrementalINR: number }[];
}

export type CustomerSortField =
  | 'churnProb'
  | 'xLearnerUplift'
  | 'tenureMonths'
  | 'monthlyChargesINR'
  | 'expectedLtvINR'
  | 'supportTickets6m';

export interface CustomerFilterState {
  search: string;
  contracts: ContractType[];
  segments: UpliftSegment[];
  tenureMin: number;
  tenureMax: number;
  riskMin: number; // 0..100
  riskMax: number; // 0..100
  internetService: InternetService | 'All';
  city: string; // 'All' or city name
  autoPayFilter: 'All' | 'AutoPay' | 'Manual';
  sortField: CustomerSortField;
  sortDir: 'asc' | 'desc';
}
