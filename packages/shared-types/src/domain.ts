export type OptionalModuleKey =
  | 'habits'
  | 'goals'
  | 'journal'
  | 'mood'
  | 'fitness'
  | 'finance'
  | 'learning'
  | 'countdowns'
  | 'wrapped'
  | 'sharing';

export type CoreModuleKey = 'dashboard' | 'calendar' | 'analytics' | 'settings';
export type ModuleKey = OptionalModuleKey | CoreModuleKey;

export interface ModuleDefinition {
  key: OptionalModuleKey;
  label: string;
  description: string;
  defaultEnabled: boolean;
  group: 'core' | 'life' | 'reflect';
}

export const OPTIONAL_MODULES: readonly ModuleDefinition[] = [
  {
    key: 'habits',
    label: 'Habits',
    description: 'Daily, weekly, and interval routines with honest streak math.',
    defaultEnabled: true,
    group: 'core',
  },
  {
    key: 'goals',
    label: 'Goals',
    description: 'Annual, quarterly, and multi-year goals with milestones.',
    defaultEnabled: true,
    group: 'core',
  },
  {
    key: 'journal',
    label: 'Journal & Memories',
    description: 'Quiet writing, tags, favorite memories, and private photos.',
    defaultEnabled: true,
    group: 'life',
  },
  {
    key: 'mood',
    label: 'Mood',
    description: 'Calm 1–5 mood, energy, and stress check-ins with context tags.',
    defaultEnabled: true,
    group: 'life',
  },
  {
    key: 'fitness',
    label: 'Fitness & Weight',
    description: 'Workouts, active minutes, body weight trends, and sleep/water basics.',
    defaultEnabled: true,
    group: 'life',
  },
  {
    key: 'finance',
    label: 'Finance',
    description: 'Personal cashflow, accounts, transfers, and monthly budgets.',
    defaultEnabled: true,
    group: 'life',
  },
  {
    key: 'learning',
    label: 'Learning',
    description: 'Books, courses, articles, study sessions, and reading notes.',
    defaultEnabled: true,
    group: 'life',
  },
  {
    key: 'countdowns',
    label: 'Countdowns',
    description: 'Important dates, launches, exams, trips, and annual milestones.',
    defaultEnabled: true,
    group: 'life',
  },
  {
    key: 'wrapped',
    label: 'Year Wrapped',
    description: 'Editorial annual retrospective summarizing your year honestly.',
    defaultEnabled: true,
    group: 'reflect',
  },
  {
    key: 'sharing',
    label: 'Share Cards',
    description: 'Minimalist Story & Square export cards with opt-in privacy controls.',
    defaultEnabled: true,
    group: 'reflect',
  },
] as const;

export type OnboardingPresetKey = 'balanced' | 'minimal' | 'student' | 'creator' | 'custom';

export const ONBOARDING_PRESETS: Record<
  Exclude<OnboardingPresetKey, 'custom'>,
  { label: string; description: string; modules: readonly OptionalModuleKey[] }
> = {
  balanced: {
    label: 'Balanced',
    description: 'All modules enabled for a complete personal Life OS.',
    modules: [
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
    ],
  },
  minimal: {
    label: 'Minimal',
    description: 'Start light with habits, goals, journal, and mood only.',
    modules: ['habits', 'goals', 'journal', 'mood', 'wrapped'],
  },
  student: {
    label: 'Student',
    description: 'Built for study consistency, exams, habits, mood, and budgets.',
    modules: ['habits', 'goals', 'learning', 'countdowns', 'mood', 'finance', 'wrapped'],
  },
  creator: {
    label: 'Creator',
    description: 'Track shipping goals, creative habits, notes, and clean share cards.',
    modules: ['habits', 'goals', 'journal', 'learning', 'countdowns', 'wrapped', 'sharing'],
  },
};

export type UnitSystem = 'METRIC' | 'IMPERIAL';
export type WeekStart = 0 | 1; // 0 = Sunday, 1 = Monday
export type DateFormatPreference = 'MMM_D_YYYY' | 'DD_MMM_YYYY' | 'YYYY_MM_DD';
export type HeatmapMetric = 'ACTIVITY' | 'HABITS' | 'MOOD' | 'JOURNAL';

export const CURRENCY_EXPONENTS: Record<string, number> = {
  USD: 2,
  EUR: 2,
  GBP: 2,
  INR: 2,
  CAD: 2,
  AUD: 2,
  SGD: 2,
  CHF: 2,
  NZD: 2,
  JPY: 0,
  KRW: 0,
  KWD: 3,
  BHD: 3,
};

export const SUPPORTED_CURRENCIES = Object.keys(CURRENCY_EXPONENTS);

export function formatMinorCurrency(
  amountMinor: number | bigint | string,
  currency: string,
  options?: { locale?: string; masked?: boolean },
): string {
  if (options?.masked) {
    return `${currency} ••••`;
  }
  const code = currency.toUpperCase();
  const exponent = CURRENCY_EXPONENTS[code] ?? 2;
  const defaultLocale = code === 'INR' ? 'en-IN' : 'en-US';
  const fmt = new Intl.NumberFormat(options?.locale ?? defaultLocale, {
    style: 'currency',
    currency: code,
    minimumFractionDigits: exponent,
    maximumFractionDigits: exponent,
  });

  if (typeof amountMinor === 'number') {
    const divisor = 10 ** exponent;
    return fmt.format(amountMinor / divisor);
  }

  let big: bigint;
  try {
    big = typeof amountMinor === 'bigint' ? amountMinor : BigInt(amountMinor);
  } catch {
    return fmt.format(0);
  }
  const absBig = big < 0n ? -big : big;
  if (absBig <= BigInt(Number.MAX_SAFE_INTEGER)) {
    return fmt.format(Number(big) / 10 ** exponent);
  }

  // Exact BigInt formatting for amounts exceeding Number.MAX_SAFE_INTEGER.
  const base = 10n ** BigInt(exponent);
  const whole = big / base;
  const fracStr = exponent > 0 ? (absBig % base).toString().padStart(exponent, '0') : '';
  const parts = fmt.formatToParts(whole);
  return parts
    .map((p) => (p.type === 'fraction' && exponent > 0 ? fracStr : p.value))
    .join('');
}
