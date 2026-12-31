import type { LocalDateString } from '@life-tracker/shared-types';
import { apiRequest } from '@/lib/api-client';

export interface CalendarYearResponse {
  year: number;
  totalDays: number;
  days: Array<{
    date: LocalDateString;
    hasCheckIn: boolean;
    dayRating: number | null;
    habitsCompleted: number;
  }>;
}

export interface DailyDetailResponse {
  date: LocalDateString;
  dailyEntry: {
    id: string;
    entryDate: LocalDateString;
    highlight: string | null;
    intention: string | null;
    reflection: string | null;
    dayRating: number | null;
    checkedInAt: string | null;
  } | null;
  habitLogs: Array<{
    id: string;
    habitId: string;
    logDate: LocalDateString;
    status: string;
    value: string | null;
    habit: { id: string; title: string; habitType: string; targetUnit: string | null };
  }>;
  moodLogs: Array<{ id: string; score: number; energy: number | null; stress: number | null; note: string | null }>;
  journalEntries: Array<{ id: string; title: string | null; bodyMarkdown: string; entryType: string }>;
  workouts: Array<{ id: string; title: string; activityType: string; durationMinutes: number }>;
  weightLogs: Array<{ id: string; weightGrams: number }>;
  wellnessMetrics: { sleepMinutes: number | null; waterMl: number | null; steps: number | null } | null;
  financeTransactions: Array<{
    id: string;
    txType: 'INCOME' | 'EXPENSE' | 'TRANSFER';
    amountMinor: string;
    currency: string;
    payee: string | null;
    account: { name: string };
    category: { name: string } | null;
  }>;
  learningSessions: Array<{ id: string; topic: string; durationMinutes: number }>;
  countdowns: Array<{ id: string; title: string; category: string }>;
}

export const calendarApi = {
  getYear(year: number) {
    return apiRequest<CalendarYearResponse>(`/calendar/${year}`);
  },
  getDay(date: LocalDateString) {
    return apiRequest<DailyDetailResponse>(`/days/${date}`);
  },
  upsertDay(
    date: LocalDateString,
    body: {
      highlight?: string | null;
      intention?: string | null;
      reflection?: string | null;
      dayRating?: number | null;
      markCheckedIn?: boolean;
    },
  ) {
    return apiRequest(`/days/${date}`, { method: 'PUT', body });
  },
};
