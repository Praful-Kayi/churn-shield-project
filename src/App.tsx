import { useEffect, useMemo, useState } from 'react';
import { Menu } from 'lucide-react';
import { CampaignsPage } from './components/CampaignsPage';
import { CustomersPage } from './components/CustomersPage';
import { ModelsUpliftPage } from './components/ModelsUpliftPage';
import { OfferOptimizerPage } from './components/OfferOptimizerPage';
import { OverviewPage } from './components/OverviewPage';
import { Sidebar } from './components/Sidebar';
import { InlineBudgetEditor } from './components/InlineBudgetEditor';
import {
  DEFAULT_OPTIMIZER_CONSTRAINTS,
  DEFAULT_RETENTION_OFFERS,
  generateTelcoDataset,
} from './data/telcoDataset';
import type {
  ABCampaign,
  CampaignStatus,
  NavPage,
  OfferAssignment,
  OptimizerConstraints,
  RetentionOffer,
  SavedScenario,
  UpliftModelType,
} from './types/domain';
import { generateSeedCampaigns } from './utils/abTesting';
import { BUDGET_MAX_INR, BUDGET_MIN_INR } from './utils/currency';
import { evaluateModels } from './utils/mlEngine';
import { runOfferOptimization } from './utils/optimizer';
import {
  loadSavedCampaigns,
  loadSavedConstraints,
  loadSavedOffers,
  loadSavedScenarios,
  saveCampaigns,
  saveConstraints,
  saveOffers,
  saveScenarios,
} from './utils/storage';

const PAGE_TITLES: Record<NavPage, string> = {
  overview: 'Overview',
  customers: 'Customers',
  models: 'Models & Uplift',
  optimizer: 'Offer Optimizer',
  campaigns: 'Campaigns',
};

export default function App() {
  const [activePage, setActivePage] = useState<NavPage>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const customers = useMemo(() => generateTelcoDataset(1200, 20261223), []);
  const evaluation = useMemo(() => evaluateModels(customers), [customers]);

  const [offers, setOffers] = useState<RetentionOffer[]>(() =>
    loadSavedOffers(DEFAULT_RETENTION_OFFERS),
  );
  const [constraints, setConstraints] = useState<OptimizerConstraints>(() =>
    loadSavedConstraints(DEFAULT_OPTIMIZER_CONSTRAINTS),
  );
  const [campaigns, setCampaigns] = useState<ABCampaign[]>(() => {
    const initialOffers = loadSavedOffers(DEFAULT_RETENTION_OFFERS);
    const initialConstraints = loadSavedConstraints(DEFAULT_OPTIMIZER_CONSTRAINTS);
    const seeds = generateSeedCampaigns(customers, initialOffers, initialConstraints);
    return loadSavedCampaigns(seeds);
  });
  const [savedScenarios, setSavedScenarios] = useState<SavedScenario[]>(() =>
    loadSavedScenarios([]),
  );

  useEffect(() => {
    saveOffers(offers);
  }, [offers]);

  useEffect(() => {
    saveConstraints(constraints);
  }, [constraints]);

  useEffect(() => {
    saveCampaigns(campaigns);
  }, [campaigns]);

  useEffect(() => {
    saveScenarios(savedScenarios);
  }, [savedScenarios]);

  const optimization = useMemo(
    () => runOfferOptimization(customers, offers, constraints),
    [customers, offers, constraints],
  );

  const assignmentByCustomerId = useMemo(() => {
    const map = new Map<string, OfferAssignment>();
    for (const a of optimization.assignments) {
      map.set(a.customerId, a);
    }
    return map;
  }, [optimization.assignments]);

  const handleModelChange = (model: UpliftModelType) => {
    setConstraints((prev) => ({ ...prev, upliftModel: model }));
  };

  const handleBudgetChange = (budgetINR: number) => {
    const clamped = Math.max(BUDGET_MIN_INR, Math.min(BUDGET_MAX_INR, Math.round(budgetINR)));
    setConstraints((prev) => ({ ...prev, totalBudgetINR: clamped }));
  };

  const handleSaveOffer = (offer: RetentionOffer) => {
    setOffers((prev) => {
      const idx = prev.findIndex((o) => o.id === offer.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = offer;
        return next;
      }
      return [offer, ...prev];
    });
  };

  const handleDeleteOffer = (offerId: string) => {
    setOffers((prev) => prev.filter((o) => o.id !== offerId));
  };

  const handleToggleOfferActive = (offerId: string) => {
    setOffers((prev) =>
      prev.map((o) => (o.id === offerId ? { ...o, active: !o.active } : o)),
    );
  };

  const handleResetOptimizerDefaults = () => {
    setOffers(DEFAULT_RETENTION_OFFERS);
    setConstraints(DEFAULT_OPTIMIZER_CONSTRAINTS);
  };

  const handleCreateCampaign = (campaign: ABCampaign) => {
    setCampaigns((prev) => [campaign, ...prev]);
  };

  const handleUpdateCampaignStatus = (id: string, status: CampaignStatus) => {
    setCampaigns((prev) =>
      prev.map((c) => (c.id === id ? { ...c, status } : c)),
    );
  };

  const handleDeleteCampaign = (id: string) => {
    setCampaigns((prev) => (prev.length > 1 ? prev.filter((c) => c.id !== id) : prev));
  };

  const handleSaveScenario = (name: string) => {
    const snapshot: SavedScenario = {
      id: `sc-${Date.now()}`,
      name,
      createdAt: new Date().toISOString(),
      constraints: { ...constraints },
      budgetUsedINR: optimization.budgetUsedINR,
      customersTargeted: optimization.customersTargeted,
      expectedRetainedCustomers: optimization.expectedRetainedCustomers,
      expectedIncrementalRevenueINR: optimization.expectedIncrementalRevenueINR,
      netIncrementalValueINR: optimization.netIncrementalValueINR,
      portfolioRoiPercent: optimization.portfolioRoiPercent,
      avgCostPerTargetedINR: optimization.avgCostPerTargetedINR,
    };
    setSavedScenarios((prev) => [snapshot, ...prev]);
  };

  const handleLoadScenario = (scenario: SavedScenario) => {
    setConstraints({ ...scenario.constraints });
  };

  const handleDeleteScenario = (scenarioId: string) => {
    setSavedScenarios((prev) => prev.filter((s) => s.id !== scenarioId));
  };

  const activeOffersCount = offers.filter((o) => o.active).length;
  const runningCampaignsCount = campaigns.filter((c) => c.status === 'Running').length;

  return (
    <div className="min-h-screen flex bg-[#F7F8FA] text-[#0F172A]">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        totalCustomers={customers.length}
        activeOffersCount={activeOffersCount}
        runningCampaignsCount={runningCampaignsCount}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Single-row Top Header Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-[#E4E7EC] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden rounded-md p-2 text-[#475569] hover:bg-[#F1F3F6] hover:text-[#0F172A]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="text-[#64748B] hidden sm:inline whitespace-nowrap">
                ChurnShield
              </span>
              <span className="text-[#CBD5E1] hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-display font-semibold text-[#0F172A] truncate">
                {PAGE_TITLES[activePage]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 text-xs text-[#64748B]">
            <InlineBudgetEditor
              id="header-budget-editor"
              prefix="Budget:"
              hidePrefixOnMobile
              value={constraints.totalBudgetINR}
              onChange={handleBudgetChange}
              ariaLabel="Edit campaign budget in INR"
            />
            <button
              type="button"
              onClick={() =>
                setActivePage(activePage === 'campaigns' ? 'optimizer' : 'campaigns')
              }
              className="rounded-md border border-[#E4E7EC] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F7F8FA] transition-colors whitespace-nowrap"
            >
              {activePage === 'campaigns' ? 'Tune Budget' : 'View Reports'}
            </button>
          </div>
        </header>

        {/* Main content viewport */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {activePage === 'overview' && (
            <OverviewPage
              customers={customers}
              evaluation={evaluation}
              optimization={optimization}
              campaigns={campaigns}
              upliftModel={constraints.upliftModel}
              totalBudgetINR={constraints.totalBudgetINR}
              onQuickBudgetChange={handleBudgetChange}
              onNavigate={setActivePage}
            />
          )}

          {activePage === 'customers' && (
            <CustomersPage
              customers={customers}
              offers={offers}
              upliftModel={constraints.upliftModel}
              assignmentByCustomerId={assignmentByCustomerId}
              onModelChange={handleModelChange}
            />
          )}

          {activePage === 'models' && (
            <ModelsUpliftPage
              customers={customers}
              evaluation={evaluation}
              upliftModel={constraints.upliftModel}
              onModelChange={handleModelChange}
            />
          )}

          {activePage === 'optimizer' && (
            <OfferOptimizerPage
              customers={customers}
              offers={offers}
              constraints={constraints}
              optimization={optimization}
              savedScenarios={savedScenarios}
              onChangeConstraints={setConstraints}
              onSaveOffer={handleSaveOffer}
              onDeleteOffer={handleDeleteOffer}
              onToggleOfferActive={handleToggleOfferActive}
              onResetDefaults={handleResetOptimizerDefaults}
              onSaveScenario={handleSaveScenario}
              onLoadScenario={handleLoadScenario}
              onDeleteScenario={handleDeleteScenario}
            />
          )}

          {activePage === 'campaigns' && (
            <CampaignsPage
              customers={customers}
              offers={offers}
              constraints={constraints}
              campaigns={campaigns}
              onCreateCampaign={handleCreateCampaign}
              onUpdateCampaignStatus={handleUpdateCampaignStatus}
              onDeleteCampaign={handleDeleteCampaign}
            />
          )}
        </main>
      </div>
    </div>
  );
}
