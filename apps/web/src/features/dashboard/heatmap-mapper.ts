import type { HeatmapMetric } from '@life-tracker/shared-types';
import type { HeatmapDayDatum } from '@/components/shared/annual-heatmap';
import type { DashboardHeatmapItem } from '@/features/dashboard/api';

/**
 * Pure mapper converting real backend heatmap rows to AnnualHeatmap visual series.
 * Zero fabricated entries: unlogged days render strictly as level 0.
 */
export function mapHeatmapToSeries(
  rows: DashboardHeatmapItem[],
): Record<HeatmapMetric, HeatmapDayDatum[]> {
  const activity: HeatmapDayDatum[] = [];
  const habits: HeatmapDayDatum[] = [];
  const mood: HeatmapDayDatum[] = [];
  const journal: HeatmapDayDatum[] = [];

  for (const r of rows) {
    const hLevel: 0 | 1 | 2 | 3 | 4 =
      r.habitsCompleted === 0
        ? 0
        : r.habitsCompleted === 1
          ? 1
          : r.habitsCompleted === 2
            ? 2
            : r.habitsCompleted === 3
              ? 3
              : 4;
    const mScore = r.moodAvg !== null ? Math.round(r.moodAvg) : null;
    const mLevel: 0 | 1 | 2 | 3 | 4 =
      mScore === null ? 0 : (Math.max(1, Math.min(4, mScore - 1)) as 1 | 2 | 3 | 4);
    const jLevel: 0 | 1 | 2 | 3 | 4 = r.journalCount === 0 ? 0 : r.journalCount === 1 ? 2 : 4;
    const aLevel: 0 | 1 | 2 | 3 | 4 = !r.hasActivity
      ? 0
      : (Math.min(
          4,
          Math.max(1, (r.habitsCompleted > 0 ? 2 : 0) + (r.journalCount > 0 ? 1 : 0) + (mScore !== null ? 1 : 0)),
        ) as 1 | 2 | 3 | 4);

    const summary = !r.hasActivity
      ? 'No entries logged'
      : `${r.habitsCompleted} habits completed${mScore !== null ? ` · Mood ${r.moodAvg}/5` : ''}${r.journalCount > 0 ? ` · ${r.journalCount} journal` : ''}`;

    activity.push({ date: r.date, level: aLevel, habitsCompleted: r.habitsCompleted, habitsDue: 0, moodScore: mScore, journalCount: r.journalCount, summary });
    habits.push({ date: r.date, level: hLevel, habitsCompleted: r.habitsCompleted, habitsDue: 0, moodScore: mScore, journalCount: r.journalCount, summary });
    mood.push({ date: r.date, level: mLevel, habitsCompleted: r.habitsCompleted, habitsDue: 0, moodScore: mScore, journalCount: r.journalCount, summary });
    journal.push({ date: r.date, level: jLevel, habitsCompleted: r.habitsCompleted, habitsDue: 0, moodScore: mScore, journalCount: r.journalCount, summary });
  }

  return { ACTIVITY: activity, HABITS: habits, MOOD: mood, JOURNAL: journal };
}
