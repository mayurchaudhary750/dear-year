import type { z } from 'zod';
import type {
  loginSchema,
  onboardingCompleteSchema,
  signupSchema,
  updatePreferencesSchema,
  updateProfileSchema,
} from '@life-tracker/validation';

export type LoginInput = z.infer<typeof loginSchema>;
export type SignupInput = z.infer<typeof signupSchema>;
export type OnboardingCompleteInput = z.infer<typeof onboardingCompleteSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;
