import { apiRequest, buildQuery } from '@/lib/api-client';

export interface AnalyticsOverviewDto {
  year: number;
  habitCompletions: number;
  journalEntries: number;
  moodLogs: number;
  workouts: number;
  learningHours: number;
  sampleNote: string;
}

export interface AnalyticsHabitsDto {
  year: number;
  sampleSize: number;
  weekdayConsistency: Array<{ weekday: number; completed: number; total: number; ratePct: number | null }>;
}

export interface AnalyticsMonthlyDto {
  year: number;
  months: Array<{
    month: number;
    habitsCompletionPct: number | null;
    moodAvg: number | null;
    moodSampleSize: number;
    journalEntries: number;
    learningHours: number;
  }>;
  disclaimer: string;
}

export const analyticsApi = {
  overview(year: number) {
    return apiRequest<AnalyticsOverviewDto>(`/analytics/overview${buildQuery({ year })}`);
  },
  habits(year: number) {
    return apiRequest<AnalyticsHabitsDto>(`/analytics/habits${buildQuery({ year })}`);
  },
  monthly(year: number) {
    return apiRequest<AnalyticsMonthlyDto>(`/analytics/monthly${buildQuery({ year })}`);
  },
};
