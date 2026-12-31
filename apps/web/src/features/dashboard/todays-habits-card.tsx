'use client';

import * as React from 'react';
import { Check, Minus, Plus, SkipForward } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export interface HabitCardRowItem {
  id: string;
  title: string;
  category: string;
  habitType: 'BOOLEAN' | 'QUANTITATIVE';
  targetValue?: number;
  targetUnit?: string;
  currentValue?: number;
  status: 'COMPLETED' | 'PARTIAL' | 'SKIPPED' | 'UNLOGGED';
  streakDays: number;
  scheduleLabel: string;
}

export function TodaysHabitsCard({
  habits,
  onToggleBoolean,
  onAdjustQuantitative,
  onToggleSkip,
}: {
  habits: HabitCardRowItem[];
  onToggleBoolean: (id: string) => void;
  onAdjustQuantitative: (id: string, delta: number) => void;
  onToggleSkip: (id: string) => void;
}) {
  const completedCount = habits.filter((h) => h.status === 'COMPLETED').length;
  const dueCount = habits.filter((h) => h.status !== 'SKIPPED').length;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle>Today&rsquo;s Habits</CardTitle>
          <CardDescription>
            Excused skips preserve streaks without inflating completion rates.
          </CardDescription>
        </div>
        <Badge variant="accent" className="tabular-nums">
          {completedCount} / {dueCount}
        </Badge>
      </CardHeader>

      <CardContent className="divide-y divide-border pt-0">
        {habits.map((habit) => {
          const isDone = habit.status === 'COMPLETED';
          const isSkipped = habit.status === 'SKIPPED';
          const isQuant = habit.habitType === 'QUANTITATIVE';

          return (
            <div
              key={habit.id}
              className="flex items-center justify-between gap-3 py-3 first:pt-2 last:pb-1"
            >
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  aria-label={`Mark ${habit.title} ${isDone ? 'incomplete' : 'complete'}`}
                  onClick={() => onToggleBoolean(habit.id)}
                  className={cn(
                    'flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] border transition-colors',
                    isDone
                      ? 'border-accent bg-accent text-white'
                      : isSkipped
                        ? 'border-border bg-subtle text-ink-muted'
                        : 'border-border-strong bg-surface hover:border-accent',
                  )}
                >
                  {isDone && <Check className="h-3.5 w-3.5" strokeWidth={2.4} />}
                  {isSkipped && <SkipForward className="h-3 w-3" strokeWidth={1.8} />}
                </button>

                <div className="min-w-0">
                  <p
                    className={cn(
                      'truncate text-sm font-medium',
                      isDone
                        ? 'text-ink-secondary line-through decoration-border-strong'
                        : isSkipped
                          ? 'text-ink-muted'
                          : 'text-ink',
                    )}
                  >
                    {habit.title}
                  </p>
                  <p className="text-[11px] text-ink-muted tabular-nums">
                    {habit.category} · {habit.scheduleLabel} · {habit.streakDays}d streak
                    {isQuant && habit.targetValue && habit.targetUnit
                      ? ` · ${habit.currentValue ?? 0}/${habit.targetValue} ${habit.targetUnit}`
                      : ''}
                    {isSkipped ? ' · Skipped (excused)' : ''}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {isQuant && !isSkipped && (
                  <>
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label={`Decrease ${habit.title}`}
                      className="h-7 w-7 rounded-[7px]"
                      onClick={() =>
                        onAdjustQuantitative(
                          habit.id,
                          habit.targetUnit === 'ml' ? -250 : -10,
                        )
                      }
                    >
                      <Minus className="h-3 w-3" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label={`Increase ${habit.title}`}
                      className="h-7 w-7 rounded-[7px]"
                      onClick={() =>
                        onAdjustQuantitative(
                          habit.id,
                          habit.targetUnit === 'ml' ? 250 : 10,
                        )
                      }
                    >
                      <Plus className="h-3 w-3" />
                    </Button>
                  </>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-[11px] text-ink-muted hover:text-ink"
                  onClick={() => onToggleSkip(habit.id)}
                >
                  {isSkipped ? 'Undo' : 'Skip'}
                </Button>
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
