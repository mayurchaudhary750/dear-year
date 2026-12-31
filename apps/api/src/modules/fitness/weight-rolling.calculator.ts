import { diffDays, type LocalDateString } from '@life-tracker/shared-types';

export interface WeightPoint {
  logDate: LocalDateString;
  weightGrams: number;
}

export interface WeightPointWithAvg extends WeightPoint {
  rolling7DayAvgGrams: number | null;
  windowSampleSize: number;
}

/**
 * Computes honest 7-day rolling weight average using calendar window [date - 6d, date].
 * Only reports rolling average when at least 3 logs fall in the window.
 */
export function computeRollingWeightAverage(points: WeightPoint[]): WeightPointWithAvg[] {
  const sorted = [...points].sort((a, b) => (a.logDate < b.logDate ? -1 : a.logDate > b.logDate ? 1 : 0));
  return sorted.map((pt) => {
    const window = sorted.filter((other) => {
      const delta = diffDays(other.logDate, pt.logDate);
      return delta >= 0 && delta <= 6;
    });
    const avg =
      window.length >= 3
        ? Math.round(window.reduce((sum, x) => sum + x.weightGrams, 0) / window.length)
        : null;
    return {
      ...pt,
      rolling7DayAvgGrams: avg,
      windowSampleSize: window.length,
    };
  });
}
