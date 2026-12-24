import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {
  ContractType,
  CustomerFilterState,
  CustomerRecord,
  CustomerSortField,
  InternetService,
  OfferAssignment,
  RetentionOffer,
  UpliftModelType,
  UpliftSegment,
} from '../types/domain';
import { formatINR, formatINRCompact, formatPercent } from '../utils/currency';
import { exportFilteredCustomersCSV } from '../utils/exportReports';
import {
  countActiveCustomerFilters,
  DEFAULT_CUSTOMER_FILTERS,
  filterAndSortCustomers,
  hasActiveCustomerFilters,
} from '../utils/filtering';
import { simulateOfferForCustomer } from '../utils/optimizer';

interface CustomersPageProps {
  customers: CustomerRecord[];
  offers: RetentionOffer[];
  upliftModel: UpliftModelType;
  assignmentByCustomerId: Map<string, OfferAssignment>;
  onModelChange: (model: UpliftModelType) => void;
}

const CONTRACT_OPTIONS: ContractType[] = ['Month-to-month', 'One year', 'Two year'];
const SEGMENT_OPTIONS: UpliftSegment[] = [
  'Persuadable',
  'Sure Thing',
  'Lost Cause',
  'Sleeping Dog',
];
const INTERNET_OPTIONS: (InternetService | 'All')[] = ['All', 'Fiber optic', 'DSL', 'None'];
const PAGE_SIZE = 15;

export const CustomersPage: React.FC<CustomersPageProps> = ({
  customers,
  offers,
  upliftModel,
  assignmentByCustomerId,
  onModelChange,
}) => {
  const [filters, setFilters] = useState<CustomerFilterState>(DEFAULT_CUSTOMER_FILTERS);
  const [showAdvanced, setShowAdvanced] = useState(true);
  const [page, setPage] = useState(1);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRecord | null>(null);
  const [simOfferId, setSimOfferId] = useState<string>('');
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedCustomer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedCustomer(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedCustomer]);

  const cityOptions = useMemo(
    () => ['All', ...Array.from(new Set(customers.map((c) => c.city))).sort()],
    [customers],
  );
  const activeOffers = useMemo(() => offers.filter((o) => o.active), [offers]);

  const filteredCustomers = useMemo(
    () => filterAndSortCustomers(customers, filters, upliftModel),
    [customers, filters, upliftModel],
  );

  const totalPages = Math.max(1, Math.ceil(filteredCustomers.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageSlice = filteredCustomers.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const filteredStats = useMemo(() => {
    const count = filteredCustomers.length;
    if (count === 0) {
      return { avgRisk: 0, avgTenure: 0, revenueAtRiskINR: 0, persuadables: 0 };
    }
    const avgRisk = filteredCustomers.reduce((s, c) => s + c.churnProb, 0) / count;
    const avgTenure = filteredCustomers.reduce((s, c) => s + c.tenureMonths, 0) / count;
    const revenueAtRiskINR = Math.round(
      filteredCustomers.reduce((s, c) => s + c.churnProb * c.expectedLtvINR, 0),
    );
    const persuadables = filteredCustomers.filter(
      (c) => (upliftModel === 'x-learner' ? c.segmentXLearner : c.segmentTwoModel) === 'Persuadable',
    ).length;
    return { avgRisk, avgTenure, revenueAtRiskINR, persuadables };
  }, [filteredCustomers, upliftModel]);

  const activeFilterCount = countActiveCustomerFilters(filters);

  const updateFilter = <K extends keyof CustomerFilterState>(
    key: K,
    value: CustomerFilterState[K],
  ) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  };

  const toggleContract = (contract: ContractType) => {
    setFilters((prev) => {
      const exists = prev.contracts.includes(contract);
      return {
        ...prev,
        contracts: exists
          ? prev.contracts.filter((c) => c !== contract)
          : [...prev.contracts, contract],
      };
    });
    setPage(1);
  };

  const toggleSegment = (segment: UpliftSegment) => {
    setFilters((prev) => {
      const exists = prev.segments.includes(segment);
      return {
        ...prev,
        segments: exists
          ? prev.segments.filter((s) => s !== segment)
          : [...prev.segments, segment],
      };
    });
    setPage(1);
  };

  const handleSort = (field: CustomerSortField) => {
    setFilters((prev) => ({
      ...prev,
      sortField: field,
      sortDir: prev.sortField === field && prev.sortDir === 'desc' ? 'asc' : 'desc',
    }));
  };

  const handleReset = () => {
    setFilters(DEFAULT_CUSTOMER_FILTERS);
    setPage(1);
  };

  const renderRiskText = (prob: number) => {
    const pct = (prob * 100).toFixed(1);
    if (prob >= 0.65) {
      return <span className="font-mono tabular-nums font-medium text-[#B91C1C]">{pct}% · High</span>;
    }
    if (prob >= 0.35) {
      return <span className="font-mono tabular-nums font-medium text-[#B45309]">{pct}% · Med</span>;
    }
    return <span className="font-mono tabular-nums text-[#475569]">{pct}% · Low</span>;
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Customer Risk & Uplift Panel
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Slice subscribers by contract type, tenure window, churn risk score, and uplift segment.
          </p>
        </div>

        {/* Uplift estimator switch */}
        <div
          role="group"
          aria-label="Uplift estimator"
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
            Two-Model
          </button>
        </div>
      </div>

      {/* Search + Advanced Filter Bar */}
      <section
        aria-label="Customer filtering controls"
        className="bg-white border border-[#E4E7EC] rounded-lg p-4 space-y-4"
      >
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="customer-search" className="sr-only">
              Search customers
            </label>
            <input
              id="customer-search"
              type="search"
              value={filters.search}
              onChange={(e) => updateFilter('search', e.target.value)}
              placeholder="Search by ID (e.g. TEL-10025), subscriber name, or city..."
              className="w-full rounded-md border border-[#E4E7EC] bg-white pl-9 pr-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F5C5C]"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const file = exportFilteredCustomersCSV(
                  filteredCustomers,
                  upliftModel,
                  assignmentByCustomerId,
                );
                setExportNotice(`Exported ${filteredCustomers.length} rows to ${file}`);
                setTimeout(() => setExportNotice(null), 3500);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E7EC] bg-white px-3 py-2 text-sm font-medium text-[#0F172A] hover:bg-[#F7F8FA] whitespace-nowrap"
            >
              <Download className="h-4 w-4 text-[#0F5C5C]" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              aria-expanded={showAdvanced}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E7EC] bg-white px-3 py-2 text-sm font-medium text-[#0F172A] hover:bg-[#F7F8FA] whitespace-nowrap"
            >
              <SlidersHorizontal className="h-4 w-4 text-[#475569]" />
              <span>Advanced Filters</span>
              {activeFilterCount > 0 && (
                <span className="font-mono text-xs text-[#0F5C5C] tabular-nums">
                  ({activeFilterCount})
                </span>
              )}
            </button>

            {hasActiveCustomerFilters(filters) && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E7EC] bg-white px-3 py-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F7F8FA] whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {exportNotice && (
          <div role="status" className="rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2 text-xs text-[#15803D]">
            {exportNotice}
          </div>
        )}

        {showAdvanced && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 pt-4 border-t border-[#E4E7EC]">
            {/* Contract Type Filter */}
            <fieldset className="space-y-2">
              <legend className="text-xs font-semibold text-[#0F172A]">Contract Type</legend>
              <div className="space-y-1.5">
                {CONTRACT_OPTIONS.map((contract) => {
                  const checked = filters.contracts.includes(contract);
                  return (
                    <label
                      key={contract}
                      className="flex items-center gap-2 text-sm text-[#475569] hover:text-[#0F172A] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleContract(contract)}
                        className="h-4 w-4 rounded border-slate-300 accent-[#0F5C5C]"
                      />
                      <span>{contract}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            {/* Tenure Range Filter */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-[#0F172A]">
                Tenure Range (Months)
              </span>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="tenure-min" className="block text-[11px] text-[#64748B] mb-1">
                    Min mo
                  </label>
                  <input
                    id="tenure-min"
                    type="number"
                    min={0}
                    max={72}
                    value={filters.tenureMin}
                    onChange={(e) =>
                      updateFilter('tenureMin', Math.max(0, Math.min(72, Number(e.target.value) || 0)))
                    }
                    className="w-full rounded-md border border-[#E4E7EC] px-2.5 py-1.5 font-mono text-sm tabular-nums text-[#0F172A]"
                  />
                </div>
                <div>
                  <label htmlFor="tenure-max" className="block text-[11px] text-[#64748B] mb-1">
                    Max mo
                  </label>
                  <input
                    id="tenure-max"
                    type="number"
                    min={0}
                    max={72}
                    value={filters.tenureMax}
                    onChange={(e) =>
                      updateFilter('tenureMax', Math.max(0, Math.min(72, Number(e.target.value) || 0)))
                    }
                    className="w-full rounded-md border border-[#E4E7EC] px-2.5 py-1.5 font-mono text-sm tabular-nums text-[#0F172A]"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {[
                  { label: '0–12m', min: 0, max: 12 },
                  { label: '12–36m', min: 12, max: 36 },
                  { label: '36–72m', min: 36, max: 72 },
                  { label: 'All', min: 0, max: 72 },
                ].map((preset) => {
                  const active = filters.tenureMin === preset.min && filters.tenureMax === preset.max;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setFilters((prev) => ({
                          ...prev,
                          tenureMin: preset.min,
                          tenureMax: preset.max,
                        }));
                        setPage(1);
                      }}
                      className={`px-2 py-1 text-xs rounded border transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#E6F2F2] border-[#0F5C5C] text-[#0F5C5C] font-medium'
                          : 'bg-white border-[#E4E7EC] text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Churn Risk Score Range Filter */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-[#0F172A]">
                Churn Risk Score (%)
              </span>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="risk-min" className="block text-[11px] text-[#64748B] mb-1">
                    Min %
                  </label>
                  <input
                    id="risk-min"
                    type="number"
                    min={0}
                    max={100}
                    value={filters.riskMin}
                    onChange={(e) =>
                      updateFilter('riskMin', Math.max(0, Math.min(100, Number(e.target.value) || 0)))
                    }
                    className="w-full rounded-md border border-[#E4E7EC] px-2.5 py-1.5 font-mono text-sm tabular-nums text-[#0F172A]"
                  />
                </div>
                <div>
                  <label htmlFor="risk-max" className="block text-[11px] text-[#64748B] mb-1">
                    Max %
                  </label>
                  <input
                    id="risk-max"
                    type="number"
                    min={0}
                    max={100}
                    value={filters.riskMax}
                    onChange={(e) =>
                      updateFilter('riskMax', Math.max(0, Math.min(100, Number(e.target.value) || 0)))
                    }
                    className="w-full rounded-md border border-[#E4E7EC] px-2.5 py-1.5 font-mono text-sm tabular-nums text-[#0F172A]"
                  />
                </div>
              </div>
              <div className="flex flex-nowrap gap-1.5 pt-0.5">
                {[
                  { label: '65+', min: 65, max: 100 },
                  { label: '35–65', min: 35, max: 65 },
                  { label: '<35', min: 0, max: 35 },
                  { label: 'All', min: 0, max: 100 },
                ].map((preset) => {
                  const active = filters.riskMin === preset.min && filters.riskMax === preset.max;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setFilters((prev) => ({
                          ...prev,
                          riskMin: preset.min,
                          riskMax: preset.max,
                        }));
                        setPage(1);
                      }}
                      className={`px-2 py-1 text-xs rounded border transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#E6F2F2] border-[#0F5C5C] text-[#0F5C5C] font-medium'
                          : 'bg-white border-[#E4E7EC] text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Uplift Segment + Internet Service */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-[#0F172A]">Uplift Segment</span>
              <div className="grid grid-cols-2 gap-1.5">
                {SEGMENT_OPTIONS.map((seg) => {
                  const active = filters.segments.includes(seg);
                  return (
                    <button
                      key={seg}
                      type="button"
                      onClick={() => toggleSegment(seg)}
                      className={`px-2 py-1.5 text-xs rounded border text-left transition-colors truncate ${
                        active
                          ? 'bg-[#E6F2F2] border-[#0F5C5C] text-[#0F5C5C] font-medium'
                          : 'bg-white border-[#E4E7EC] text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      {seg}
                    </button>
                  );
                })}
              </div>
              <div className="pt-1 grid grid-cols-2 gap-1.5">
                <div>
                  <label htmlFor="internet-filter" className="sr-only">
                    Internet Service
                  </label>
                  <select
                    id="internet-filter"
                    value={filters.internetService}
                    onChange={(e) =>
                      updateFilter('internetService', e.target.value as InternetService | 'All')
                    }
                    className="w-full rounded-md border border-[#E4E7EC] bg-white px-2 py-1.5 text-xs text-[#0F172A]"
                  >
                    {INTERNET_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt === 'All' ? 'All tiers' : opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="city-filter" className="sr-only">
                    City circle
                  </label>
                  <select
                    id="city-filter"
                    value={filters.city}
                    onChange={(e) => updateFilter('city', e.target.value)}
                    className="w-full rounded-md border border-[#E4E7EC] bg-white px-2 py-1.5 text-xs text-[#0F172A]"
                  >
                    {cityOptions.map((c) => (
                      <option key={c} value={c}>
                        {c === 'All' ? 'All cities' : c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1 pt-0.5" role="group" aria-label="Payment automation filter">
                {(['All', 'AutoPay', 'Manual'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => updateFilter('autoPayFilter', mode)}
                    className={`px-1.5 py-1 text-[11px] rounded border transition-colors ${
                      filters.autoPayFilter === mode
                        ? 'bg-[#E6F2F2] border-[#0F5C5C] text-[#0F5C5C] font-medium'
                        : 'bg-white border-[#E4E7EC] text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Quiet filtered summary metadata line */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-3 border-t border-[#E4E7EC] text-xs text-[#64748B]">
          <span>
            Showing{' '}
            <strong className="font-mono tabular-nums text-[#0F172A]">
              {filteredCustomers.length.toLocaleString('en-IN')}
            </strong>{' '}
            of {customers.length.toLocaleString('en-IN')} subscribers
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Avg risk{' '}
            <strong className="font-mono tabular-nums text-[#0F172A]">
              {formatPercent(filteredStats.avgRisk)}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Avg tenure{' '}
            <strong className="font-mono tabular-nums text-[#0F172A]">
              {filteredStats.avgTenure.toFixed(1)} mo
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Persuadables{' '}
            <strong className="font-mono tabular-nums text-[#0F5C5C]">
              {filteredStats.persuadables}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Slice revenue at risk{' '}
            <strong className="font-mono tabular-nums text-[#0F172A]">
              {formatINRCompact(filteredStats.revenueAtRiskINR)}
            </strong>
          </span>
        </div>
      </section>

      {/* Customer Data Table */}
      <section className="bg-white border border-[#E4E7EC] rounded-lg overflow-hidden">
        {pageSlice.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              No subscribers match these filters
            </h2>
            <p className="mt-1 text-sm text-[#64748B]">
              Try widening your tenure window, risk score range, or clearing contract filters.
            </p>
            <button
              type="button"
              onClick={handleReset}
              className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-[#0F5C5C] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B4747]"
            >
              Reset all filters
            </button>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#E4E7EC] bg-[#F7F8FA] text-left text-xs font-medium text-[#64748B]">
                    <th className="py-2.5 px-4">Subscriber</th>
                    <th className="py-2.5 px-3">Contract · Service</th>
                    <th className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSort('tenureMonths')}
                        className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                      >
                        Tenure <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSort('monthlyChargesINR')}
                        className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                      >
                        Monthly Bill <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSort('churnProb')}
                        className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                      >
                        Churn Risk <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSort('xLearnerUplift')}
                        className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                      >
                        Uplift <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="py-2.5 px-4">Segment · Offer</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E7EC]">
                  {pageSlice.map((c) => {
                    const uplift =
                      upliftModel === 'x-learner' ? c.xLearnerUplift : c.twoModelUplift;
                    const segment =
                      upliftModel === 'x-learner' ? c.segmentXLearner : c.segmentTwoModel;
                    const assigned = assignmentByCustomerId.get(c.id);
                    return (
                      <tr
                        key={c.id}
                        className="hover:bg-[#F7F8FA] transition-colors cursor-pointer"
                        onClick={() => setSelectedCustomer(c)}
                      >
                        <td className="py-2.5 px-4">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedCustomer(c);
                            }}
                            className="text-left focus-visible:underline"
                          >
                            <div className="font-medium text-[#0F172A]">{c.name}</div>
                            <div className="text-xs text-[#64748B] font-mono">
                              {c.id} · {c.city}
                            </div>
                          </button>
                        </td>
                        <td className="py-2.5 px-3 text-[#475569] whitespace-nowrap">
                          <div>{c.contract}</div>
                          <div className="text-xs text-[#64748B]">{c.internetService}</div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#0F172A] whitespace-nowrap">
                          {c.tenureMonths} mo
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#0F172A] whitespace-nowrap">
                          {formatINR(c.monthlyChargesINR)}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          {renderRiskText(c.churnProb)}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono tabular-nums font-medium whitespace-nowrap ${
                            uplift >= 0.075
                              ? 'text-[#15803D]'
                              : uplift <= -0.025
                              ? 'text-[#B91C1C]'
                              : 'text-[#475569]'
                          }`}
                        >
                          {uplift >= 0 ? '+' : ''}
                          {(uplift * 100).toFixed(1)} pp
                        </td>
                        <td className="py-2.5 px-4 text-xs">
                          <div
                            className={`font-medium ${
                              segment === 'Persuadable'
                                ? 'text-[#0F5C5C]'
                                : segment === 'Sleeping Dog'
                                ? 'text-[#B91C1C]'
                                : segment === 'Lost Cause'
                                ? 'text-[#B45309]'
                                : 'text-[#475569]'
                            }`}
                          >
                            {segment}
                          </div>
                          <div className="text-[#64748B] truncate max-w-[180px]">
                            {assigned ? assigned.offerName : 'Hold / no offer'}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between px-4 py-3 border-t border-[#E4E7EC] text-xs text-[#64748B]">
              <span>
                Page <strong className="font-mono text-[#0F172A]">{safePage}</strong> of{' '}
                <strong className="font-mono text-[#0F172A]">{totalPages}</strong>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E4E7EC] px-2.5 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F7F8FA] disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Previous
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E4E7EC] px-2.5 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F7F8FA] disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Subscriber Detail Slide-over Drawer */}
      {selectedCustomer && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={`Customer profile for ${selectedCustomer.name}`}
        >
          <div
            className="fixed inset-0 bg-slate-900/35"
            onClick={() => setSelectedCustomer(null)}
            aria-hidden="true"
          />
          <div className="relative w-full max-w-md bg-white border-l border-[#E4E7EC] h-full overflow-y-auto p-6 shadow-xl flex flex-col gap-6">
            <div className="flex items-start justify-between gap-4 border-b border-[#E4E7EC] pb-4">
              <div>
                <p className="font-mono text-xs text-[#64748B]">
                  {selectedCustomer.id} · {selectedCustomer.city}
                </p>
                <h2 className="mt-1 font-display text-xl font-bold text-[#0F172A]">
                  {selectedCustomer.name}
                </h2>
                <p className="mt-0.5 text-xs text-[#475569]">
                  {selectedCustomer.contract} · {selectedCustomer.internetService} ·{' '}
                  {selectedCustomer.tenureMonths} months tenure
                </p>
              </div>
              <button
                type="button"
                aria-label="Close customer profile"
                onClick={() => setSelectedCustomer(null)}
                className="rounded-md p-1.5 text-[#64748B] hover:bg-[#F1F3F6] hover:text-[#0F172A]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Key Billing & Risk Stats */}
            <div className="grid grid-cols-2 gap-4">
              <div className="border-b border-[#E4E7EC] pb-3">
                <p className="text-xs text-[#64748B]">Monthly Bill</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#0F172A]">
                  {formatINR(selectedCustomer.monthlyChargesINR)}
                </p>
              </div>
              <div className="border-b border-[#E4E7EC] pb-3">
                <p className="text-xs text-[#64748B]">12m Expected Value</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#0F172A]">
                  {formatINR(selectedCustomer.expectedLtvINR)}
                </p>
              </div>
              <div className="border-b border-[#E4E7EC] pb-3">
                <p className="text-xs text-[#64748B]">Churn Probability</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#B45309]">
                  {formatPercent(selectedCustomer.churnProb)}
                </p>
              </div>
              <div className="border-b border-[#E4E7EC] pb-3">
                <p className="text-xs text-[#64748B]">X-Learner Uplift</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#0F5C5C]">
                  {selectedCustomer.xLearnerUplift >= 0 ? '+' : ''}
                  {(selectedCustomer.xLearnerUplift * 100).toFixed(1)} pp
                </p>
              </div>
            </div>

            {/* Recommended Offer from Optimizer */}
            <div className="bg-[#F7F8FA] border border-[#E4E7EC] rounded-lg p-4">
              <p className="text-xs font-semibold text-[#0F172A]">Recommended Optimizer Action</p>
              {(() => {
                const assign = assignmentByCustomerId.get(selectedCustomer.id);
                if (!assign) {
                  return (
                    <p className="mt-1.5 text-sm text-[#475569]">
                      No offer assigned under current budget & constraints. Classified as{' '}
                      <strong>
                        {upliftModel === 'x-learner'
                          ? selectedCustomer.segmentXLearner
                          : selectedCustomer.segmentTwoModel}
                      </strong>
                      .
                    </p>
                  );
                }
                return (
                  <div className="mt-2 space-y-1.5 text-sm">
                    <p className="font-semibold text-[#0F5C5C]">{assign.offerName}</p>
                    <p className="text-xs text-[#475569]">
                      Discount {formatINR(assign.discountValueINR)} · Fulfillment{' '}
                      {formatINR(assign.offerCostINR)} · Total Cost {formatINR(assign.totalOutlayINR)}
                    </p>
                    <p className="text-xs text-[#15803D] font-mono tabular-nums">
                      Expected Saved Revenue {formatINR(assign.expectedSavedRevenueINR)} (ROI{' '}
                      {assign.expectedRoiPercent >= 0 ? '+' : ''}
                      {assign.expectedRoiPercent.toFixed(0)}%)
                    </p>
                  </div>
                );
              })()}
            </div>

            {/* Interactive What-If Offer Simulator */}
            <div className="border border-[#E4E7EC] rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-[#0F172A]">
                  What-If Offer Simulator
                </h3>
                <span className="font-mono text-[11px] text-[#64748B]">
                  Live CATE test
                </span>
              </div>
              <div>
                <label htmlFor="drawer-sim-offer" className="sr-only">
                  Select offer to simulate
                </label>
                <select
                  id="drawer-sim-offer"
                  value={
                    simOfferId ||
                    assignmentByCustomerId.get(selectedCustomer.id)?.offerId ||
                    activeOffers[0]?.id ||
                    ''
                  }
                  onChange={(e) => setSimOfferId(e.target.value)}
                  className="w-full rounded-md border border-[#E4E7EC] bg-white px-2.5 py-1.5 text-xs text-[#0F172A]"
                >
                  {activeOffers.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} ({formatINR(o.discountValueINR + o.fulfillmentCostINR)})
                    </option>
                  ))}
                </select>
              </div>

              {(() => {
                const chosenOffer =
                  activeOffers.find(
                    (o) =>
                      o.id ===
                      (simOfferId ||
                        assignmentByCustomerId.get(selectedCustomer.id)?.offerId ||
                        activeOffers[0]?.id),
                  ) ?? activeOffers[0];
                if (!chosenOffer) return null;
                const sim = simulateOfferForCustomer(selectedCustomer, chosenOffer, upliftModel);
                return (
                  <div className="space-y-2 text-xs">
                    <div className="grid grid-cols-2 gap-2">
                      <div className="bg-[#F7F8FA] rounded p-2">
                        <p className="text-[#64748B]">Retention Prob.</p>
                        <p className="font-mono font-semibold text-[#0F172A] tabular-nums mt-0.5">
                          {formatPercent(sim.baseRetentionProb)} → {formatPercent(sim.newRetentionProb)}
                        </p>
                      </div>
                      <div className="bg-[#F7F8FA] rounded p-2">
                        <p className="text-[#64748B]">Expected ROI</p>
                        <p
                          className={`font-mono font-semibold tabular-nums mt-0.5 ${
                            sim.expectedRoiPercent >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                          }`}
                        >
                          {sim.expectedRoiPercent >= 0 ? '+' : ''}
                          {sim.expectedRoiPercent}%
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[#475569]">
                      <span>Net Value (12m)</span>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          sim.expectedNetValueINR >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {formatINR(sim.expectedNetValueINR, true)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[#64748B]">
                      <span>Fit affinity {sim.affinity}×</span>
                      <span>
                        {sim.eligibleContract && sim.eligibleSegment
                          ? 'Eligible under rules'
                          : 'Outside default rule'}
                      </span>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Two-Model vs X-Learner Comparison */}
            <div className="grid grid-cols-2 gap-3 text-xs border-t border-[#E4E7EC] pt-4">
              <div>
                <p className="text-[#64748B]">X-Learner CATE</p>
                <p className="font-mono font-semibold text-[#0F5C5C] tabular-nums mt-0.5">
                  {selectedCustomer.xLearnerUplift >= 0 ? '+' : ''}
                  {(selectedCustomer.xLearnerUplift * 100).toFixed(1)} pp · {selectedCustomer.segmentXLearner}
                </p>
              </div>
              <div>
                <p className="text-[#64748B]">Two-Model CATE</p>
                <p className="font-mono font-semibold text-[#2563EB] tabular-nums mt-0.5">
                  {selectedCustomer.twoModelUplift >= 0 ? '+' : ''}
                  {(selectedCustomer.twoModelUplift * 100).toFixed(1)} pp · {selectedCustomer.segmentTwoModel}
                </p>
              </div>
            </div>

            {/* Top Churn Drivers */}
            <div>
              <h3 className="text-xs font-semibold text-[#0F172A] mb-3">
                Top Churn Risk Factors (Additive Log-Odds)
              </h3>
              <div className="space-y-2.5">
                {selectedCustomer.topFactors.map((factor) => {
                  const widthPct = Math.min(100, Math.abs(factor.impact) * 65);
                  const increases = factor.impact > 0;
                  return (
                    <div key={factor.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#475569]">{factor.label}</span>
                        <span
                          className={`font-mono tabular-nums font-medium ${
                            increases ? 'text-[#B91C1C]' : 'text-[#15803D]'
                          }`}
                        >
                          {increases ? '+' : ''}
                          {factor.impact.toFixed(2)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded bg-[#F1F3F6] overflow-hidden">
                        <div
                          className={`h-full rounded ${increases ? 'bg-[#B91C1C]' : 'bg-[#15803D]'}`}
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Usage & Service Telemetry */}
            <div className="border-t border-[#E4E7EC] pt-4">
              <h3 className="text-xs font-semibold text-[#0F172A] mb-3">
                Usage, Billing & Interactions
              </h3>
              <dl className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-xs">
                <div>
                  <dt className="text-[#64748B]">Monthly Data</dt>
                  <dd className="font-mono text-[#0F172A] tabular-nums">{selectedCustomer.dataUsageGB} GB</dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">Support Tickets (6m)</dt>
                  <dd className="font-mono text-[#0F172A] tabular-nums">{selectedCustomer.supportTickets6m}</dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">Dropped Call Rate</dt>
                  <dd className="font-mono text-[#0F172A] tabular-nums">{selectedCustomer.droppedCallRate}%</dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">Late Payments (6m)</dt>
                  <dd className="font-mono text-[#0F172A] tabular-nums">{selectedCustomer.latePayments6m}</dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">Payment Method</dt>
                  <dd className="text-[#0F172A]">{selectedCustomer.paymentMethod}</dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">Total Billed</dt>
                  <dd className="font-mono text-[#0F172A] tabular-nums">
                    {formatINR(selectedCustomer.totalChargesINR)}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
