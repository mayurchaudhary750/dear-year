import type { LocalDateString, OptionalModuleKey, YearProgress } from '@life-tracker/shared-types';
import { apiRequest, buildQuery } from '@/lib/api-client';
import type { HabitWithLog } from '@/features/habits/api';

export interface DashboardHeatmapItem {
  date: LocalDateString;
  hasActivity: boolean;
  habitsCompleted: number;
  moodAvg: number | null;
  journalCount: number;
}

export interface DashboardGoalItem {
  id: string;
  title: string;
  category: string;
  timeframe: string;
  progressMode: string;
  progressPct: number;
  status: string;
  targetDate: LocalDateString | null;
}

export interface DashboardMemoryItem {
  id: string;
  entryDate: LocalDateString;
  entryType: string;
  title: string | null;
  excerpt: string;
  isFavorite: boolean;
  moodScore: number | null;
}

export interface DashboardCountdownItem {
  id: string;
  title: string;
  category: string;
  targetDate: LocalDateString;
  effectiveDate: LocalDateString;
  daysDelta: number;
}

export interface DashboardResponse {
  todayLocal: LocalDateString;
  activeYear: number;
  yearIntention: string | null;
  yearProgress: YearProgress;
  enabledModules: OptionalModuleKey[];
  daysLoggedCount: number;
  heatmap: DashboardHeatmapItem[];
  todaysHabits: HabitWithLog[];
  upcomingHabitsCount?: number;
  nextHabitStartDate?: LocalDateString | null;
  activeGoals: DashboardGoalItem[];
  activeGoalsCount?: number;
  recentMemories: DashboardMemoryItem[];
  pinnedCountdowns: DashboardCountdownItem[];
}

export const dashboardApi = {
  get(year?: number, date?: LocalDateString) {
    return apiRequest<DashboardResponse>(`/dashboard${buildQuery({ year, date })}`);
  },
};
