import React, { useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  CheckCircle2,
  FileSpreadsheet,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AllocationStrategy,
  CustomerRecord,
  OptimizationSummary,
  OptimizerConstraints,
  RetentionOffer,
  SavedScenario,
} from '../types/domain';
import {
  BUDGET_MAX_INR,
  BUDGET_MIN_INR,
  formatINR,
  formatINRCompact,
  formatPercent,
  parseBudgetINR,
} from '../utils/currency';
import { exportAssignmentsCSV } from '../utils/exportReports';
import { computeBudgetFrontier, getOfferTotalCost } from '../utils/optimizer';
import { MetricStat } from './MetricStat';
import { OfferModal } from './OfferModal';

interface OfferOptimizerPageProps {
  customers: CustomerRecord[];
  offers: RetentionOffer[];
  constraints: OptimizerConstraints;
  optimization: OptimizationSummary;
  savedScenarios: SavedScenario[];
  onChangeConstraints: (next: OptimizerConstraints) => void;
  onSaveOffer: (offer: RetentionOffer) => void;
  onDeleteOffer: (offerId: string) => void;
  onToggleOfferActive: (offerId: string) => void;
  onResetDefaults: () => void;
  onSaveScenario: (name: string) => void;
  onLoadScenario: (scenario: SavedScenario) => void;
  onDeleteScenario: (scenarioId: string) => void;
}

const STRATEGIES: { id: AllocationStrategy; label: string; shortLabel: string; desc: string }[] = [
  { id: 'uplift', label: 'Uplift-Optimized', shortLabel: 'Uplift-First', desc: 'Max net incremental INR per rupee spent' },
  { id: 'value', label: 'Value-Weighted', shortLabel: 'Value-Weighted', desc: 'Prioritizes high-ARPU persuadable accounts' },
  { id: 'churn', label: 'Standard Churn', shortLabel: 'Churn Score', desc: 'Baseline by risk score (ignores uplift)' },
];

export const OfferOptimizerPage: React.FC<OfferOptimizerPageProps> = ({
  customers,
  offers,
  constraints,
  optimization,
  savedScenarios,
  onChangeConstraints,
  onSaveOffer,
  onDeleteOffer,
  onToggleOfferActive,
  onResetDefaults,
  onSaveScenario,
  onLoadScenario,
  onDeleteScenario,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingOffer, setEditingOffer] = useState<RetentionOffer | null>(null);
  const [assignmentSearch, setAssignmentSearch] = useState('');
  const [frontierMode, setFrontierMode] = useState<'value' | 'roi'>('value');
  const [scenarioName, setScenarioName] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [budgetFocused, setBudgetFocused] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState(String(constraints.totalBudgetINR));

  useEffect(() => {
    if (!budgetFocused) {
      setBudgetDraft(String(constraints.totalBudgetINR));
    }
  }, [constraints.totalBudgetINR, budgetFocused]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const frontier = useMemo(
    () => computeBudgetFrontier(customers, offers, constraints),
    [customers, offers, constraints],
  );

  const visibleAssignments = useMemo(() => {
    const q = assignmentSearch.trim().toLowerCase();
    const list = q
      ? optimization.assignments.filter(
          (a) =>
            a.customerName.toLowerCase().includes(q) ||
            a.customerId.toLowerCase().includes(q) ||
            a.offerName.toLowerCase().includes(q) ||
            a.city.toLowerCase().includes(q),
        )
      : optimization.assignments;
    return list.slice(0, 25);
  }, [optimization.assignments, assignmentSearch]);

  const updateConstraint = <K extends keyof OptimizerConstraints>(
    key: K,
    value: OptimizerConstraints[K],
  ) => {
    onChangeConstraints({ ...constraints, [key]: value });
  };

  const openAddOffer = () => {
    setEditingOffer(null);
    setModalOpen(true);
  };

  const openEditOffer = (offer: RetentionOffer) => {
    setEditingOffer(offer);
    setModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Offer Optimizer & Budget Allocation
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Tune campaign budget, cost caps, and retention offer economics to see real-time shifts in assignments and ROI.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              const filename = exportAssignmentsCSV(optimization.assignments);
              showNotice(`Exported assignments CSV: ${filename}`);
            }}
            disabled={optimization.assignments.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E7EC] bg-white px-3 py-2 text-sm font-medium text-[#0F172A] hover:bg-[#F7F8FA] disabled:opacity-45 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#0F5C5C]" />
            <span>Export Assignments CSV</span>
          </button>
          <button
            type="button"
            onClick={onResetDefaults}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E7EC] bg-white px-3 py-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F7F8FA] whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Defaults</span>
          </button>
          <button
            type="button"
            onClick={openAddOffer}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0F5C5C] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B4747] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Add Offer</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-2.5 text-sm text-[#15803D]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* KPI Output Strip */}
      <section
        aria-label="Optimization summary metrics"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-[#E4E7EC] rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-[#E4E7EC]"
      >
        <div className="p-5">
          <MetricStat
            label="Budget Utilized"
            value={formatINRCompact(optimization.budgetUsedINR)}
            subtext={`${optimization.budgetUtilizationPercent}% of ${formatINRCompact(optimization.totalBudgetINR)} · ${formatINRCompact(optimization.budgetRemainingINR)} left`}
          />
        </div>
        <div className="p-5">
          <MetricStat
            label="Subscribers Targeted"
            value={optimization.customersTargeted.toLocaleString('en-IN')}
            subtext={`Avg cost ${formatINR(optimization.avgCostPerTargetedINR)} · ${optimization.eligiblePopulation} eligible`}
          />
        </div>
        <div className="p-5">
          <MetricStat
            label="Net Incremental Value"
            value={formatINRCompact(optimization.netIncrementalValueINR, true)}
            subtext={`${optimization.expectedRetainedCustomers.toFixed(1)} saved · Gross ${formatINRCompact(optimization.expectedIncrementalRevenueINR)}`}
            tone={optimization.netIncrementalValueINR >= 0 ? 'positive' : 'danger'}
          />
        </div>
        <div className="p-5">
          <MetricStat
            label="Expected Portfolio ROI"
            value={`${optimization.portfolioRoiPercent >= 0 ? '+' : ''}${optimization.portfolioRoiPercent.toFixed(1)}%`}
            subtext={`Strategy: ${STRATEGIES.find((s) => s.id === constraints.strategy)?.label}`}
            tone={optimization.portfolioRoiPercent >= 0 ? 'positive' : 'danger'}
          />
        </div>
      </section>

      {/* Constraints Panel + Budget Efficiency Frontier */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section
          aria-label="Budget and cost constraints"
          className="lg:col-span-5 bg-white border border-[#E4E7EC] rounded-lg p-5 space-y-5"
        >
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Budget & Cost Constraints
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Solver enforces every cap across eligible offers in real time
            </p>
          </div>

          {/* Total Budget */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="total-budget-input" className="text-xs font-medium text-[#0F172A]">
                Total Campaign Budget (₹)
              </label>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono text-[#64748B] tabular-nums hidden sm:inline">
                  {formatINRCompact(constraints.totalBudgetINR)}
                </span>
                <div className="inline-flex items-center rounded border border-[#E4E7EC] bg-white px-2 py-1 focus-within:border-[#0F5C5C] focus-within:ring-1 focus-within:ring-[#0F5C5C]/25">
                  <span className="text-xs font-mono text-[#64748B] mr-1">₹</span>
                  <input
                    id="total-budget-input"
                    type="text"
                    inputMode="decimal"
                    value={budgetDraft}
                    onFocus={(e) => {
                      setBudgetFocused(true);
                      e.target.select();
                    }}
                    onChange={(e) => {
                      const next = e.target.value;
                      setBudgetDraft(next);
                      const stripped = next.trim().replace(/₹|inr|[,\s_]/gi, '');
                      if (/^\d+(\.\d+)?$/.test(stripped)) {
                        const raw = Number(stripped);
                        if (Number.isFinite(raw) && raw >= BUDGET_MIN_INR && raw <= BUDGET_MAX_INR) {
                          updateConstraint('totalBudgetINR', Math.round(raw));
                        }
                      }
                    }}
                    onBlur={() => {
                      setBudgetFocused(false);
                      const parsed = parseBudgetINR(budgetDraft, BUDGET_MIN_INR, BUDGET_MAX_INR);
                      if (parsed !== null) {
                        updateConstraint('totalBudgetINR', parsed);
                        setBudgetDraft(String(parsed));
                      } else {
                        setBudgetDraft(String(constraints.totalBudgetINR));
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        const parsed = parseBudgetINR(budgetDraft, BUDGET_MIN_INR, BUDGET_MAX_INR);
                        if (parsed !== null) {
                          updateConstraint('totalBudgetINR', parsed);
                          setBudgetDraft(String(parsed));
                        } else {
                          setBudgetDraft(String(constraints.totalBudgetINR));
                        }
                        e.currentTarget.blur();
                      } else if (e.key === 'Escape') {
                        setBudgetDraft(String(constraints.totalBudgetINR));
                        e.currentTarget.blur();
                      }
                    }}
                    placeholder="250000 or 2.5L"
                    className="w-24 bg-transparent text-right font-mono text-xs tabular-nums text-[#0F172A] outline-none"
                  />
                </div>
              </div>
            </div>
            <input
              aria-label="Total campaign budget slider"
              type="range"
              min={25000}
              max={1000000}
              step={5000}
              value={Math.min(1000000, Math.max(25000, constraints.totalBudgetINR))}
              onChange={(e) => updateConstraint('totalBudgetINR', Number(e.target.value))}
              className="w-full"
            />
            <div className="flex justify-between text-[11px] font-mono text-[#64748B]">
              <span>₹25k</span>
              <span>₹5 L</span>
              <span>₹10 L (max ₹20 L typed)</span>
            </div>
          </div>

          {/* Max Cost per Customer */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="max-cost-input" className="text-xs font-medium text-[#0F172A]">
                Max Cost per Customer (₹)
              </label>
              <input
                id="max-cost-input"
                type="number"
                min={100}
                max={5000}
                step={50}
                value={constraints.maxCostPerCustomerINR}
                onChange={(e) =>
                  updateConstraint(
                    'maxCostPerCustomerINR',
                    Math.max(100, Math.min(5000, Number(e.target.value) || 100)),
                  )
                }
                className="w-28 rounded border border-[#E4E7EC] px-2 py-1 text-right font-mono text-xs tabular-nums text-[#0F172A]"
              />
            </div>
            <input
              aria-label="Max cost per customer slider"
              type="range"
              min={200}
              max={2500}
              step={50}
              value={Math.min(2500, constraints.maxCostPerCustomerINR)}
              onChange={(e) => updateConstraint('maxCostPerCustomerINR', Number(e.target.value))}
              className="w-full"
            />
          </div>

          {/* Min ROI Floor & Max Offers Cap */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="min-roi-input" className="block text-xs font-medium text-[#0F172A]">
                Min ROI Floor (%)
              </label>
              <input
                id="min-roi-input"
                type="number"
                min={0}
                max={500}
                step={5}
                value={constraints.minRoiPercent}
                onChange={(e) =>
                  updateConstraint(
                    'minRoiPercent',
                    Math.max(0, Math.min(500, Number(e.target.value) || 0)),
                  )
                }
                className="w-full rounded border border-[#E4E7EC] px-2.5 py-1.5 font-mono text-sm tabular-nums text-[#0F172A]"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="max-cap-input" className="block text-xs font-medium text-[#0F172A]">
                Max Customers Cap
              </label>
              <input
                id="max-cap-input"
                type="number"
                min={10}
                max={1200}
                step={10}
                value={constraints.maxOffersCap}
                onChange={(e) =>
                  updateConstraint(
                    'maxOffersCap',
                    Math.max(10, Math.min(1200, Number(e.target.value) || 10)),
                  )
                }
                className="w-full rounded border border-[#E4E7EC] px-2.5 py-1.5 font-mono text-sm tabular-nums text-[#0F172A]"
              />
            </div>
          </div>

          {/* Strategy Selector */}
          <div className="space-y-2 pt-2 border-t border-[#E4E7EC]">
            <span className="block text-xs font-medium text-[#0F172A]">Allocation Policy</span>
            <div className="grid grid-cols-3 gap-1.5">
              {STRATEGIES.map((st) => {
                const active = constraints.strategy === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => updateConstraint('strategy', st.id)}
                    className={`px-2 py-2 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#E6F2F2] border-[#0F5C5C] text-[#0F5C5C]'
                        : 'bg-white border-[#E4E7EC] text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {st.shortLabel}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-[#64748B]">
              {STRATEGIES.find((s) => s.id === constraints.strategy)?.desc}
            </p>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#0F172A] cursor-pointer">
            <input
              type="checkbox"
              checked={constraints.excludeSleepingDogs}
              onChange={(e) => updateConstraint('excludeSleepingDogs', e.target.checked)}
              className="h-4 w-4 accent-[#0F5C5C]"
            />
            <span>Suppress offers for Sleeping Dogs (negative uplift)</span>
          </label>
        </section>

        {/* Budget vs Net Incremental Value / ROI Chart */}
        <section className="lg:col-span-7 bg-white border border-[#E4E7EC] rounded-lg p-5 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F172A]">
                {frontierMode === 'value'
                  ? 'Budget vs Net Incremental Value Frontier'
                  : 'Budget vs Portfolio ROI Frontier'}
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                {frontierMode === 'value'
                  ? 'Diminishing marginal returns as budget expands across the subscriber panel'
                  : 'Marginal ROI percentage efficiency comparing uplift targeting vs churn score'}
              </p>
            </div>
            <div className="flex items-center gap-3 self-start sm:self-auto shrink-0">
              <div
                role="group"
                aria-label="Frontier metric toggle"
                className="inline-flex items-center rounded-md bg-[#F1F3F6] p-0.5"
              >
                <button
                  type="button"
                  onClick={() => setFrontierMode('value')}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    frontierMode === 'value'
                      ? 'bg-white text-[#0F172A] shadow-sm'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  Net Value (₹)
                </button>
                <button
                  type="button"
                  onClick={() => setFrontierMode('roi')}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    frontierMode === 'roi'
                      ? 'bg-white text-[#0F172A] shadow-sm'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  ROI (%)
                </button>
              </div>
              <span className="hidden xl:inline font-mono text-xs text-[#0F5C5C] tabular-nums whitespace-nowrap">
                {formatINRCompact(constraints.totalBudgetINR)}
              </span>
            </div>
          </div>

          <div className="h-[290px] w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={frontier} margin={{ top: 10, right: 32, left: 6, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" vertical={false} />
                <XAxis
                  dataKey="budgetINR"
                  tickFormatter={(v) => formatINRCompact(Number(v))}
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: '#E4E7EC' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) =>
                    frontierMode === 'value'
                      ? formatINRCompact(Number(v))
                      : `${Number(v).toFixed(0)}%`
                  }
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                />
                <ReferenceLine y={0} stroke="#94A3B8" />
                <Tooltip
                  formatter={(v, name) => [
                    frontierMode === 'value'
                      ? formatINR(Number(v), true)
                      : `${Number(v) >= 0 ? '+' : ''}${Number(v).toFixed(1)}%`,
                    name === 'upliftNetValueINR' || name === 'upliftRoiPercent'
                      ? 'Uplift-Optimized'
                      : 'Standard Churn Baseline',
                  ]}
                  labelFormatter={(l) => `Budget: ${formatINR(Number(l))}`}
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
                  dataKey={frontierMode === 'value' ? 'upliftNetValueINR' : 'upliftRoiPercent'}
                  stroke="#0F5C5C"
                  strokeWidth={2.4}
                  dot={{ r: 3.5, fill: '#0F5C5C' }}
                />
                <Line
                  type="monotone"
                  dataKey={frontierMode === 'value' ? 'churnNetValueINR' : 'churnRoiPercent'}
                  stroke="#B45309"
                  strokeWidth={1.8}
                  strokeDasharray="4 4"
                  dot={{ r: 2.5, fill: '#B45309' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#475569]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-[#0F5C5C] inline-block" />{' '}
              {frontierMode === 'value' ? 'Uplift-Optimized Net Value (INR)' : 'Uplift-Optimized ROI (%)'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 bg-[#B45309] inline-block" />{' '}
              {frontierMode === 'value' ? 'Standard Churn Net Value (INR)' : 'Standard Churn ROI (%)'}
            </span>
          </div>
        </section>
      </div>

      {/* Channel Capacity Mix */}
      <section className="bg-white border border-[#E4E7EC] rounded-lg p-5">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 mb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Channel Capacity Mix
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Recipient volume, outlay, and expected incremental INR by delivery channel
            </p>
          </div>
          <span className="font-mono text-xs text-[#64748B] tabular-nums">
            {optimization.channelBreakdown.length} active channels
          </span>
        </div>
        {optimization.channelBreakdown.length === 0 ? (
          <div className="h-[140px] flex items-center justify-center text-xs text-[#64748B]">
            No active assignments to allocate across channels.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-6 h-[170px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={optimization.channelBreakdown}
                  layout="vertical"
                  margin={{ top: 4, right: 34, left: 4, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" horizontal={false} />
                  <XAxis
                    type="number"
                    tickFormatter={(v) => formatINRCompact(Number(v))}
                    tick={{ fontSize: 10, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="channel"
                    width={118}
                    tick={{ fontSize: 11, fill: '#0F172A' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(v) => [formatINR(Number(v)), 'Channel Spend']}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E4E7EC',
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontFamily: 'IBM Plex Mono',
                    }}
                  />
                  <Bar dataKey="totalSpendINR" fill="#0F5C5C" radius={[0, 3, 3, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="lg:col-span-6 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-[#E4E7EC] text-left font-medium text-[#64748B]">
                    <th className="py-2 pr-3">Channel</th>
                    <th className="py-2 px-2 text-right">Recipients</th>
                    <th className="py-2 px-2 text-right">Share</th>
                    <th className="py-2 px-2 text-right">Spend</th>
                    <th className="py-2 pl-2 text-right">Expected Inc.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC]">
                  {optimization.channelBreakdown.map((ch) => (
                    <tr key={ch.channel}>
                      <td className="py-2.5 pr-3 font-medium text-[#0F172A] whitespace-nowrap">
                        {ch.channel}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#0F172A]">
                        {ch.recipients}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#64748B]">
                        {ch.sharePercent}%
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#0F172A] whitespace-nowrap">
                        {formatINRCompact(ch.totalSpendINR)}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono tabular-nums text-[#15803D] font-medium whitespace-nowrap">
                        {formatINRCompact(ch.expectedIncrementalRevenueINR, true)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Saved What-If Scenarios (full-width so all columns & actions fit cleanly) */}
      <section className="bg-white border border-[#E4E7EC] rounded-lg overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-[#E4E7EC]">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Saved What-If Scenarios
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Snapshot constraint presets and compare net value delta against the current run
            </p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const name =
                scenarioName.trim() ||
                `${formatINRCompact(constraints.totalBudgetINR)} · ${constraints.strategy}`;
              onSaveScenario(name);
              setScenarioName('');
              showNotice(`Saved scenario "${name}"`);
            }}
            className="flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              aria-label="Scenario name"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              placeholder="Scenario label..."
              className="w-48 rounded-md border border-[#E4E7EC] px-2.5 py-1.5 text-xs text-[#0F172A]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0F5C5C] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0B4747] whitespace-nowrap"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              <span>Save Scenario</span>
            </button>
          </form>
        </div>

        {savedScenarios.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-[#64748B]">
            No saved scenarios yet. Adjust budget or policy sliders above and click “Save Scenario” to compare runs side by side.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#E4E7EC] bg-[#F7F8FA] text-left font-medium text-[#64748B]">
                  <th className="py-2.5 px-5">Scenario</th>
                  <th className="py-2.5 px-3 text-right">Budget Used</th>
                  <th className="py-2.5 px-3 text-right">Targeted</th>
                  <th className="py-2.5 px-3 text-right">Retained</th>
                  <th className="py-2.5 px-3 text-right">Net Value</th>
                  <th className="py-2.5 px-3 text-right">ROI</th>
                  <th className="py-2.5 px-3 text-right">Avg Cost</th>
                  <th className="py-2.5 px-3 text-right">Delta vs Now</th>
                  <th className="py-2.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E7EC]">
                {savedScenarios.map((sc) => {
                  const deltaINR = optimization.netIncrementalValueINR - sc.netIncrementalValueINR;
                  return (
                    <tr key={sc.id} className="hover:bg-[#F7F8FA]">
                      <td className="py-3 px-5">
                        <div className="font-medium text-[#0F172A] whitespace-nowrap">{sc.name}</div>
                        <div className="text-[11px] text-[#64748B] whitespace-nowrap">
                          {sc.constraints.strategy} · {sc.constraints.upliftModel}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatINRCompact(sc.budgetUsedINR)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {sc.customersTargeted}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {sc.expectedRetainedCustomers.toFixed(1)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0F172A] whitespace-nowrap">
                        {formatINRCompact(sc.netIncrementalValueINR, true)}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                          sc.portfolioRoiPercent >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {sc.portfolioRoiPercent >= 0 ? '+' : ''}
                        {sc.portfolioRoiPercent.toFixed(1)}%
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#475569] whitespace-nowrap">
                        {formatINR(sc.avgCostPerTargetedINR)}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                          deltaINR > 0
                            ? 'text-[#15803D]'
                            : deltaINR < 0
                            ? 'text-[#B91C1C]'
                            : 'text-[#64748B]'
                        }`}
                      >
                        {formatINRCompact(deltaINR, true)}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onLoadScenario(sc);
                              showNotice(`Loaded scenario "${sc.name}"`);
                            }}
                            className="rounded border border-[#E4E7EC] px-2.5 py-1 text-[11px] font-medium text-[#0F5C5C] hover:bg-[#E6F2F2]"
                          >
                            Load
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete scenario ${sc.name}`}
                            onClick={() => onDeleteScenario(sc.id)}
                            className="rounded border border-[#E4E7EC] p-1 text-[#64748B] hover:text-[#B91C1C] hover:border-[#FECACA]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Retention Offer Catalog CRUD */}
      <section className="bg-white border border-[#E4E7EC] rounded-lg overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-[#E4E7EC]">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Retention Offer Catalog
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Add, edit, pause, or remove offer types. Optimizer immediately updates allocations and INR ROI.
            </p>
          </div>
          <button
            type="button"
            onClick={openAddOffer}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-md border border-[#0F5C5C] px-3 py-1.5 text-xs font-medium text-[#0F5C5C] hover:bg-[#E6F2F2] whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Offer Type</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F7F8FA] text-left text-xs font-medium text-[#64748B]">
                <th className="py-2.5 px-5">Offer</th>
                <th className="py-2.5 px-3">Eligibility</th>
                <th className="py-2.5 px-3 text-right">Discount</th>
                <th className="py-2.5 px-3 text-right">Fulfillment</th>
                <th className="py-2.5 px-3 text-right">Total Cost</th>
                <th className="py-2.5 px-3 text-right">Multiplier</th>
                <th className="py-2.5 px-3 text-right">Assigned</th>
                <th className="py-2.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC]">
              {offers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-[#64748B]">
                    No retention offers configured. Click “Add Offer” to create one.
                  </td>
                </tr>
              ) : (
                offers.map((offer) => {
                  const breakdown = optimization.offerBreakdown.find(
                    (b) => b.offerId === offer.id,
                  );
                  const totalCost = getOfferTotalCost(offer);
                  const exceedsCap = totalCost > constraints.maxCostPerCustomerINR;
                  return (
                    <tr
                      key={offer.id}
                      className={`transition-colors hover:bg-[#F7F8FA] ${
                        offer.active ? '' : 'opacity-60'
                      }`}
                    >
                      <td className="py-3 px-5">
                        <div className="font-medium text-[#0F172A]">{offer.name}</div>
                        <div className="text-xs text-[#64748B]">
                          {offer.category} · {offer.channel} · {offer.durationMonths} mo
                          {!offer.active && ' · Paused'}
                          {offer.active && exceedsCap && ' · Above cost cap'}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs text-[#475569]">
                        <div>{offer.eligibleContracts.join(', ')}</div>
                        <div className="text-[#64748B]">{offer.targetSegments.join(', ')}</div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0F172A] whitespace-nowrap">
                        {formatINR(offer.discountValueINR)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#475569] whitespace-nowrap">
                        {formatINR(offer.fulfillmentCostINR)}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                          exceedsCap ? 'text-[#B91C1C]' : 'text-[#0F172A]'
                        }`}
                      >
                        {formatINR(totalCost)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0F5C5C] whitespace-nowrap">
                        {offer.upliftMultiplier.toFixed(2)}×
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="text-[#0F172A] font-medium">
                          {breakdown?.assignedCount ?? 0}
                          {typeof offer.maxRecipients === 'number' && offer.maxRecipients > 0 && (
                            <span className="text-[#64748B] font-normal"> / {offer.maxRecipients}</span>
                          )}
                        </div>
                        {typeof offer.maxRecipients === 'number' &&
                          offer.maxRecipients > 0 &&
                          (breakdown?.assignedCount ?? 0) >= offer.maxRecipients && (
                            <div className="text-[11px] text-[#B45309]">Cap reached</div>
                          )}
                        {breakdown && breakdown.assignedCount > 0 && (
                          <div className="text-[11px] text-[#15803D]">
                            {breakdown.roiPercent >= 0 ? '+' : ''}
                            {breakdown.roiPercent}% ROI
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onToggleOfferActive(offer.id)}
                            aria-label={`${offer.active ? 'Pause' : 'Enable'} ${offer.name}`}
                            className="rounded border border-[#E4E7EC] px-2 py-1 text-xs text-[#475569] hover:text-[#0F172A] hover:bg-white"
                          >
                            {offer.active ? 'Pause' : 'Enable'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditOffer(offer)}
                            aria-label={`Edit ${offer.name}`}
                            className="rounded border border-[#E4E7EC] p-1.5 text-[#475569] hover:text-[#0F172A] hover:bg-white"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteOffer(offer.id)}
                            aria-label={`Delete ${offer.name}`}
                            className="rounded border border-[#E4E7EC] p-1.5 text-[#64748B] hover:text-[#B91C1C] hover:border-[#FECACA] hover:bg-[#FEF2F2]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Subscriber Assignments Preview */}
      <section className="bg-white border border-[#E4E7EC] rounded-lg overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-[#E4E7EC]">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Optimized Subscriber Assignments
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Top {visibleAssignments.length} of {optimization.assignments.length} assigned accounts ranked by priority density
            </p>
          </div>
          <input
            type="search"
            aria-label="Filter offer assignments"
            value={assignmentSearch}
            onChange={(e) => setAssignmentSearch(e.target.value)}
            placeholder="Filter assigned subscribers..."
            className="w-full sm:w-64 rounded-md border border-[#E4E7EC] px-3 py-1.5 text-xs text-[#0F172A]"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F7F8FA] text-left text-xs font-medium text-[#64748B]">
                <th className="py-2.5 px-5">Subscriber</th>
                <th className="py-2.5 px-3">Assigned Offer</th>
                <th className="py-2.5 px-3 text-right">Risk</th>
                <th className="py-2.5 px-3 text-right">Outlay</th>
                <th className="py-2.5 px-3 text-right">Expected Saved</th>
                <th className="py-2.5 px-5 text-right">Est. ROI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC]">
              {visibleAssignments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-[#64748B]">
                    No subscribers assigned under current budget, ROI floor, and offer constraints. Try raising budget or lowering cost caps.
                  </td>
                </tr>
              ) : (
                visibleAssignments.map((a) => (
                  <tr key={a.customerId} className="hover:bg-[#F7F8FA]">
                    <td className="py-2.5 px-5">
                      <div className="font-medium text-[#0F172A]">{a.customerName}</div>
                      <div className="text-xs font-mono text-[#64748B]">
                        {a.customerId} · {a.segment}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#0F172A]">{a.offerName}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#475569]">
                      {formatPercent(a.churnProb)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#0F172A]">
                      {formatINR(a.totalOutlayINR)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#15803D]">
                      {formatINR(a.expectedSavedRevenueINR, true)}
                    </td>
                    <td
                      className={`py-2.5 px-5 text-right font-mono tabular-nums font-medium ${
                        a.expectedRoiPercent >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {a.expectedRoiPercent >= 0 ? '+' : ''}
                      {a.expectedRoiPercent.toFixed(0)}%
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <OfferModal
        open={modalOpen}
        editingOffer={editingOffer}
        onClose={() => setModalOpen(false)}
        onSave={onSaveOffer}
      />
    </div>
  );
};
