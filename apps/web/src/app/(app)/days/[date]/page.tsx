'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, BookOpen, Calendar, CheckSquare, Smile, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import {
  addDays,
  dayOfYear,
  daysInYear,
  formatMinorCurrency,
  getTodayInTimezone,
  isValidLocalDate,
  parseLocalDate,
  type LocalDateString,
} from '@life-tracker/shared-types';
import { AppShell } from '@/components/layout/app-shell';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/features/auth/auth-context';
import { calendarApi, type DailyDetailResponse } from '@/features/calendar/api';
import { getApiErrorMessage, getApiErrorRequestId } from '@/lib/api-client';
import { cn, formatReadableDate } from '@/lib/utils';

export default function DailyDetailPage({ params }: { params: Promise<{ date: string }> }) {
  const { date: rawDate } = React.use(params);
  const { user } = useAuth();
  const valid = isValidLocalDate(rawDate);
  const todayLocal = getTodayInTimezone(user?.preferences?.timezone ?? 'UTC');
  const dateStr = (valid ? rawDate : todayLocal) as LocalDateString;
  const year = parseLocalDate(dateStr).year;

  const [data, setData] = React.useState<DailyDetailResponse | null>(null);
  const [loading, setLoading] = React.useState(valid);
  const [error, setError] = React.useState<unknown>(null);
  const [highlight, setHighlight] = React.useState('');
  const [intention, setIntention] = React.useState('');
  const [reflection, setReflection] = React.useState('');
  const [rating, setRating] = React.useState<number | null>(null);
  const [saving, setSaving] = React.useState(false);
  const reqIdRef = React.useRef(0);

  const load = React.useCallback(async () => {
    if (!valid) return;
    const reqId = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await calendarApi.getDay(dateStr);
      if (reqId !== reqIdRef.current) return;
      setData(res);
      setHighlight(res.dailyEntry?.highlight ?? '');
      setIntention(res.dailyEntry?.intention ?? '');
      setReflection(res.dailyEntry?.reflection ?? '');
      setRating(res.dailyEntry?.dayRating ?? null);
    } catch (err) {
      if (reqId !== reqIdRef.current) return;
      setError(err);
    } finally {
      if (reqId === reqIdRef.current) setLoading(false);
    }
  }, [dateStr, valid]);

  React.useEffect(() => {
    void load();
  }, [load]);

  if (!valid) {
    return (
      <AppShell activeYear={2027}>
        <EmptyState
          icon={Calendar}
          title="Invalid calendar date"
          description={`"${rawDate}" is not a valid Gregorian YYYY-MM-DD date.`}
          action={<Button asChild size="sm"><Link href="/calendar">Back to Calendar</Link></Button>}
        />
      </AppShell>
    );
  }

  const saveCheckin = async () => {
    setSaving(true);
    try {
      await calendarApi.upsertDay(dateStr, {
        highlight: highlight || null,
        intention: intention || null,
        reflection: reflection || null,
        dayRating: rating,
        markCheckedIn: true,
      });
      toast.success(`Saved check-in for ${dateStr}.`);
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell activeYear={year}>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Badge variant="neutral" className="tabular-nums">
              Day {dayOfYear(dateStr)} of {daysInYear(year)}
            </Badge>
            <h1 className="mt-2 font-display text-[32px] font-normal tracking-[-0.025em] text-ink sm:text-[38px]">
              {formatReadableDate(dateStr, { includeWeekday: true })}
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href={`/days/${addDays(dateStr, -1)}`}><ArrowLeft className="h-3.5 w-3.5" /> Prev</Link>
            </Button>
            <Button asChild variant="secondary" size="sm">
              <Link href={`/days/${todayLocal}`}>Today</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={`/days/${addDays(dateStr, 1)}`}>Next <ArrowRight className="h-3.5 w-3.5" /></Link>
            </Button>
          </div>
        </div>

        {loading ? (
          <Skeleton className="h-72 w-full rounded-card" />
        ) : error ? (
          <ErrorState
            title="Unable to load day"
            message={getApiErrorMessage(error)}
            requestId={getApiErrorRequestId(error)}
            onRetry={() => void load()}
          />
        ) : (
          <>
            <Card>
              <CardHeader><CardTitle>Daily Check-in</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <Input value={intention} onChange={(e) => setIntention(e.target.value)} placeholder="Morning intention..." aria-label="Morning intention" />
                  <Input value={highlight} onChange={(e) => setHighlight(e.target.value)} placeholder="Highlight of the day..." aria-label="Highlight" />
                </div>
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-label={`Rate day ${n} out of 5`}
                      aria-pressed={rating === n}
                      onClick={() => setRating(n)}
                      className={cn(
                        'h-9 w-11 rounded-control border text-xs font-semibold tabular-nums',
                        rating === n ? 'border-accent bg-accent text-white' : 'border-border bg-canvas text-ink-secondary',
                      )}
                    >
                      {n}
                    </button>
                  ))}
                </div>
                <Textarea aria-label="Evening reflection" value={reflection} onChange={(e) => setReflection(e.target.value)} placeholder="Evening reflection..." />
                <div className="flex justify-end">
                  <Button size="sm" disabled={saving} onClick={() => void saveCheckin()}>
                    {saving ? 'Saving...' : 'Save check-in'}
                  </Button>
                </div>
              </CardContent>
            </Card>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader><CardTitle className="flex items-center gap-2"><CheckSquare className="h-4 w-4 text-accent" /> Habits ({data?.habitLogs.length ?? 0})</CardTitle></CardHeader>
                <CardContent>
                  {!data?.habitLogs.length ? <p className="text-xs text-ink-muted">No habit logs recorded on this date.</p> : data.habitLogs.map((l) => (
                    <div key={l.id} className="flex justify-between py-2 text-sm border-b border-border last:border-0">
                      <span>{l.habit.title}</span>
                      <Badge variant={l.status === 'COMPLETED' ? 'accent' : 'neutral'}>{l.status.toLowerCase()}</Badge>
                    </div>
                  ))}
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle className="flex items-center gap-2"><Smile className="h-4 w-4 text-accent" /> Mood ({data?.moodLogs.length ?? 0})</CardTitle></CardHeader>
                <CardContent>
                  {!data?.moodLogs.length ? <p className="text-xs text-ink-muted">No mood logs recorded on this date.</p> : data.moodLogs.map((m) => (
                    <p key={m.id} className="py-1.5 text-sm">Score {m.score}/5 {m.note ? `· ${m.note}` : ''}</p>
                  ))}
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle className="flex items-center gap-2"><BookOpen className="h-4 w-4 text-accent" /> Journal ({data?.journalEntries.length ?? 0})</CardTitle></CardHeader>
                <CardContent>
                  {!data?.journalEntries.length ? <p className="text-xs text-ink-muted">No journal entries on this date.</p> : data.journalEntries.map((j) => (
                    <Link key={j.id} href={`/journal/${j.id}`} className="block py-2 text-sm font-medium text-ink hover:text-accent">{j.title || 'Untitled entry'}</Link>
                  ))}
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle className="flex items-center gap-2"><Wallet className="h-4 w-4 text-accent" /> Finance ({data?.financeTransactions.length ?? 0})</CardTitle></CardHeader>
                <CardContent>
                  {!data?.financeTransactions.length ? <p className="text-xs text-ink-muted">No transactions on this date.</p> : data.financeTransactions.map((t) => (
                    <div key={t.id} className="flex justify-between py-2 text-sm">
                      <span>{t.payee || t.category?.name || t.txType}</span>
                      <span className="tabular-nums font-medium">
                        {t.txType === 'INCOME' ? '+' : t.txType === 'EXPENSE' ? '−' : '⇄'}{' '}
                        {formatMinorCurrency(t.amountMinor, t.currency, {
                          masked: Boolean(user?.preferences?.hideFinanceBalances),
                        })}
                      </span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
