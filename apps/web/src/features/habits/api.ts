import type { LocalDateString } from '@life-tracker/shared-types';
import { apiRequest, buildQuery } from '@/lib/api-client';

export interface HabitScheduleDto {
  effectiveFrom: LocalDateString;
  scheduleKind: 'DAILY' | 'WEEKDAYS' | 'WEEKLY_COUNT' | 'INTERVAL';
  weekdaysMask?: number | null;
  timesPerWeek?: number | null;
  intervalDays?: number | null;
  intervalAnchorDate?: LocalDateString | null;
}

export interface HabitStatsDto {
  currentStreak: number;
  longestStreak: number;
  completionRate: number;
  dueCount: number;
  completedCount: number;
  partialCount: number;
  skippedCount: number;
  pausedCount: number;
  missedCount: number;
  streakUnit: 'DAYS' | 'WEEKS';
}

export interface HabitWithLog {
  id: string;
  title: string;
  description: string | null;
  category: string;
  habitType: 'BOOLEAN' | 'QUANTITATIVE';
  polarity: 'BUILD' | 'QUIT';
  targetValue: number | string | null;
  targetUnit: string | null;
  status: 'ACTIVE' | 'PAUSED' | 'ARCHIVED';
  startDate: LocalDateString;
  endDate: LocalDateString | null;
  effectiveSchedule: HabitScheduleDto | null;
  schedules?: HabitScheduleDto[];
  isDueOnDate: boolean;
  logOnDate: {
    id: string;
    logDate: LocalDateString;
    status: 'COMPLETED' | 'PARTIAL' | 'SKIPPED' | 'MISSED';
    value: number | string | null;
    note: string | null;
  } | null;
  stats?: HabitStatsDto;
}

export const habitsApi = {
  list(params?: { status?: string; date?: LocalDateString }) {
    return apiRequest<HabitWithLog[]>(`/habits${buildQuery(params ?? {})}`);
  },
  getOne(id: string) {
    return apiRequest<HabitWithLog>(`/habits/${id}`);
  },
  getStats(id: string, year?: number) {
    return apiRequest<HabitStatsDto>(`/habits/${id}/stats${buildQuery({ year })}`);
  },
  create(body: {
    title: string;
    description?: string | null;
    category: string;
    habitType: 'BOOLEAN' | 'QUANTITATIVE';
    startDate: LocalDateString;
    scheduleKind: 'DAILY' | 'WEEKDAYS' | 'WEEKLY_COUNT' | 'INTERVAL';
    weekdaysMask?: number;
    timesPerWeek?: number;
    targetValue?: number;
    targetUnit?: string;
  }) {
    return apiRequest<HabitWithLog>('/habits', { method: 'POST', body });
  },
  pause(id: string, startDate: LocalDateString, endDate?: LocalDateString | null, reason?: string) {
    return apiRequest(`/habits/${id}/pause`, {
      method: 'POST',
      body: { startDate, endDate: endDate ?? null, reason: reason ?? null },
    });
  },
  resume(id: string, resumeDate?: LocalDateString) {
    return apiRequest(`/habits/${id}/resume`, { method: 'POST', body: { resumeDate } });
  },
  update(
    id: string,
    body: {
      title?: string;
      description?: string | null;
      category?: string;
      startDate?: LocalDateString;
      endDate?: LocalDateString | null;
      isPinned?: boolean;
    },
  ) {
    return apiRequest<HabitWithLog>(`/habits/${id}`, { method: 'PATCH', body });
  },
  listLogs(id: string, params?: { from?: LocalDateString; to?: LocalDateString }) {
    return apiRequest<Array<{ id: string; logDate: LocalDateString; status: string; value: number | string | null; note: string | null }>>(
      `/habits/${id}/logs${buildQuery(params ?? {})}`,
    );
  },
  archive(id: string, permanent = false) {
    return apiRequest(`/habits/${id}${permanent ? '?permanent=true' : ''}`, { method: 'DELETE' });
  },
  upsertLog(
    id: string,
    date: LocalDateString,
    body: { status: 'COMPLETED' | 'PARTIAL' | 'SKIPPED' | 'MISSED'; value?: number | null; note?: string | null },
  ) {
    return apiRequest(`/habits/${id}/logs/${date}`, { method: 'PUT', body });
  },
  deleteLog(id: string, date: LocalDateString) {
    return apiRequest(`/habits/${id}/logs/${date}`, { method: 'DELETE' });
  },
};
