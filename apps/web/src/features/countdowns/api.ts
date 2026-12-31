import type { LocalDateString } from '@life-tracker/shared-types';
import { apiRequest, buildQuery } from '@/lib/api-client';

export interface CountdownDto {
  id: string;
  title: string;
  description: string | null;
  targetDate: LocalDateString;
  effectiveDate: LocalDateString;
  category: string;
  recurrence: 'NONE' | 'ANNUAL';
  isPinned: boolean;
  daysDelta: number;
  daysRemaining: number;
  daysSince: number;
  isToday: boolean;
}

export const countdownsApi = {
  list(year?: number) {
    return apiRequest<CountdownDto[]>(`/countdowns${buildQuery({ year })}`);
  },
  togglePin(id: string, isPinned: boolean) {
    return apiRequest(`/countdowns/${id}`, { method: 'PATCH', body: { isPinned } });
  },
  update(
    id: string,
    body: {
      title?: string;
      description?: string | null;
      targetDate?: LocalDateString;
      category?: string;
      recurrence?: 'NONE' | 'ANNUAL';
      isPinned?: boolean;
    },
  ) {
    return apiRequest<CountdownDto>(`/countdowns/${id}`, { method: 'PATCH', body });
  },
  create(body: {
    title: string;
    description?: string | null;
    targetDate: LocalDateString;
    category?: string;
    recurrence?: 'NONE' | 'ANNUAL';
    isPinned?: boolean;
  }) {
    return apiRequest<CountdownDto>('/countdowns', { method: 'POST', body });
  },
  remove(id: string) {
    return apiRequest(`/countdowns/${id}`, { method: 'DELETE' });
  },
};
