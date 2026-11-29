import { useState, type ReactNode } from 'react';
import { NavLink, useLocation, Link } from 'react-router-dom';
import {
  Activity,
  Bot,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Home,
  LayoutDashboard,
  Leaf,
  MapPin,
  Menu,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  Wind,
  X,
} from 'lucide-react';
import { NAV_ITEMS, DATA_ATTRIBUTION } from '@/lib/constants';
import { getAqiScaleShortLabel } from '@/calculations/aqi-scales';
import { useAppState } from '@/app/providers/AppContext';
import { Badge } from '@/components/ui';

const NAV_ICONS: Record<string, typeof LayoutDashboard> = {
  overview: LayoutDashboard,
  'air-quality': Activity,
  smartday: CalendarClock,
  family: ShieldCheck,
  'indoor-air': Home,
  sustainability: Leaf,
  assistant: Bot,
  community: Users,
  settings: Settings,
};

const MOBILE_PRIMARY_IDS = new Set(['overview', 'air-quality', 'smartday', 'assistant']);

function BrandMark({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <Link
      to="/"
      className="flex items-center gap-2.5 rounded-xl px-1 py-1 text-slate-900 dark:text-slate-50 focus-visible:outline-emerald-500"
    >
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-slate-950 shadow-sm">
        <Wind className="h-5 w-5" aria-hidden="true" />
      </div>
      {!collapsed ? (
        <div className="min-w-0">
          <div className="text-sm font-bold tracking-tight leading-none">BreatheWise AI</div>
          <div className="mt-1 text-[11px] font-medium text-teal-600 dark:text-teal-400 leading-none">
            Environmental Intelligence
          </div>
        </div>
      ) : null}
    </Link>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { pathname } = useLocation();
  const { theme, toggleTheme, location, household } = useAppState();

  const activeNav = NAV_ITEMS.find((item) => item.path === pathname) ?? NAV_ITEMS[0];
  const mobilePrimaryItems = NAV_ITEMS.filter((item) => MOBILE_PRIMARY_IDS.has(item.id));

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-emerald-500 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-slate-950"
      >
        Skip to main content
      </a>

      {/* Desktop Sidebar */}
      <aside
        aria-label="Primary navigation"
        className={[
          'hidden lg:flex lg:flex-col lg:shrink-0 lg:sticky lg:top-0 lg:h-screen lg:overflow-hidden border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-all duration-200',
          sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-[260px]',
        ].join(' ')}
      >
        <div className="flex h-16 shrink-0 items-center justify-between px-4 border-b border-[var(--border-subtle)]">
          <BrandMark collapsed={sidebarCollapsed} />
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand navigation sidebar' : 'Collapse navigation sidebar'}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/60 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <nav className="flex-1 min-h-0 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = NAV_ICONS[item.id] ?? LayoutDashboard;
            return (
              <NavLink
                key={item.id}
                to={item.path}
                end={item.path === '/'}
                title={sidebarCollapsed ? item.label : undefined}
                className={({ isActive }) =>
                  [
                    'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 border border-emerald-500/25'
                      : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100 border border-transparent',
                    sidebarCollapsed ? 'justify-center px-2' : '',
                  ].join(' ')
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {!sidebarCollapsed ? <span className="truncate">{item.label}</span> : null}
              </NavLink>
            );
          })}
        </nav>

        {!sidebarCollapsed ? (
          <div className="shrink-0 border-t border-[var(--border-subtle)] p-4 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            <p className="font-medium text-slate-700 dark:text-slate-300">Data Provenance Policy</p>
            <p className="mt-1">{DATA_ATTRIBUTION.openMeteo}</p>
          </div>
        ) : null}
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0">
        {/* Top Context Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
              className="lg:hidden flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-semibold tracking-tight truncate">
                {activeNav.label}
              </h1>
              <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 truncate">
                {activeNav.description}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/settings"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500/40 transition-colors"
              title="Configure location in Settings"
            >
              <MapPin className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
              <span>{location ? location.name : 'No location set'}</span>
            </Link>

            <Link to="/settings" aria-label="Active AQI scale setting">
              <Badge tone="teal">{getAqiScaleShortLabel(household.preferredAqiScale)}</Badge>
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-slate-700 dark:text-slate-200 hover:border-emerald-500/40 cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4 text-slate-700" aria-hidden="true" />
              )}
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main id="main-content" className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-7xl w-full mx-auto">
          {children}
        </main>

        <footer className="border-t border-[var(--border-subtle)] px-4 pt-4 pb-20 lg:pb-4 sm:px-6 lg:px-8 text-xs text-slate-500 dark:text-slate-400 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <span>{DATA_ATTRIBUTION.medicalDisclaimer}</span>
          <span>{DATA_ATTRIBUTION.openMeteo}</span>
        </footer>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen ? (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-[var(--bg-surface)] border-r border-[var(--border-subtle)] p-4">
            <div className="flex items-center justify-between pb-4 border-b border-[var(--border-subtle)]">
              <BrandMark />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/60 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <nav className="mt-4 flex-1 overflow-y-auto space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = NAV_ICONS[item.id] ?? LayoutDashboard;
                return (
                  <NavLink
                    key={item.id}
                    to={item.path}
                    end={item.path === '/'}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      [
                        'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                        isActive
                          ? 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                          : 'text-slate-600 hover:bg-slate-200/60 dark:text-slate-400 dark:hover:bg-slate-800/70',
                      ].join(' ')
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </div>
        </div>
      ) : null}

      {/* Mobile Bottom Quick Bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="fixed bottom-0 inset-x-0 z-50 flex lg:hidden items-center justify-around border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md pl-2 pr-14 py-1.5"
      >
        {mobilePrimaryItems.map((item) => {
          const Icon = NAV_ICONS[item.id] ?? LayoutDashboard;
          return (
            <NavLink
              key={item.id}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) =>
                [
                  'flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[11px] font-medium transition-colors',
                  isActive
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400',
                ].join(' ')
              }
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{item.shortLabel}</span>
            </NavLink>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="More navigation pages"
          className="flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 cursor-pointer"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}
