import type {
  LoginInput,
  OnboardingCompleteInput,
  SignupInput,
  UpdatePreferencesInput,
  UpdateProfileInput,
} from './types';
import { apiRequest } from '@/lib/api-client';

export interface AuthUserPreferences {
  userId: string;
  timezone: string;
  weekStartsOn: 0 | 1;
  dateFormat: string;
  unitSystem: 'METRIC' | 'IMPERIAL';
  defaultCurrency: string;
  activeTrackingYear: number;
  defaultHeatmapMetric: string;
  hideFinanceBalances: boolean;
  reminderEnabled: boolean;
  reminderLocalTime: string | null;
  onboardingStep: number;
  feb29RecurrencePolicy: 'FEB_28' | 'MAR_01';
}

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  handle: string | null;
  bio: string | null;
  emailVerifiedAt: string | null;
  onboardingCompletedAt: string | null;
  preferences: AuthUserPreferences | null;
}

export interface ActiveSession {
  id: string;
  userAgent: string | null;
  lastUsedAt: string;
  createdAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export const authApi = {
  register(input: Omit<SignupInput, 'confirmPassword'>) {
    return apiRequest<{ id: string; email: string; displayName: string; onboardingCompleted: boolean }>(
      '/auth/register',
      { method: 'POST', body: input, skipRefresh: true },
    );
  },
  login(input: LoginInput) {
    return apiRequest<{ id: string; email: string; displayName: string; onboardingCompleted: boolean }>(
      '/auth/login',
      { method: 'POST', body: input, skipRefresh: true },
    );
  },
  logout() {
    return apiRequest<{ loggedOut: boolean }>('/auth/logout', { method: 'POST', skipRefresh: true });
  },
  me() {
    const hasCsrfCookie =
      typeof document !== 'undefined' && /(?:^|;\s*)lt_csrf=/.test(document.cookie);
    return apiRequest<AuthUser>('/auth/me', hasCsrfCookie ? undefined : { skipRefresh: true });
  },
  forgotPassword(email: string) {
    return apiRequest<{ message: string }>('/auth/password/forgot', {
      method: 'POST',
      body: { email },
      skipRefresh: true,
    });
  },
  resetPassword(token: string, newPassword: string) {
    return apiRequest<{ reset: boolean }>('/auth/password/reset', {
      method: 'POST',
      body: { token, newPassword },
      skipRefresh: true,
    });
  },
  changePassword(currentPassword: string, newPassword: string) {
    return apiRequest<{ changed: boolean }>('/auth/password/change', {
      method: 'POST',
      body: { currentPassword, newPassword },
    });
  },
  listSessions() {
    return apiRequest<ActiveSession[]>('/auth/sessions');
  },
  revokeSession(sessionId: string) {
    return apiRequest<{ revoked: boolean }>(`/auth/sessions/${sessionId}`, { method: 'DELETE' });
  },
  revokeOtherSessions() {
    return apiRequest<{ revokedCount: number }>('/auth/sessions/revoke-others', { method: 'POST' });
  },
  updateProfile(input: UpdateProfileInput) {
    return apiRequest<Partial<AuthUser>>('/users/me', { method: 'PATCH', body: input });
  },
  updatePreferences(input: UpdatePreferencesInput) {
    return apiRequest<AuthUserPreferences>('/users/me/preferences', { method: 'PATCH', body: input });
  },
  completeOnboarding(input: OnboardingCompleteInput) {
    return apiRequest<{ completed: boolean; trackingYear: number }>('/users/me/onboarding', {
      method: 'PATCH',
      body: input,
    });
  },
  deleteAccount(currentPassword: string) {
    return apiRequest<{ deleted: boolean }>('/users/me', {
      method: 'DELETE',
      body: { currentPassword, confirmation: 'DELETE MY ACCOUNT' },
    });
  },
};
