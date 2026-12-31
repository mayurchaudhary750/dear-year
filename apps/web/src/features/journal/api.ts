import type { LocalDateString } from '@life-tracker/shared-types';
import { apiPaginated, apiRequest, buildQuery } from '@/lib/api-client';

export interface JournalEntryDto {
  id: string;
  entryDate: LocalDateString;
  entryType: 'JOURNAL' | 'MEMORY' | 'GRATITUDE' | 'REFLECTION';
  title: string | null;
  bodyMarkdown: string;
  wordCount: number;
  moodScore: number | null;
  locationLabel: string | null;
  isFavorite: boolean;
  tags: Array<{ id: string; name: string; slug: string }>;
  media: Array<{ mediaAssetId: string; url: string; altText: string | null; caption: string | null }>;
}

export const journalApi = {
  list(params?: { year?: number; favorite?: boolean; q?: string; cursor?: string; limit?: number }) {
    return apiPaginated<JournalEntryDto>(`/journal${buildQuery(params ?? {})}`);
  },
  memories(date?: LocalDateString) {
    return apiRequest<{
      referenceDate: LocalDateString;
      favorites: JournalEntryDto[];
      onThisDay: JournalEntryDto[];
    }>(`/journal/memories${buildQuery({ date })}`);
  },
  getOne(id: string) {
    return apiRequest<JournalEntryDto>(`/journal/${id}`);
  },
  create(body: {
    entryDate: LocalDateString;
    entryType?: 'JOURNAL' | 'MEMORY' | 'GRATITUDE' | 'REFLECTION';
    title?: string | null;
    bodyMarkdown: string;
    isFavorite?: boolean;
    moodScore?: number | null;
  }) {
    return apiRequest<JournalEntryDto>('/journal', { method: 'POST', body });
  },
  update(
    id: string,
    body: {
      entryDate?: LocalDateString;
      entryType?: 'JOURNAL' | 'MEMORY' | 'GRATITUDE' | 'REFLECTION';
      title?: string | null;
      bodyMarkdown?: string;
      isFavorite?: boolean;
      moodScore?: number | null;
    },
  ) {
    return apiRequest<JournalEntryDto>(`/journal/${id}`, { method: 'PATCH', body });
  },
  remove(id: string) {
    return apiRequest(`/journal/${id}`, { method: 'DELETE' });
  },
};
