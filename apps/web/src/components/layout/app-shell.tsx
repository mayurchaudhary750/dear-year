'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  BookMarked,
  BookOpen,
  Calendar,
  CheckSquare,
  ChevronDown,
  Clock,
  Dumbbell,
  GraduationCap,
  Home,
  LayoutGrid,
  LogOut,
  Plus,
  Settings,
  Share2,
  Target,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { daysInYear, type OptionalModuleKey } from '@life-tracker/shared-types';
import { BrandMark } from '@/components/shared/brand-mark';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { authApi } from '@/features/auth/api';
import { useAuth } from '@/features/auth/auth-context';
import { getApiErrorMessage } from '@/lib/api-client';
import { cn } from '@/lib/utils';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  group: 'core' | 'life' | 'reflect';
  moduleKey?: OptionalModuleKey;
  moduleKeys?: OptionalModuleKey[];
  ready?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Today', href: '/dashboard', icon: Home, group: 'core', ready: true },
  { label: 'Year', href: '/calendar', icon: Calendar, group: 'core', ready: true },
  { label: 'Habits', href: '/habits', icon: CheckSquare, group: 'core', moduleKey: 'habits', ready: true },
  { label: 'Goals', href: '/goals', icon: Target, group: 'core', moduleKey: 'goals', ready: true },
  { label: 'Journal', href: '/journal', icon: BookOpen, group: 'core', moduleKey: 'journal', ready: true },
  { label: 'Wellness', href: '/wellness', icon: Dumbbell, group: 'life', moduleKeys: ['mood', 'fitness'], ready: true },
  { label: 'Finance', href: '/finance', icon: Wallet, group: 'life', moduleKey: 'finance', ready: true },
  { label: 'Learning', href: '/learning', icon: GraduationCap, group: 'life', moduleKey: 'learning', ready: true },
  { label: 'Countdowns', href: '/countdowns', icon: Clock, group: 'life', moduleKey: 'countdowns', ready: true },
  { label: 'Analytics', href: '/analytics', icon: BarChart3, group: 'reflect', ready: true },
  { label: 'Wrapped', href: '/wrapped', icon: BookMarked, group: 'reflect', moduleKey: 'wrapped', ready: true },
  { label: 'Share Cards', href: '/share', icon: Share2, group: 'reflect', moduleKey: 'sharing', ready: true },
];

const AVAILABLE_YEARS = [2026, 2027, 2028];

export function AppShell({
  activeYear,
  enabledModules,
  onYearChange,
  onQuickCapture,
  children,
}: {
  activeYear: number;
  enabledModules?: OptionalModuleKey[];
  onYearChange?: (year: number) => void;
  onQuickCapture?: () => void;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, refreshUser } = useAuth();
  const [moreOpen, setMoreOpen] = React.useState(false);
  const isSecondaryRoute = React.useMemo(
    () =>
      NAV_ITEMS.some(
        (item) =>
          item.group !== 'core' &&
          (pathname === item.href || pathname.startsWith(`${item.href}/`)),
      ),
    [pathname],
  );
  const [toolsExpanded, setToolsExpanded] = React.useState(isSecondaryRoute);
  React.useEffect(() => {
    if (isSecondaryRoute) setToolsExpanded(true);
  }, [isSecondaryRoute]);
  const availableYears = React.useMemo(
    () => Array.from(new Set([...AVAILABLE_YEARS, activeYear])).sort((a, b) => a - b),
    [activeYear],
  );
  const [yearMenuOpen, setYearMenuOpen] = React.useState(false);
  const yearMenuRef = React.useRef<HTMLDivElement | null>(null);

  const handleYearSelect = React.useCallback(
    async (y: number) => {
      onYearChange?.(y);
      if (!user || y === user.preferences?.activeTrackingYear) return;
      try {
        await authApi.updatePreferences({ activeTrackingYear: y });
        await refreshUser(true);
      } catch (err) {
        toast.error(getApiErrorMessage(err));
      }
    },
    [onYearChange, user, refreshUser],
  );

  React.useEffect(() => {
    if (!yearMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (yearMenuRef.current && !yearMenuRef.current.contains(e.target as Node)) {
        setYearMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setYearMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [yearMenuOpen]);

  const visibleNavItems = React.useMemo(() => {
    if (!enabledModules) return NAV_ITEMS;
    return NAV_ITEMS.filter((item) => {
      if (item.moduleKey) return enabledModules.includes(item.moduleKey);
      if (item.moduleKeys) return item.moduleKeys.some((k) => enabledModules.includes(k));
      return true;
    });
  }, [enabledModules]);

  const coreNavItems = React.useMemo(
    () => visibleNavItems.filter((item) => item.group === 'core'),
    [visibleNavItems],
  );
  const secondaryNavItems = React.useMemo(
    () => visibleNavItems.filter((item) => item.group !== 'core'),
    [visibleNavItems],
  );

  const mobilePrimaryItems = React.useMemo(
    () =>
      [
        { label: 'Today', href: '/dashboard', icon: Home },
        { label: 'Year', href: '/calendar', icon: Calendar },
        { label: 'Habits', href: '/habits', icon: CheckSquare, moduleKey: 'habits' as OptionalModuleKey },
        { label: 'Journal', href: '/journal', icon: BookOpen, moduleKey: 'journal' as OptionalModuleKey },
      ].filter((item) => !item.moduleKey || !enabledModules || enabledModules.includes(item.moduleKey)),
    [enabledModules],
  );

  const renderNavLink = (item: NavItem, compact = false) => {
    const Icon = item.icon;
    const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
    return (
      <Link
        key={item.href}
        href={item.href}
        className={cn(
          'relative flex items-center justify-between rounded-[9px] px-3 transition-colors',
          compact ? 'py-1.5 text-[12.5px] font-medium' : 'py-2.5 text-[13.5px] font-medium',
          isActive
            ? 'bg-surface text-ink shadow-card'
            : 'text-ink-secondary hover:bg-subtle/80 hover:text-ink',
        )}
      >
        {isActive && (
          <span
            aria-hidden="true"
            className="absolute left-0 top-1/2 h-4 w-[2.5px] -translate-y-1/2 rounded-full bg-ribbon"
          />
        )}
        <span className="flex items-center gap-2.5">
          <Icon
            className={cn('h-4 w-4 shrink-0', isActive ? 'text-accent' : 'text-ink-muted')}
            strokeWidth={isActive ? 1.9 : 1.6}
          />
          {item.label}
        </span>
      </Link>
    );
  };

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      {/* Desktop Minimal Editorial Rail */}
      <aside className="hidden lg:flex lg:w-[236px] lg:shrink-0 lg:flex-col lg:border-r lg:border-border lg:bg-sidebar lg:sticky lg:top-0 lg:h-screen">
        <div className="flex h-[72px] items-center px-5">
          <Link href="/">
            <BrandMark year={activeYear} />
          </Link>
        </div>

        {/* Year Switcher */}
        <div ref={yearMenuRef} className="relative px-4 pb-5">
          <button
            type="button"
            onClick={() => setYearMenuOpen((o) => !o)}
            aria-expanded={yearMenuOpen}
            aria-haspopup="menu"
            className="flex w-full items-center justify-between rounded-control border border-border-strong/80 bg-surface/90 px-3 py-2 font-mono text-[11px] font-medium text-ink transition-colors hover:border-ink/40"
          >
            <span className="flex items-center gap-2 tabular-nums">
              <span className="h-1.5 w-1.5 rounded-full bg-ribbon" aria-hidden="true" />
              Tracking {activeYear}
              <span className="text-ink-muted">· {daysInYear(activeYear)}d</span>
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.7} />
          </button>

          {yearMenuOpen && (
            <div role="menu" aria-label="Select tracking year" className="absolute left-4 right-4 top-[calc(100%-12px)] z-30 rounded-[12px] border border-border bg-surface p-1.5 shadow-popover">
              {availableYears.map((y) => (
                <button
                  key={y}
                  type="button"
                  role="menuitemradio"
                  aria-checked={y === activeYear}
                  onClick={() => {
                    setYearMenuOpen(false);
                    void handleYearSelect(y);
                  }}
                  className={cn(
                    'flex w-full items-center justify-between rounded-[8px] px-2.5 py-2 font-mono text-[11px] font-medium tabular-nums transition-colors',
                    y === activeYear
                      ? 'bg-accent-soft text-accent-soft-ink'
                      : 'text-ink-secondary hover:bg-subtle hover:text-ink',
                  )}
                >
                  <span>{y}</span>
                  <span className="opacity-75">
                    {daysInYear(y)}d{daysInYear(y) === 366 ? ' · Leap' : ''}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-3 pb-4">
          <div className="space-y-1">
            <p className="px-3 pb-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-ink-muted">
              Essential
            </p>
            {coreNavItems.map((item) => renderNavLink(item))}
          </div>

          {secondaryNavItems.length > 0 && (
            <div className="mt-6 border-t border-border/80 pt-4">
              <button
                type="button"
                aria-expanded={toolsExpanded}
                onClick={() => setToolsExpanded((open) => !open)}
                className="flex w-full items-center justify-between rounded-[8px] px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-ink-muted transition-colors hover:text-ink"
              >
                <span>More tools</span>
                <ChevronDown
                  className={cn(
                    'h-3.5 w-3.5 transition-transform duration-150',
                    toolsExpanded && 'rotate-180',
                  )}
                  strokeWidth={1.7}
                />
              </button>
              {toolsExpanded && (
                <div className="mt-1.5 space-y-0.5">
                  {secondaryNavItems.map((item) => renderNavLink(item, true))}
                </div>
              )}
            </div>
          )}
        </nav>

        <div className="border-t border-border p-3 space-y-1">
          {onQuickCapture && (
            <Button
              size="sm"
              onClick={onQuickCapture}
              className="mb-1.5 w-full justify-between text-xs font-medium"
            >
              <span className="flex items-center gap-2">
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                Check in
              </span>
              <span className="font-mono text-[10px] opacity-80">⌘K</span>
            </Button>
          )}
          <Link
            href="/settings"
            className={cn(
              'flex items-center justify-between rounded-[9px] px-3 py-2 text-[13px] font-medium transition-colors',
              pathname.startsWith('/settings')
                ? 'bg-surface text-ink shadow-card'
                : 'text-ink-secondary hover:bg-subtle/80 hover:text-ink',
            )}
          >
            <span className="flex items-center gap-2.5">
              <Settings className="h-4 w-4 text-ink-muted" strokeWidth={1.65} />
              Settings
            </span>
          </Link>
          {user && (
            <button
              type="button"
              onClick={async () => {
                try {
                  await logout();
                } finally {
                  router.replace('/login');
                }
              }}
              className="flex w-full items-center gap-2.5 rounded-[9px] px-3 py-2 text-[13px] font-medium text-ink-secondary transition-colors hover:bg-subtle/80 hover:text-ink"
            >
              <LogOut className="h-4 w-4 text-ink-muted" strokeWidth={1.65} />
              Sign out
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-x-clip">
        {/* Mobile / Tablet Sticky Top Header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-canvas/95 px-4 backdrop-blur lg:hidden">
          <Link href="/">
            <BrandMark year={activeYear} />
          </Link>
          <div className="flex items-center gap-2">
            <div className="relative inline-flex h-8 items-center gap-1.5 rounded-full border border-border-strong/80 bg-surface px-3 font-mono text-[11px] font-medium text-ink tabular-nums focus-within:ring-2 focus-within:ring-accent/40">
              <span className="h-1.5 w-1.5 rounded-full bg-ribbon" aria-hidden="true" />
              <span>{activeYear}</span>
              <ChevronDown
                aria-hidden="true"
                className="h-3 w-3 text-ink-muted"
                strokeWidth={1.7}
              />
              <select
                aria-label="Select tracking year"
                value={activeYear}
                onChange={(e) => void handleYearSelect(Number(e.target.value))}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y} ({daysInYear(y)}d)
                  </option>
                ))}
              </select>
            </div>
            {onQuickCapture && (
              <Button size="icon" variant="default" aria-label="Quick check-in" onClick={onQuickCapture} className="h-8 w-8 rounded-full">
                <Plus className="h-4 w-4" strokeWidth={2} />
              </Button>
            )}
          </div>
        </header>

        <main className="isolate mx-auto w-full max-w-app flex-1 overflow-x-clip px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-14 lg:pt-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-50 flex h-[66px] items-center justify-around border-t border-border bg-surface/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        {mobilePrimaryItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'relative flex min-h-[48px] min-w-[58px] flex-col items-center justify-center gap-0.5 rounded-[10px] px-2 text-[10.5px] font-medium transition-colors',
                isActive ? 'text-accent' : 'text-ink-muted',
              )}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-1 h-[2px] w-5 rounded-full bg-ribbon"
                />
              )}
              <Icon className="h-[19px] w-[19px]" strokeWidth={isActive ? 2 : 1.6} />
              <span>{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          aria-expanded={moreOpen}
          aria-haspopup="dialog"
          onClick={() => setMoreOpen(true)}
          className="flex min-h-[48px] min-w-[58px] flex-col items-center justify-center gap-0.5 rounded-[10px] px-2 text-[10.5px] font-medium text-ink-muted"
        >
          <LayoutGrid className="h-[19px] w-[19px]" strokeWidth={1.6} />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile More Dialog (focus trap, Escape close, Sign out) */}
      <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
        <DialogContent className="max-h-[82vh] overflow-y-auto p-5 sm:max-w-md lg:hidden">
          <DialogHeader className="mb-3 text-left">
            <DialogTitle className="font-display text-lg font-medium text-ink">
              Workspace
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {coreNavItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMoreOpen(false)}
                    className="flex min-h-[46px] items-center gap-2.5 rounded-control border border-border bg-canvas px-3 py-2.5 text-xs font-medium text-ink"
                  >
                    <Icon className="h-4 w-4 text-accent" strokeWidth={1.65} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
            {secondaryNavItems.length > 0 && (
              <div>
                <p className="mb-2 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-ink-muted">
                  More tools
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {secondaryNavItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMoreOpen(false)}
                        className="flex min-h-[44px] items-center gap-2.5 rounded-control border border-border/80 bg-subtle/50 px-3 py-2 text-xs font-medium text-ink-secondary"
                      >
                        <Icon className="h-4 w-4 text-ink-muted" strokeWidth={1.65} />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
            <Link
              href="/settings"
              onClick={() => setMoreOpen(false)}
              className="flex min-h-[44px] items-center gap-2.5 rounded-control border border-border bg-canvas px-3 py-2.5 text-xs font-medium text-ink"
            >
              <Settings className="h-4 w-4 text-accent" strokeWidth={1.65} />
              <span>Settings</span>
            </Link>
          </div>
          {user && (
            <button
              type="button"
              onClick={async () => {
                setMoreOpen(false);
                try {
                  await logout();
                } finally {
                  router.replace('/login');
                }
              }}
              className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-control border border-border bg-subtle px-3 py-2.5 text-xs font-medium text-ink"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.65} />
              <span>Sign out</span>
            </button>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
