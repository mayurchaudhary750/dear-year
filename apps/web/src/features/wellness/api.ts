import type { LocalDateString } from '@life-tracker/shared-types';
import { apiPaginated, apiRequest, buildQuery } from '@/lib/api-client';

export interface MoodLogDto {
  id: string;
  entryDate: LocalDateString;
  loggedAt: string;
  score: number;
  energy: number | null;
  stress: number | null;
  factors: string[];
  note: string | null;
}

export interface WorkoutDto {
  id: string;
  workoutDate: LocalDateString;
  activityType: string;
  title: string;
  durationMinutes: number;
  distanceMeters: number | null;
  rpe: number | null;
  notes: string | null;
}

export interface WeightLogDto {
  id: string;
  logDate: LocalDateString;
  weightGrams: number;
  rolling7DayAvgGrams: number | null;
  windowSampleSize: number;
}

export interface MoodSummaryDto {
  sampleSize: number;
  averageScore: number | null;
}

export interface WellnessAnalyticsDto {
  year: number;
  mood: { sampleSize: number; averageScore: number | null };
  fitness: { sampleSize: number; totalDurationMinutes: number };
  weight: { sampleSize: number };
}

export const wellnessApi = {
  listMoods(params?: { from?: LocalDateString; to?: LocalDateString; cursor?: string; limit?: number }) {
    return apiPaginated<MoodLogDto>(`/mood-logs${buildQuery(params ?? {})}`);
  },
  moodSummary(params?: { from?: LocalDateString; to?: LocalDateString }) {
    return apiRequest<MoodSummaryDto>(`/mood-logs/summary${buildQuery(params ?? {})}`);
  },
  analyticsWellness(year: number) {
    return apiRequest<WellnessAnalyticsDto>(`/analytics/wellness${buildQuery({ year })}`);
  },
  createMood(body: {
    entryDate: LocalDateString;
    score: number;
    energy?: number | null;
    stress?: number | null;
    factors: string[];
    note?: string | null;
  }) {
    return apiRequest<MoodLogDto>('/mood-logs', { method: 'POST', body });
  },
  listWorkouts(params?: { from?: LocalDateString; to?: LocalDateString; cursor?: string; limit?: number }) {
    return apiPaginated<WorkoutDto>(`/fitness/workouts${buildQuery(params ?? {})}`);
  },
  createWorkout(body: {
    workoutDate: LocalDateString;
    activityType: string;
    title: string;
    durationMinutes: number;
    distanceMeters?: number | null;
    rpe?: number | null;
  }) {
    return apiRequest<WorkoutDto>('/fitness/workouts', { method: 'POST', body });
  },
  listWeight(params?: { from?: LocalDateString; to?: LocalDateString }) {
    return apiRequest<WeightLogDto[]>(`/fitness/weight${buildQuery(params ?? {})}`);
  },
  createWeight(body: { logDate: LocalDateString; weightGrams: number; bodyFatPct?: number | null; note?: string | null }) {
    return apiRequest<WeightLogDto>('/fitness/weight', { method: 'POST', body });
  },
  deleteMood(id: string) {
    return apiRequest(`/mood-logs/${id}`, { method: 'DELETE' });
  },
  deleteWorkout(id: string) {
    return apiRequest(`/fitness/workouts/${id}`, { method: 'DELETE' });
  },
  deleteWeight(id: string) {
    return apiRequest(`/fitness/weight/${id}`, { method: 'DELETE' });
  },
};
