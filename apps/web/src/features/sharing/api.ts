import { apiRequest } from '@/lib/api-client';

export interface ShareLinkDto {
  id: string;
  tokenPrefix: string;
  cardType: string;
  format: string;
  viewCount: number;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface SharePreviewInput {
  cardType: 'STARTER_PACK' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEAR_IN_PIXELS' | 'GOAL_COMPLETION' | 'WRAPPED';
  format: 'STORY_9_16' | 'SQUARE_1_1';
  trackingYear: number;
  privacy: {
    showDisplayName: boolean;
    showExactCounts: boolean;
    showReflection: boolean;
    showFinance: boolean;
  };
}

export const sharingApi = {
  preview(input: SharePreviewInput) {
    return apiRequest<Record<string, unknown>>('/shares/cards/preview', { method: 'POST', body: input });
  },
  createLink(input: SharePreviewInput & { expiresInDays?: number | null }) {
    return apiRequest<{ id: string; url: string; tokenPrefix: string; expiresAt: string | null }>(
      '/shares/links',
      { method: 'POST', body: input },
    );
  },
  listLinks() {
    return apiRequest<ShareLinkDto[]>('/shares/links');
  },
  revokeLink(id: string) {
    return apiRequest(`/shares/links/${id}`, { method: 'DELETE' });
  },
  readPublic(token: string) {
    return apiRequest<{
      cardType: string;
      format: string;
      snapshot: Record<string, unknown>;
      createdAt: string;
    }>(`/public/shares/${encodeURIComponent(token)}`, { skipRefresh: true });
  },
};
