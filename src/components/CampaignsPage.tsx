import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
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
  CampaignStatus,
  CustomerRecord,
  OptimizerConstraints,
  RetentionOffer,
  UpliftModelType,
} from '../types/domain';
import { computeRequiredSampleSize, simulateABCampaign } from '../utils/abTesting';
import { formatINR, formatINRCompact } from '../utils/currency';
import {
  exportAllCampaignsCSV,
  exportCampaignToCSV,
  exportCampaignToPDF,
} from '../utils/exportReports';
import { MetricStat } from './MetricStat';

interface CampaignsPageProps {
  customers: CustomerRecord[];
  offers: RetentionOffer[];
  constraints: OptimizerConstraints;
  campaigns: ABCampaign[];
  onCreateCampaign: (campaign: ABCampaign) => void;
  onUpdateCampaignStatus: (id: string, status: CampaignStatus) => void;
  onDeleteCampaign: (id: string) => void;
}

export const CampaignsPage: React.FC<CampaignsPageProps> = ({
  customers,
  offers,
  constraints,
  campaigns,
  onCreateCampaign,
  onUpdateCampaignStatus,
  onDeleteCampaign,
}) => {
  const [selectedId, setSelectedId] = useState<string>(campaigns[0]?.id ?? '');
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  // Sample size & statistical power calculator state
  const [calcBaselineRetPct, setCalcBaselineRetPct] = useState(64);
  const [calcMdePp, setCalcMdePp] = useState(5);
  const [calcAlpha, setCalcAlpha] = useState<0.05 | 0.01>(0.05);
  const [calcPower, setCalcPower] = useState<0.8 | 0.9>(0.8);
  const [calcSplitPct, setCalcSplitPct] = useState(60);
  const [calcAvgCostINR, setCalcAvgCostINR] = useState(620);

  // New experiment form state
  const [newName, setNewName] = useState('');
  const [newHypothesis, setNewHypothesis] = useState('');
  const [newSplit, setNewSplit] = useState(60);
  const [newWeeks, setNewWeeks] = useState(6);
  const [newBudget, setNewBudget] = useState(constraints.totalBudgetINR);
  const [newModel, setNewModel] = useState<UpliftModelType>(constraints.upliftModel);
  const [formError, setFormError] = useState<string | null>(null);

  const activeCampaign =
    campaigns.find((c) => c.id === selectedId) ?? campaigns[0];

  const powerEstimate = useMemo(
    () =>
      computeRequiredSampleSize({
        baselineRetentionPercent: calcBaselineRetPct,
        mdePp: calcMdePp,
        alpha: calcAlpha,
        power: calcPower,
        treatmentSplitPercent: calcSplitPct,
        avgOfferCostINR: calcAvgCostINR,
        availablePanelSize: customers.length,
      }),
    [
      calcBaselineRetPct,
      calcMdePp,
      calcAlpha,
      calcPower,
      calcSplitPct,
      calcAvgCostINR,
      customers.length,
    ],
  );

  const showNotice = (msg: string) => {
    setExportNotice(msg);
    setTimeout(() => setExportNotice(null), 4000);
  };

  const handleExportCSV = () => {
    if (!activeCampaign) return;
    const filename = exportCampaignToCSV(activeCampaign);
    showNotice(`Exported CSV report: ${filename}`);
  };

  const handleExportAllCSV = () => {
    const filename = exportAllCampaignsCSV(campaigns);
    showNotice(`Exported all ${campaigns.length} campaigns: ${filename}`);
  };

  const handleExportPDF = () => {
    if (!activeCampaign) return;
    const filename = exportCampaignToPDF(activeCampaign);
    showNotice(`Exported PDF report: ${filename}`);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      setFormError('Campaign name is required.');
      return;
    }
    if (newBudget < 10000) {
      setFormError('Budget must be at least ₹10,000.');
      return;
    }

    const created = simulateABCampaign(customers, offers, constraints, {
      id: `cmp-${Date.now()}`,
      name: newName.trim(),
      hypothesis:
        newHypothesis.trim() ||
        `Testing ${newModel === 'x-learner' ? 'X-Learner' : 'Two-Model'} uplift targeting with ${formatINRCompact(newBudget)} budget across a ${newSplit}/${100 - newSplit} split.`,
      status: 'Running',
      startDate: new Date().toISOString().slice(0, 10),
      durationWeeks: newWeeks,
      treatmentSplitPercent: newSplit,
      budgetAllocatedINR: newBudget,
      upliftModel: newModel,
      targetSegmentSummary:
        constraints.strategy === 'churn'
          ? 'Top Churn Risk (No uplift filter)'
          : 'Persuadable · Optimizer Active Offers',
      strategyLabel:
        newModel === 'x-learner' ? 'X-Learner Uplift-Optimized' : 'Two-Model Uplift-Optimized',
      seedOffset: campaigns.length * 3 + 2,
    });

    onCreateCampaign(created);
    setSelectedId(created.id);
    setNewName('');
    setNewHypothesis('');
    setFormError(null);
    setCreateOpen(false);
    showNotice(`Simulated A/B campaign "${created.name}"`);
  };

  if (!activeCampaign) return null;

  return (
    <div className="space-y-6">
      {/* Header with primary CSV / PDF Export actions */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            A/B Campaign Experimentation
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Measure incremental revenue (INR) and statistical lift against randomized holdout cohorts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportAllCSV}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E7EC] bg-white px-3.5 py-2 text-sm font-medium text-[#0F172A] hover:bg-[#F7F8FA] whitespace-nowrap"
          >
            <Download className="h-4 w-4 text-[#0F5C5C]" />
            <span>Export All CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E7EC] bg-white px-3.5 py-2 text-sm font-medium text-[#0F172A] hover:bg-[#F7F8FA] whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#0F5C5C]" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportPDF}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E7EC] bg-white px-3.5 py-2 text-sm font-medium text-[#0F172A] hover:bg-[#F7F8FA] whitespace-nowrap"
          >
            <FileText className="h-4 w-4 text-[#0F5C5C]" />
            <span>Export PDF</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setNewBudget(constraints.totalBudgetINR);
              setNewModel(constraints.upliftModel);
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0F5C5C] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B4747] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>New A/B Test</span>
          </button>
        </div>
      </div>

      {/* Inline feedback banner after export or simulation */}
      {exportNotice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-2.5 text-sm text-[#15803D]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{exportNotice}</span>
        </div>
      )}

      {/* Campaign Selector Tabs */}
      <div
        role="tablist"
        aria-label="Select A/B campaign"
        className="flex flex-wrap gap-2 border-b border-[#E4E7EC] pb-3"
      >
        {campaigns.map((camp) => {
          const isSelected = camp.id === activeCampaign.id;
          return (
            <button
              key={camp.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setSelectedId(camp.id)}
              className={`w-full sm:w-auto rounded-md px-3.5 py-2 text-left transition-colors border ${
                isSelected
                  ? 'bg-[#E6F2F2] border-[#0F5C5C] text-[#0F5C5C]'
                  : 'bg-white border-[#E4E7EC] text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <div className="text-xs font-semibold whitespace-nowrap">{camp.name}</div>
              <div className="text-[11px] font-mono opacity-80 mt-0.5 whitespace-nowrap">
                {camp.status} · {camp.campaignRoiPercent >= 0 ? '+' : ''}
                {camp.campaignRoiPercent}% ROI
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Campaign Header Metadata */}
      <section className="bg-white border border-[#E4E7EC] rounded-lg p-5">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#64748B]">
              <span className="font-mono">{activeCampaign.id}</span>
              <span aria-hidden="true">·</span>
              <span>{activeCampaign.strategyLabel}</span>
              <span aria-hidden="true">·</span>
              <span>Started {activeCampaign.startDate} ({activeCampaign.durationWeeks} weeks)</span>
            </div>
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              {activeCampaign.name}
            </h2>
            <p className="text-sm text-[#475569] max-w-3xl">{activeCampaign.hypothesis}</p>
          </div>
          <div className="flex flex-col items-start md:items-end gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <label htmlFor="campaign-status-select" className="text-xs text-[#64748B]">
                Status
              </label>
              <select
                id="campaign-status-select"
                value={activeCampaign.status}
                onChange={(e) => {
                  const status = e.target.value as CampaignStatus;
                  onUpdateCampaignStatus(activeCampaign.id, status);
                  showNotice(`Updated "${activeCampaign.name}" status to ${status}`);
                }}
                className="rounded-md border border-[#E4E7EC] bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A]"
              >
                <option value="Draft">Draft</option>
                <option value="Running">Running</option>
                <option value="Completed">Completed</option>
              </select>
              {campaigns.length > 1 && (
                <button
                  type="button"
                  aria-label={`Delete campaign ${activeCampaign.name}`}
                  onClick={() => {
                    const remaining = campaigns.filter((c) => c.id !== activeCampaign.id);
                    onDeleteCampaign(activeCampaign.id);
                    if (remaining[0]) setSelectedId(remaining[0].id);
                    showNotice(`Deleted campaign "${activeCampaign.name}"`);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E4E7EC] bg-white px-2.5 py-1 text-xs text-[#64748B] hover:text-[#B91C1C] hover:border-[#FECACA] hover:bg-[#FEF2F2]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              )}
            </div>
            <div className="text-left md:text-right">
              <p className="text-xs text-[#64748B]">Statistical Readout (α = 0.05)</p>
              <p
                className={`mt-0.5 text-sm font-semibold ${
                  activeCampaign.isStatisticallySignificant ? 'text-[#15803D]' : 'text-[#B45309]'
                }`}
              >
                {activeCampaign.isStatisticallySignificant
                  ? 'Statistically Significant'
                  : 'Inconclusive Sample'}
              </p>
              <p className="text-xs font-mono text-[#64748B] tabular-nums">
                z = {activeCampaign.zScore} · p = {activeCampaign.pValue}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Active Campaign KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-[#E4E7EC] rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-[#E4E7EC]">
        <div className="p-5">
          <MetricStat
            label="Incremental Revenue (12m)"
            value={formatINRCompact(activeCampaign.incrementalRevenueINR, true)}
            subtext={`${formatINR(activeCampaign.incrementalRevenueINR, true)} vs scaled control`}
            tone={activeCampaign.incrementalRevenueINR >= 0 ? 'positive' : 'danger'}
          />
        </div>
        <div className="p-5">
          <MetricStat
            label="Net Incremental Profit"
            value={formatINRCompact(activeCampaign.netIncrementalProfitINR, true)}
            subtext={`After ${formatINRCompact(activeCampaign.treatment.totalSpendINR)} offer spend`}
            tone={activeCampaign.netIncrementalProfitINR >= 0 ? 'positive' : 'danger'}
          />
        </div>
        <div className="p-5">
          <MetricStat
            label="Campaign ROI"
            value={`${activeCampaign.campaignRoiPercent >= 0 ? '+' : ''}${activeCampaign.campaignRoiPercent}%`}
            subtext={`${activeCampaign.incrementalRetainedCustomers} net subscribers saved`}
            tone={activeCampaign.campaignRoiPercent >= 0 ? 'positive' : 'danger'}
          />
        </div>
        <div className="p-5">
          <MetricStat
            label="Retention Lift (Treatment vs Control)"
            value={`${activeCampaign.absoluteLiftPp >= 0 ? '+' : ''}${activeCampaign.absoluteLiftPp} pp`}
            subtext={`95% CI [${activeCampaign.confidenceIntervalPp[0]}, ${activeCampaign.confidenceIntervalPp[1]}] pp`}
          />
        </div>
      </section>

      {/* Charts: Cumulative Revenue Trajectory + Offer Mix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-[#E4E7EC] rounded-lg p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-semibold text-[#0F172A]">
                Cumulative Retained Revenue Trajectory
              </h3>
              <p className="text-xs text-[#64748B] mt-0.5">
                Treatment cohort vs equal-size scaled holdout cohort (INR)
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportCSV}
              className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-[#0F5C5C] hover:underline whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" /> CSV Data
            </button>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={activeCampaign.timeline} margin={{ top: 8, right: 16, left: 6, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" vertical={false} />
                <XAxis
                  dataKey="week"
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: '#E4E7EC' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => formatINRCompact(Number(v))}
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                />
                <Tooltip
                  formatter={(v, name) => [
                    formatINR(Number(v)),
                    name === 'treatmentCumulativeINR'
                      ? 'Treatment'
                      : name === 'controlCumulativeINR'
                      ? 'Control (scaled)'
                      : 'Incremental',
                  ]}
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
                  dataKey="treatmentCumulativeINR"
                  stroke="#0F5C5C"
                  strokeWidth={2.2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="controlCumulativeINR"
                  stroke="#94A3B8"
                  strokeWidth={1.8}
                  strokeDasharray="4 4"
                  dot={{ r: 2.5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-[#E4E7EC] rounded-lg p-5">
          <div className="mb-4">
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              Incremental Revenue by Offer
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Contribution across assigned treatment incentives (INR)
            </p>
          </div>
          {activeCampaign.offerMix.length === 0 ? (
            <div className="h-[260px] flex items-center justify-center text-sm text-[#64748B]">
              No offers assigned in this experiment.
            </div>
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={activeCampaign.offerMix}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4E7EC" horizontal={false} />
                  <XAxis
                    type="number"
                    tickFormatter={(v) => formatINRCompact(Number(v))}
                    tick={{ fontSize: 10, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                    axisLine={{ stroke: '#E4E7EC' }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="offerName"
                    width={126}
                    tick={{ fontSize: 10.5, fill: '#475569' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(v) => [formatINR(Number(v), true), 'Incremental Revenue']}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E4E7EC',
                      borderRadius: '6px',
                      fontSize: '12px',
                      fontFamily: 'IBM Plex Mono',
                    }}
                  />
                  <Bar dataKey="incrementalINR" fill="#0F5C5C" radius={[0, 3, 3, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Variant Comparison Table */}
      <section className="bg-white border border-[#E4E7EC] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E7EC]">
          <h3 className="font-display text-base font-semibold text-[#0F172A]">
            Treatment vs Control Variant Readout
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F7F8FA] text-left text-xs font-medium text-[#64748B]">
                <th className="py-2.5 px-5">Variant</th>
                <th className="py-2.5 px-3 text-right">Cohort Size</th>
                <th className="py-2.5 px-3 text-right">Retained</th>
                <th className="py-2.5 px-3 text-right">Retention Rate</th>
                <th className="py-2.5 px-3 text-right">Churn Rate</th>
                <th className="py-2.5 px-3 text-right">Offer Spend</th>
                <th className="py-2.5 px-5 text-right">Scaled 12m Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC]">
              {[activeCampaign.treatment, activeCampaign.control].map((v) => (
                <tr key={v.name} className="hover:bg-[#F7F8FA]">
                  <td className="py-3 px-5 font-medium text-[#0F172A]">{v.name}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0F172A]">
                    {v.size}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0F172A]">
                    {v.retainedCount}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-[#0F5C5C]">
                    {v.retentionRate}%
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#475569]">
                    {v.churnRate}%
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0F172A]">
                    {formatINR(v.totalSpendINR)}
                  </td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums text-[#0F172A]">
                    {formatINR(v.grossRevenueINR)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* All Experiments Benchmark Table */}
      <section className="bg-white border border-[#E4E7EC] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E7EC]">
          <h3 className="font-display text-base font-semibold text-[#0F172A]">
            All Campaign Experiments Comparison
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F7F8FA] text-left text-xs font-medium text-[#64748B]">
                <th className="py-2.5 px-5">Experiment</th>
                <th className="py-2.5 px-3">Strategy</th>
                <th className="py-2.5 px-3 text-right">Lift</th>
                <th className="py-2.5 px-3 text-right">Spend</th>
                <th className="py-2.5 px-3 text-right">Inc. Revenue</th>
                <th className="py-2.5 px-3 text-right">ROI</th>
                <th className="py-2.5 px-5 text-right">P-Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC]">
              {campaigns.map((camp) => (
                <tr
                  key={camp.id}
                  onClick={() => setSelectedId(camp.id)}
                  className={`cursor-pointer transition-colors ${
                    camp.id === activeCampaign.id ? 'bg-[#E6F2F2]/40' : 'hover:bg-[#F7F8FA]'
                  }`}
                >
                  <td className="py-3 px-5">
                    <div className="font-medium text-[#0F172A]">{camp.name}</div>
                    <div className="text-xs text-[#64748B]">
                      {camp.status} · {camp.startDate}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-xs text-[#475569]">{camp.strategyLabel}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0F172A]">
                    {camp.absoluteLiftPp >= 0 ? '+' : ''}
                    {camp.absoluteLiftPp} pp
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#475569]">
                    {formatINRCompact(camp.treatment.totalSpendINR)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#15803D]">
                    {formatINRCompact(camp.incrementalRevenueINR, true)}
                  </td>
                  <td
                    className={`py-3 px-3 text-right font-mono tabular-nums font-medium ${
                      camp.campaignRoiPercent >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                    }`}
                  >
                    {camp.campaignRoiPercent >= 0 ? '+' : ''}
                    {camp.campaignRoiPercent}%
                  </td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums text-[#475569]">
                    {camp.pValue}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Interactive Sample Size & Statistical Power Calculator */}
      <section className="bg-white border border-[#E4E7EC] rounded-lg p-5">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 mb-4">
          <div>
            <h3 className="font-display text-base font-semibold text-[#0F172A]">
              Sample Size & Statistical Power Calculator
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Plan future retention experiments before launch using two-proportion z-test power analysis
            </p>
          </div>
          <span
            className={`text-xs font-medium ${
              powerEstimate.isFeasibleWithPanel ? 'text-[#15803D]' : 'text-[#B45309]'
            }`}
          >
            {powerEstimate.isFeasibleWithPanel
              ? `Feasible within ${customers.length.toLocaleString('en-IN')}-subscriber panel`
              : `Exceeds ${customers.length.toLocaleString('en-IN')}-subscriber panel`}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="calc-baseline" className="block text-xs font-medium text-[#0F172A] mb-1">
                Baseline Retention (%)
              </label>
              <input
                id="calc-baseline"
                type="number"
                min={10}
                max={90}
                step={1}
                value={calcBaselineRetPct}
                onChange={(e) =>
                  setCalcBaselineRetPct(Math.max(10, Math.min(90, Number(e.target.value) || 10)))
                }
                className="w-full rounded-md border border-[#E4E7EC] px-2.5 py-1.5 font-mono text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="calc-mde" className="block text-xs font-medium text-[#0F172A] mb-1">
                Min Detectable Lift (pp)
              </label>
              <input
                id="calc-mde"
                type="number"
                min={1}
                max={30}
                step={0.5}
                value={calcMdePp}
                onChange={(e) =>
                  setCalcMdePp(Math.max(1, Math.min(30, Number(e.target.value) || 1)))
                }
                className="w-full rounded-md border border-[#E4E7EC] px-2.5 py-1.5 font-mono text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="calc-split" className="block text-xs font-medium text-[#0F172A] mb-1">
                Treatment Split (%)
              </label>
              <input
                id="calc-split"
                type="number"
                min={20}
                max={80}
                step={5}
                value={calcSplitPct}
                onChange={(e) =>
                  setCalcSplitPct(Math.max(20, Math.min(80, Number(e.target.value) || 50)))
                }
                className="w-full rounded-md border border-[#E4E7EC] px-2.5 py-1.5 font-mono text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="calc-alpha" className="block text-xs font-medium text-[#0F172A] mb-1">
                Significance (α)
              </label>
              <select
                id="calc-alpha"
                value={calcAlpha}
                onChange={(e) => setCalcAlpha(Number(e.target.value) === 0.01 ? 0.01 : 0.05)}
                className="w-full rounded-md border border-[#E4E7EC] bg-white px-2.5 py-1.5 font-mono text-sm"
              >
                <option value={0.05}>0.05 (95% CI)</option>
                <option value={0.01}>0.01 (99% CI)</option>
              </select>
            </div>
            <div>
              <label htmlFor="calc-power" className="block text-xs font-medium text-[#0F172A] mb-1">
                Statistical Power (1−β)
              </label>
              <select
                id="calc-power"
                value={calcPower}
                onChange={(e) => setCalcPower(Number(e.target.value) === 0.9 ? 0.9 : 0.8)}
                className="w-full rounded-md border border-[#E4E7EC] bg-white px-2.5 py-1.5 font-mono text-sm"
              >
                <option value={0.8}>80%</option>
                <option value={0.9}>90%</option>
              </select>
            </div>
            <div>
              <label htmlFor="calc-cost" className="block text-xs font-medium text-[#0F172A] mb-1">
                Avg Offer Cost (₹)
              </label>
              <input
                id="calc-cost"
                type="number"
                min={0}
                step={50}
                value={calcAvgCostINR}
                onChange={(e) => setCalcAvgCostINR(Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded-md border border-[#E4E7EC] px-2.5 py-1.5 font-mono text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-px bg-[#E4E7EC] border border-[#E4E7EC] rounded-md overflow-hidden">
            <div className="bg-[#F7F8FA] p-3.5">
              <p className="text-[11px] text-[#64748B]">Required Total Cohort</p>
              <p className="mt-1 font-mono text-xl font-semibold text-[#0F172A] tabular-nums">
                {powerEstimate.totalSampleSize.toLocaleString('en-IN')}
              </p>
              <p className="text-[11px] text-[#64748B] mt-0.5">
                {Math.round((powerEstimate.totalSampleSize / customers.length) * 100)}% of panel
              </p>
            </div>
            <div className="bg-[#F7F8FA] p-3.5">
              <p className="text-[11px] text-[#64748B]">Estimated Budget</p>
              <p className="mt-1 font-mono text-xl font-semibold text-[#0F5C5C] tabular-nums">
                {formatINRCompact(powerEstimate.estimatedBudgetINR)}
              </p>
              <p className="text-[11px] font-mono text-[#64748B] mt-0.5 tabular-nums">
                {formatINR(powerEstimate.estimatedBudgetINR)}
              </p>
            </div>
            <div className="bg-white p-3.5">
              <p className="text-[11px] text-[#64748B]">Treatment Group</p>
              <p className="mt-1 font-mono text-base font-semibold text-[#0F172A] tabular-nums">
                {powerEstimate.treatmentSize.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="bg-white p-3.5">
              <p className="text-[11px] text-[#64748B]">Control Holdout</p>
              <p className="mt-1 font-mono text-base font-semibold text-[#0F172A] tabular-nums">
                {powerEstimate.controlSize.toLocaleString('en-IN')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Simulate New A/B Experiment Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-campaign-title"
        >
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setCreateOpen(false)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleCreateSubmit}
            className="relative w-full max-w-lg bg-white border border-[#E4E7EC] rounded-lg shadow-xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E4E7EC]">
              <div>
                <h2 id="new-campaign-title" className="font-display text-lg font-bold text-[#0F172A]">
                  Simulate New A/B Experiment
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Runs randomized cohort split using your current Offer Optimizer catalog.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close new experiment modal"
                onClick={() => setCreateOpen(false)}
                className="rounded-md p-1.5 text-[#64748B] hover:bg-[#F1F3F6]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]"
                >
                  {formError}
                </div>
              )}

              <div>
                <label htmlFor="camp-name" className="block text-xs font-medium text-[#0F172A] mb-1">
                  Campaign Name
                </label>
                <input
                  id="camp-name"
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Q1 Metro Broadband Retention Test"
                  className="w-full rounded-md border border-[#E4E7EC] px-3 py-2 text-sm text-[#0F172A]"
                />
              </div>

              <div>
                <label htmlFor="camp-hyp" className="block text-xs font-medium text-[#0F172A] mb-1">
                  Hypothesis
                </label>
                <textarea
                  id="camp-hyp"
                  rows={2}
                  value={newHypothesis}
                  onChange={(e) => setNewHypothesis(e.target.value)}
                  placeholder="What measurable lift or ROI improvement do you expect?"
                  className="w-full rounded-md border border-[#E4E7EC] px-3 py-2 text-sm text-[#0F172A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="camp-budget" className="block text-xs font-medium text-[#0F172A] mb-1">
                    Campaign Budget (₹)
                  </label>
                  <input
                    id="camp-budget"
                    type="number"
                    min={10000}
                    step={10000}
                    value={newBudget}
                    onChange={(e) => setNewBudget(Number(e.target.value))}
                    className="w-full rounded-md border border-[#E4E7EC] px-3 py-2 font-mono text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="camp-weeks" className="block text-xs font-medium text-[#0F172A] mb-1">
                    Duration (Weeks)
                  </label>
                  <input
                    id="camp-weeks"
                    type="number"
                    min={2}
                    max={16}
                    value={newWeeks}
                    onChange={(e) => setNewWeeks(Number(e.target.value))}
                    className="w-full rounded-md border border-[#E4E7EC] px-3 py-2 font-mono text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="camp-split" className="block text-xs font-medium text-[#0F172A] mb-1">
                    Treatment Split ({newSplit}/{100 - newSplit})
                  </label>
                  <input
                    id="camp-split"
                    type="range"
                    min={20}
                    max={80}
                    step={5}
                    value={newSplit}
                    onChange={(e) => setNewSplit(Number(e.target.value))}
                    className="w-full mt-2"
                  />
                </div>
                <div>
                  <label htmlFor="camp-model" className="block text-xs font-medium text-[#0F172A] mb-1">
                    Uplift Estimator
                  </label>
                  <select
                    id="camp-model"
                    value={newModel}
                    onChange={(e) => setNewModel(e.target.value as UpliftModelType)}
                    className="w-full rounded-md border border-[#E4E7EC] bg-white px-3 py-2 text-sm"
                  >
                    <option value="x-learner">X-Learner</option>
                    <option value="two-model">Two-Model (T-Learner)</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-[#E4E7EC] bg-[#F7F8FA]">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-md border border-[#E4E7EC] bg-white px-4 py-2 text-sm font-medium text-[#475569]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#0F5C5C] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B4747]"
              >
                Run Simulation
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
