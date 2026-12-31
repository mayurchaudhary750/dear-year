'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Star } from 'lucide-react';
import { AnnualHeatmap } from '@/components/shared/annual-heatmap';
import { Progress } from '@/components/ui/progress';
import { getDemoDashboardSnapshot } from '@/lib/demo-fixtures/dashboard';
import { cn } from '@/lib/utils';

const MONTH_INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

type PreviewTab = 'year' | 'today' | 'goals';

const SAMPLE_HABITS = [
  { id: 'walk', title: 'Morning walk (20 min)', category: 'Health' },
  { id: 'read', title: 'Read 20 pages', category: 'Learning' },
  { id: 'deep', title: '90 min focus block', category: 'Work' },
  { id: 'journal', title: 'Evening 3-line note', category: 'Journal' },
];

export function LandingPreview() {
  const [previewYear, setPreviewYear] = React.useState<2027 | 2028>(2027);
  const [tab, setTab] = React.useState<PreviewTab>('year');
  const [doneIds, setDoneIds] = React.useState<string[]>(['walk', 'deep']);

  const snapshot = React.useMemo(() => getDemoDashboardSnapshot(previewYear), [previewYear]);
  const pct = Math.min(100, Math.max(0, snapshot.yearProgress.completionPct));

  const toggleHabit = (id: string) => {
    setDoneIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="overflow-hidden rounded-[12px] border border-[#CFC6B8] bg-surface shadow-card">
      {/* Flat Realistic Workspace Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-[#F2EDE3] px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-5">
          {(
            [
              { id: 'year', label: 'Year' },
              { id: 'today', label: 'Today' },
              { id: 'goals', label: 'Goals' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                'relative py-1 text-[13px] font-medium transition-colors',
                tab === t.id ? 'text-ink' : 'text-ink-muted hover:text-ink',
              )}
            >
              {t.label}
              {tab === t.id && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 -bottom-[11px] h-[2px] bg-accent"
                />
              )}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden font-mono text-[10.5px] text-ink-muted sm:inline">
            Sample data · {snapshot.yearProgress.totalDays}d
            {snapshot.yearProgress.isLeap ? ' leap' : ''}
          </span>
          {tab === 'year' && (
            <div className="inline-flex items-center gap-1 rounded-[6px] border border-[#CFC6B8] bg-surface p-0.5">
              {([2027, 2028] as const).map((y) => (
                <button
                  key={y}
                  type="button"
                  aria-pressed={previewYear === y}
                  onClick={() => setPreviewYear(y)}
                  className={cn(
                    'rounded-[4px] px-2.5 py-0.5 font-mono text-[11px] font-medium tabular-nums transition-colors',
                    previewYear === y
                      ? 'bg-accent text-accent-foreground'
                      : 'text-ink-secondary hover:text-ink',
                  )}
                >
                  {y}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Tab Body */}
      <div className="p-5 sm:p-8">
        {tab === 'year' && (
          <div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-4 pb-6 sm:grid-cols-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">Day</p>
                <p className="mt-1 font-display text-3xl leading-none text-ink tabular-nums sm:text-[34px]">
                  {snapshot.yearProgress.dayNumber}
                  <span className="font-mono text-[11px] text-ink-muted">
                    /{snapshot.yearProgress.totalDays}
                  </span>
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">Elapsed</p>
                <p className="mt-1 font-display text-3xl leading-none text-accent tabular-nums sm:text-[34px]">
                  {pct.toFixed(1)}%
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">Streak</p>
                <p className="mt-1 font-display text-3xl leading-none text-ink tabular-nums sm:text-[34px]">
                  {previewYear === 2027 ? snapshot.activeStreak.days : 0}
                  <span className="ml-0.5 font-mono text-[11px] text-ink-muted">d</span>
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.06em] text-ink-muted">Memories</p>
                <p className="mt-1 font-display text-3xl leading-none text-ink tabular-nums sm:text-[34px]">
                  {previewYear === 2027 ? 42 : 0}
                </p>
              </div>
            </div>

            <div className="mb-7 space-y-2">
              <div className="relative pt-2">
                <Progress
                  value={pct}
                  aria-label={`Sample ${previewYear} completion: ${pct.toFixed(1)}%`}
                  className="h-2.5 rounded-[3px] bg-subtle ribbon-ruler"
                />
                {pct > 0 && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 flex -translate-x-1/2 flex-col items-center"
                    style={{ left: `${pct}%` }}
                  >
                    <span className="h-2 w-2 rounded-full bg-ribbon ring-2 ring-surface" />
                    <span className="h-3 w-[1.5px] bg-ribbon" />
                  </span>
                )}
              </div>
              <div className="grid grid-cols-12 text-center font-mono text-[10px] text-ink-muted">
                {MONTH_INITIALS.map((m, i) => (
                  <span key={i}>{m}</span>
                ))}
              </div>
            </div>

            <div className="w-full max-w-full overflow-x-auto lg:flex lg:justify-center">
              <AnnualHeatmap
                year={previewYear}
                dataByMetric={snapshot.heatmapByMetric}
                todayLocal={snapshot.todayLocal}
                compact
                showMetricSwitcher={false}
              />
            </div>
          </div>
        )}

        {tab === 'today' && (
          <div className="grid gap-8 md:grid-cols-12">
            <div className="space-y-3 md:col-span-7">
              <div className="flex items-center justify-between">
                <p className="font-display text-xl text-ink">Try checking off today</p>
                <span className="font-mono text-[11px] text-accent tabular-nums">
                  {doneIds.length} / {SAMPLE_HABITS.length} done
                </span>
              </div>
              <Progress
                value={(doneIds.length / SAMPLE_HABITS.length) * 100}
                aria-label="Sample daily habits completion"
                className="h-1.5"
              />
              <div className="divide-y divide-border/80 pt-1">
                {SAMPLE_HABITS.map((h) => {
                  const done = doneIds.includes(h.id);
                  return (
                    <button
                      key={h.id}
                      type="button"
                      aria-pressed={done}
                      onClick={() => toggleHabit(h.id)}
                      className="flex w-full items-center gap-3.5 py-3 text-left transition-opacity hover:opacity-80"
                    >
                      <span
                        className={cn(
                          'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors',
                          done ? 'border-accent bg-accent text-white' : 'border-border-strong bg-canvas',
                        )}
                      >
                        {done && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={cn('block text-sm font-medium', done ? 'text-ink-muted line-through' : 'text-ink')}>
                          {h.title}
                        </span>
                        <span className="font-mono text-[10px] uppercase tracking-[0.04em] text-ink-muted">
                          {h.category}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-border pt-6 md:col-span-5 md:border-l md:border-t-0 md:pl-8 md:pt-0">
              <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted">
                Daily note
              </p>
              <p className="mt-3 font-display text-xl italic leading-snug text-ink">
                &ldquo;How we spend our days is, of course, how we spend our lives.&rdquo;
              </p>
              <p className="mt-2 font-mono text-[10.5px] uppercase tracking-[0.08em] text-accent">
                — Annie Dillard
              </p>
              <p className="mt-6 text-xs leading-relaxed text-ink-muted">
                The morning screen pulls one daily quote from a curated list (or live API when enabled), your scheduled habits, and nothing else.
              </p>
            </div>
          </div>
        )}

        {tab === 'goals' && (
          <div className="grid gap-8 md:grid-cols-2">
            <div className="divide-y divide-border">
              {[
                { title: 'Run 500 km total', pct: 64, meta: 'Numeric · Q2 target' },
                { title: 'Read 18 books', pct: 44, meta: '8 / 18 milestones' },
                { title: 'Emergency fund target (INR)', pct: 78, meta: 'Manual · Private' },
              ].map((g) => (
                <div key={g.title} className="space-y-2 py-4 first:pt-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-display text-lg text-ink">{g.title}</span>
                    <span className="font-mono text-xs font-medium text-accent tabular-nums">{g.pct}%</span>
                  </div>
                  <Progress value={g.pct} aria-label={`${g.title} sample progress`} className="h-1.5" />
                  <p className="font-mono text-[10px] text-ink-muted">{g.meta}</p>
                </div>
              ))}
            </div>

            <div className="border-t border-border pt-6 md:border-l md:border-t-0 md:pl-8 md:pt-0">
              <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted">
                <span>April 18, 2027 · Memory</span>
                <Star className="h-3.5 w-3.5 fill-ribbon text-ribbon" />
              </div>
              <h3 className="mt-3 font-display text-2xl font-normal text-ink">
                Morning walk around the lake
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-ink-secondary">
                Left the phone in the bag for an hour before breakfast. Finished chapter six of the systems book and planned Monday&rsquo;s first three tasks.
              </p>
              <p className="mt-6 font-mono text-[10.5px] text-ink-muted">
                Markdown · EXIF-stripped photos · Private by default
              </p>
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <p className="font-mono text-[10.5px] text-ink-muted">
            Interactive preview with sample data. New accounts start empty.
          </p>
          <Link
            href="/signup"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-accent transition-colors hover:text-accent-hover"
          >
            Start your own record
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
