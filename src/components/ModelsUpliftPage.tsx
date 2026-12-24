import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import type { CustomerRecord, ModelEvaluation, UpliftModelType } from '../types/domain';
import { formatINR, formatINRCompact, formatPercent } from '../utils/currency';
import { computeConfusionMatrix, computeOptimalProfitThreshold } from '../utils/mlEngine';
import { MetricStat } from './MetricStat';

interface ModelsUpliftPageProps {
  customers: CustomerRecord[];
  evaluation: ModelEvaluation;
  upliftModel: UpliftModelType;
  onModelChange: (model: UpliftModelType) => void;
}

export const ModelsUpliftPage: React.FC<ModelsUpliftPageProps> = ({
  customers,
  evaluation,
  upliftModel,
  onModelChange,
}) => {
  const [threshold, setThreshold] = useState(0.5);
  const [curveMode, setCurveMode] = useState<'pr' | 'roc'>('pr');
  const [saveValueINR, setSaveValueINR] = useState(8500);
  const [interventionCostINR, setInterventionCostINR] = useState(600);

  const cm = useMemo(
    () => computeConfusionMatrix(customers, threshold),
    [customers, threshold],
  );

  const optimalThreshold = useMemo(
    () =>
      computeOptimalProfitThreshold(
        customers,
        Math.max(0, saveValueINR),
        Math.max(0, interventionCostINR),
      ),
    [customers, saveValueINR, interventionCostINR],
  );

  const currentNetProfitINR = useMemo(
    () =>
      Math.round(
        cm.tp * Math.max(0, saveValueINR) - (cm.tp + cm.fp) * Math.max(0, interventionCostINR),
      ),
    [cm.tp, cm.fp, saveValueINR, interventionCostINR],
  );

  const activeDeciles =
    upliftModel === 'x-learner' ? evaluation.xLearnerDeciles : evaluation.twoModelDeciles;

  const calibrationChartData = useMemo(
    () =>
      evaluation.calibrationCurve.map((b) => ({
        ...b,
        ideal: b.avgPredicted,
      })),
    [evaluation.calibrationCurve],
  );

  const decileComparisonRows = useMemo(
    () =>
      evaluation.xLearnerDeciles.map((xRow, idx) => {
        const tRow = evaluation.twoModelDeciles[idx];
        const diff = tRow ? Number((xRow.upliftRate - tRow.upliftRate).toFixed(1)) : xRow.upliftRate;
        return {
          label: xRow.label,
          count: xRow.count,
          xUplift: xRow.upliftRate,
          xCumGain: xRow.cumulativeUpliftGain,
          tUplift: tRow?.upliftRate ?? 0,
          tCumGain: tRow?.cumulativeUpliftGain ?? 0,
          diff,
        };
      }),
    [evaluation.xLearnerDeciles, evaluation.twoModelDeciles],
  );

  // Subsample 220 points deterministically for crisp scatter plot performance
  const scatterData = useMemo(() => {
    const step = Math.max(1, Math.floor(customers.length / 220));
    return customers
      .filter((_, idx) => idx % step === 0)
      .map((c) => ({
        id: c.id,
        name: c.name,
        churn: Number((c.churnProb * 100).toFixed(1)),
        uplift: Number(
          ((upliftModel === 'x-learner' ? c.xLearnerUplift : c.twoModelUplift) * 100).toFixed(1),
        ),
        segment: upliftModel === 'x-learner' ? c.segmentXLearner : c.segmentTwoModel,
      }));
  }, [customers, upliftModel]);

  const getSegmentColor = (segment: string) => {
    if (segment === 'Persuadable') return '#0F5C5C';
    if (segment === 'Lost Cause') return '#B45309';
    if (segment === 'Sleeping Dog') return '#B91C1C';
    return '#64748B';
  };

  return (
    <div className="space-y-6">
      {/* Header + Model Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Models & Uplift Evaluation
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Evaluate gradient-boosted churn prediction via PR-AUC and compare Two-Model vs X-Learner causal uplift.
          </p>
        </div>

        <div
          role="group"
          aria-label="Active uplift estimator"
          className="inline-flex items-center rounded-md bg-[#F1F3F6] p-1 self-start sm:self-auto"
        >
          <button
            type="button"
            onClick={() => onModelChange('x-learner')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              upliftModel === 'x-learner'
                ? 'bg-white text-[#0F172A] shadow-sm'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            X-Learner
          </button>
          <button
            type="button"
            onClick={() => onModelChange('two-model')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              upliftModel === 'two-model'
                ? 'bg-white text-[#0F172A] shadow-sm'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            Two-Model (T-Learner)
          </button>
        </div>
      </div>

      {/* Model Quality Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#E4E7EC] rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-[#E4E7EC]">
        <div className="p-5">
          <MetricStat
            label="Precision-Recall AUC"
            value={evaluation.prAuc.toFixed(3)}
            subtext={`Baseline churn ${formatPercent(evaluation.baselineChurnRate)}`}
            tone="positive"
          />
        </div>
        <div className="p-5">
          <MetricStat
            label="ROC-AUC Score"
            value={evaluation.rocAuc.toFixed(3)}
            subtext="Discrimination across all thresholds"
          />
        </div>
        <div className="p-5">
          <MetricStat
            label="Brier Calibration Score"
            value={evaluation.brierScore.toFixed(3)}
            subtext="Lower indicates better probability fit"
          />
        </div>
        <div className="p-5">
          <MetricStat
            label="Qini Coefficient"
            value={(upliftModel === 'x-learner'
              ? evaluation.xLearnerQiniCoefficient
              : evaluation.twoModelQiniCoefficient
            ).toFixed(3)}
            subtext={
              upliftModel === 'x-learner'
                ? `Two-Model: ${evaluation.twoModelQiniCoefficient.toFixed(3)}`
                : `X-Learner: ${evaluation.xLearnerQiniCoefficient.toFixed(3)}`
            }
            tone="positive"
          />
        </div>
      </section>

      {/* Row 1: PR-AUC Curve & Interactive Confusion Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-[#E4E7EC] rounded-lg p-5">
          <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F172A]">
                {curveMode === 'pr'
                  ? 'Precision-Recall Curve (Churn Classifier)'
                  : 'ROC Curve (Sensitivity vs False Positive Rate)'}
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                {curveMode === 'pr'
                  ? 'Preferred over ROC under imbalanced telecom churn rates'
                  : 'Overall ranking discrimination compared with random guessing diagonal'}
              </p>
            </div>
            <div
              role="group"
              aria-label="Classifier curve metric"
              className="inline-flex items-center rounded-md bg-[#F1F3F6] p-0.5 self-start sm:self-auto shrink-0"
            >
              <button
                type="button"
                onClick={() => setCurveMode('pr')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  curveMode === 'pr'
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                PR-AUC ({evaluation.prAuc.toFixed(3)})
              </button>
              <button
                type="button"
                onClick={() => setCurveMode('roc')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  curveMode === 'roc'
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                ROC-AUC ({evaluation.rocAuc.toFixed(3)})
              </button>
            </div>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={curveMode === 'pr' ? evaluation.prCurve : evaluation.rocCurve}
                margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" vertical={false} />
                <XAxis
                  type="number"
                  dataKey="x"
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  tickFormatter={(v) => `${v}%`}
                  label={{
                    value: curveMode === 'pr' ? 'Recall' : 'False Positive Rate',
                    position: 'insideBottom',
                    offset: -4,
                    fontSize: 11,
                    fill: '#64748B',
                  }}
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: '#E4E7EC' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                  width={38}
                />
                <Tooltip
                  formatter={(v, name) => [
                    `${Number(v).toFixed(1)}%`,
                    name === 'y'
                      ? curveMode === 'pr'
                        ? 'Precision'
                        : 'True Positive Rate'
                      : curveMode === 'pr'
                      ? 'Base Rate'
                      : 'Random',
                  ]}
                  labelFormatter={(l) =>
                    curveMode === 'pr' ? `Recall: ${l}%` : `FPR: ${l}%`
                  }
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E4E7EC',
                    borderRadius: '6px',
                    fontSize: '12px',
                    fontFamily: 'IBM Plex Mono',
                  }}
                />
                <Area type="monotone" dataKey="y" stroke="#0F5C5C" fill="#E6F2F2" strokeWidth={2} />
                <Line
                  type="monotone"
                  dataKey="baseline"
                  stroke="#94A3B8"
                  strokeDasharray="4 4"
                  dot={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Threshold-adjustable Confusion Matrix + Profit-Optimal Solver */}
        <section className="lg:col-span-5 bg-white border border-[#E4E7EC] rounded-lg p-5 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Decision Threshold & Profit Solver
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Slide the churn probability cutoff or solve for peak expected net profit in INR
            </p>

            <div className="mt-4">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="threshold-slider" className="font-medium text-[#0F172A]">
                  Classification threshold
                </label>
                <span className="font-mono font-semibold text-[#0F5C5C] tabular-nums">
                  {Math.round(threshold * 100)}%
                </span>
              </div>
              <input
                id="threshold-slider"
                type="range"
                min={0.1}
                max={0.9}
                step={0.05}
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div className="mt-3 rounded-md border border-[#E4E7EC] bg-[#F7F8FA] p-3 space-y-2.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="save-value-input" className="block text-[11px] text-[#475569] mb-1">
                    Retention Save Value (₹)
                  </label>
                  <input
                    id="save-value-input"
                    type="number"
                    min={0}
                    step={500}
                    value={saveValueINR}
                    onChange={(e) => setSaveValueINR(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded border border-[#E4E7EC] bg-white px-2 py-1 font-mono text-xs tabular-nums text-[#0F172A]"
                  />
                </div>
                <div>
                  <label htmlFor="intervention-cost-input" className="block text-[11px] text-[#475569] mb-1">
                    Intervention Cost (₹)
                  </label>
                  <input
                    id="intervention-cost-input"
                    type="number"
                    min={0}
                    step={100}
                    value={interventionCostINR}
                    onChange={(e) =>
                      setInterventionCostINR(Math.max(0, Number(e.target.value) || 0))
                    }
                    className="w-full rounded border border-[#E4E7EC] bg-white px-2 py-1 font-mono text-xs tabular-nums text-[#0F172A]"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="text-[#475569]">Optimal: </span>
                  <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                    {Math.round(optimalThreshold.threshold * 100)}%
                  </span>
                  <span className="text-[#64748B] ml-1.5 font-mono tabular-nums">
                    ({formatINRCompact(optimalThreshold.maxNetProfitINR, true)})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setThreshold(optimalThreshold.threshold)}
                  disabled={Math.abs(threshold - optimalThreshold.threshold) < 0.001}
                  className="rounded border border-[#0F5C5C] bg-white px-2.5 py-1 text-[11px] font-medium text-[#0F5C5C] hover:bg-[#E6F2F2] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                >
                  Apply optimal
                </button>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-px bg-[#E4E7EC] border border-[#E4E7EC] rounded-md overflow-hidden text-center">
              <div className="bg-[#E6F2F2] p-2.5">
                <p className="text-[11px] text-[#0F5C5C] font-medium">True Positive</p>
                <p className="mt-0.5 font-mono text-lg font-semibold text-[#0F172A] tabular-nums">{cm.tp}</p>
              </div>
              <div className="bg-white p-2.5">
                <p className="text-[11px] text-[#64748B] font-medium">False Positive</p>
                <p className="mt-0.5 font-mono text-lg font-semibold text-[#0F172A] tabular-nums">{cm.fp}</p>
              </div>
              <div className="bg-white p-2.5">
                <p className="text-[11px] text-[#B45309] font-medium">False Negative</p>
                <p className="mt-0.5 font-mono text-lg font-semibold text-[#0F172A] tabular-nums">{cm.fn}</p>
              </div>
              <div className="bg-[#F7F8FA] p-2.5">
                <p className="text-[11px] text-[#64748B] font-medium">True Negative</p>
                <p className="mt-0.5 font-mono text-lg font-semibold text-[#0F172A] tabular-nums">{cm.tn}</p>
              </div>
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-[#E4E7EC] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#64748B]">Net Profit at {Math.round(threshold * 100)}% cutoff</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  currentNetProfitINR >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                }`}
              >
                {formatINR(currentNetProfitINR, true)}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2 text-center text-xs">
              <div>
                <p className="text-[#64748B]">Precision</p>
                <p className="font-mono font-semibold text-[#0F172A] tabular-nums">{formatPercent(cm.precision)}</p>
              </div>
              <div>
                <p className="text-[#64748B]">Recall</p>
                <p className="font-mono font-semibold text-[#0F172A] tabular-nums">{formatPercent(cm.recall)}</p>
              </div>
              <div>
                <p className="text-[#64748B]">F1</p>
                <p className="font-mono font-semibold text-[#0F172A] tabular-nums">{cm.f1.toFixed(3)}</p>
              </div>
              <div>
                <p className="text-[#64748B]">Accuracy</p>
                <p className="font-mono font-semibold text-[#0F172A] tabular-nums">{formatPercent(cm.accuracy)}</p>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Row 2: Uplift Decile Lift Chart + Churn vs Uplift Scatter */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 bg-white border border-[#E4E7EC] rounded-lg p-5">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Observed Uplift by Decile ({upliftModel === 'x-learner' ? 'X-Learner' : 'Two-Model'})
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Control churn minus treated churn across ranked deciles (D1 = highest predicted uplift)
            </p>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={activeDeciles} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: '#E4E7EC' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                  width={38}
                />
                <ReferenceLine y={0} stroke="#64748B" />
                <Tooltip
                  formatter={(v) => [`${Number(v) >= 0 ? '+' : ''}${Number(v).toFixed(1)} pp`, 'Observed Uplift']}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E4E7EC',
                    borderRadius: '6px',
                    fontSize: '12px',
                    fontFamily: 'IBM Plex Mono',
                  }}
                />
                <Bar dataKey="upliftRate" radius={[3, 3, 0, 0]}>
                  {activeDeciles.map((d) => (
                    <Cell
                      key={d.label}
                      fill={d.upliftRate >= 0 ? '#0F5C5C' : '#B91C1C'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-6 bg-white border border-[#E4E7EC] rounded-lg p-5">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Persuasion Matrix (Churn Risk vs Uplift)
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Sample of {scatterData.length} accounts separating Persuadables from Sure Things and Sleeping Dogs
            </p>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" />
                <XAxis
                  type="number"
                  dataKey="churn"
                  name="Churn Risk"
                  unit="%"
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: '#E4E7EC' }}
                  tickLine={false}
                />
                <YAxis
                  type="number"
                  dataKey="uplift"
                  name="Uplift"
                  tickFormatter={(v) => `${v}pp`}
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                />
                <ZAxis range={[28, 28]} />
                <ReferenceLine y={7.5} stroke="#0F5C5C" strokeDasharray="3 3" />
                <ReferenceLine y={-2.5} stroke="#B91C1C" strokeDasharray="3 3" />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const d = payload[0].payload as (typeof scatterData)[number];
                    return (
                      <div className="rounded-md border border-[#E4E7EC] bg-white px-3 py-2 text-xs shadow-sm">
                        <p className="font-semibold text-[#0F172A]">{d.name} ({d.id})</p>
                        <p className="font-mono text-[#475569] mt-0.5">
                          Risk {d.churn}% · Uplift {d.uplift >= 0 ? '+' : ''}{d.uplift} pp
                        </p>
                        <p className="font-medium text-[#0F5C5C] mt-0.5">{d.segment}</p>
                      </div>
                    );
                  }}
                />
                <Scatter data={scatterData}>
                  {scatterData.map((pt) => (
                    <Cell key={pt.id} fill={getSegmentColor(pt.segment)} fillOpacity={0.78} />
                  ))}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#475569]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#0F5C5C] inline-block" /> Persuadable
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#64748B] inline-block" /> Sure Thing
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#B45309] inline-block" /> Lost Cause
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#B91C1C] inline-block" /> Sleeping Dog
            </span>
          </div>
        </section>
      </div>

      {/* Feature Importance + Qini Curve */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 bg-white border border-[#E4E7EC] rounded-lg p-5">
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            Top Churn Model Features
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5 mb-4">
            Relative gain contribution in gradient-boosted trees
          </p>
          <div className="space-y-3">
            {evaluation.featureImportances.map((feat) => (
              <div key={feat.feature} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#0F172A] font-medium truncate pr-2">{feat.feature}</span>
                  <span className="font-mono tabular-nums text-[#475569] shrink-0">
                    {feat.importance.toFixed(1)}%
                  </span>
                </div>
                <div className="h-2 w-full rounded bg-[#F1F3F6] overflow-hidden">
                  <div
                    className={`h-full rounded ${
                      feat.direction === 'Increases Risk' ? 'bg-[#B45309]' : 'bg-[#0F5C5C]'
                    }`}
                    style={{ width: `${(feat.importance / 30) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-7 bg-white border border-[#E4E7EC] rounded-lg p-5">
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            Qini Curve Estimator Comparison
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5 mb-4">
            X-Learner variance reduction outperforms Two-Model and standard churn sorting
          </p>
          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={evaluation.qiniCurve} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" vertical={false} />
                <XAxis
                  dataKey="fraction"
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: '#E4E7EC' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                  width={36}
                />
                <Tooltip
                  formatter={(v, name) => [
                    `${Number(v).toFixed(1)}`,
                    name === 'xLearner'
                      ? 'X-Learner'
                      : name === 'twoModel'
                      ? 'Two-Model'
                      : name === 'churnModel'
                      ? 'Churn Score'
                      : 'Random',
                  ]}
                  labelFormatter={(l) => `Top ${l}% targeted`}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E4E7EC',
                    borderRadius: '6px',
                    fontSize: '12px',
                    fontFamily: 'IBM Plex Mono',
                  }}
                />
                <Line type="monotone" dataKey="xLearner" stroke="#0F5C5C" strokeWidth={2.2} dot={false} />
                <Line type="monotone" dataKey="twoModel" stroke="#2563EB" strokeWidth={1.7} dot={false} />
                <Line type="monotone" dataKey="churnModel" stroke="#B45309" strokeWidth={1.5} strokeDasharray="4 4" dot={false} />
                <Line type="monotone" dataKey="random" stroke="#94A3B8" strokeDasharray="2 3" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#475569]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-[#0F5C5C] inline-block" /> X-Learner
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-[#2563EB] inline-block" /> Two-Model
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-[#B45309] inline-block" /> Churn Score
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-[#94A3B8] inline-block" /> Random
            </span>
          </div>
        </section>
      </div>

      {/* Row 4: Probability Calibration Curve + Uplift Decile Lift Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 bg-white border border-[#E4E7EC] rounded-lg p-5">
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            Probability Calibration Curve
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5 mb-4">
            Mean predicted churn risk vs observed churn rate across 8 quantile bins (Brier {evaluation.brierScore.toFixed(3)})
          </p>
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={calibrationChartData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" vertical={false} />
                <XAxis
                  type="number"
                  dataKey="avgPredicted"
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  tickFormatter={(v) => `${v}%`}
                  label={{ value: 'Predicted Churn', position: 'insideBottom', offset: -4, fontSize: 11, fill: '#64748B' }}
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: '#E4E7EC' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                  width={38}
                />
                <Tooltip
                  formatter={(v, name) => [
                    `${Number(v).toFixed(1)}%`,
                    name === 'actualChurn' ? 'Observed Churn' : 'Perfect Calibration',
                  ]}
                  labelFormatter={(l) => `Predicted: ${l}%`}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E4E7EC',
                    borderRadius: '6px',
                    fontSize: '12px',
                    fontFamily: 'IBM Plex Mono',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="ideal"
                  stroke="#94A3B8"
                  strokeDasharray="4 4"
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="actualChurn"
                  stroke="#0F5C5C"
                  strokeWidth={2.2}
                  dot={{ r: 3.5, fill: '#0F5C5C' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#475569]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-[#0F5C5C] inline-block" /> Observed Churn Rate
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-[#94A3B8] inline-block" /> Ideal Calibration
            </span>
          </div>
        </section>

        <section className="lg:col-span-7 bg-white border border-[#E4E7EC] rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E4E7EC]">
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Uplift Decile Lift Table (X-Learner vs Two-Model)
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Side-by-side retention uplift (pp) and cumulative subscriber gain from D1 (highest) to D10
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#E4E7EC] bg-[#F7F8FA] text-left font-medium text-[#64748B]">
                  <th className="py-2.5 px-4">Decile</th>
                  <th className="py-2.5 px-2.5 text-right">n</th>
                  <th className="py-2.5 px-2.5 text-right">X-Learner Lift</th>
                  <th className="py-2.5 px-2.5 text-right">X Cum. Gain</th>
                  <th className="py-2.5 px-2.5 text-right">Two-Model Lift</th>
                  <th className="py-2.5 px-2.5 text-right">T Cum. Gain</th>
                  <th className="py-2.5 px-4 text-right">Delta (X−T)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC] font-mono tabular-nums">
                {decileComparisonRows.map((row) => (
                  <tr key={row.label} className="hover:bg-[#F7F8FA]">
                    <td className="py-2 px-4 font-semibold text-[#0F172A]">{row.label}</td>
                    <td className="py-2 px-2.5 text-right text-[#64748B]">{row.count}</td>
                    <td
                      className={`py-2 px-2.5 text-right font-medium ${
                        row.xUplift >= 0 ? 'text-[#0F5C5C]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {row.xUplift >= 0 ? '+' : ''}
                      {row.xUplift.toFixed(1)} pp
                    </td>
                    <td className="py-2 px-2.5 text-right text-[#0F172A]">
                      {row.xCumGain >= 0 ? '+' : ''}
                      {row.xCumGain.toFixed(1)}
                    </td>
                    <td
                      className={`py-2 px-2.5 text-right ${
                        row.tUplift >= 0 ? 'text-[#2563EB]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {row.tUplift >= 0 ? '+' : ''}
                      {row.tUplift.toFixed(1)} pp
                    </td>
                    <td className="py-2 px-2.5 text-right text-[#475569]">
                      {row.tCumGain >= 0 ? '+' : ''}
                      {row.tCumGain.toFixed(1)}
                    </td>
                    <td
                      className={`py-2 px-4 text-right font-medium ${
                        row.diff > 0
                          ? 'text-[#15803D]'
                          : row.diff < 0
                          ? 'text-[#B45309]'
                          : 'text-[#64748B]'
                      }`}
                    >
                      {row.diff > 0 ? '+' : ''}
                      {row.diff.toFixed(1)} pp
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
