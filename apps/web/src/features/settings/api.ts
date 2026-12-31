import type { OptionalModuleKey } from '@life-tracker/shared-types';
import { apiRequest } from '@/lib/api-client';

export interface TrackingYearDto {
  id: string;
  year: number;
  status: 'PLANNED' | 'ACTIVE' | 'ARCHIVED';
  intention: string | null;
  isDefault: boolean;
  daysInYear: number;
}

export interface ExportJobDto {
  id: string;
  format: 'JSON' | 'CSV_ZIP' | 'FULL_ZIP';
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'EXPIRED';
  yearFilter: number | null;
  sizeBytes: string | null;
  requestedAt: string;
  expiresAt: string | null;
}

export const settingsApi = {
  listYears() {
    return apiRequest<TrackingYearDto[]>('/years');
  },
  createYear(input: number | { year: number; status?: 'PLANNED' | 'ACTIVE' | 'ARCHIVED'; intention?: string | null }) {
    const body = typeof input === 'number' ? { year: input } : input;
    return apiRequest<TrackingYearDto>('/years', { method: 'POST', body });
  },
  updateYear(year: number, body: { status?: 'PLANNED' | 'ACTIVE' | 'ARCHIVED'; intention?: string | null; isDefault?: boolean }) {
    return apiRequest<TrackingYearDto>(`/years/${year}`, { method: 'PATCH', body });
  },
  listModules() {
    return apiRequest<Array<{ moduleKey: OptionalModuleKey; isEnabled: boolean; sortOrder: number }>>('/modules');
  },
  updateModules(modules: Array<{ moduleKey: OptionalModuleKey; isEnabled: boolean }>) {
    return apiRequest('/modules', { method: 'PATCH', body: { modules } });
  },
  listExports() {
    return apiRequest<ExportJobDto[]>('/exports');
  },
  requestExport(format: 'JSON' | 'CSV_ZIP' | 'FULL_ZIP', yearFilter?: number | null) {
    return apiRequest<ExportJobDto>('/exports', { method: 'POST', body: { format, yearFilter: yearFilter ?? null } });
  },
};
