import type { LocalDateString } from '@life-tracker/shared-types';
import { apiRequest, buildQuery } from '@/lib/api-client';

export interface LearningItemDto {
  id: string;
  itemType: string;
  title: string;
  authorOrSource: string | null;
  status: 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED' | 'PAUSED' | 'DROPPED';
  progressUnit: string;
  progressCurrent: number;
  progressTotal: number | null;
  rating: number | null;
  notes?: Array<{ id: string; bodyMarkdown: string; createdAt: string }>;
}

export const learningApi = {
  listItems(params?: { status?: string; type?: string; q?: string }) {
    return apiRequest<LearningItemDto[]>(`/learning/items${buildQuery(params ?? {})}`);
  },
  getItem(id: string) {
    return apiRequest<LearningItemDto>(`/learning/items/${id}`);
  },
  createItem(body: {
    itemType: 'BOOK' | 'COURSE' | 'ARTICLE' | 'VIDEO' | 'PODCAST' | 'PROJECT' | 'PAPER' | 'OTHER';
    title: string;
    authorOrSource?: string | null;
    progressUnit?: 'PAGES' | 'LESSONS' | 'CHAPTERS' | 'MINUTES' | 'PERCENT' | 'NONE';
    progressTotal?: number | null;
  }) {
    return apiRequest<LearningItemDto>('/learning/items', { method: 'POST', body });
  },
  updateItem(
    id: string,
    body: {
      title?: string;
      authorOrSource?: string | null;
      status?: 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED' | 'PAUSED' | 'DROPPED';
      progressCurrent?: number;
      progressTotal?: number | null;
      rating?: number | null;
    },
  ) {
    return apiRequest<LearningItemDto>(`/learning/items/${id}`, { method: 'PATCH', body });
  },
  deleteItem(id: string) {
    return apiRequest(`/learning/items/${id}`, { method: 'DELETE' });
  },
  addNote(itemId: string, bodyMarkdown: string) {
    return apiRequest<{ id: string; bodyMarkdown: string; createdAt: string }>(`/learning/items/${itemId}/notes`, {
      method: 'POST',
      body: { bodyMarkdown },
    });
  },
  updateNote(itemId: string, noteId: string, bodyMarkdown: string) {
    return apiRequest<{ id: string; bodyMarkdown: string; createdAt: string }>(
      `/learning/items/${itemId}/notes/${noteId}`,
      { method: 'PATCH', body: { bodyMarkdown } },
    );
  },
  deleteNote(itemId: string, noteId: string) {
    return apiRequest(`/learning/items/${itemId}/notes/${noteId}`, { method: 'DELETE' });
  },
  logSession(body: {
    learningItemId?: string | null;
    sessionDate: LocalDateString;
    topic: string;
    durationMinutes: number;
    progressDelta?: number | null;
  }) {
    return apiRequest('/learning/sessions', { method: 'POST', body });
  },
};
