import type { YearProgress } from '@life-tracker/shared-types';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';

const MONTH_INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

export function YearProgressBanner({
  progress,
  intention,
}: {
  progress: YearProgress;
  intention?: string;
}) {
  const clampedPct = Math.min(100, Math.max(0, progress.completionPct));
  const statusLabel =
    progress.relationToToday === 'PAST'
      ? 'Archived year'
      : progress.relationToToday === 'FUTURE'
        ? 'Upcoming year'
        : `Day ${progress.dayNumber} of ${progress.totalDays}`;

  return (
    <Card className="overflow-hidden border-border-strong/70 bg-surface p-5 sm:p-7">
      <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10.5px] font-medium uppercase tracking-[0.08em] text-ink-muted">
              Annual Folio
            </span>
            {progress.isLeap && <Badge variant="accent">Leap · 366d</Badge>}
            <Badge variant={progress.relationToToday === 'CURRENT' ? 'ribbon' : 'neutral'}>
              {statusLabel}
            </Badge>
          </div>

          <div className="flex items-baseline gap-3.5">
            <h2 className="font-display text-4xl font-normal italic leading-none tracking-[-0.03em] text-ink tabular-nums sm:text-5xl">
              {progress.year}
            </h2>
            <span className="font-mono text-sm font-medium text-accent tabular-nums sm:text-base">
              {clampedPct.toFixed(1)}% elapsed
            </span>
          </div>

          {intention && (
            <p className="max-w-lg font-display text-[15px] italic leading-relaxed text-ink-secondary">
              &ldquo;{intention}&rdquo;
            </p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-5 border-t border-border pt-4 sm:gap-8 md:border-t-0 md:pt-0">
          <div>
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-ink-muted">
              Day
            </p>
            <p className="mt-1 font-display text-2xl font-normal leading-none text-ink tabular-nums sm:text-[28px]">
              {progress.dayNumber}
              <span className="font-mono text-[11px] text-ink-muted">/{progress.totalDays}</span>
            </p>
          </div>
          <div>
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-ink-muted">
              Done
            </p>
            <p className="mt-1 font-display text-2xl font-normal leading-none text-ink tabular-nums sm:text-[28px]">
              {progress.daysCompleted}
            </p>
          </div>
          <div>
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-ink-muted">
              Left
            </p>
            <p className="mt-1 font-display text-2xl font-normal leading-none text-ribbon tabular-nums sm:text-[28px]">
              {progress.daysRemaining}
            </p>
          </div>
        </div>
      </div>

      {/* Signature Annual Ribbon Ruler */}
      <div className="mt-6 space-y-2">
        <div className="relative pt-2">
          <Progress
            value={clampedPct}
            aria-label={`${progress.year} completion: ${clampedPct.toFixed(1)}%`}
            className="h-2.5 rounded-[3px] bg-subtle ribbon-ruler"
          />
          {progress.relationToToday === 'CURRENT' && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 flex -translate-x-1/2 flex-col items-center"
              style={{ left: `${clampedPct}%` }}
            >
              <span className="h-2 w-2 rounded-full bg-ribbon ring-2 ring-surface" />
              <span className="h-3 w-[1.5px] bg-ribbon" />
            </span>
          )}
        </div>
        <div className="grid grid-cols-12 text-center font-mono text-[10px] text-ink-muted">
          {MONTH_INITIALS.map((m, idx) => (
            <span key={idx}>{m}</span>
          ))}
        </div>
      </div>
    </Card>
  );
}
