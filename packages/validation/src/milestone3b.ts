import { z } from 'zod';
import { currencySchema, localDateSchema, trackingYearSchema } from './primitives';

const safeHttpUrlSchema = z
  .string()
  .trim()
  .max(512)
  .url('Must be a valid URL.')
  .refine((val) => /^https?:\/\//i.test(val), {
    message: 'URL must use http or https protocol.',
  });

// ---------------------------------------------------------------------------
// Journal, Tags & Media
// ---------------------------------------------------------------------------

export const createTagSchema = z.object({
  name: z.string().trim().min(1).max(50),
});

export const createJournalEntrySchema = z.object({
  entryDate: localDateSchema,
  entryType: z.enum(['JOURNAL', 'MEMORY', 'GRATITUDE', 'REFLECTION']).default('JOURNAL'),
  title: z.string().trim().max(200).nullable().optional(),
  bodyMarkdown: z.string().max(50000).default(''),
  moodScore: z.number().int().min(1).max(5).nullable().optional(),
  locationLabel: z.string().trim().max(120).nullable().optional(),
  isFavorite: z.boolean().default(false),
  isPinned: z.boolean().default(false),
  tagIds: z.array(z.string().uuid()).max(20).optional(),
  media: z
    .array(
      z.object({
        mediaAssetId: z.string().uuid(),
        altText: z.string().trim().max(240).nullable().optional(),
        caption: z.string().trim().max(280).nullable().optional(),
        sortOrder: z.number().int().min(0).max(50).default(0),
      }),
    )
    .max(10)
    .optional(),
});

export const updateJournalEntrySchema = createJournalEntrySchema.partial();

export const createUploadIntentSchema = z.object({
  purpose: z.enum(['JOURNAL_ATTACHMENT', 'AVATAR']).default('JOURNAL_ATTACHMENT'),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  sizeBytes: z.number().int().min(1).max(10 * 1024 * 1024),
});

// ---------------------------------------------------------------------------
// Wellness (Mood, Fitness, Weight, Daily Metrics)
// ---------------------------------------------------------------------------

export const createMoodLogSchema = z.object({
  entryDate: localDateSchema,
  loggedAt: z.string().datetime().optional(),
  score: z.number().int().min(1).max(5),
  energy: z.number().int().min(1).max(5).nullable().optional(),
  stress: z.number().int().min(1).max(5).nullable().optional(),
  factors: z.array(z.string().trim().min(1).max(32)).max(10).default([]),
  note: z.string().trim().max(500).nullable().optional(),
});

export const updateMoodLogSchema = createMoodLogSchema.partial();

export const workoutExerciseSchema = z.object({
  name: z.string().trim().min(1).max(80),
  sets: z.number().int().min(1).max(50).optional(),
  reps: z.number().int().min(1).max(500).optional(),
  weightGrams: z.number().int().min(0).max(1_000_000).optional(),
});

export const createWorkoutSchema = z.object({
  workoutDate: localDateSchema,
  startedAt: z.string().datetime().nullable().optional(),
  activityType: z.string().trim().min(1).max(40),
  title: z.string().trim().min(1).max(140),
  durationMinutes: z.number().int().min(1).max(1440),
  distanceMeters: z.number().int().min(0).max(500_000).nullable().optional(),
  caloriesKcal: z.number().int().min(0).max(20_000).nullable().optional(),
  avgHeartRate: z.number().int().min(30).max(240).nullable().optional(),
  rpe: z.number().int().min(1).max(10).nullable().optional(),
  exercises: z.array(workoutExerciseSchema).max(50).nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
});

export const updateWorkoutSchema = createWorkoutSchema.partial();

export const createWeightLogSchema = z.object({
  logDate: localDateSchema,
  weightGrams: z.number().int().min(10_000).max(500_000),
  bodyFatPct: z.number().min(2).max(70).nullable().optional(),
  note: z.string().trim().max(280).nullable().optional(),
});

export const updateWeightLogSchema = createWeightLogSchema.partial();

export const upsertWellnessDailyMetricsSchema = z.object({
  sleepMinutes: z.number().int().min(0).max(1440).nullable().optional(),
  sleepQuality: z.number().int().min(1).max(5).nullable().optional(),
  waterMl: z.number().int().min(0).max(25_000).nullable().optional(),
  steps: z.number().int().min(0).max(200_000).nullable().optional(),
  restingHr: z.number().int().min(30).max(200).nullable().optional(),
});

// ---------------------------------------------------------------------------
// Personal Finance (Integer Minor Units)
// ---------------------------------------------------------------------------

export const createFinanceAccountSchema = z.object({
  name: z.string().trim().min(1).max(80),
  accountType: z.enum(['CHECKING', 'SAVINGS', 'CASH', 'CREDIT_CARD', 'INVESTMENT', 'WALLET', 'OTHER']),
  currency: currencySchema,
  openingBalanceMinor: z.number().int().safe().default(0),
  colorToken: z.string().trim().max(24).default('sage'),
});

export const updateFinanceAccountSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  colorToken: z.string().trim().max(24).optional(),
  isArchived: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional(),
});

export const createFinanceCategorySchema = z.object({
  name: z.string().trim().min(1).max(60),
  kind: z.enum(['INCOME', 'EXPENSE']),
  icon: z.string().trim().max(40).default('circle'),
  colorToken: z.string().trim().max(24).default('slate'),
});

export const updateFinanceCategorySchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  icon: z.string().trim().max(40).optional(),
  colorToken: z.string().trim().max(24).optional(),
  isArchived: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional(),
});

export const createFinanceTxSchema = z.object({
  accountId: z.string().uuid(),
  categoryId: z.string().uuid(),
  txType: z.enum(['INCOME', 'EXPENSE']),
  amountMinor: z.number().int().safe().positive('Amount must be greater than zero.'),
  txDate: localDateSchema,
  payee: z.string().trim().max(120).nullable().optional(),
  note: z.string().trim().max(400).nullable().optional(),
});

export const updateFinanceTxSchema = createFinanceTxSchema.partial();

export const createFinanceTransferSchema = z
  .object({
    fromAccountId: z.string().uuid(),
    toAccountId: z.string().uuid(),
    amountMinor: z.number().int().safe().positive('Amount must be greater than zero.'),
    txDate: localDateSchema,
    note: z.string().trim().max(400).nullable().optional(),
  })
  .refine((v) => v.fromAccountId !== v.toAccountId, {
    path: ['toAccountId'],
    message: 'Source and destination accounts must differ.',
  });

export const upsertFinanceBudgetSchema = z.object({
  categoryId: z.string().uuid(),
  year: trackingYearSchema,
  month: z.number().int().min(1).max(12),
  currency: currencySchema,
  limitMinor: z.number().int().safe().positive('Budget limit must be greater than zero.'),
});

// ---------------------------------------------------------------------------
// Learning
// ---------------------------------------------------------------------------

export const createLearningItemSchema = z
  .object({
    itemType: z.enum(['BOOK', 'COURSE', 'ARTICLE', 'VIDEO', 'PODCAST', 'PROJECT', 'PAPER', 'OTHER']),
    title: z.string().trim().min(1).max(200),
    authorOrSource: z.string().trim().max(140).nullable().optional(),
    url: safeHttpUrlSchema.nullable().optional(),
    status: z.enum(['PLANNED', 'IN_PROGRESS', 'COMPLETED', 'PAUSED', 'DROPPED']).default('PLANNED'),
    progressUnit: z.enum(['PAGES', 'LESSONS', 'CHAPTERS', 'MINUTES', 'PERCENT', 'NONE']).default('NONE'),
    progressCurrent: z.number().int().min(0).default(0),
    progressTotal: z.number().int().positive().nullable().optional(),
    startedDate: localDateSchema.nullable().optional(),
    finishedDate: localDateSchema.nullable().optional(),
    rating: z.number().int().min(1).max(5).nullable().optional(),
    tags: z.array(z.string().trim().min(1).max(32)).max(15).default([]),
  })
  .refine((v) => !v.finishedDate || !v.startedDate || v.finishedDate >= v.startedDate, {
    path: ['finishedDate'],
    message: 'finishedDate must be on or after startedDate.',
  });

export const updateLearningItemSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  authorOrSource: z.string().trim().max(140).nullable().optional(),
  url: safeHttpUrlSchema.nullable().optional(),
  status: z.enum(['PLANNED', 'IN_PROGRESS', 'COMPLETED', 'PAUSED', 'DROPPED']).optional(),
  progressCurrent: z.number().int().min(0).optional(),
  progressTotal: z.number().int().positive().nullable().optional(),
  startedDate: localDateSchema.nullable().optional(),
  finishedDate: localDateSchema.nullable().optional(),
  rating: z.number().int().min(1).max(5).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(15).optional(),
});

export const createLearningNoteSchema = z.object({
  bodyMarkdown: z.string().trim().min(1).max(20000),
});

export const createLearningSessionSchema = z.object({
  learningItemId: z.string().uuid().nullable().optional(),
  sessionDate: localDateSchema,
  topic: z.string().trim().min(1).max(140),
  durationMinutes: z.number().int().min(1).max(1440),
  progressDelta: z.number().int().min(0).max(10000).nullable().optional(),
  focusRating: z.number().int().min(1).max(5).nullable().optional(),
  summary: z.string().trim().max(500).nullable().optional(),
});

export const updateLearningSessionSchema = createLearningSessionSchema.partial();

// ---------------------------------------------------------------------------
// Countdowns
// ---------------------------------------------------------------------------

export const createCountdownSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(400).nullable().optional(),
  targetDate: localDateSchema,
  targetLocalTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .nullable()
    .optional(),
  category: z.string().trim().min(1).max(30).default('PERSONAL'),
  recurrence: z.enum(['NONE', 'ANNUAL']).default('NONE'),
  colorToken: z.string().trim().max(24).default('sage'),
  icon: z.string().trim().max(40).default('calendar'),
  isPinned: z.boolean().default(false),
});

export const updateCountdownSchema = createCountdownSchema.partial();

// ---------------------------------------------------------------------------
// Wrapped, Sharing & Exports
// ---------------------------------------------------------------------------

export const generateWrappedSchema = z.object({
  includeFinance: z.boolean().default(false),
  finalize: z.boolean().default(false),
});

export const sharePrivacyOptionsSchema = z.object({
  showDisplayName: z.boolean().default(false),
  showExactCounts: z.boolean().default(true),
  showReflection: z.boolean().default(false),
  showFinance: z.boolean().default(false),
});

export const shareCardPreviewSchema = z.object({
  cardType: z.enum([
    'STARTER_PACK',
    'DAILY',
    'WEEKLY',
    'MONTHLY',
    'YEAR_IN_PIXELS',
    'GOAL_COMPLETION',
    'WRAPPED',
  ]),
  format: z.enum(['STORY_9_16', 'SQUARE_1_1']).default('STORY_9_16'),
  trackingYear: trackingYearSchema,
  referenceDate: localDateSchema.nullable().optional(),
  referenceEntityId: z.string().uuid().nullable().optional(),
  privacy: sharePrivacyOptionsSchema.default({
    showDisplayName: false,
    showExactCounts: true,
    showReflection: false,
    showFinance: false,
  }),
});

export const createShareLinkSchema = shareCardPreviewSchema.extend({
  shareCardId: z.string().uuid().nullable().optional(),
  expiresInDays: z.number().int().min(1).max(365).nullable().optional(),
});

export const createExportJobSchema = z.object({
  format: z.enum(['JSON', 'CSV_ZIP', 'FULL_ZIP']).default('JSON'),
  yearFilter: trackingYearSchema.nullable().optional(),
});
