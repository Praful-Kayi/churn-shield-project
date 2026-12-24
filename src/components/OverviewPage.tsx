import React from 'react';
import { ArrowRight } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  ABCampaign,
  CustomerRecord,
  ModelEvaluation,
  NavPage,
  OptimizationSummary,
  UpliftModelType,
} from '../types/domain';
import { formatINR, formatINRCompact, formatPercent } from '../utils/currency';
import { getCityRiskBreakdown, getSegmentCounts } from '../utils/mlEngine';
import { InlineBudgetEditor } from './InlineBudgetEditor';
import { MetricStat } from './MetricStat';

interface OverviewPageProps {
  customers: CustomerRecord[];
  evaluation: ModelEvaluation;
  optimization: OptimizationSummary;
  campaigns: ABCampaign[];
  upliftModel: UpliftModelType;
  totalBudgetINR: number;
  onQuickBudgetChange: (budgetINR: number) => void;
  onNavigate: (page: NavPage) => void;
}

const SEGMENT_DESCRIPTIONS: Record<string, { action: string; color: string }> = {
  Persuadable: { action: 'Target with incentive', color: '#0F5C5C' },
  'Sure Thing': { action: 'Hold discount (stays anyway)', color: '#64748B' },
  'Lost Cause': { action: 'Suppress costly offers', color: '#B45309' },
  'Sleeping Dog': { action: 'Do not disturb', color: '#B91C1C' },
};

export const OverviewPage: React.FC<OverviewPageProps> = ({
  customers,
  evaluation,
  optimization,
  campaigns,
  upliftModel,
  totalBudgetINR,
  onQuickBudgetChange,
  onNavigate,
}) => {
  const segments = getSegmentCounts(customers, upliftModel);
  const cityRisk = getCityRiskBreakdown(customers).slice(0, 7);
  const totalRevenueAtRiskINR = Math.round(
    customers.reduce((sum, c) => sum + c.churnProb * c.expectedLtvINR, 0),
  );
  const avgMonthlyBillINR = Math.round(
    customers.reduce((sum, c) => sum + c.monthlyChargesINR, 0) / Math.max(1, customers.length),
  );
  const highRiskCount = customers.filter((c) => c.churnProb >= 0.6).length;
  const latestCampaign = campaigns[0];

  return (
    <div className="space-y-6">
      {/* Page intro */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Retention Decisioning Overview
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            IBM Telco-structured subscriber panel ({customers.length.toLocaleString('en-IN')} accounts · avg bill {formatINR(avgMonthlyBillINR)}/mo · all financials in INR)
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('optimizer')}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0F5C5C] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0B4747] whitespace-nowrap"
          >
            <span>Open Offer Optimizer</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Primary KPI strip: single hairline surface with clean vertical dividers */}
      <section
        aria-label="Key retention metrics"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-[#E4E7EC] rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-[#E4E7EC]"
      >
        <div className="p-5">
          <MetricStat
            label="12-Month Revenue at Risk"
            value={formatINRCompact(totalRevenueAtRiskINR)}
            subtext={`${highRiskCount} subscribers above 60% churn risk`}
            tone="warning"
          />
        </div>
        <div className="p-5">
          <MetricStat
            label="Expected Saved Revenue"
            value={formatINRCompact(optimization.expectedIncrementalRevenueINR)}
            subtext={`${optimization.expectedRetainedCustomers.toFixed(1)} incremental subscribers retained`}
            tone="positive"
          />
        </div>
        <div className="p-5">
          <MetricStat
            label="Portfolio Net ROI"
            value={`${optimization.portfolioRoiPercent >= 0 ? '+' : ''}${optimization.portfolioRoiPercent.toFixed(1)}%`}
            subtext={`${formatINRCompact(optimization.budgetUsedINR)} of ${formatINRCompact(optimization.totalBudgetINR)} budget used`}
            tone={optimization.portfolioRoiPercent >= 0 ? 'positive' : 'danger'}
          />
        </div>
        <div className="p-5">
          <MetricStat
            label="Wasted Spend Prevented"
            value={formatINRCompact(optimization.wastedSpendPreventedINR)}
            subtext={`Avoids subsidies to non-persuadables`}
          />
        </div>
      </section>

      {/* Live Budget Sensitivity Bar */}
      <section
        aria-label="Quick campaign budget sensitivity"
        className="bg-white border border-[#E4E7EC] rounded-lg px-5 py-3.5 flex flex-col md:flex-row md:items-center gap-4"
      >
        <div className="md:w-72 shrink-0">
          <div className="flex items-center justify-between gap-2 text-xs">
            <label htmlFor="overview-budget-slider" className="font-semibold text-[#0F172A] whitespace-nowrap">
              Live Budget Sensitivity
            </label>
            <InlineBudgetEditor
              id="overview-budget-editor"
              value={totalBudgetINR}
              onChange={onQuickBudgetChange}
              ariaLabel="Edit campaign budget from overview"
              accent
            />
          </div>
          <p className="text-[11px] text-[#64748B] mt-0.5">
            Drag slider or click amount to type exact INR (e.g. 4L)
          </p>
        </div>

        <input
          id="overview-budget-slider"
          type="range"
          min={50000}
          max={800000}
          step={10000}
          value={Math.min(800000, Math.max(50000, totalBudgetINR))}
          onChange={(e) => onQuickBudgetChange(Number(e.target.value))}
          className="flex-1"
        />

        <div className="flex items-center gap-5 shrink-0 text-xs">
          <div>
            <span className="text-[#64748B] block">Targeted</span>
            <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
              {optimization.customersTargeted} accounts
            </span>
          </div>
          <div>
            <span className="text-[#64748B] block">Net Value</span>
            <span className="font-mono font-semibold text-[#15803D] tabular-nums">
              {formatINRCompact(optimization.netIncrementalValueINR, true)}
            </span>
          </div>
          <div>
            <span className="text-[#64748B] block">Channels</span>
            <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
              {optimization.channelBreakdown.length} active
            </span>
          </div>
        </div>
      </section>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Qini / Uplift Curve */}
        <section className="lg:col-span-7 bg-white border border-[#E4E7EC] rounded-lg p-5">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-[#0F172A]">
                Cumulative Uplift (Qini) Curve
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Incremental subscribers retained across top-ranked deciles
              </p>
            </div>
            <span className="font-mono text-xs font-medium text-[#0F5C5C] tabular-nums whitespace-nowrap shrink-0">
              Qini: {evaluation.xLearnerQiniCoefficient.toFixed(3)}
            </span>
          </div>

          <div className="h-[268px] w-full">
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
                  formatter={(value, name) => [
                    `${Number(value).toFixed(1)} saved`,
                    name === 'xLearner'
                      ? 'X-Learner'
                      : name === 'twoModel'
                      ? 'Two-Model'
                      : name === 'churnModel'
                      ? 'Standard Churn'
                      : 'Random Baseline',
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
                <Line type="monotone" dataKey="random" stroke="#94A3B8" strokeWidth={1.2} strokeDasharray="2 3" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[#475569]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-[#0F5C5C] inline-block" /> X-Learner Uplift
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-[#2563EB] inline-block" /> Two-Model Uplift
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-[#B45309] inline-block border-t border-dashed" /> Standard Churn Score
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-[#94A3B8] inline-block" /> Random
            </span>
          </div>
        </section>

        {/* Precision-Recall Curve Preview */}
        <section className="lg:col-span-5 bg-white border border-[#E4E7EC] rounded-lg p-5 flex flex-col">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-[#0F172A]">
                Churn Precision-Recall Curve
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Gradient-boosted classifier · base churn {formatPercent(evaluation.baselineChurnRate)}
              </p>
            </div>
            <span className="font-mono text-xs font-medium text-[#0F172A] tabular-nums whitespace-nowrap shrink-0">
              PR-AUC: {evaluation.prAuc.toFixed(3)}
            </span>
          </div>

          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={evaluation.prCurve} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" vertical={false} />
                <XAxis
                  type="number"
                  dataKey="x"
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  tickFormatter={(v) => `${v}%`}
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
                  formatter={(val, name) => [`${Number(val).toFixed(1)}%`, name === 'y' ? 'Precision' : 'Baseline']}
                  labelFormatter={(l) => `Recall: ${l}%`}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E4E7EC',
                    borderRadius: '6px',
                    fontSize: '12px',
                    fontFamily: 'IBM Plex Mono',
                  }}
                />
                <Area type="monotone" dataKey="y" stroke="#0F5C5C" fill="#E6F2F2" strokeWidth={2} />
                <Line type="monotone" dataKey="baseline" stroke="#94A3B8" strokeDasharray="4 4" dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-auto pt-4 border-t border-[#E4E7EC] flex items-center justify-between text-xs">
            <span className="text-[#64748B]">
              ROC-AUC <span className="font-mono text-[#0F172A] tabular-nums">{evaluation.rocAuc.toFixed(3)}</span> · Brier <span className="font-mono text-[#0F172A] tabular-nums">{evaluation.brierScore.toFixed(3)}</span>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('models')}
              className="font-medium text-[#0F5C5C] hover:underline whitespace-nowrap"
            >
              Inspect model
            </button>
          </div>
        </section>
      </div>

      {/* Bottom Row: Uplift Segments Table + Latest A/B Campaign Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-[#E4E7EC] rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#E4E7EC]">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F172A]">
                Uplift Quadrant Breakdown
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Active estimator: {upliftModel === 'x-learner' ? 'X-Learner' : 'Two-Model (T-Learner)'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('customers')}
              className="text-xs font-medium text-[#0F5C5C] hover:underline whitespace-nowrap"
            >
              Slice customer panel
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E4E7EC] bg-[#F7F8FA] text-left text-xs font-medium text-[#64748B]">
                  <th className="py-2.5 px-5">Segment</th>
                  <th className="py-2.5 px-3 text-right">Accounts</th>
                  <th className="py-2.5 px-3 text-right">Avg Risk</th>
                  <th className="py-2.5 px-3 text-right">Avg Uplift</th>
                  <th className="py-2.5 px-5 text-right">Revenue at Risk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {segments.map((row) => {
                  const meta = SEGMENT_DESCRIPTIONS[row.segment];
                  return (
                    <tr key={row.segment} className="hover:bg-[#F7F8FA] transition-colors">
                      <td className="py-3 px-5">
                        <div className="font-medium text-[#0F172A]">{row.segment}</div>
                        <div className="text-xs text-[#64748B]">{meta.action}</div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0F172A]">
                        {row.count}
                        <span className="ml-1 text-xs text-[#64748B]">({row.pct.toFixed(0)}%)</span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#475569]">
                        {formatPercent(row.avgChurn)}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono tabular-nums font-medium ${
                          row.avgUplift > 0.04
                            ? 'text-[#15803D]'
                            : row.avgUplift < 0
                            ? 'text-[#B91C1C]'
                            : 'text-[#475569]'
                        }`}
                      >
                        {row.avgUplift >= 0 ? '+' : ''}
                        {(row.avgUplift * 100).toFixed(1)} pp
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums text-[#0F172A]">
                        {formatINRCompact(row.revenueAtRiskINR)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Latest A/B Campaign Snapshot */}
        {latestCampaign && (
          <section className="lg:col-span-5 bg-white border border-[#E4E7EC] rounded-lg p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#64748B]">
                  Featured A/B Experiment · {latestCampaign.status}
                </span>
                <span className="font-mono text-xs text-[#64748B]">
                  p = {latestCampaign.pValue}
                </span>
              </div>
              <h2 className="mt-1.5 font-display text-base font-semibold text-[#0F172A]">
                {latestCampaign.name}
              </h2>
              <p className="mt-1 text-xs text-[#475569] leading-relaxed">
                {latestCampaign.hypothesis}
              </p>

              <div className="mt-5 grid grid-cols-2 gap-4 pt-4 border-t border-[#E4E7EC]">
                <div>
                  <p className="text-xs text-[#64748B]">Incremental Revenue</p>
                  <p className="mt-1 font-mono text-lg font-semibold text-[#15803D] tabular-nums">
                    {formatINRCompact(latestCampaign.incrementalRevenueINR, true)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Retention Lift</p>
                  <p className="mt-1 font-mono text-lg font-semibold text-[#0F172A] tabular-nums">
                    {latestCampaign.absoluteLiftPp >= 0 ? '+' : ''}
                    {latestCampaign.absoluteLiftPp} pp
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Offer Spend</p>
                  <p className="mt-1 font-mono text-sm font-medium text-[#0F172A] tabular-nums">
                    {formatINR(latestCampaign.treatment.totalSpendINR)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#64748B]">Campaign ROI</p>
                  <p className="mt-1 font-mono text-sm font-medium text-[#15803D] tabular-nums">
                    {latestCampaign.campaignRoiPercent >= 0 ? '+' : ''}
                    {latestCampaign.campaignRoiPercent}%
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-[#E4E7EC] flex items-center justify-between">
              <span className="text-xs text-[#64748B]">
                {latestCampaign.isStatisticallySignificant
                  ? 'Statistically significant (α = 0.05)'
                  : 'Inconclusive sample'}
              </span>
              <button
                type="button"
                onClick={() => onNavigate('campaigns')}
                className="text-xs font-medium text-[#0F5C5C] hover:underline whitespace-nowrap"
              >
                View & export report
              </button>
            </div>
          </section>
        )}
      </div>

      {/* Regional Circle Revenue at Risk */}
      <section className="bg-white border border-[#E4E7EC] rounded-lg p-5">
        <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Regional Revenue at Risk by Telecom Circle
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Expected 12-month churn exposure across top Indian metro circles (INR)
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('customers')}
            className="text-xs font-medium text-[#0F5C5C] hover:underline whitespace-nowrap"
          >
            Filter by city
          </button>
        </div>

        <div className="h-[220px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={cityRisk} margin={{ top: 8, right: 16, left: 6, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" vertical={false} />
              <XAxis
                dataKey="city"
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={{ stroke: '#E4E7EC' }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(v) => formatINRCompact(Number(v))}
                tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                axisLine={false}
                tickLine={false}
                width={66}
              />
              <Tooltip
                formatter={(v) => [formatINR(Number(v)), 'Revenue at Risk']}
                labelFormatter={(city) => {
                  const row = cityRisk.find((r) => r.city === city);
                  return row ? `${city} (${row.accounts} accounts · ${row.avgChurnPct}% avg risk)` : String(city);
                }}
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  border: '1px solid #E4E7EC',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontFamily: 'IBM Plex Mono',
                }}
              />
              <Bar dataKey="revenueAtRiskINR" fill="#0F5C5C" radius={[3, 3, 0, 0]} maxBarSize={54} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
};
