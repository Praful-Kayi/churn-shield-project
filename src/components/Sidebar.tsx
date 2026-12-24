import React from 'react';
import {
  BarChart3,
  FlaskConical,
  LayoutDashboard,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import type { NavPage } from '../types/domain';

interface SidebarProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  totalCustomers: number;
  activeOffersCount: number;
  runningCampaignsCount: number;
}

const NAV_ITEMS: { id: NavPage; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'models', label: 'Models & Uplift', icon: BarChart3 },
  { id: 'optimizer', label: 'Offer Optimizer', icon: SlidersHorizontal },
  { id: 'campaigns', label: 'Campaigns', icon: FlaskConical },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onNavigate,
  mobileOpen,
  onCloseMobile,
  totalCustomers,
  activeOffersCount,
  runningCampaignsCount,
}) => {
  const handleSelect = (page: NavPage) => {
    onNavigate(page);
    onCloseMobile();
  };

  const renderContent = () => (
    <div className="flex h-full flex-col bg-white border-r border-[#E4E7EC]">
      {/* Brand mark: clean single-line display wordmark */}
      <div className="flex h-16 items-center justify-between px-6 border-b border-[#E4E7EC]">
        <button
          type="button"
          onClick={() => handleSelect('overview')}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none"
        >
          <span
            aria-hidden="true"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#0F5C5C] text-white"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          </span>
          <span className="font-display text-[17px] font-bold tracking-tight text-[#0F172A] whitespace-nowrap">
            ChurnShield
          </span>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="md:hidden rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation links */}
      <nav aria-label="Main navigation" className="flex-1 px-3 py-5 space-y-1">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activePage === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleSelect(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#E6F2F2] text-[#0F5C5C]'
                  : 'text-[#475569] hover:bg-[#F1F3F6] hover:text-[#0F172A]'
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#0F5C5C]' : 'text-[#64748B]'}`} />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Quiet workspace summary footer */}
      <div className="border-t border-[#E4E7EC] px-6 py-4 text-xs text-[#64748B] space-y-2">
        <div className="flex items-center justify-between">
          <span>Subscriber panel</span>
          <span className="font-mono tabular-nums text-[#0F172A] font-medium">
            {totalCustomers.toLocaleString('en-IN')}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span>Active offers</span>
          <span className="font-mono tabular-nums text-[#0F172A] font-medium">
            {activeOffersCount}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span>Running tests</span>
          <span className="font-mono tabular-nums text-[#0F172A] font-medium">
            {runningCampaignsCount}
          </span>
        </div>
        <div className="pt-2 border-t border-[#E4E7EC] flex items-center justify-between">
          <span>Reporting currency</span>
          <span className="font-mono font-medium text-[#0F172A]">INR (₹)</span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="hidden md:flex md:w-[248px] md:shrink-0 md:flex-col md:sticky md:top-0 md:h-screen">
        {renderContent()}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 w-[268px] max-w-[85vw] shadow-xl">
            {renderContent()}
          </aside>
        </div>
      )}
    </>
  );
};
