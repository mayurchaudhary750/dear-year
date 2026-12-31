'use client';

import * as React from 'react';
import {
  isoWeekday,
  parseLocalDate,
  type HeatmapMetric,
  type LocalDateString,
} from '@life-tracker/shared-types';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn, formatReadableDate, getMonthShortLabel } from '@/lib/utils';

export interface HeatmapDayDatum {
  date: LocalDateString;
  level: 0 | 1 | 2 | 3 | 4;
  paused?: boolean;
  habitsCompleted: number;
  habitsDue: number;
  moodScore: number | null;
  journalCount: number;
  summary: string;
}

const METRIC_LABELS: Record<HeatmapMetric, string> = {
  ACTIVITY: 'Activity',
  HABITS: 'Habits',
  MOOD: 'Mood',
  JOURNAL: 'Journal',
};

const ACTIVITY_COLORS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-[var(--heat-0)]',
  1: 'bg-[var(--heat-1)]',
  2: 'bg-[var(--heat-2)]',
  3: 'bg-[var(--heat-3)]',
  4: 'bg-[var(--heat-4)]',
};

const MOOD_COLORS: Record<number, string> = {
  0: 'bg-[var(--heat-0)]',
  1: 'bg-[var(--mood-1)]',
  2: 'bg-[var(--mood-2)]',
  3: 'bg-[var(--mood-3)]',
  4: 'bg-[var(--mood-4)]',
  5: 'bg-[var(--mood-5)]',
};

const WEEKDAY_LABELS_MON = ['M', '', 'W', '', 'F', '', 'S'];

export function AnnualHeatmap({
  year,
  dataByMetric,
  todayLocal,
  initialMetric = 'ACTIVITY',
  showMetricSwitcher = true,
  compact = false,
  onSelectDate,
}: {
  year: number;
  dataByMetric: Record<HeatmapMetric, HeatmapDayDatum[]>;
  todayLocal?: LocalDateString;
  initialMetric?: HeatmapMetric;
  showMetricSwitcher?: boolean;
  compact?: boolean;
  onSelectDate?: (date: LocalDateString) => void;
}) {
  const [metric, setMetric] = React.useState<HeatmapMetric>(initialMetric);
  const days = dataByMetric[metric];

  // Build week columns aligned Monday-first (ISO 1..7)
  const { columns, monthLabels } = React.useMemo(() => {
    const first = days[0];
    if (!first) return { columns: [], monthLabels: [] };

    const leadingBlanks = isoWeekday(first.date) - 1;
    const flat: Array<HeatmapDayDatum | null> = Array(leadingBlanks).fill(null);
    for (const d of days) flat.push(d);
    while (flat.length % 7 !== 0) flat.push(null);

    const cols: Array<Array<HeatmapDayDatum | null>> = [];
    for (let i = 0; i < flat.length; i += 7) {
      cols.push(flat.slice(i, i + 7));
    }

    const seenMonths = new Set<number>();
    const labels: Array<{ colIndex: number; label: string }> = [];
    cols.forEach((col, colIdx) => {
      const firstOfMonth = col.find((cell) => cell && parseLocalDate(cell.date).day === 1);
      if (firstOfMonth) {
        const m = parseLocalDate(firstOfMonth.date).month;
        if (!seenMonths.has(m)) {
          seenMonths.add(m);
          labels.push({ colIndex: colIdx, label: getMonthShortLabel(m) });
        }
      }
    });

    return { columns: cols, monthLabels: labels };
  }, [days]);

  const cellRefs = React.useRef<Map<string, HTMLButtonElement>>(new Map());
  const [focusedDate, setFocusedDate] = React.useState<LocalDateString | undefined>(todayLocal);
  React.useEffect(() => {
    setFocusedDate(todayLocal);
  }, [todayLocal, year]);
  const activeTabDate =
    focusedDate && days.some((d) => d.date === focusedDate)
      ? focusedDate
      : todayLocal && days.some((d) => d.date === todayLocal)
        ? todayLocal
        : days[0]?.date;

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let nextIdx = -1;
    if (e.key === 'ArrowRight') nextIdx = idx + 7;
    else if (e.key === 'ArrowLeft') nextIdx = idx - 7;
    else if (e.key === 'ArrowDown') nextIdx = idx + 1;
    else if (e.key === 'ArrowUp') nextIdx = idx - 1;
    if (nextIdx >= 0 && nextIdx < days.length) {
      e.preventDefault();
      const target = days[nextIdx];
      if (target) {
        setFocusedDate(target.date);
        cellRefs.current.get(target.date)?.focus();
      }
    }
  };

  const dayIndexMap = React.useMemo(() => {
    const map = new Map<string, number>();
    days.forEach((d, idx) => map.set(d.date, idx));
    return map;
  }, [days]);

  return (
    <TooltipProvider delayDuration={120}>
      <div className="space-y-4">
        {showMetricSwitcher && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 rounded-[10px] border border-border bg-subtle p-1">
              {(Object.keys(METRIC_LABELS) as HeatmapMetric[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={metric === m}
                  onClick={() => setMetric(m)}
                  className={cn(
                    'rounded-[7px] px-2.5 py-1 text-xs font-medium transition-colors',
                    metric === m
                      ? 'bg-surface text-ink shadow-sm'
                      : 'text-ink-secondary hover:text-ink',
                  )}
                >
                  {METRIC_LABELS[m]}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-[11px] text-ink-muted">
              <span>Less</span>
              <span className="flex items-center gap-1">
                {metric === 'MOOD'
                  ? [1, 2, 3, 4, 5].map((lv) => (
                      <span
                        key={lv}
                        className={cn('h-2.5 w-2.5 rounded-[2px]', MOOD_COLORS[lv])}
                      />
                    ))
                  : ([0, 1, 2, 3, 4] as const).map((lv) => (
                      <span
                        key={lv}
                        className={cn('h-2.5 w-2.5 rounded-[2px]', ACTIVITY_COLORS[lv])}
                      />
                    ))}
              </span>
              <span>More</span>
              {metric !== 'MOOD' && metric !== 'JOURNAL' && (
                <span className="ml-2 inline-flex items-center gap-1">
                  <span className="heat-paused h-2.5 w-2.5 rounded-[2px] border border-border" />
                  Paused
                </span>
              )}
            </div>
          </div>
        )}

        <div className="w-full max-w-full overflow-x-auto pb-1">
          <div className="inline-block min-w-full">
            {/* Month labels row */}
            <div className="mb-1.5 flex pl-6">
              <div className={cn('flex', compact ? 'gap-[3px]' : 'gap-[4px]')}>
                {columns.map((_, colIdx) => {
                  const found = monthLabels.find((m) => m.colIndex === colIdx);
                  return (
                    <div
                      key={colIdx}
                      className={cn(
                        'relative text-[10px] font-medium text-ink-muted',
                        compact ? 'w-[10px]' : 'w-[13px]',
                      )}
                    >
                      {found && <span className="absolute left-0 top-0 whitespace-nowrap">{found.label}</span>}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Grid body */}
            <div className="flex items-start gap-1.5 pt-3">
              <div
                aria-hidden="true"
                className={cn(
                  'flex w-4 shrink-0 flex-col text-[9px] font-medium text-ink-muted',
                  compact ? 'gap-[3px]' : 'gap-[4px]',
                )}
              >
                {WEEKDAY_LABELS_MON.map((lbl, i) => (
                  <span
                    key={i}
                    className={cn(
                      'flex items-center justify-end pr-0.5 leading-none',
                      compact ? 'h-[10px]' : 'h-[13px]',
                    )}
                  >
                    {lbl}
                  </span>
                ))}
              </div>

              <div
                role="grid"
                aria-label={`${year} ${METRIC_LABELS[metric]} calendar heatmap (${days.length} days)`}
                className={cn('flex flex-col', compact ? 'gap-[3px]' : 'gap-[4px]')}
              >
                {Array.from({ length: 7 }, (_, rowIdx) => (
                  <div
                    key={rowIdx}
                    role="row"
                    className={cn('flex', compact ? 'gap-[3px]' : 'gap-[4px]')}
                  >
                    {columns.map((col, colIdx) => {
                      const cell = col[rowIdx];
                      if (!cell) {
                        return (
                          <span
                            key={`empty-${colIdx}-${rowIdx}`}
                            role="gridcell"
                            aria-hidden="true"
                            className={cn(compact ? 'h-[10px] w-[10px]' : 'h-[13px] w-[13px]')}
                          />
                        );
                      }

                      const isToday = todayLocal === cell.date;
                      const colorClass =
                        metric === 'MOOD'
                          ? MOOD_COLORS[cell.moodScore ?? 0]
                          : cell.paused
                            ? 'heat-paused border border-border'
                            : ACTIVITY_COLORS[cell.level];
                      const flatIdx = dayIndexMap.get(cell.date) ?? 0;
                      const readable = formatReadableDate(cell.date);
                      const ariaText = `${readable}: ${cell.summary}`;
                      const cellClasses = cn(
                        'rounded-cell transition-transform duration-100',
                        onSelectDate && 'hover:scale-[1.2] focus-visible:z-10 focus-visible:scale-[1.2]',
                        compact ? 'h-[10px] w-[10px]' : 'h-[13px] w-[13px]',
                        colorClass,
                        isToday && 'ring-[1.5px] ring-ribbon ring-offset-1 ring-offset-surface',
                      );

                      return (
                        <Tooltip key={cell.date}>
                          <TooltipTrigger asChild>
                            {onSelectDate ? (
                              <button
                                ref={(el) => {
                                  if (el) cellRefs.current.set(cell.date, el);
                                  else cellRefs.current.delete(cell.date);
                                }}
                                type="button"
                                role="gridcell"
                                tabIndex={cell.date === activeTabDate ? 0 : -1}
                                aria-label={ariaText}
                                onFocus={() => setFocusedDate(cell.date)}
                                onClick={() => onSelectDate(cell.date)}
                                onKeyDown={(e) => handleKeyDown(e, flatIdx)}
                                className={cellClasses}
                              />
                            ) : (
                              <div role="gridcell" aria-label={ariaText} className={cellClasses} />
                            )}
                          </TooltipTrigger>
                          <TooltipContent>
                            <p className="font-medium">{readable}</p>
                            <p className="mt-0.5 text-[11px] text-surface/80">{cell.summary}</p>
                          </TooltipContent>
                        </Tooltip>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </TooltipProvider>
  );
}
