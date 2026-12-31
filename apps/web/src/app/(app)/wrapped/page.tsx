'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, BookMarked, RefreshCw, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/app-shell';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/features/auth/auth-context';
import { wrappedApi, type WrappedSnapshotDto } from '@/features/wrapped/api';
import { getApiErrorMessage, getApiErrorRequestId } from '@/lib/api-client';

interface Slide {
  eyebrow: string;
  stat: string;
  title: string;
  detail: string;
  variant?: 'accent' | 'warning';
}

export default function WrappedPage() {
  const { user } = useAuth();
  const [activeYear, setActiveYear] = React.useState(user?.preferences?.activeTrackingYear ?? 2027);
  React.useEffect(() => {
    if (user?.preferences?.activeTrackingYear) {
      setActiveYear(user.preferences.activeTrackingYear);
    }
  }, [user?.preferences?.activeTrackingYear]);
  const [includeFinance, setIncludeFinance] = React.useState(false);
  const [snapshot, setSnapshot] = React.useState<WrappedSnapshotDto | null>(null);
  const [slideIdx, setSlideIdx] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [generating, setGenerating] = React.useState(false);
  const [error, setError] = React.useState<unknown>(null);
  const reqIdRef = React.useRef(0);

  const load = React.useCallback(async (year: number) => {
    const reqId = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await wrappedApi.get(year);
      if (reqId !== reqIdRef.current) return;
      setSnapshot(res);
      setSlideIdx(0);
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

  const generate = async () => {
    setGenerating(true);
    try {
      setSnapshot(await wrappedApi.generate(activeYear, includeFinance));
      setSlideIdx(0);
      toast.success(`${activeYear} Wrapped generated.`);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setGenerating(false);
    }
  };

  const slides: Slide[] = React.useMemo(() => {
    if (!snapshot) return [];
    const p = snapshot.payloadJson;
    if (p.lowDataMode) {
      return [
        {
          eyebrow: `${p.year} · Year in Progress`,
          stat: `${p.daysLogged}d`,
          title: 'You showed up and started.',
          detail: `Early snapshot: ${p.habitCompletions} habit completions and ${p.journalEntries} journal entries logged so far.`,
        },
        {
          eyebrow: 'Closing Poster',
          stat: `${p.year}`,
          title: 'More to review later.',
          detail: 'Come back anytime to refresh your snapshot as your year unfolds.',
        },
      ];
    }
    const list: Slide[] = [
      {
        eyebrow: `${p.year} Retrospective`,
        stat: `${p.daysLogged} / ${p.totalDaysInYear}`,
        title: 'Days logged this year.',
        detail: 'Counted directly from your saved calendar records.',
      },
      {
        eyebrow: 'Consistency',
        stat: `${p.habitCompletions}`,
        title: 'Habit completions recorded.',
        detail: `${p.goalsCompleted} goals completed across ${p.year}.`,
      },
      {
        eyebrow: 'Memories & Writing',
        stat: `${p.journalEntries}`,
        title: 'Journal entries saved.',
        detail: `${p.wordsWritten.toLocaleString()} words written across private reflections.`,
      },
      {
        eyebrow: 'Wellness & Learning',
        stat: `${p.activeHours}h / ${p.learningHours}h`,
        title: 'Movement & study hours.',
        detail: p.averageMood !== null ? `Average mood across ${p.moodLogs} check-ins: ${p.averageMood} / 5.` : `${p.workouts} workouts logged.`,
      },
    ];
    if (p.financeHighlights?.length) {
      const first = p.financeHighlights[0]!;
      list.push({
        eyebrow: 'Finance Highlight (Opt-in)',
        stat: first.savingsRatePct != null ? `${first.savingsRatePct}%` : `${first.transactionCount}`,
        title: `${first.currency} savings rate`,
        detail: 'Raw currency balances remain private and excluded from Wrapped.',
        variant: 'warning',
      });
    }
    list.push({
      eyebrow: 'Closing Poster',
      stat: `${p.year}`,
      title: 'Make every day count.',
      detail: 'Export this summary as a 1080×1920 Story or Square PNG in Share Studio.',
    });
    return list;
  }, [snapshot]);

  React.useEffect(() => {
    if (slides.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) {
        return;
      }
      if (e.key === 'ArrowRight') setSlideIdx((i) => Math.min(slides.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setSlideIdx((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [slides.length]);

  const current = slides[Math.min(slideIdx, Math.max(0, slides.length - 1))];

  return (
    <AppShell activeYear={activeYear} onYearChange={setActiveYear}>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.06em] text-ink-muted">Year-End Wrapped</p>
            <h1 className="mt-1 font-display text-[32px] font-normal tracking-[-0.025em] text-ink sm:text-[38px]">
              {activeYear} Retrospective
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-xs text-ink-secondary">
              <Switch aria-label="Include finance percentage" checked={includeFinance} onCheckedChange={setIncludeFinance} />
              Include finance %
            </label>
            <Button size="sm" disabled={generating} onClick={() => void generate()}>
              <RefreshCw className="h-3.5 w-3.5" />
              {generating ? 'Generating...' : snapshot ? 'Refresh snapshot' : 'Generate Wrapped'}
            </Button>
          </div>
        </div>

        {loading ? (
          <Skeleton className="h-80 rounded-card" />
        ) : error ? (
          <ErrorState title="Unable to load Wrapped" message={getApiErrorMessage(error)} requestId={getApiErrorRequestId(error)} onRetry={() => void load(activeYear)} />
        ) : !snapshot || !current ? (
          <EmptyState
            icon={BookMarked}
            title={`No ${activeYear} Wrapped snapshot yet`}
            description="Generate a summary anytime, even with just a few logged days."
            action={<Button size="sm" disabled={generating} onClick={() => void generate()}>{generating ? 'Generating…' : 'Generate Wrapped'}</Button>}
          />
        ) : (
          <div className="space-y-6">
            <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${slides.length}, minmax(0, 1fr))` }}>
              {slides.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Slide ${i + 1}`}
                  onClick={() => setSlideIdx(i)}
                  className={`h-1 rounded-full transition-colors ${i <= slideIdx ? 'bg-accent' : 'bg-muted'}`}
                />
              ))}
            </div>

            <Card className="mx-auto flex min-h-[380px] max-w-2xl flex-col items-center justify-center p-6 text-center sm:p-14">
              <div className="flex flex-wrap justify-center gap-2">
                <Badge variant={current.variant ?? 'accent'}>{current.eyebrow}</Badge>
                {snapshot.isStale && <Badge variant="warning">New logs added. Refresh to update</Badge>}
              </div>
              <p className="mt-6 text-5xl font-semibold tracking-[-0.04em] text-accent sm:text-6xl tabular-nums">
                {current.stat}
              </p>
              <h2 className="mt-4 text-2xl font-semibold text-ink">{current.title}</h2>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-ink-secondary">{current.detail}</p>
              <p className="mt-10 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted">
                DearYear {activeYear} · Make every day count
              </p>
            </Card>

            <div className="mx-auto flex max-w-2xl items-center justify-between">
              <Button variant="outline" size="sm" disabled={slideIdx === 0} onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}>
                <ArrowLeft className="h-4 w-4" /> Previous
              </Button>
              <span className="text-xs text-ink-muted tabular-nums">{slideIdx + 1} / {slides.length}</span>
              {slideIdx < slides.length - 1 ? (
                <Button size="sm" onClick={() => setSlideIdx((i) => Math.min(slides.length - 1, i + 1))}>
                  Next <ArrowRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button asChild size="sm">
                  <Link href="/share"><Share2 className="h-4 w-4" /> Export in Share Studio</Link>
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
