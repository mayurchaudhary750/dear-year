'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  daysInMonth,
  formatLocalDate,
  getTodayInTimezone,
  isLeapYear,
  isoWeekday,
  type LocalDateString,
} from '@life-tracker/shared-types';
import { AppShell } from '@/components/layout/app-shell';
import { ErrorState } from '@/components/shared/error-state';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/features/auth/auth-context';
import { calendarApi, type CalendarYearResponse } from '@/features/calendar/api';
import { getApiErrorMessage, getApiErrorRequestId } from '@/lib/api-client';
import { cn, getMonthShortLabel } from '@/lib/utils';

export default function CalendarPage() {
  const router = useRouter();
  const { user } = useAuth();
  const tz = user?.preferences?.timezone ?? 'UTC';
  const todayLocal = getTodayInTimezone(tz);
  const [activeYear, setActiveYear] = React.useState(user?.preferences?.activeTrackingYear ?? 2027);
  React.useEffect(() => {
    if (user?.preferences?.activeTrackingYear) {
      setActiveYear(user.preferences.activeTrackingYear);
    }
  }, [user?.preferences?.activeTrackingYear]);
  const [data, setData] = React.useState<CalendarYearResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const reqIdRef = React.useRef(0);

  const load = React.useCallback(async (year: number) => {
    const reqId = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await calendarApi.getYear(year);
      if (reqId !== reqIdRef.current) return;
      setData(res);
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

  const byDate = React.useMemo(() => {
    const map = new Map<string, { hasCheckIn: boolean; habitsCompleted: number }>();
    data?.days.forEach((d) => map.set(d.date, { hasCheckIn: d.hasCheckIn, habitsCompleted: d.habitsCompleted }));
    return map;
  }, [data]);

  const openDay = (date: LocalDateString) => router.push(`/days/${date}`);

  return (
    <AppShell activeYear={activeYear} onYearChange={setActiveYear}>
      <div className="space-y-6">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.1em] text-ink-muted">Calendar</p>
            {isLeapYear(activeYear) && <Badge variant="accent">Leap year · 366 days</Badge>}
          </div>
          <h1 className="font-display text-[32px] font-normal tracking-[-0.025em] text-ink tabular-nums sm:text-[38px]">
            <span className="italic text-accent">{activeYear}</span> in View
          </h1>
        </div>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-52 rounded-card" />)}
          </div>
        ) : error ? (
          <ErrorState
            title="Unable to load calendar"
            message={getApiErrorMessage(error)}
            requestId={getApiErrorRequestId(error)}
            onRetry={() => void load(activeYear)}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 12 }, (_, idx) => {
              const month = idx + 1;
              const numDays = daysInMonth(activeYear, month);
              const leadBlanks = isoWeekday(formatLocalDate(activeYear, month, 1)) - 1;
              return (
                <Card key={month} className="p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="font-display text-lg font-medium text-ink">
                      {getMonthShortLabel(month)}{' '}
                      <span className="font-mono text-xs font-normal text-ink-muted tabular-nums">{activeYear}</span>
                    </h2>
                    <span className="text-[11px] text-ink-muted tabular-nums">{numDays}d</span>
                  </div>
                  <div className="mb-1.5 grid grid-cols-7 text-center text-[10px] font-medium text-ink-muted">
                    {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i}>{d}</span>)}
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {Array.from({ length: leadBlanks }).map((_, i) => <span key={`b-${i}`} className="h-7" />)}
                    {Array.from({ length: numDays }, (_, dIdx) => {
                      const dayNum = dIdx + 1;
                      const dateStr = formatLocalDate(activeYear, month, dayNum);
                      const info = byDate.get(dateStr);
                      const level = !info
                        ? 0
                        : info.habitsCompleted >= 4
                          ? 4
                          : info.habitsCompleted >= 2
                            ? 3
                            : info.habitsCompleted === 1 || info.hasCheckIn
                              ? 2
                              : 0;
                      const bg = ['bg-[var(--heat-0)]', 'bg-[var(--heat-1)]', 'bg-[var(--heat-2)]', 'bg-[var(--heat-3)]', 'bg-[var(--heat-4)]'][level];
                      const isToday = dateStr === todayLocal;
                      return (
                        <button
                          key={dateStr}
                          type="button"
                          aria-label={`${getMonthShortLabel(month)} ${dayNum}, ${activeYear} (${dateStr})${isToday ? ' — today' : ''}`}
                          onClick={() => openDay(dateStr)}
                          className={cn(
                            'flex h-7 w-full items-center justify-center rounded-[6px] text-[11px] font-medium tabular-nums transition-transform hover:scale-105',
                            bg,
                            level >= 4 ? 'text-white' : 'text-ink',
                            isToday && 'ring-[1.5px] ring-ribbon ring-offset-1 ring-offset-surface',
                          )}
                        >
                          {dayNum}
                        </button>
                      );
                    })}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
