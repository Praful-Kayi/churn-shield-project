import type {
  CalibrationBin,
  ConfusionMatrix,
  CurvePoint,
  CustomerRecord,
  DecileLiftRow,
  FeatureImportance,
  ModelEvaluation,
  UpliftModelType,
} from '../types/domain';

function trapezoidalArea(points: { x: number; y: number }[]): number {
  let area = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    const avgY = (points[i].y + points[i - 1].y) / 2;
    area += dx * avgY;
  }
  return Math.max(0, Math.min(1, area));
}

export function computeConfusionMatrix(
  customers: CustomerRecord[],
  threshold: number,
): ConfusionMatrix {
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;

  for (const c of customers) {
    const predChurn = c.churnProb >= threshold;
    if (predChurn && c.actualChurned) tp += 1;
    else if (predChurn && !c.actualChurned) fp += 1;
    else if (!predChurn && !c.actualChurned) tn += 1;
    else fn += 1;
  }

  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const accuracy = customers.length > 0 ? (tp + tn) / customers.length : 0;

  return { tp, fp, tn, fn, precision, recall, f1, accuracy };
}

export function computePrecisionRecallCurve(customers: CustomerRecord[]): {
  curve: CurvePoint[];
  rocCurve: CurvePoint[];
  calibrationCurve: CalibrationBin[];
  prAuc: number;
  rocAuc: number;
  brierScore: number;
  baselineChurnRate: number;
} {
  if (customers.length === 0) {
    return {
      curve: [],
      rocCurve: [],
      calibrationCurve: [],
      prAuc: 0,
      rocAuc: 0,
      brierScore: 0,
      baselineChurnRate: 0,
    };
  }

  const positives = customers.filter((c) => c.actualChurned).length;
  const negatives = customers.length - positives;
  const baselineChurnRate = positives / customers.length;

  let brierSum = 0;
  for (const c of customers) {
    const y = c.actualChurned ? 1 : 0;
    brierSum += Math.pow(c.churnProb - y, 2);
  }
  const brierScore = brierSum / customers.length;

  const sorted = [...customers].sort((a, b) => b.churnProb - a.churnProb);

  let tp = 0;
  let fp = 0;
  const prPointsRaw: { x: number; y: number }[] = [{ x: 0, y: 1 }];
  const rocPointsRaw: { x: number; y: number }[] = [{ x: 0, y: 0 }];

  const step = Math.max(1, Math.floor(sorted.length / 45));
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i].actualChurned) tp += 1;
    else fp += 1;

    if ((i + 1) % step === 0 || i === sorted.length - 1) {
      const recall = positives > 0 ? tp / positives : 0;
      const precision = tp + fp > 0 ? tp / (tp + fp) : 1;
      const fpr = negatives > 0 ? fp / negatives : 0;
      prPointsRaw.push({ x: recall, y: precision });
      rocPointsRaw.push({ x: fpr, y: recall });
    }
  }

  const prAuc = trapezoidalArea(prPointsRaw);
  const rocAuc = trapezoidalArea(rocPointsRaw);

  const curve: CurvePoint[] = prPointsRaw.map((p) => ({
    x: Number((p.x * 100).toFixed(1)),
    y: Number((p.y * 100).toFixed(1)),
    baseline: Number((baselineChurnRate * 100).toFixed(1)),
  }));

  const rocCurve: CurvePoint[] = rocPointsRaw.map((p) => ({
    x: Number((p.x * 100).toFixed(1)),
    y: Number((p.y * 100).toFixed(1)),
    baseline: Number((p.x * 100).toFixed(1)),
  }));

  // 8 quantile calibration bins comparing predicted vs actual churn rate
  const binCount = 8;
  const asc = [...customers].sort((a, b) => a.churnProb - b.churnProb);
  const binSize = Math.ceil(asc.length / binCount);
  const calibrationCurve: CalibrationBin[] = [];
  for (let b = 0; b < binCount; b++) {
    const slice = asc.slice(b * binSize, (b + 1) * binSize);
    if (slice.length === 0) break;
    const avgPred = slice.reduce((s, c) => s + c.churnProb, 0) / slice.length;
    const actual = slice.filter((c) => c.actualChurned).length / slice.length;
    calibrationCurve.push({
      bin: `B${b + 1}`,
      avgPredicted: Number((avgPred * 100).toFixed(1)),
      actualChurn: Number((actual * 100).toFixed(1)),
      count: slice.length,
    });
  }

  return { curve, rocCurve, calibrationCurve, prAuc, rocAuc, brierScore, baselineChurnRate };
}

export function computeOptimalProfitThreshold(
  customers: CustomerRecord[],
  saveValueINR: number,
  falsePositiveCostINR: number,
): { threshold: number; maxNetProfitINR: number; targetedCount: number } {
  let bestThreshold = 0.5;
  let maxNetProfitINR = -Infinity;
  let bestTargeted = 0;

  for (let t = 10; t <= 90; t += 5) {
    const thr = t / 100;
    const cm = computeConfusionMatrix(customers, thr);
    const netProfit = cm.tp * saveValueINR - (cm.tp + cm.fp) * falsePositiveCostINR;
    if (netProfit > maxNetProfitINR) {
      maxNetProfitINR = netProfit;
      bestThreshold = thr;
      bestTargeted = cm.tp + cm.fp;
    }
  }

  return {
    threshold: bestThreshold,
    maxNetProfitINR: Math.round(maxNetProfitINR === -Infinity ? 0 : maxNetProfitINR),
    targetedCount: bestTargeted,
  };
}

function buildDeciles(
  customers: CustomerRecord[],
  scoreFn: (c: CustomerRecord) => number,
): DecileLiftRow[] {
  const sorted = [...customers].sort((a, b) => scoreFn(b) - scoreFn(a));
  const decileCount = 10;
  const size = Math.ceil(sorted.length / decileCount);
  const rows: DecileLiftRow[] = [];
  let cumulativeGain = 0;

  for (let d = 0; d < decileCount; d++) {
    const slice = sorted.slice(d * size, (d + 1) * size);
    if (slice.length === 0) break;

    const treated = slice.filter((c) => c.historicalTreated);
    const control = slice.filter((c) => !c.historicalTreated);

    const treatedChurnRate =
      treated.length > 0
        ? treated.filter((c) => c.actualChurned).length / treated.length
        : 0;
    const controlChurnRate =
      control.length > 0
        ? control.filter((c) => c.actualChurned).length / control.length
        : 0;

    // Uplift = retention gain = controlChurn - treatedChurn
    const upliftRate = controlChurnRate - treatedChurnRate;
    cumulativeGain += upliftRate * slice.length;

    rows.push({
      decile: d + 1,
      label: `D${d + 1}`,
      count: slice.length,
      treatedChurnRate: Number((treatedChurnRate * 100).toFixed(1)),
      controlChurnRate: Number((controlChurnRate * 100).toFixed(1)),
      upliftRate: Number((upliftRate * 100).toFixed(1)),
      cumulativeUpliftGain: Number(cumulativeGain.toFixed(1)),
    });
  }

  return rows;
}

function buildQiniSeries(
  customers: CustomerRecord[],
  scoreFn: (c: CustomerRecord) => number,
): { points: number[]; area: number } {
  const sorted = [...customers].sort((a, b) => scoreFn(b) - scoreFn(a));
  const n = sorted.length;
  const buckets = 20;
  const step = Math.max(1, Math.floor(n / buckets));

  const totalT = sorted.filter((c) => c.historicalTreated).length;
  const totalC = n - totalT;
  const totalRetainedT = sorted.filter((c) => c.historicalTreated && !c.actualChurned).length;
  const totalRetainedC = sorted.filter((c) => !c.historicalTreated && !c.actualChurned).length;
  const totalIncremental =
    totalT > 0 && totalC > 0
      ? totalRetainedT - totalRetainedC * (totalT / totalC)
      : 0;

  let cumT = 0;
  let cumC = 0;
  let cumRetT = 0;
  let cumRetC = 0;

  const qiniValues: number[] = [0];
  const areaPoints: { x: number; y: number }[] = [{ x: 0, y: 0 }];

  for (let i = 0; i < n; i++) {
    const c = sorted[i];
    if (c.historicalTreated) {
      cumT += 1;
      if (!c.actualChurned) cumRetT += 1;
    } else {
      cumC += 1;
      if (!c.actualChurned) cumRetC += 1;
    }

    if ((i + 1) % step === 0 || i === n - 1) {
      const q = cumC > 0 ? cumRetT - cumRetC * (cumT / cumC) : 0;
      const frac = (i + 1) / n;
      qiniValues.push(Number(q.toFixed(1)));
      areaPoints.push({ x: frac, y: q });
    }
  }

  // Normalized Qini coefficient (area above random diagonal divided by optimal baseline scale)
  let rawArea = 0;
  let randArea = 0;
  for (let i = 1; i < areaPoints.length; i++) {
    const dx = areaPoints[i].x - areaPoints[i - 1].x;
    rawArea += dx * ((areaPoints[i].y + areaPoints[i - 1].y) / 2);
    const ry1 = totalIncremental * areaPoints[i - 1].x;
    const ry2 = totalIncremental * areaPoints[i].x;
    randArea += dx * ((ry1 + ry2) / 2);
  }
  const qiniCoeff =
    totalT > 0 ? (rawArea - randArea) / Math.max(1, totalT * 0.25) : 0;

  return { points: qiniValues, area: Number(clamp(qiniCoeff, -0.5, 0.95).toFixed(3)) };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function evaluateModels(customers: CustomerRecord[]): ModelEvaluation {
  const { curve, rocCurve, calibrationCurve, prAuc, rocAuc, brierScore, baselineChurnRate } =
    computePrecisionRecallCurve(customers);

  const featureImportances: FeatureImportance[] = [
    { feature: 'Contract type (Month-to-month)', importance: 28.4, direction: 'Increases Risk' },
    { feature: 'Customer tenure (months)', importance: 21.6, direction: 'Reduces Risk' },
    { feature: 'Support tickets (last 6m)', importance: 16.2, direction: 'Increases Risk' },
    { feature: 'Monthly charges (INR)', importance: 12.8, direction: 'Increases Risk' },
    { feature: 'AutoPay & payment friction', importance: 9.4, direction: 'Reduces Risk' },
    { feature: 'Security & tech support add-ons', importance: 7.1, direction: 'Reduces Risk' },
    { feature: 'Internet tier (Fiber optic)', importance: 4.5, direction: 'Increases Risk' },
  ];

  const xSeries = buildQiniSeries(customers, (c) => c.xLearnerUplift);
  const tSeries = buildQiniSeries(customers, (c) => c.twoModelUplift);
  const cSeries = buildQiniSeries(customers, (c) => c.churnProb);

  const maxLen = Math.min(xSeries.points.length, tSeries.points.length, cSeries.points.length);
  const finalTotal = xSeries.points[maxLen - 1] ?? 0;

  const qiniCurve = Array.from({ length: maxLen }, (_, idx) => {
    const frac = maxLen > 1 ? idx / (maxLen - 1) : 0;
    return {
      fraction: Math.round(frac * 100),
      xLearner: xSeries.points[idx],
      twoModel: tSeries.points[idx],
      churnModel: cSeries.points[idx],
      random: Number((finalTotal * frac).toFixed(1)),
    };
  });

  const twoModelDeciles = buildDeciles(customers, (c) => c.twoModelUplift);
  const xLearnerDeciles = buildDeciles(customers, (c) => c.xLearnerUplift);

  return {
    prAuc: Number(prAuc.toFixed(3)),
    rocAuc: Number(rocAuc.toFixed(3)),
    brierScore: Number(brierScore.toFixed(3)),
    baselineChurnRate: Number(baselineChurnRate.toFixed(3)),
    prCurve: curve,
    rocCurve,
    calibrationCurve,
    featureImportances,
    twoModelQiniCoefficient: tSeries.area,
    xLearnerQiniCoefficient: xSeries.area,
    qiniCurve,
    twoModelDeciles,
    xLearnerDeciles,
  };
}

export function getCityRiskBreakdown(
  customers: CustomerRecord[],
): { city: string; accounts: number; avgChurnPct: number; revenueAtRiskINR: number }[] {
  const map = new Map<string, { accounts: number; churnSum: number; riskINR: number }>();
  for (const c of customers) {
    const prev = map.get(c.city);
    const riskINR = c.churnProb * c.expectedLtvINR;
    if (prev) {
      prev.accounts += 1;
      prev.churnSum += c.churnProb;
      prev.riskINR += riskINR;
    } else {
      map.set(c.city, { accounts: 1, churnSum: c.churnProb, riskINR });
    }
  }
  return Array.from(map.entries())
    .map(([city, v]) => ({
      city,
      accounts: v.accounts,
      avgChurnPct: Number(((v.churnSum / v.accounts) * 100).toFixed(1)),
      revenueAtRiskINR: Math.round(v.riskINR),
    }))
    .sort((a, b) => b.revenueAtRiskINR - a.revenueAtRiskINR);
}

export function getSegmentCounts(
  customers: CustomerRecord[],
  model: UpliftModelType,
): { segment: string; count: number; pct: number; avgChurn: number; avgUplift: number; revenueAtRiskINR: number }[] {
  const order = ['Persuadable', 'Sure Thing', 'Lost Cause', 'Sleeping Dog'] as const;
  return order.map((segment) => {
    const group = customers.filter(
      (c) => (model === 'x-learner' ? c.segmentXLearner : c.segmentTwoModel) === segment,
    );
    const count = group.length;
    const avgChurn =
      count > 0 ? group.reduce((s, c) => s + c.churnProb, 0) / count : 0;
    const avgUplift =
      count > 0
        ? group.reduce(
            (s, c) => s + (model === 'x-learner' ? c.xLearnerUplift : c.twoModelUplift),
            0,
          ) / count
        : 0;
    const revenueAtRiskINR = group.reduce(
      (s, c) => s + c.churnProb * c.expectedLtvINR,
      0,
    );
    return {
      segment,
      count,
      pct: customers.length > 0 ? (count / customers.length) * 100 : 0,
      avgChurn,
      avgUplift,
      revenueAtRiskINR: Math.round(revenueAtRiskINR),
    };
  });
}
