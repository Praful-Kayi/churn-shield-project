import type { CustomerFilterState, CustomerRecord, UpliftModelType } from '../types/domain';

export const DEFAULT_CUSTOMER_FILTERS: CustomerFilterState = {
  search: '',
  contracts: [],
  segments: [],
  tenureMin: 0,
  tenureMax: 72,
  riskMin: 0,
  riskMax: 100,
  internetService: 'All',
  city: 'All',
  autoPayFilter: 'All',
  sortField: 'churnProb',
  sortDir: 'desc',
};

export function hasActiveCustomerFilters(filters: CustomerFilterState): boolean {
  return (
    filters.search.trim().length > 0 ||
    filters.contracts.length > 0 ||
    filters.segments.length > 0 ||
    filters.tenureMin > 0 ||
    filters.tenureMax < 72 ||
    filters.riskMin > 0 ||
    filters.riskMax < 100 ||
    filters.internetService !== 'All' ||
    filters.city !== 'All' ||
    filters.autoPayFilter !== 'All'
  );
}

export function countActiveCustomerFilters(filters: CustomerFilterState): number {
  let count = 0;
  if (filters.contracts.length > 0) count += 1;
  if (filters.segments.length > 0) count += 1;
  if (filters.tenureMin > 0 || filters.tenureMax < 72) count += 1;
  if (filters.riskMin > 0 || filters.riskMax < 100) count += 1;
  if (filters.internetService !== 'All') count += 1;
  if (filters.city !== 'All') count += 1;
  if (filters.autoPayFilter !== 'All') count += 1;
  return count;
}

export function filterAndSortCustomers(
  customers: CustomerRecord[],
  filters: CustomerFilterState,
  upliftModel: UpliftModelType = 'x-learner',
): CustomerRecord[] {
  const query = filters.search.trim().toLowerCase();
  const minRisk = Math.min(filters.riskMin, filters.riskMax) / 100;
  const maxRisk = Math.max(filters.riskMin, filters.riskMax) / 100;
  const minTenure = Math.min(filters.tenureMin, filters.tenureMax);
  const maxTenure = Math.max(filters.tenureMin, filters.tenureMax);

  const filtered = customers.filter((c) => {
    if (query) {
      const hay = `${c.id} ${c.name} ${c.city} ${c.contract} ${c.internetService}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }

    if (filters.contracts.length > 0 && !filters.contracts.includes(c.contract)) {
      return false;
    }

    const segment = upliftModel === 'x-learner' ? c.segmentXLearner : c.segmentTwoModel;
    if (filters.segments.length > 0 && !filters.segments.includes(segment)) {
      return false;
    }

    if (filters.internetService !== 'All' && c.internetService !== filters.internetService) {
      return false;
    }

    if (filters.city !== 'All' && c.city !== filters.city) {
      return false;
    }

    if (filters.autoPayFilter === 'AutoPay' && !c.autoPay) {
      return false;
    }
    if (filters.autoPayFilter === 'Manual' && c.autoPay) {
      return false;
    }

    if (c.tenureMonths < minTenure || c.tenureMonths > maxTenure) {
      return false;
    }

    if (c.churnProb < minRisk || c.churnProb > maxRisk) {
      return false;
    }

    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    let valA = 0;
    let valB = 0;

    switch (filters.sortField) {
      case 'churnProb':
        valA = a.churnProb;
        valB = b.churnProb;
        break;
      case 'xLearnerUplift':
        valA = upliftModel === 'x-learner' ? a.xLearnerUplift : a.twoModelUplift;
        valB = upliftModel === 'x-learner' ? b.xLearnerUplift : b.twoModelUplift;
        break;
      case 'tenureMonths':
        valA = a.tenureMonths;
        valB = b.tenureMonths;
        break;
      case 'monthlyChargesINR':
        valA = a.monthlyChargesINR;
        valB = b.monthlyChargesINR;
        break;
      case 'expectedLtvINR':
        valA = a.expectedLtvINR;
        valB = b.expectedLtvINR;
        break;
      case 'supportTickets6m':
        valA = a.supportTickets6m;
        valB = b.supportTickets6m;
        break;
      default:
        valA = a.churnProb;
        valB = b.churnProb;
    }

    return filters.sortDir === 'desc' ? valB - valA : valA - valB;
  });

  return sorted;
}
