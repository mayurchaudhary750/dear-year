import type { LocalDateString } from '@life-tracker/shared-types';
import { apiRequest, buildQuery } from '@/lib/api-client';

export interface GoalMilestoneDto {
  id: string;
  title: string;
  dueDate: string | null;
  weight: number;
  isCompleted: boolean;
}

export interface GoalDto {
  id: string;
  trackingYear: number;
  title: string;
  description: string | null;
  category: string;
  timeframe: string;
  startDate: LocalDateString;
  targetDate: LocalDateString | null;
  progressMode: 'MILESTONE' | 'NUMERIC' | 'HABIT_LINKED' | 'MANUAL';
  startValue: number | string | null;
  currentValue: number | string | null;
  targetValue: number | string | null;
  unit: string | null;
  status: string;
  progressPct: number;
  milestones: GoalMilestoneDto[];
  progressLogs: Array<{ id: string; logDate: string; progressPctSnapshot: number; note: string | null }>;
}

export const goalsApi = {
  list(params?: { year?: number; status?: string; category?: string }) {
    return apiRequest<GoalDto[]>(`/goals${buildQuery(params ?? {})}`);
  },
  getOne(id: string) {
    return apiRequest<GoalDto>(`/goals/${id}`);
  },
  create(body: {
    trackingYear: number;
    title: string;
    description?: string | null;
    category: string;
    timeframe: 'ANNUAL' | 'QUARTERLY' | 'MONTHLY' | 'CUSTOM' | 'MULTI_YEAR';
    startDate: LocalDateString;
    targetDate?: LocalDateString | null;
    progressMode: 'MILESTONE' | 'NUMERIC' | 'HABIT_LINKED' | 'MANUAL';
    startValue?: number | null;
    currentValue?: number | null;
    targetValue?: number | null;
    unit?: string | null;
    milestones?: Array<{ title: string; weight?: number }>;
  }) {
    return apiRequest<GoalDto>('/goals', { method: 'POST', body });
  },
  addMilestone(goalId: string, body: { title: string; weight?: number; dueDate?: LocalDateString | null }) {
    return apiRequest<GoalMilestoneDto>(`/goals/${goalId}/milestones`, { method: 'POST', body });
  },
  toggleMilestone(goalId: string, milestoneId: string, isCompleted: boolean) {
    return apiRequest<GoalDto>(`/goals/${goalId}/milestones/${milestoneId}`, {
      method: 'PATCH',
      body: { isCompleted },
    });
  },
  deleteMilestone(goalId: string, milestoneId: string) {
    return apiRequest(`/goals/${goalId}/milestones/${milestoneId}`, { method: 'DELETE' });
  },
  update(
    id: string,
    body: {
      title?: string;
      description?: string | null;
      category?: string;
      status?: string;
      targetDate?: LocalDateString | null;
      isPinned?: boolean;
      manualProgressPct?: number;
    },
  ) {
    return apiRequest<GoalDto>(`/goals/${id}`, { method: 'PATCH', body });
  },
  logProgress(
    id: string,
    body: { logDate: LocalDateString; newValue?: number | null; manualProgressPct?: number | null; note?: string | null },
  ) {
    return apiRequest<GoalDto>(`/goals/${id}/progress`, { method: 'POST', body });
  },
  delete(id: string) {
    return apiRequest(`/goals/${id}`, { method: 'DELETE' });
  },
};
