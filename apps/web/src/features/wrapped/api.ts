import { apiRequest } from '@/lib/api-client';

export interface WrappedSnapshotDto {
  id: string;
  year: number;
  isFinalized: boolean;
  isStale?: boolean;
  generatedAt: string;
  payloadJson: {
    year: number;
    totalDaysInYear: number;
    daysLogged: number;
    lowDataMode: boolean;
    habitCompletions: number;
    goalsCompleted: number;
    journalEntries: number;
    wordsWritten: number;
    moodLogs: number;
    averageMood: number | null;
    workouts: number;
    activeHours: number;
    learningHours: number;
    financeHighlights?: Array<{ currency: string; savingsRatePct: number | null; transactionCount: number }>;
  };
}

export const wrappedApi = {
  get(year: number) {
    return apiRequest<WrappedSnapshotDto | null>(`/wrapped/${year}`);
  },
  generate(year: number, includeFinance: boolean) {
    return apiRequest<WrappedSnapshotDto>(`/wrapped/${year}/generate`, {
      method: 'POST',
      body: { includeFinance, finalize: false },
    });
  },
};
