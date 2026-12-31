import type { OnboardingCompleteInput } from '@life-tracker/validation';

const STORAGE_KEY = 'lt_onboarding_preview_v1';

/**
 * Temporary Milestone 2A local persistence for onboarding preview flow.
 * Replaced by PATCH /api/v1/users/me/onboarding in Phase 4 integration.
 */
export function saveOnboardingDraft(data: Partial<OnboardingCompleteInput>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors in preview mode.
  }
}

export function loadOnboardingDraft(): Partial<OnboardingCompleteInput> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<OnboardingCompleteInput>;
  } catch {
    return null;
  }
}
