import {
  computeYearProgress,
  getAllDatesInYear,
  parseLocalDate,
  type HeatmapMetric,
  type LocalDateString,
  type OptionalModuleKey,
  type YearProgress,
} from '@life-tracker/shared-types';

/**
 * DEMO FIXTURES — Milestone 2A visual preview ONLY.
 * Never used as real user data on authenticated production screens.
 * Every surface rendering this data displays <SamplePreviewBanner />.
 */

export interface HeatmapDayDatum {
  date: LocalDateString;
  level: 0 | 1 | 2 | 3 | 4;
  paused?: boolean;
  habitsCompleted: number;
  habitsDue: number;
  moodScore: number | null;
  journalCount: number;
  summary: string;
}

export interface DemoHabit {
  id: string;
  title: string;
  category: string;
  habitType: 'BOOLEAN' | 'QUANTITATIVE';
  targetValue?: number;
  targetUnit?: string;
  currentValue?: number;
  status: 'COMPLETED' | 'PARTIAL' | 'SKIPPED' | 'UNLOGGED';
  streakDays: number;
  scheduleLabel: string;
}

export interface DemoGoal {
  id: string;
  title: string;
  category: string;
  timeframeLabel: string;
  progressMode: 'MILESTONE' | 'NUMERIC' | 'HABIT_LINKED';
  progressPct: number;
  metaLabel: string;
  nextMilestone: string;
}

export interface DemoMemory {
  id: string;
  date: LocalDateString;
  title: string;
  excerpt: string;
  type: 'JOURNAL' | 'MEMORY' | 'GRATITUDE';
  moodLabel: string;
  tags: string[];
  isFavorite: boolean;
}

export interface DemoCountdown {
  id: string;
  title: string;
  targetDate: LocalDateString;
  daysLabel: string;
  category: string;
  recurrence?: 'ANNUAL' | 'NONE';
}

export interface MonthlyPerfPoint {
  month: string;
  habitsPct: number;
  moodAvg: number;
  journalEntries: number;
  learningHours: number;
}

export interface DemoDashboardSnapshot {
  isDemoFixture: true;
  displayName: string;
  todayLocal: LocalDateString;
  yearProgress: YearProgress;
  intention: string;
  heatmapByMetric: Record<HeatmapMetric, HeatmapDayDatum[]>;
  todaysHabits: DemoHabit[];
  activeStreak: {
    days: number;
    label: string;
    longestDays: number;
    subtitle: string;
  };
  activeGoals: DemoGoal[];
  recentMemories: DemoMemory[];
  pinnedCountdowns: DemoCountdown[];
  monthlyPerformance: MonthlyPerfPoint[];
  enabledModules: OptionalModuleKey[];
}

function seededRand(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function buildHeatmapData(year: number, todayLocal: LocalDateString): Record<HeatmapMetric, HeatmapDayDatum[]> {
  const dates = getAllDatesInYear(year);
  const rand = seededRand(year * 97 + 13);
  const { year: todayYear } = parseLocalDate(todayLocal);

  const activity: HeatmapDayDatum[] = [];
  const habits: HeatmapDayDatum[] = [];
  const mood: HeatmapDayDatum[] = [];
  const journal: HeatmapDayDatum[] = [];

  for (const date of dates) {
    const isFuture = year > todayYear || (year === todayYear && date > todayLocal);
    if (isFuture) {
      const empty: HeatmapDayDatum = {
        date,
        level: 0,
        habitsCompleted: 0,
        habitsDue: 5,
        moodScore: null,
        journalCount: 0,
        summary: 'Upcoming day',
      };
      activity.push(empty);
      habits.push(empty);
      mood.push(empty);
      journal.push(empty);
      continue;
    }

    const r = rand();
    const isPaused = r > 0.94;
    const habitsDue = 5;
    const habitsCompleted = isPaused ? 0 : Math.min(habitsDue, Math.floor(rand() * 6));
    const journalCount = rand() > 0.55 ? (rand() > 0.85 ? 2 : 1) : 0;
    const moodRoll = rand();
    const moodScore = moodRoll < 0.14 ? null : (Math.min(5, Math.max(1, Math.round(2.4 + rand() * 2.6))) as 1 | 2 | 3 | 4 | 5);

    const habitRatio = habitsCompleted / habitsDue;
    const habitLevel: 0 | 1 | 2 | 3 | 4 = isPaused
      ? 0
      : habitsCompleted === 0
        ? 0
        : habitRatio <= 0.25
          ? 1
          : habitRatio <= 0.5
            ? 2
            : habitRatio <= 0.75
              ? 3
              : 4;

    const activityScore = (habitsCompleted / habitsDue) * 0.6 + (journalCount > 0 ? 0.25 : 0) + (moodScore ? 0.15 : 0);
    const activityLevel: 0 | 1 | 2 | 3 | 4 = isPaused
      ? 0
      : activityScore === 0
        ? 0
        : activityScore <= 0.25
          ? 1
          : activityScore <= 0.5
            ? 2
            : activityScore <= 0.75
              ? 3
              : 4;

    const moodLevel: 0 | 1 | 2 | 3 | 4 =
      moodScore === null ? 0 : (Math.max(1, Math.min(4, moodScore - 1)) as 1 | 2 | 3 | 4);
    const journalLevel: 0 | 1 | 2 | 3 | 4 = journalCount === 0 ? 0 : journalCount === 1 ? 2 : 4;

    const baseSummary = isPaused
      ? 'Paused / travel day (excluded from streak breaks)'
      : `${habitsCompleted} of ${habitsDue} habits · ${moodScore ? `Mood ${moodScore}/5` : 'No mood logged'} · ${journalCount} journal ${journalCount === 1 ? 'entry' : 'entries'}`;

    activity.push({ date, level: activityLevel, paused: isPaused, habitsCompleted, habitsDue, moodScore, journalCount, summary: baseSummary });
    habits.push({ date, level: habitLevel, paused: isPaused, habitsCompleted, habitsDue, moodScore, journalCount, summary: baseSummary });
    mood.push({ date, level: moodLevel, paused: false, habitsCompleted, habitsDue, moodScore, journalCount, summary: baseSummary });
    journal.push({ date, level: journalLevel, paused: false, habitsCompleted, habitsDue, moodScore, journalCount, summary: baseSummary });
  }

  return {
    ACTIVITY: activity,
    HABITS: habits,
    MOOD: mood,
    JOURNAL: journal,
  };
}

/**
 * Deterministic demo reference date so previews look meaningful on any system clock.
 * In Phase 4 this comes strictly from getTodayInTimezone(user.timezone).
 */
export const DEMO_TODAY_LOCAL: LocalDateString = '2027-04-18';

export function getDemoDashboardSnapshot(year: number): DemoDashboardSnapshot {
  const yearProgress = computeYearProgress(year, DEMO_TODAY_LOCAL);
  const rand = seededRand(year * 31 + 7);
  const { month: currentMonth } = parseLocalDate(DEMO_TODAY_LOCAL);

  const monthlyPerformance: MonthlyPerfPoint[] = MONTH_NAMES.map((month, idx) => {
    const monthNum = idx + 1;
    const isFutureMonth = year > 2027 || (year === 2027 && monthNum > currentMonth);
    if (isFutureMonth) {
      return { month, habitsPct: 0, moodAvg: 0, journalEntries: 0, learningHours: 0 };
    }
    return {
      month,
      habitsPct: Math.round(58 + rand() * 34),
      moodAvg: Math.round((3.4 + rand() * 1.1) * 10) / 10,
      journalEntries: Math.round(10 + rand() * 18),
      learningHours: Math.round(8 + rand() * 24),
    };
  });

  return {
    isDemoFixture: true,
    displayName: 'Maya',
    todayLocal: DEMO_TODAY_LOCAL,
    yearProgress,
    intention: 'Move slowly, protect deep focus, and remember the quiet weeks.',
    heatmapByMetric: buildHeatmapData(year, DEMO_TODAY_LOCAL),
    todaysHabits: [
      {
        id: 'h-1',
        title: 'Morning walk outside',
        category: 'Wellness',
        habitType: 'BOOLEAN',
        status: 'COMPLETED',
        streakDays: 14,
        scheduleLabel: 'Daily',
      },
      {
        id: 'h-2',
        title: 'Read non-fiction',
        category: 'Learning',
        habitType: 'QUANTITATIVE',
        targetValue: 30,
        targetUnit: 'min',
        currentValue: 30,
        status: 'COMPLETED',
        streakDays: 9,
        scheduleLabel: 'Daily',
      },
      {
        id: 'h-3',
        title: 'Hydration',
        category: 'Wellness',
        habitType: 'QUANTITATIVE',
        targetValue: 2500,
        targetUnit: 'ml',
        currentValue: 1800,
        status: 'PARTIAL',
        streakDays: 6,
        scheduleLabel: 'Daily',
      },
      {
        id: 'h-4',
        title: 'Strength training',
        category: 'Fitness',
        habitType: 'BOOLEAN',
        status: 'UNLOGGED',
        streakDays: 4,
        scheduleLabel: 'Mon · Wed · Fri · Sun',
      },
      {
        id: 'h-5',
        title: 'Evening 3-line journal',
        category: 'Reflection',
        habitType: 'BOOLEAN',
        status: 'UNLOGGED',
        streakDays: 19,
        scheduleLabel: 'Daily',
      },
    ],
    activeStreak: {
      days: 19,
      label: 'Current active streak',
      longestDays: 31,
      subtitle: 'Paused days preserved automatically',
    },
    activeGoals: [
      {
        id: 'g-1',
        title: 'Read 24 books across the year',
        category: 'Learning',
        timeframeLabel: 'Annual',
        progressMode: 'NUMERIC',
        progressPct: 33,
        metaLabel: '8 of 24 books',
        nextMilestone: 'Finish "The Creative Act"',
      },
      {
        id: 'g-2',
        title: 'Run my first calm half-marathon',
        category: 'Fitness',
        timeframeLabel: 'Q2 Target',
        progressMode: 'MILESTONE',
        progressPct: 60,
        metaLabel: '3 of 5 milestones',
        nextMilestone: 'Complete 16 km Sunday long run',
      },
      {
        id: 'g-3',
        title: 'Build a 6-month emergency cushion',
        category: 'Finance',
        timeframeLabel: 'Annual',
        progressMode: 'NUMERIC',
        progressPct: 48,
        metaLabel: 'Sample goal progress',
        nextMilestone: 'Automate May savings transfer',
      },
    ],
    recentMemories: [
      {
        id: 'm-1',
        date: '2027-04-16',
        title: 'Rainy Friday coffee & slow outline',
        excerpt: 'Shut notifications off for two hours and sketched the whole Q2 roadmap on paper before opening the laptop.',
        type: 'JOURNAL',
        moodLabel: 'Good',
        tags: ['focus', 'work'],
        isFavorite: true,
      },
      {
        id: 'm-2',
        date: '2027-04-13',
        title: 'Dinner with Arjun and Elena',
        excerpt: 'Talked for hours about moving slower in our thirties. Easily the lightest evening of the month.',
        type: 'MEMORY',
        moodLabel: 'Great',
        tags: ['friends', 'gratitude'],
        isFavorite: true,
      },
      {
        id: 'm-3',
        date: '2027-04-10',
        title: 'Sunday reset without rushing',
        excerpt: 'Laundry, meal prep, and a long walk by the river. Leaving margin on weekends changes the entire week.',
        type: 'GRATITUDE',
        moodLabel: 'Steady',
        tags: ['rest'],
        isFavorite: false,
      },
    ],
    pinnedCountdowns: [
      {
        id: 'c-1',
        title: 'Kyoto trip departure',
        targetDate: '2027-05-24',
        daysLabel: '36 days left',
        category: 'Travel',
        recurrence: 'NONE',
      },
      {
        id: 'c-2',
        title: 'Half-marathon race day',
        targetDate: '2027-06-13',
        daysLabel: '56 days left',
        category: 'Health',
        recurrence: 'NONE',
      },
      {
        id: 'c-3',
        title: 'Halfway mark of 2027',
        targetDate: '2027-07-02',
        daysLabel: '75 days left',
        category: 'Milestone',
        recurrence: 'NONE',
      },
    ],
    monthlyPerformance,
    enabledModules: [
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
  };
}
