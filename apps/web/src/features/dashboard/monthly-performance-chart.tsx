'use client';

import * as React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { OptionalModuleKey } from '@life-tracker/shared-types';

export interface MonthlyPerfPoint {
  month: string;
  habitsPct: number | null;
  moodAvg: number | null;
  journalEntries: number;
  learningHours: number;
}

type ChartMetric = 'habitsPct' | 'moodAvg' | 'journalEntries' | 'learningHours';

const METRIC_META: Record<
  ChartMetric,
  { label: string; unit: string; moduleKey: OptionalModuleKey; domain?: [number, number] }
> = {
  habitsPct: { label: 'Habits', unit: '%', moduleKey: 'habits', domain: [0, 100] },
  moodAvg: { label: 'Mood', unit: ' / 5', moduleKey: 'mood', domain: [0, 5] },
  journalEntries: { label: 'Journal', unit: ' entries', moduleKey: 'journal' },
  learningHours: { label: 'Learning', unit: ' hrs', moduleKey: 'learning' },
};

export function MonthlyPerformanceChart({
  year,
  data,
  enabledModules,
}: {
  year: number;
  data: MonthlyPerfPoint[];
  enabledModules?: OptionalModuleKey[];
}) {
  const availableMetrics = React.useMemo(
    () =>
      (Object.keys(METRIC_META) as ChartMetric[]).filter(
        (k) => !enabledModules || enabledModules.includes(METRIC_META[k].moduleKey),
      ),
    [enabledModules],
  );
  const [metric, setMetric] = React.useState<ChartMetric>('habitsPct');
  const activeMetric: ChartMetric = availableMetrics.includes(metric)
    ? metric
    : (availableMetrics[0] ?? 'habitsPct');
  const meta = METRIC_META[activeMetric];

  if (availableMetrics.length === 0) return null;

  return (
    <Card>
      <CardHeader className="flex-col gap-3 sm:flex-row sm:items-center sm:justify-between space-y-0">
        <div>
          <CardTitle>Monthly Performance · {year}</CardTitle>
          <CardDescription>
            Monthly totals from saved logs. Future months stay blank.
          </CardDescription>
        </div>

        <div className="inline-flex items-center gap-1 self-start rounded-[10px] border border-border bg-subtle p-1 sm:self-auto">
          {availableMetrics.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setMetric(k)}
              className={cn(
                'rounded-[7px] px-2.5 py-1 text-xs font-medium transition-colors',
                activeMetric === k
                  ? 'bg-surface text-ink shadow-sm'
                  : 'text-ink-secondary hover:text-ink',
              )}
            >
              {METRIC_META[k].label}
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent className="pt-2">
        <div className="h-[240px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#DDD5C7" vertical={false} />
              <XAxis
                dataKey="month"
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#696257', fontSize: 11 }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                domain={meta.domain}
                tick={{ fill: '#696257', fontSize: 11 }}
              />
              <Tooltip
                cursor={{ fill: '#EAE4D8' }}
                contentStyle={{
                  backgroundColor: '#FCFBF7',
                  border: '1px solid #DDD5C7',
                  borderRadius: '10px',
                  fontSize: '12px',
                  boxShadow: '0 14px 40px -12px rgba(24, 23, 19, 0.12)',
                }}
                formatter={(value: unknown) => [typeof value === 'number' ? `${value}${meta.unit}` : 'No data', meta.label]}
              />
              <Bar
                dataKey={activeMetric}
                fill="#1F4A38"
                radius={[4, 4, 0, 0]}
                maxBarSize={32}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
