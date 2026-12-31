'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BookOpen,
  CalendarCheck2,
  Check,
  CheckSquare,
  Clock,
  Flame,
  Plus,
  SkipForward,
  Star,
  Target,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  DEFAULT_LAUNCH_YEAR,
  MAX_TRACKING_YEAR,
  MIN_TRACKING_YEAR,
  type LocalDateString,
  type OptionalModuleKey,
} from '@life-tracker/shared-types';
import { AppShell } from '@/components/layout/app-shell';
import { AnnualHeatmap } from '@/components/shared/annual-heatmap';
import { DailyThoughtWidget } from '@/components/shared/daily-thought-widget';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
import { StatCard } from '@/components/shared/stat-card';
import { YearProgressBanner } from '@/components/shared/year-progress-banner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/features/auth/auth-context';
import { analyticsApi, type AnalyticsMonthlyDto } from '@/features/analytics/api';
import { calendarApi } from '@/features/calendar/api';
import { habitsApi } from '@/features/habits/api';
import { dashboardApi, type DashboardResponse } from '@/features/dashboard/api';
import { mapHeatmapToSeries } from '@/features/dashboard/heatmap-mapper';
import { MonthlyPerformanceChart } from '@/features/dashboard/monthly-performance-chart';
import { QuickCheckinDialog } from '@/features/dashboard/quick-checkin-dialog';
import { getApiErrorMessage, getApiErrorRequestId } from '@/lib/api-client';
import { cn, formatReadableDate, formatShortDate, getMonthShortLabel } from '@/lib/utils';

export function DashboardView({ initialYear }: { initialYear?: number }) {
  const router = useRouter();
  const { user } = useAuth();
  const defaultYear =
    initialYear && initialYear >= MIN_TRACKING_YEAR && initialYear <= MAX_TRACKING_YEAR
      ? initialYear
      : (user?.preferences?.activeTrackingYear ?? DEFAULT_LAUNCH_YEAR);

  const [activeYear, setActiveYear] = React.useState(defaultYear);
  const [data, setData] = React.useState<DashboardResponse | null>(null);
  const [monthly, setMonthly] = React.useState<AnalyticsMonthlyDto | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const [checkinOpen, setCheckinOpen] = React.useState(false);
  const [showTrends, setShowTrends] = React.useState(false);
  const [busyHabitId, setBusyHabitId] = React.useState<string | null>(null);
  const reqIdRef = React.useRef(0);

  React.useEffect(() => {
    if (initialYear && initialYear >= MIN_TRACKING_YEAR && initialYear <= MAX_TRACKING_YEAR) {
      setActiveYear(initialYear);
    } else if (user?.preferences?.activeTrackingYear) {
      setActiveYear(user.preferences.activeTrackingYear);
    }
  }, [initialYear, user?.preferences?.activeTrackingYear]);

  const loadDashboard = React.useCallback(async (year: number) => {
    const reqId = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const [dash, monthlyData] = await Promise.all([
        dashboardApi.get(year),
        analyticsApi.monthly(year),
      ]);
      if (reqId !== reqIdRef.current) return;
      setData(dash);
      setMonthly(monthlyData);
    } catch (err) {
      if (reqId !== reqIdRef.current) return;
      setError(err);
    } finally {
      if (reqId === reqIdRef.current) setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadDashboard(activeYear);
  }, [activeYear, loadDashboard]);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCheckinOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const enabledModules = data?.enabledModules;
  const hasModule = (key: OptionalModuleKey) => !enabledModules || enabledModules.includes(key);

  const handleToggleHabit = async (habitId: string, hasLogToClear: boolean) => {
    if (!data || busyHabitId === habitId) return;
    setBusyHabitId(habitId);
    try {
      if (hasLogToClear) {
        await habitsApi.deleteLog(habitId, data.todayLocal);
      } else {
        await habitsApi.upsertLog(habitId, data.todayLocal, { status: 'COMPLETED' });
      }
      await loadDashboard(activeYear);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusyHabitId(null);
    }
  };

  const handleSkipHabit = async (habitId: string, currentlySkipped: boolean) => {
    if (!data || busyHabitId === habitId) return;
    setBusyHabitId(habitId);
    try {
      if (currentlySkipped) {
        await habitsApi.deleteLog(habitId, data.todayLocal);
      } else {
        await habitsApi.upsertLog(habitId, data.todayLocal, { status: 'SKIPPED' });
        toast.info('Skipped for today. Won’t break your streak.');
      }
      await loadDashboard(activeYear);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusyHabitId(null);
    }
  };

  const handleSaveCheckin = async (entry: { moodScore: number; highlight: string; note: string }) => {
    if (!data) return;
    try {
      await calendarApi.upsertDay(data.todayLocal, {
        highlight: entry.highlight || null,
        reflection: entry.note || null,
        dayRating: entry.moodScore,
        markCheckedIn: true,
      });
      await loadDashboard(activeYear);
      toast.success('Daily check-in saved.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
      throw err;
    }
  };

  const heatmapSeries = React.useMemo(
    () => (data ? mapHeatmapToSeries(data.heatmap) : null),
    [data],
  );

  const chartPoints = React.useMemo(
    () =>
      monthly
        ? monthly.months.map((m) => ({
            month: getMonthShortLabel(m.month),
            habitsPct: m.habitsCompletionPct,
            moodAvg: m.moodAvg,
            journalEntries: m.journalEntries,
            learningHours: m.learningHours,
          }))
        : [],
    [monthly],
  );

  return (
    <AppShell
      activeYear={activeYear}
      enabledModules={enabledModules}
      onYearChange={(y) => {
        setActiveYear(y);
        router.replace(`/dashboard?year=${y}`, { scroll: false });
      }}
      onQuickCapture={() => setCheckinOpen(true)}
    >
      {loading && !data ? (
        <div className="space-y-6">
          <Skeleton className="h-12 w-64" />
          <Skeleton className="h-44 w-full rounded-card" />
          <Skeleton className="h-56 w-full rounded-card" />
        </div>
      ) : error ? (
        <ErrorState
          title="Unable to load your dashboard"
          message={getApiErrorMessage(error)}
          requestId={getApiErrorRequestId(error)}
          onRetry={() => void loadDashboard(activeYear)}
        />
      ) : data ? (
        <div className="space-y-6 sm:space-y-8">
          {/* Calm Editorial Folio Header — Single Primary CTA */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.1em] text-ink-muted">
                {formatReadableDate(data.todayLocal, { includeWeekday: true })}
              </p>
              <h1 className="mt-1.5 font-display text-[32px] font-normal leading-tight tracking-[-0.025em] text-ink sm:text-[40px]">
                Welcome, {user?.displayName ?? 'there'}
              </h1>
            </div>

            <Button size="pill" onClick={() => setCheckinOpen(true)} className="self-start sm:self-auto">
              <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
              Daily check-in
            </Button>
          </div>

          <YearProgressBanner
            progress={data.yearProgress}
            intention={data.yearIntention ?? undefined}
          />

          <DailyThoughtWidget date={data.todayLocal} variant="strip" />

          {/* Calm Core MVP Workspace */}
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            {hasModule('habits') && (
              <div className="min-w-0 space-y-5 lg:col-span-7">
                <Card className="min-w-0 overflow-hidden">
                  <CardHeader className="space-y-3 border-b border-border/70 pb-4">
                    <div className="flex flex-row items-baseline justify-between gap-2">
                      <div>
                        <CardTitle>Today&rsquo;s Habits</CardTitle>
                        <CardDescription>
                          {data.todaysHabits.length > 0
                            ? `${data.todaysHabits.filter((h) => h.logOnDate?.status === 'COMPLETED').length} of ${data.todaysHabits.length} completed today.`
                            : 'Tap to check off today.'}
                        </CardDescription>
                      </div>
                      <Link
                        href="/habits"
                        className="shrink-0 font-mono text-[10.5px] uppercase tracking-[0.06em] text-accent hover:underline"
                      >
                        Manage
                      </Link>
                    </div>
                    {data.todaysHabits.length > 0 && (
                      <Progress
                        value={
                          (data.todaysHabits.filter((h) => h.logOnDate?.status === 'COMPLETED').length /
                            data.todaysHabits.length) *
                          100
                        }
                        aria-label="Today's habits completion"
                        className="h-1.5 rounded-full bg-subtle"
                      />
                    )}
                  </CardHeader>
                  <CardContent className="pt-2">
                    {data.todaysHabits.length === 0 ? (
                      <EmptyState
                        icon={CheckSquare}
                        title={
                          (data.upcomingHabitsCount ?? 0) > 0
                            ? `${data.upcomingHabitsCount} habit${data.upcomingHabitsCount === 1 ? '' : 's'} start ${data.nextHabitStartDate ? formatShortDate(data.nextHabitStartDate) : 'soon'}`
                            : 'No habits scheduled yet'
                        }
                        description={
                          (data.upcomingHabitsCount ?? 0) > 0
                            ? 'Upcoming habits cannot be logged before their start date. Edit a habit start date if you want to begin today.'
                            : 'Start with one or two simple daily rhythms.'
                        }
                        action={
                          <Button asChild size="sm">
                            <Link href="/habits">
                              {(data.upcomingHabitsCount ?? 0) > 0 ? 'Manage habits' : 'Create habit'}
                            </Link>
                          </Button>
                        }
                      />
                    ) : (
                      <div className="divide-y divide-border/80">
                        {data.todaysHabits.map((h) => {
                          const done = h.logOnDate?.status === 'COMPLETED';
                          const skipped = h.logOnDate?.status === 'SKIPPED';
                          const busy = busyHabitId === h.id;
                          return (
                            <div key={h.id} className="flex items-center justify-between gap-3 py-3.5">
                              <div className="flex min-w-0 items-center gap-3.5">
                                <button
                                  type="button"
                                  disabled={busy}
                                  aria-label={`Mark ${h.title} ${done ? 'incomplete' : 'complete'}`}
                                  onClick={() => void handleToggleHabit(h.id, done || skipped)}
                                  className={cn(
                                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-all duration-150 disabled:opacity-50',
                                    done
                                      ? 'border-accent bg-accent text-white'
                                      : skipped
                                        ? 'border-border bg-subtle text-ink-muted'
                                        : 'border-border-strong bg-canvas hover:border-accent',
                                  )}
                                >
                                  {done && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                                  {skipped && <SkipForward className="h-3 w-3" />}
                                </button>
                                <div className="min-w-0">
                                  <Link
                                    href={`/habits/${h.id}`}
                                    className={cn(
                                      'block truncate text-[14.5px] font-medium transition-colors',
                                      done ? 'text-ink-muted line-through' : 'text-ink hover:text-accent',
                                    )}
                                  >
                                    {h.title}
                                  </Link>
                                  <p className="font-mono text-[10px] uppercase tracking-[0.04em] text-ink-muted">
                                    {h.category}
                                  </p>
                                </div>
                              </div>
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={busy}
                                className="shrink-0 text-[11px] text-ink-muted"
                                onClick={() => void handleSkipHabit(h.id, skipped)}
                              >
                                {skipped ? 'Undo' : 'Skip'}
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>

                {hasModule('journal') && (
                  <Card>
                    <CardHeader className="flex-row items-baseline justify-between space-y-0 pb-3">
                      <CardTitle className="flex items-center gap-2">
                        <BookOpen className="h-4 w-4 text-accent" strokeWidth={1.6} /> Latest Memory
                      </CardTitle>
                      <Link
                        href="/journal/new"
                        className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-accent hover:underline"
                      >
                        Write
                      </Link>
                    </CardHeader>
                    <CardContent className="pt-0">
                      {data.recentMemories.length === 0 ? (
                        <div className="flex items-center justify-between py-2 text-xs text-ink-muted">
                          <span>No entries yet.</span>
                          <Link href="/journal/new" className="font-medium text-accent hover:underline">
                            Start writing
                          </Link>
                        </div>
                      ) : (
                        <div className="divide-y divide-border/70">
                          {data.recentMemories.slice(0, 2).map((mem) => (
                            <Link
                              key={mem.id}
                              href={`/journal/${mem.id}`}
                              className="block space-y-1 py-2.5 first:pt-0 last:pb-0 hover:opacity-80"
                            >
                              <div className="flex items-center justify-between font-mono text-[10px] text-ink-muted tabular-nums">
                                <span>{formatShortDate(mem.entryDate)}</span>
                                {mem.isFavorite && <Star className="h-3 w-3 fill-ribbon text-ribbon" />}
                              </div>
                              <p className="font-display text-[17px] leading-snug text-ink">
                                {mem.title || 'Untitled entry'}
                              </p>
                              <p className="line-clamp-2 text-xs leading-relaxed text-ink-secondary">
                                {mem.excerpt}
                              </p>
                            </Link>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )}
              </div>
            )}

            <div className={cn('flex min-w-0 flex-col gap-5', hasModule('habits') ? 'lg:col-span-5' : 'lg:col-span-12')}>
              <div className="grid grid-cols-2 gap-4">
                <StatCard
                  label="Days logged"
                  value={data.daysLoggedCount}
                  sublabel={`of ${data.yearProgress.totalDays} days`}
                  icon={CalendarCheck2}
                />
                <StatCard
                  label="Active goals"
                  value={data.activeGoalsCount ?? data.activeGoals.length}
                  sublabel={activeYear.toString()}
                  icon={Flame}
                />
              </div>

              {hasModule('goals') && (
                <Card>
                  <CardHeader className="flex-row items-baseline justify-between space-y-0 pb-3">
                    <CardTitle className="flex items-center gap-2">
                      <Target className="h-4 w-4 text-accent" strokeWidth={1.6} /> Active Goals
                    </CardTitle>
                    <Link
                      href="/goals"
                      className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-accent hover:underline"
                    >
                      All
                    </Link>
                  </CardHeader>
                  <CardContent className="space-y-3 pt-0">
                    {data.activeGoals.length === 0 ? (
                      <div className="flex items-center justify-between py-2 text-xs text-ink-muted">
                        <span>No active goals yet.</span>
                        <Link href="/goals" className="font-medium text-accent hover:underline">
                          Add one
                        </Link>
                      </div>
                    ) : (
                      data.activeGoals.map((goal) => (
                        <Link
                          key={goal.id}
                          href={`/goals/${goal.id}`}
                          className="block space-y-1.5 border-t border-border/70 pt-3 first:border-t-0 first:pt-0 hover:opacity-80"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-sm font-medium text-ink">{goal.title}</span>
                            <span className="font-mono text-[11px] font-medium text-accent tabular-nums">
                              {goal.progressPct}%
                            </span>
                          </div>
                          <Progress value={goal.progressPct} aria-label={`${goal.title} progress`} className="h-1.5" />
                        </Link>
                      ))
                    )}
                  </CardContent>
                </Card>
              )}

              {!hasModule('habits') && hasModule('journal') && (
                <Card>
                  <CardHeader className="flex-row items-baseline justify-between space-y-0 pb-3">
                    <CardTitle className="flex items-center gap-2">
                      <BookOpen className="h-4 w-4 text-accent" strokeWidth={1.6} /> Latest Memory
                    </CardTitle>
                    <Link
                      href="/journal/new"
                      className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-accent hover:underline"
                    >
                      Write
                    </Link>
                  </CardHeader>
                  <CardContent className="pt-0">
                    {data.recentMemories.length === 0 ? (
                      <div className="flex items-center justify-between py-2 text-xs text-ink-muted">
                        <span>No entries yet.</span>
                        <Link href="/journal/new" className="font-medium text-accent hover:underline">
                          Start writing
                        </Link>
                      </div>
                    ) : (
                      <div className="divide-y divide-border/70">
                        {data.recentMemories.slice(0, 2).map((mem) => (
                          <Link
                            key={mem.id}
                            href={`/journal/${mem.id}`}
                            className="block space-y-1 py-2.5 first:pt-0 last:pb-0 hover:opacity-80"
                          >
                            <div className="flex items-center justify-between font-mono text-[10px] text-ink-muted tabular-nums">
                              <span>{formatShortDate(mem.entryDate)}</span>
                              {mem.isFavorite && <Star className="h-3 w-3 fill-ribbon text-ribbon" />}
                            </div>
                            <p className="font-display text-[17px] leading-snug text-ink">
                              {mem.title || 'Untitled entry'}
                            </p>
                            <p className="line-clamp-2 text-xs leading-relaxed text-ink-secondary">
                              {mem.excerpt}
                            </p>
                          </Link>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {hasModule('countdowns') && data.pinnedCountdowns.length > 0 && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center gap-2 text-[17px]">
                      <Clock className="h-3.5 w-3.5 text-ribbon" strokeWidth={1.7} /> Upcoming
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="divide-y divide-border/70 pt-0">
                    {data.pinnedCountdowns.map((cd) => (
                      <div key={cd.id} className="flex items-center justify-between gap-2 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-ink">{cd.title}</p>
                          <p className="font-mono text-[10px] text-ink-muted tabular-nums">
                            {formatShortDate(cd.effectiveDate)}
                          </p>
                        </div>
                        <Badge variant="ribbon" className="shrink-0 tabular-nums">
                          {cd.daysDelta === 0
                            ? 'Today'
                            : cd.daysDelta > 0
                              ? `${cd.daysDelta}d`
                              : `${Math.abs(cd.daysDelta)}d ago`}
                        </Badge>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
            </div>
          </div>

          {/* Year-in-Ink Heatmap */}
          {heatmapSeries && (
            <Card className="min-w-0 overflow-hidden">
              <CardHeader className="flex-col gap-2 space-y-0 sm:flex-row sm:items-baseline sm:justify-between">
                <div>
                  <CardTitle>
                    Year in Ink · <span className="italic tabular-nums">{activeYear}</span>
                  </CardTitle>
                  <CardDescription>
                    {data.yearProgress.totalDays}-day activity grid from your saved logs.
                  </CardDescription>
                </div>
                <Link
                  href="/calendar"
                  className="shrink-0 font-mono text-[10.5px] uppercase tracking-[0.06em] text-accent hover:underline"
                >
                  Full calendar
                </Link>
              </CardHeader>
              <CardContent>
                <AnnualHeatmap
                  year={activeYear}
                  dataByMetric={heatmapSeries}
                  todayLocal={data.todayLocal}
                  onSelectDate={(date: LocalDateString) => router.push(`/days/${date}`)}
                />
              </CardContent>
            </Card>
          )}

          {/* Optional Trends Toggle — Keeps MVP Default Calm */}
          {monthly && (
            <div className="space-y-4">
              <div className="flex justify-center">
                <Button
                  variant="ghost"
                  size="sm"
                  aria-expanded={showTrends}
                  onClick={() => setShowTrends((prev) => !prev)}
                  className="font-mono text-[11px] uppercase tracking-[0.06em] text-ink-muted hover:text-ink"
                >
                  {showTrends ? 'Hide monthly trends' : 'Show monthly trends'}
                </Button>
              </div>
              {showTrends && (
                <MonthlyPerformanceChart
                  year={activeYear}
                  data={chartPoints}
                  enabledModules={enabledModules}
                />
              )}
            </div>
          )}

          <QuickCheckinDialog
            open={checkinOpen}
            onOpenChange={setCheckinOpen}
            date={data.todayLocal}
            onSave={handleSaveCheckin}
          />
        </div>
      ) : null}
    </AppShell>
  );
}
