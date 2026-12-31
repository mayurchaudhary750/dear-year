'use client';

import * as React from 'react';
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
import { AppShell } from '@/components/layout/app-shell';
import { ErrorState } from '@/components/shared/error-state';
import { StatCard } from '@/components/shared/stat-card';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/features/auth/auth-context';
import {
  analyticsApi,
  type AnalyticsHabitsDto,
  type AnalyticsMonthlyDto,
  type AnalyticsOverviewDto,
} from '@/features/analytics/api';
import { getApiErrorMessage, getApiErrorRequestId } from '@/lib/api-client';
import { getMonthShortLabel } from '@/lib/utils';

const WD_NAMES = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function AnalyticsPage() {
  const { user } = useAuth();
  const [activeYear, setActiveYear] = React.useState(user?.preferences?.activeTrackingYear ?? 2027);
  React.useEffect(() => {
    if (user?.preferences?.activeTrackingYear) {
      setActiveYear(user.preferences.activeTrackingYear);
    }
  }, [user?.preferences?.activeTrackingYear]);
  const [overview, setOverview] = React.useState<AnalyticsOverviewDto | null>(null);
  const [habits, setHabits] = React.useState<AnalyticsHabitsDto | null>(null);
  const [monthly, setMonthly] = React.useState<AnalyticsMonthlyDto | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const reqIdRef = React.useRef(0);

  const load = React.useCallback(async (year: number) => {
    const reqId = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const [ov, hb, mo] = await Promise.all([
        analyticsApi.overview(year),
        analyticsApi.habits(year),
        analyticsApi.monthly(year),
      ]);
      if (reqId !== reqIdRef.current) return;
      setOverview(ov);
      setHabits(hb);
      setMonthly(mo);
    } catch (err) {
      if (reqId !== reqIdRef.current) return;
      setError(err);
    } finally {
      if (reqId === reqIdRef.current) setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load(activeYear);
  }, [activeYear, load]);

  return (
    <AppShell activeYear={activeYear} onYearChange={setActiveYear}>
      <div className="space-y-6">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.06em] text-ink-muted">Analytics</p>
          <h1 className="mt-1 font-display text-[32px] font-normal tracking-[-0.025em] text-ink sm:text-[38px]">
            Year Summary · <span className="tabular-nums">{activeYear}</span>
          </h1>
        </div>

        {loading ? (
          <Skeleton className="h-72 rounded-card" />
        ) : error || !overview ? (
          <ErrorState title="Unable to load analytics" message={getApiErrorMessage(error)} requestId={getApiErrorRequestId(error)} onRetry={() => void load(activeYear)} />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              <StatCard className="p-4 sm:p-5 [&>p:first-of-type]:text-2xl sm:[&>p:first-of-type]:text-[34px]" label="Habit completions" value={overview.habitCompletions} sublabel="Actual logged total" />
              <StatCard className="p-4 sm:p-5 [&>p:first-of-type]:text-2xl sm:[&>p:first-of-type]:text-[34px]" label="Journal entries" value={overview.journalEntries} />
              <StatCard className="p-4 sm:p-5 [&>p:first-of-type]:text-2xl sm:[&>p:first-of-type]:text-[34px]" label="Mood logs" value={overview.moodLogs} />
              <StatCard className="p-4 sm:p-5 [&>p:first-of-type]:text-2xl sm:[&>p:first-of-type]:text-[34px]" label="Learning time" value={`${overview.learningHours} hrs`} />
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Monthly Habit %</CardTitle>
                  <CardDescription>{monthly?.disclaimer}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="h-[240px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={(monthly?.months ?? []).map((m) => ({ month: getMonthShortLabel(m.month), pct: m.habitsCompletionPct }))}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#DDD5C7" vertical={false} />
                        <XAxis dataKey="month" tick={{ fill: '#696257', fontSize: 11 }} axisLine={false} tickLine={false} />
                        <YAxis domain={[0, 100]} tick={{ fill: '#696257', fontSize: 11 }} axisLine={false} tickLine={false} />
                        <Tooltip />
                        <Line type="monotone" dataKey="pct" name="Habits (%)" stroke="#1F4A38" strokeWidth={2.5} connectNulls={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Weekday Consistency</CardTitle>
                  <CardDescription>Sample n = {habits?.sampleSize ?? 0} habit logs.</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="h-[240px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={(habits?.weekdayConsistency ?? []).map((b) => ({ day: WD_NAMES[b.weekday], pct: b.ratePct }))}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#DDD5C7" vertical={false} />
                        <XAxis dataKey="day" tick={{ fill: '#696257', fontSize: 11 }} axisLine={false} tickLine={false} />
                        <YAxis domain={[0, 100]} tick={{ fill: '#696257', fontSize: 11 }} axisLine={false} tickLine={false} />
                        <Tooltip formatter={(val: unknown) => (typeof val === 'number' ? [`${val}%`, 'Completion'] : ['No data', 'Completion'])} />
                        <Bar dataKey="pct" name="Completion %" fill="#1F4A38" radius={[4, 4, 0, 0]} maxBarSize={36} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
