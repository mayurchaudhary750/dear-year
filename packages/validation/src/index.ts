import { z } from 'zod';
import {
  isValidLocalDate,
  MAX_TRACKING_YEAR,
  MIN_TRACKING_YEAR,
  SUPPORTED_CURRENCIES,
} from '@life-tracker/shared-types';

export const localDateSchema = z
  .string()
  .refine((val) => isValidLocalDate(val), { message: 'Must be a valid YYYY-MM-DD calendar date.' });

export const trackingYearSchema = z
  .number()
  .int()
  .min(MIN_TRACKING_YEAR)
  .max(MAX_TRACKING_YEAR);

export const ianaTimezoneSchema = z.string().min(1).max(64).refine(
  (tz) => {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  },
  { message: 'Must be a valid IANA timezone identifier.' },
);

export const currencySchema = z
  .string()
  .length(3)
  .transform((s) => s.toUpperCase())
  .refine((code) => SUPPORTED_CURRENCIES.includes(code), {
    message: 'Unsupported ISO-4217 currency code.',
  });

export const optionalModuleKeySchema = z.enum([
  'habits',
  'goals',
  'journal',
  'mood',
  'fitness',
  'finance',
  'learning',
  'countdowns',
  'wrapped',
  'sharing',
]);

export const onboardingStep1Schema = z.object({
  displayName: z.string().trim().min(1, 'Please enter your name.').max(100),
  timezone: ianaTimezoneSchema,
  weekStartsOn: z.union([z.literal(0), z.literal(1)]),
  unitSystem: z.enum(['METRIC', 'IMPERIAL']),
  defaultCurrency: currencySchema,
});

export const onboardingStep2Schema = z.object({
  trackingYear: trackingYearSchema,
  intention: z.string().trim().max(280).optional(),
});

export const onboardingStep3Schema = z.object({
  preset: z.enum(['balanced', 'minimal', 'student', 'creator', 'custom']),
  enabledModules: z.array(optionalModuleKeySchema).min(0),
});

export const starterHabitSchema = z.object({
  title: z.string().trim().min(1).max(120),
  habitType: z.enum(['BOOLEAN', 'QUANTITATIVE']).default('BOOLEAN'),
  scheduleKind: z.enum(['DAILY', 'WEEKDAYS', 'WEEKLY_COUNT']).default('DAILY'),
  targetValue: z.number().positive().optional(),
  targetUnit: z.string().trim().max(24).optional(),
});

export const onboardingCompleteSchema = onboardingStep1Schema
  .merge(onboardingStep2Schema)
  .merge(onboardingStep3Schema)
  .extend({
    starterHabits: z.array(starterHabitSchema).max(5).default([]),
    firstGoalTitle: z.string().trim().max(160).optional(),
  });

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(320),
  password: z.string().min(1, 'Enter your password.').max(128),
});

export const registerApiSchema = z.object({
  displayName: z.string().trim().min(1, 'Please enter your name.').max(100),
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(320),
  password: z.string().min(10, 'Use at least 10 characters.').max(128),
});

export const signupSchema = registerApiSchema
  .extend({
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(320),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(20).max(200),
  newPassword: z.string().min(10, 'Use at least 10 characters.').max(128),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(10, 'Use at least 10 characters.').max(128),
});

export const deleteAccountSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  confirmation: z.literal('DELETE MY ACCOUNT'),
});

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(100).optional(),
  handle: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,40}$/, 'Handle must be 3–40 chars of letters, numbers, or underscores.')
    .nullable()
    .optional(),
  bio: z.string().trim().max(280).nullable().optional(),
});

export const updatePreferencesSchema = z.object({
  timezone: ianaTimezoneSchema.optional(),
  weekStartsOn: z.union([z.literal(0), z.literal(1)]).optional(),
  dateFormat: z.enum(['MMM_D_YYYY', 'DD_MMM_YYYY', 'YYYY_MM_DD']).optional(),
  unitSystem: z.enum(['METRIC', 'IMPERIAL']).optional(),
  defaultCurrency: currencySchema.optional(),
  activeTrackingYear: trackingYearSchema.optional(),
  defaultHeatmapMetric: z.enum(['ACTIVITY', 'HABITS', 'MOOD', 'JOURNAL']).optional(),
  hideFinanceBalances: z.boolean().optional(),
  reminderEnabled: z.boolean().optional(),
  reminderLocalTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Must be HH:mm wall-clock format.')
    .nullable()
    .optional(),
  feb29RecurrencePolicy: z.enum(['FEB_28', 'MAR_01']).optional(),
});

export const createTrackingYearSchema = z.object({
  year: trackingYearSchema,
  status: z.enum(['PLANNED', 'ACTIVE', 'ARCHIVED']).default('ACTIVE'),
  intention: z.string().trim().max(280).nullable().optional(),
  isDefault: z.boolean().optional(),
  copyHabitsFromYear: trackingYearSchema.optional(),
  copyModulesFromYear: trackingYearSchema.optional(),
});

export const updateTrackingYearSchema = z.object({
  status: z.enum(['PLANNED', 'ACTIVE', 'ARCHIVED']).optional(),
  intention: z.string().trim().max(280).nullable().optional(),
  isDefault: z.boolean().optional(),
});

export const bulkModulePreferencesSchema = z.object({
  modules: z
    .array(
      z.object({
        moduleKey: optionalModuleKeySchema,
        isEnabled: z.boolean(),
        sortOrder: z.number().int().min(0).max(100).optional(),
      }),
    )
    .min(1)
    .max(20),
});

export const upsertDailyEntrySchema = z.object({
  highlight: z.string().trim().max(280).nullable().optional(),
  intention: z.string().trim().max(280).nullable().optional(),
  reflection: z.string().max(10000).nullable().optional(),
  dayRating: z.number().int().min(1).max(5).nullable().optional(),
  markCheckedIn: z.boolean().optional(),
});

export const habitScheduleInputSchema = z
  .object({
    effectiveFrom: localDateSchema,
    scheduleKind: z.enum(['DAILY', 'WEEKDAYS', 'WEEKLY_COUNT', 'INTERVAL']),
    weekdaysMask: z.number().int().min(1).max(127).nullable().optional(),
    timesPerWeek: z.number().int().min(1).max(7).nullable().optional(),
    intervalDays: z.number().int().min(2).max(366).nullable().optional(),
    intervalAnchorDate: localDateSchema.nullable().optional(),
    targetValueOverride: z.number().positive().nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.scheduleKind === 'WEEKDAYS' && !val.weekdaysMask) {
      ctx.addIssue({ code: 'custom', path: ['weekdaysMask'], message: 'weekdaysMask is required.' });
    }
    if (val.scheduleKind === 'WEEKLY_COUNT' && !val.timesPerWeek) {
      ctx.addIssue({ code: 'custom', path: ['timesPerWeek'], message: 'timesPerWeek is required.' });
    }
    if (val.scheduleKind === 'INTERVAL' && (!val.intervalDays || !val.intervalAnchorDate)) {
      ctx.addIssue({ code: 'custom', path: ['intervalDays'], message: 'intervalDays and intervalAnchorDate are required.' });
    }
  });

export const createHabitSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().max(400).nullable().optional(),
    category: z.string().trim().min(1).max(40).default('General'),
    habitType: z.enum(['BOOLEAN', 'QUANTITATIVE']).default('BOOLEAN'),
    polarity: z.enum(['BUILD', 'QUIT']).default('BUILD'),
    targetValue: z.number().positive().nullable().optional(),
    targetUnit: z.string().trim().max(24).nullable().optional(),
    colorToken: z.string().trim().max(24).default('sage'),
    icon: z.string().trim().max(40).default('check'),
    startDate: localDateSchema,
    endDate: localDateSchema.nullable().optional(),
    reminderLocalTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .nullable()
      .optional(),
    isPinned: z.boolean().default(false),
    scheduleKind: z.enum(['DAILY', 'WEEKDAYS', 'WEEKLY_COUNT', 'INTERVAL']).default('DAILY'),
    weekdaysMask: z.number().int().min(1).max(127).nullable().optional(),
    timesPerWeek: z.number().int().min(1).max(7).nullable().optional(),
    intervalDays: z.number().int().min(2).max(366).nullable().optional(),
    intervalAnchorDate: localDateSchema.nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.endDate && val.endDate < val.startDate) {
      ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'endDate must be on or after startDate.' });
    }
    if (val.habitType === 'QUANTITATIVE' && !val.targetValue) {
      ctx.addIssue({ code: 'custom', path: ['targetValue'], message: 'targetValue is required for quantitative habits.' });
    }
    if (val.scheduleKind === 'WEEKDAYS' && !val.weekdaysMask) {
      ctx.addIssue({ code: 'custom', path: ['weekdaysMask'], message: 'weekdaysMask is required.' });
    }
    if (val.scheduleKind === 'WEEKLY_COUNT' && !val.timesPerWeek) {
      ctx.addIssue({ code: 'custom', path: ['timesPerWeek'], message: 'timesPerWeek is required.' });
    }
    if (val.scheduleKind === 'INTERVAL' && (!val.intervalDays || !val.intervalAnchorDate)) {
      ctx.addIssue({ code: 'custom', path: ['intervalDays'], message: 'intervalDays and intervalAnchorDate are required.' });
    }
  });

export const updateHabitSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(400).nullable().optional(),
  category: z.string().trim().min(1).max(40).optional(),
  colorToken: z.string().trim().max(24).optional(),
  icon: z.string().trim().max(40).optional(),
  startDate: localDateSchema.optional(),
  endDate: localDateSchema.nullable().optional(),
  reminderLocalTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .nullable()
    .optional(),
  isPinned: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional(),
});

export const pauseHabitSchema = z
  .object({
    startDate: localDateSchema,
    endDate: localDateSchema.nullable().optional(),
    reason: z.string().trim().max(160).nullable().optional(),
  })
  .refine((v) => !v.endDate || v.endDate >= v.startDate, {
    path: ['endDate'],
    message: 'endDate must be on or after startDate.',
  });

export const upsertHabitLogSchema = z.object({
  status: z.enum(['COMPLETED', 'PARTIAL', 'SKIPPED', 'MISSED']),
  value: z.number().min(0).nullable().optional(),
  note: z.string().trim().max(280).nullable().optional(),
});

export const bulkHabitLogsSchema = z.object({
  logDate: localDateSchema,
  entries: z
    .array(
      z.object({
        habitId: z.string().uuid(),
        status: z.enum(['COMPLETED', 'PARTIAL', 'SKIPPED', 'MISSED']),
        value: z.number().min(0).nullable().optional(),
        note: z.string().trim().max(280).nullable().optional(),
      }),
    )
    .min(1)
    .max(50),
});

export const createGoalSchema = z
  .object({
    trackingYear: trackingYearSchema,
    title: z.string().trim().min(1).max(160),
    description: z.string().max(4000).nullable().optional(),
    category: z.string().trim().min(1).max(40).default('Personal'),
    timeframe: z.enum(['ANNUAL', 'QUARTERLY', 'MONTHLY', 'CUSTOM', 'MULTI_YEAR']).default('ANNUAL'),
    quarter: z.number().int().min(1).max(4).nullable().optional(),
    startDate: localDateSchema,
    targetDate: localDateSchema.nullable().optional(),
    progressMode: z.enum(['MILESTONE', 'NUMERIC', 'HABIT_LINKED', 'MANUAL']).default('MILESTONE'),
    startValue: z.number().nullable().optional(),
    currentValue: z.number().nullable().optional(),
    targetValue: z.number().nullable().optional(),
    unit: z.string().trim().max(24).nullable().optional(),
    isPinned: z.boolean().default(false),
    colorToken: z.string().trim().max(24).default('sage'),
    milestones: z
      .array(
        z.object({
          title: z.string().trim().min(1).max(160),
          dueDate: localDateSchema.nullable().optional(),
          weight: z.number().int().min(1).max(100).default(1),
        }),
      )
      .max(50)
      .optional(),
  })
  .refine((v) => !v.targetDate || v.targetDate >= v.startDate, {
    path: ['targetDate'],
    message: 'targetDate must be on or after startDate.',
  });

export const updateGoalSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  description: z.string().max(4000).nullable().optional(),
  category: z.string().trim().min(1).max(40).optional(),
  status: z.enum(['NOT_STARTED', 'IN_PROGRESS', 'AT_RISK', 'COMPLETED', 'PAUSED', 'ABANDONED']).optional(),
  targetDate: localDateSchema.nullable().optional(),
  isPinned: z.boolean().optional(),
  manualProgressPct: z.number().int().min(0).max(100).optional(),
  sortOrder: z.number().int().min(0).optional(),
});

export const createMilestoneSchema = z.object({
  title: z.string().trim().min(1).max(160),
  dueDate: localDateSchema.nullable().optional(),
  weight: z.number().int().min(1).max(100).default(1),
});

export const updateMilestoneSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  dueDate: localDateSchema.nullable().optional(),
  weight: z.number().int().min(1).max(100).optional(),
  isCompleted: z.boolean().optional(),
});

export const logGoalProgressSchema = z.object({
  logDate: localDateSchema,
  newValue: z.number().nullable().optional(),
  manualProgressPct: z.number().int().min(0).max(100).nullable().optional(),
  note: z.string().trim().max(400).nullable().optional(),
});

export const linkGoalHabitsSchema = z.object({
  habits: z
    .array(
      z.object({
        habitId: z.string().uuid(),
        targetCompletions: z.number().int().positive().nullable().optional(),
      }),
    )
    .max(20),
});

export type OnboardingStep1Input = z.infer<typeof onboardingStep1Schema>;
export type OnboardingStep2Input = z.infer<typeof onboardingStep2Schema>;
export type OnboardingStep3Input = z.infer<typeof onboardingStep3Schema>;
export type OnboardingCompleteInput = z.infer<typeof onboardingCompleteSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type SignupInput = z.infer<typeof signupSchema>;

export * from './milestone3b';
