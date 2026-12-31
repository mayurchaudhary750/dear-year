export interface GoalProgressInput {
  progressMode: 'MILESTONE' | 'NUMERIC' | 'HABIT_LINKED' | 'MANUAL';
  startValue?: number | null;
  currentValue?: number | null;
  targetValue?: number | null;
  manualProgressPct?: number;
  milestones?: Array<{ weight: number; isCompleted: boolean }>;
  linkedHabits?: Array<{ completions: number; targetCompletions: number | null }>;
}

export function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Pure calculator supporting milestones (weighted), numeric (increasing OR decreasing),
 * habit-linked ratios, and manual percentages.
 */
export function computeGoalProgressPct(input: GoalProgressInput): number {
  switch (input.progressMode) {
    case 'MILESTONE': {
      const ms = input.milestones ?? [];
      if (ms.length === 0) return 0;
      const totalWeight = ms.reduce((sum, m) => sum + Math.max(1, m.weight), 0);
      const doneWeight = ms
        .filter((m) => m.isCompleted)
        .reduce((sum, m) => sum + Math.max(1, m.weight), 0);
      return totalWeight === 0 ? 0 : clampPct((doneWeight / totalWeight) * 100);
    }

    case 'NUMERIC': {
      const start = input.startValue ?? 0;
      const current = input.currentValue ?? start;
      const target = input.targetValue;
      if (target === null || target === undefined || target === start) {
        return 0;
      }
      // Handles both increasing (0 -> 24 books) and decreasing (100000 -> 0 debt)!
      const ratio = (current - start) / (target - start);
      return clampPct(ratio * 100);
    }

    case 'HABIT_LINKED': {
      const links = input.linkedHabits ?? [];
      const targeted = links.filter((l) => l.targetCompletions && l.targetCompletions > 0);
      if (targeted.length === 0) return 0;
      const avgRatio =
        targeted.reduce((sum, l) => {
          const cap = Math.min(1, l.completions / (l.targetCompletions as number));
          return sum + cap;
        }, 0) / targeted.length;
      return clampPct(avgRatio * 100);
    }

    case 'MANUAL':
      return clampPct(input.manualProgressPct ?? 0);
  }
}
