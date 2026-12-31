import type { LocalDateString } from '@life-tracker/shared-types';

/**
 * Isolated demo fixtures for Milestone 2B frontend preview ONLY.
 * Replaced completely by live NestJS API queries in Phase 4.
 */

export interface DemoHabitFull {
  id: string;
  title: string;
  description: string;
  category: string;
  habitType: 'BOOLEAN' | 'QUANTITATIVE';
  polarity: 'BUILD' | 'QUIT';
  targetValue?: number;
  targetUnit?: string;
  currentValue?: number;
  status: 'ACTIVE' | 'PAUSED' | 'ARCHIVED';
  todayStatus: 'COMPLETED' | 'PARTIAL' | 'SKIPPED' | 'UNLOGGED';
  scheduleKind: 'DAILY' | 'WEEKDAYS' | 'WEEKLY_COUNT' | 'INTERVAL';
  scheduleLabel: string;
  currentStreak: number;
  longestStreak: number;
  completionRate: number;
  scheduleHistory: Array<{ effectiveFrom: LocalDateString; label: string; note: string }>;
  weekChecks: boolean[]; // Mon..Sun
}

export const DEMO_HABITS_FULL: DemoHabitFull[] = [
  {
    id: 'h-1',
    title: 'Morning walk outside',
    description: '20 minutes of daylight before opening work tabs.',
    category: 'Wellness',
    habitType: 'BOOLEAN',
    polarity: 'BUILD',
    status: 'ACTIVE',
    todayStatus: 'COMPLETED',
    scheduleKind: 'DAILY',
    scheduleLabel: 'Daily',
    currentStreak: 14,
    longestStreak: 28,
    completionRate: 86,
    scheduleHistory: [
      { effectiveFrom: '2027-01-01', label: 'Weekdays (Mon–Fri)', note: 'Initial calm start' },
      { effectiveFrom: '2027-02-15', label: 'Daily', note: 'Extended to weekends after enjoying mornings' },
    ],
    weekChecks: [true, true, true, true, true, false, true],
  },
  {
    id: 'h-2',
    title: 'Read non-fiction',
    description: 'Dedicated reading block without phone nearby.',
    category: 'Learning',
    habitType: 'QUANTITATIVE',
    polarity: 'BUILD',
    targetValue: 30,
    targetUnit: 'min',
    currentValue: 30,
    status: 'ACTIVE',
    todayStatus: 'COMPLETED',
    scheduleKind: 'DAILY',
    scheduleLabel: 'Daily',
    currentStreak: 9,
    longestStreak: 21,
    completionRate: 78,
    scheduleHistory: [
      { effectiveFrom: '2027-01-01', label: 'Daily · 20 min', note: 'Starting target' },
      { effectiveFrom: '2027-03-01', label: 'Daily · 30 min', note: 'Increased target for Q2' },
    ],
    weekChecks: [true, true, false, true, true, true, true],
  },
  {
    id: 'h-3',
    title: 'Hydration',
    description: 'Steady water intake across the day.',
    category: 'Wellness',
    habitType: 'QUANTITATIVE',
    polarity: 'BUILD',
    targetValue: 2500,
    targetUnit: 'ml',
    currentValue: 1800,
    status: 'ACTIVE',
    todayStatus: 'PARTIAL',
    scheduleKind: 'DAILY',
    scheduleLabel: 'Daily',
    currentStreak: 6,
    longestStreak: 18,
    completionRate: 72,
    scheduleHistory: [
      { effectiveFrom: '2027-01-01', label: 'Daily · 2,500 ml', note: 'Baseline target' },
    ],
    weekChecks: [true, false, true, true, true, true, false],
  },
  {
    id: 'h-4',
    title: 'Strength training',
    description: '45-minute full-body resistance session.',
    category: 'Fitness',
    habitType: 'BOOLEAN',
    polarity: 'BUILD',
    status: 'ACTIVE',
    todayStatus: 'UNLOGGED',
    scheduleKind: 'WEEKLY_COUNT',
    scheduleLabel: '4× per week',
    currentStreak: 4,
    longestStreak: 9,
    completionRate: 81,
    scheduleHistory: [
      { effectiveFrom: '2027-01-01', label: '3× per week', note: 'Winter foundation' },
      { effectiveFrom: '2027-03-15', label: '4× per week', note: 'Added Sunday mobility & core' },
    ],
    weekChecks: [true, false, true, false, true, false, false],
  },
  {
    id: 'h-5',
    title: 'Evening 3-line journal',
    description: 'Close the day with one highlight and one honest note.',
    category: 'Reflection',
    habitType: 'BOOLEAN',
    polarity: 'BUILD',
    status: 'ACTIVE',
    todayStatus: 'UNLOGGED',
    scheduleKind: 'DAILY',
    scheduleLabel: 'Daily',
    currentStreak: 19,
    longestStreak: 31,
    completionRate: 91,
    scheduleHistory: [
      { effectiveFrom: '2027-01-01', label: 'Daily', note: 'Anchor habit for 2027' },
    ],
    weekChecks: [true, true, true, true, true, true, false],
  },
  {
    id: 'h-6',
    title: 'No late caffeine after 2 PM',
    description: 'Protect deep sleep quality.',
    category: 'Wellness',
    habitType: 'BOOLEAN',
    polarity: 'QUIT',
    status: 'PAUSED',
    todayStatus: 'SKIPPED',
    scheduleKind: 'DAILY',
    scheduleLabel: 'Paused · Apr 15–20 (Travel)',
    currentStreak: 11,
    longestStreak: 16,
    completionRate: 84,
    scheduleHistory: [
      { effectiveFrom: '2027-01-01', label: 'Daily', note: 'Quit habit' },
    ],
    weekChecks: [true, true, true, false, false, false, false],
  },
  {
    id: 'h-7',
    title: 'Language flashcards',
    description: 'Archived after finishing winter Japanese sprint.',
    category: 'Learning',
    habitType: 'BOOLEAN',
    polarity: 'BUILD',
    status: 'ARCHIVED',
    todayStatus: 'UNLOGGED',
    scheduleKind: 'WEEKDAYS',
    scheduleLabel: 'Archived Mar 2027',
    currentStreak: 0,
    longestStreak: 22,
    completionRate: 76,
    scheduleHistory: [
      { effectiveFrom: '2027-01-01', label: 'Mon–Fri', note: 'Pre-trip preparation' },
    ],
    weekChecks: [false, false, false, false, false, false, false],
  },
];

export interface DemoMilestone {
  id: string;
  title: string;
  dueDate?: LocalDateString;
  weight: number;
  isCompleted: boolean;
}

export interface DemoGoalFull {
  id: string;
  title: string;
  description: string;
  category: string;
  timeframe: 'ANNUAL' | 'QUARTERLY' | 'MULTI_YEAR';
  timeframeLabel: string;
  status: 'IN_PROGRESS' | 'COMPLETED' | 'NOT_STARTED' | 'PAUSED';
  progressMode: 'MILESTONE' | 'NUMERIC' | 'HABIT_LINKED';
  progressPct: number;
  currentValue?: number;
  targetValue?: number;
  unit?: string;
  linkedHabits: string[];
  milestones: DemoMilestone[];
  progressLogs: Array<{ date: LocalDateString; pct: number; note: string }>;
}

export const DEMO_GOALS_FULL: DemoGoalFull[] = [
  {
    id: 'g-1',
    title: 'Read 24 books across the year',
    description: 'Two thoughtful books per month balancing craft, history, and fiction.',
    category: 'Learning',
    timeframe: 'ANNUAL',
    timeframeLabel: 'Annual',
    status: 'IN_PROGRESS',
    progressMode: 'NUMERIC',
    progressPct: 33,
    currentValue: 8,
    targetValue: 24,
    unit: 'books',
    linkedHabits: ['Read non-fiction'],
    milestones: [
      { id: 'm1', title: 'Complete Q1 reading list (6 books)', dueDate: '2027-03-31', weight: 1, isCompleted: true },
      { id: 'm2', title: 'Finish "The Creative Act"', dueDate: '2027-04-30', weight: 1, isCompleted: false },
      { id: 'm3', title: 'Reach 12 books by mid-year', dueDate: '2027-07-02', weight: 1, isCompleted: false },
    ],
    progressLogs: [
      { date: '2027-04-12', pct: 33, note: 'Finished book #8 — "Four Thousand Weeks".' },
      { date: '2027-03-29', pct: 25, note: 'Wrapped Q1 right on pace.' },
    ],
  },
  {
    id: 'g-2',
    title: 'Run my first calm half-marathon',
    description: 'Build aerobic base gently and finish enjoying the route.',
    category: 'Fitness',
    timeframe: 'QUARTERLY',
    timeframeLabel: 'Q2 Target',
    status: 'IN_PROGRESS',
    progressMode: 'MILESTONE',
    progressPct: 60,
    linkedHabits: ['Morning walk outside', 'Strength training'],
    milestones: [
      { id: 'm21', title: 'Run 5 km comfortably', dueDate: '2027-02-15', weight: 1, isCompleted: true },
      { id: 'm22', title: 'Run 10 km progression', dueDate: '2027-03-20', weight: 1, isCompleted: true },
      { id: 'm23', title: 'Register for June city race', dueDate: '2027-04-01', weight: 1, isCompleted: true },
      { id: 'm24', title: 'Complete 16 km Sunday long run', dueDate: '2027-05-16', weight: 1, isCompleted: false },
      { id: 'm25', title: 'Cross 21.1 km finish line', dueDate: '2027-06-13', weight: 1, isCompleted: false },
    ],
    progressLogs: [
      { date: '2027-04-06', pct: 60, note: 'Booked race entry and mapped tapering weeks.' },
    ],
  },
  {
    id: 'g-3',
    title: 'Build a 6-month emergency cushion',
    description: 'Steady monthly savings transfers kept separate from spending.',
    category: 'Finance',
    timeframe: 'MULTI_YEAR',
    timeframeLabel: '2027–2028',
    status: 'IN_PROGRESS',
    progressMode: 'NUMERIC',
    progressPct: 48,
    currentValue: 48,
    targetValue: 100,
    unit: '%',
    linkedHabits: [],
    milestones: [
      { id: 'm31', title: 'Reach 2-month buffer', weight: 1, isCompleted: true },
      { id: 'm32', title: 'Reach 4-month buffer', weight: 1, isCompleted: false },
      { id: 'm33', title: 'Reach 6-month buffer', weight: 1, isCompleted: false },
    ],
    progressLogs: [
      { date: '2027-04-01', pct: 48, note: 'Automated April transfer cleanly.' },
    ],
  },
  {
    id: 'g-4',
    title: 'Declutter digital archive & photo backups',
    description: 'Organize old drives and verify 3-2-1 backup routine.',
    category: 'Personal',
    timeframe: 'QUARTERLY',
    timeframeLabel: 'Q1 Target',
    status: 'COMPLETED',
    progressMode: 'MILESTONE',
    progressPct: 100,
    linkedHabits: [],
    milestones: [
      { id: 'm41', title: 'Consolidate laptop & phone photos', weight: 1, isCompleted: true },
      { id: 'm42', title: 'Test encrypted backup restore', weight: 1, isCompleted: true },
    ],
    progressLogs: [
      { date: '2027-03-18', pct: 100, note: 'Verified restore cleanly — goal complete.' },
    ],
  },
];

export interface DemoJournalEntry {
  id: string;
  date: LocalDateString;
  type: 'JOURNAL' | 'MEMORY' | 'GRATITUDE' | 'REFLECTION';
  title: string;
  body: string;
  moodLabel: string;
  moodScore: number;
  tags: string[];
  isFavorite: boolean;
  locationLabel?: string;
  wordCount: number;
  priorYear?: boolean;
}

export const DEMO_JOURNAL_ENTRIES: DemoJournalEntry[] = [
  {
    id: 'j-1',
    date: '2027-04-16',
    type: 'JOURNAL',
    title: 'Rainy Friday coffee & slow outline',
    body: 'Shut notifications off for two hours and sketched the whole Q2 roadmap on paper before opening the laptop.\n\nNotice how much clearer thinking feels when the first hour belongs to paper instead of feeds. Want to protect Friday mornings like this through May.',
    moodLabel: 'Good',
    moodScore: 4,
    tags: ['focus', 'work'],
    isFavorite: true,
    locationLabel: 'Home desk',
    wordCount: 52,
  },
  {
    id: 'j-2',
    date: '2027-04-13',
    type: 'MEMORY',
    title: 'Dinner with Arjun and Elena',
    body: 'Talked for hours about moving slower in our thirties, cooking more often, and picking fewer commitments that actually matter. Easily the lightest evening of the month.',
    moodLabel: 'Great',
    moodScore: 5,
    tags: ['friends', 'gratitude'],
    isFavorite: true,
    locationLabel: 'Indiranagar',
    wordCount: 28,
  },
  {
    id: 'j-3',
    date: '2027-04-10',
    type: 'GRATITUDE',
    title: 'Sunday reset without rushing',
    body: 'Laundry, meal prep, and a long walk by the river. Leaving margin on weekends changes the entire texture of Monday morning.',
    moodLabel: 'Steady',
    moodScore: 3,
    tags: ['rest', 'routine'],
    isFavorite: false,
    wordCount: 22,
  },
  {
    id: 'j-4',
    date: '2027-03-31',
    type: 'REFLECTION',
    title: 'Q1 Monthly Close',
    body: 'Finished 6 books, paused caffeine habit during travel week without guilt, and ran 10 km steadily. Next quarter priority: keep evenings phone-free after 10 PM.',
    moodLabel: 'Good',
    moodScore: 4,
    tags: ['quarterly', 'review'],
    isFavorite: true,
    wordCount: 27,
  },
  {
    id: 'j-5',
    date: '2026-04-18',
    type: 'MEMORY',
    title: 'One year ago — first morning journal draft',
    body: 'Started tracking a single line each evening just to stop weeks from blurring together. Glad I stayed consistent enough to see this looking back.',
    moodLabel: 'Good',
    moodScore: 4,
    tags: ['milestone', 'reflection'],
    isFavorite: true,
    wordCount: 26,
    priorYear: true,
  },
];

export interface DemoWorkout {
  id: string;
  date: LocalDateString;
  activityType: string;
  title: string;
  durationMinutes: number;
  distanceMeters?: number;
  rpe: number;
  notes?: string;
}

export const DEMO_WORKOUTS: DemoWorkout[] = [
  { id: 'w-1', date: '2027-04-17', activityType: 'RUN', title: 'Easy river loop', durationMinutes: 46, distanceMeters: 7500, rpe: 5, notes: 'Relaxed breathing throughout.' },
  { id: 'w-2', date: '2027-04-15', activityType: 'STRENGTH', title: 'Upper body + core', durationMinutes: 42, rpe: 7 },
  { id: 'w-3', date: '2027-04-13', activityType: 'YOGA', title: 'Evening mobility flow', durationMinutes: 25, rpe: 3 },
  { id: 'w-4', date: '2027-04-11', activityType: 'RUN', title: 'Sunday long run', durationMinutes: 74, distanceMeters: 12000, rpe: 6 },
];

export const DEMO_WEIGHT_SERIES = [
  { date: 'Mar 24', weightKg: 68.8, avg7: 68.8 },
  { date: 'Mar 28', weightKg: 68.5, avg7: 68.7 },
  { date: 'Apr 01', weightKg: 68.6, avg7: 68.6 },
  { date: 'Apr 05', weightKg: 68.2, avg7: 68.4 },
  { date: 'Apr 09', weightKg: 68.0, avg7: 68.3 },
  { date: 'Apr 13', weightKg: 67.9, avg7: 68.1 },
  { date: 'Apr 17', weightKg: 67.8, avg7: 68.0 },
];

export const DEMO_MOOD_LOGS = [
  { id: 'ml-1', date: '2027-04-18' as LocalDateString, time: '09:15', score: 4, energy: 4, stress: 2, factors: ['Sleep', 'Walk'], note: 'Calm start to Sunday.' },
  { id: 'ml-2', date: '2027-04-16' as LocalDateString, time: '18:40', score: 4, energy: 3, stress: 2, factors: ['Focus', 'Coffee'], note: 'Productive outline session.' },
  { id: 'ml-3', date: '2027-04-13' as LocalDateString, time: '22:00', score: 5, energy: 4, stress: 1, factors: ['Social', 'Rest'], note: 'Dinner with close friends.' },
  { id: 'ml-4', date: '2027-04-11' as LocalDateString, time: '14:20', score: 3, energy: 3, stress: 3, factors: ['Work'], note: 'Slightly tired after long run.' },
  { id: 'ml-5', date: '2027-04-08' as LocalDateString, time: '20:10', score: 2, energy: 2, stress: 4, factors: ['Sleep', 'Work'], note: 'Late night debugging caught up.' },
];

export interface DemoAccount {
  id: string;
  name: string;
  type: 'CHECKING' | 'SAVINGS' | 'CASH' | 'CREDIT_CARD';
  currency: string;
  balanceMinor: number;
}

export interface DemoTransaction {
  id: string;
  txDate: LocalDateString;
  txType: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  amountMinor: number;
  currency: string;
  accountName: string;
  category: string;
  payee: string;
  note?: string;
}

export const DEMO_FINANCE_ACCOUNTS: DemoAccount[] = [
  { id: 'acc-1', name: 'Everyday Savings', type: 'CHECKING', currency: 'INR', balanceMinor: 14285000 },
  { id: 'acc-2', name: 'Emergency Reserve', type: 'SAVINGS', currency: 'INR', balanceMinor: 65000000 },
  { id: 'acc-3', name: 'Cash Wallet', type: 'CASH', currency: 'INR', balanceMinor: 450000 },
];

export const DEMO_FINANCE_TXS: DemoTransaction[] = [
  { id: 'tx-1', txDate: '2027-04-17', txType: 'EXPENSE', amountMinor: 245000, currency: 'INR', accountName: 'Everyday Savings', category: 'Groceries', payee: 'Local Market' },
  { id: 'tx-2', txDate: '2027-04-15', txType: 'TRANSFER', amountMinor: 3000000, currency: 'INR', accountName: 'Everyday → Reserve', category: 'Transfer', payee: 'Monthly cushion transfer', note: 'Excluded from income/expense totals' },
  { id: 'tx-3', txDate: '2027-04-14', txType: 'EXPENSE', amountMinor: 89900, currency: 'INR', accountName: 'Everyday Savings', category: 'Books & Learning', payee: 'Independent Bookshop' },
  { id: 'tx-4', txDate: '2027-04-12', txType: 'EXPENSE', amountMinor: 145000, currency: 'INR', accountName: 'Everyday Savings', category: 'Dining', payee: 'Neighborhood Cafe' },
  { id: 'tx-5', txDate: '2027-04-01', txType: 'INCOME', amountMinor: 12500000, currency: 'INR', accountName: 'Everyday Savings', category: 'Salary', payee: 'April Payroll' },
  { id: 'tx-6', txDate: '2027-04-01', txType: 'EXPENSE', amountMinor: 2800000, currency: 'INR', accountName: 'Everyday Savings', category: 'Housing', payee: 'Rent' },
];

export const DEMO_FINANCE_BUDGETS = [
  { id: 'b-1', category: 'Groceries', currency: 'INR', spentMinor: 845000, limitMinor: 1500000 },
  { id: 'b-2', category: 'Dining', currency: 'INR', spentMinor: 520000, limitMinor: 800000 },
  { id: 'b-3', category: 'Books & Learning', currency: 'INR', spentMinor: 215000, limitMinor: 400000 },
  { id: 'b-4', category: 'Transport', currency: 'INR', spentMinor: 310000, limitMinor: 600000 },
];

export interface DemoLearningItem {
  id: string;
  type: 'BOOK' | 'COURSE' | 'ARTICLE' | 'PODCAST';
  title: string;
  author: string;
  status: 'IN_PROGRESS' | 'PLANNED' | 'COMPLETED';
  progressCurrent: number;
  progressTotal: number;
  progressUnit: 'pages' | 'lessons' | 'min';
  rating?: number;
  notes: string[];
}

export const DEMO_LEARNING_ITEMS: DemoLearningItem[] = [
  {
    id: 'l-1',
    type: 'BOOK',
    title: 'The Creative Act',
    author: 'Rick Rubin',
    status: 'IN_PROGRESS',
    progressCurrent: 214,
    progressTotal: 432,
    progressUnit: 'pages',
    notes: ['Protect quiet observation before rushing into judgment.', 'Treat small daily drafts as experiments.'],
  },
  {
    id: 'l-2',
    type: 'COURSE',
    title: 'Designing Data-Intensive Applications Study',
    author: 'Self-paced notes',
    status: 'IN_PROGRESS',
    progressCurrent: 7,
    progressTotal: 12,
    progressUnit: 'lessons',
    notes: ['Idempotency keys prevent double writes on retry.'],
  },
  {
    id: 'l-3',
    type: 'BOOK',
    title: 'Four Thousand Weeks',
    author: 'Oliver Burkeman',
    status: 'COMPLETED',
    progressCurrent: 288,
    progressTotal: 288,
    progressUnit: 'pages',
    rating: 5,
    notes: ['Accepting finite time lowers anxious optimization.', 'Pick 3 meaningful priorities and leave margin.'],
  },
  {
    id: 'l-4',
    type: 'BOOK',
    title: 'A Pattern Language',
    author: 'Christopher Alexander',
    status: 'PLANNED',
    progressCurrent: 0,
    progressTotal: 1171,
    progressUnit: 'pages',
    notes: [],
  },
];

export interface DemoCountdownFull {
  id: string;
  title: string;
  description: string;
  targetDate: LocalDateString;
  category: string;
  recurrence: 'NONE' | 'ANNUAL';
  isPinned: boolean;
}

export const DEMO_COUNTDOWNS_FULL: DemoCountdownFull[] = [
  { id: 'c-1', title: 'Kyoto trip departure', description: 'Nine quiet days of walking, temples, and notebooks.', targetDate: '2027-05-24', category: 'Travel', recurrence: 'NONE', isPinned: true },
  { id: 'c-2', title: 'Half-marathon race day', description: 'Morning city route — goal is calm negative splits.', targetDate: '2027-06-13', category: 'Health', recurrence: 'NONE', isPinned: true },
  { id: 'c-3', title: 'Halfway mark of 2027', description: 'Day 183 checkpoint & mid-year review.', targetDate: '2027-07-02', category: 'Milestone', recurrence: 'NONE', isPinned: true },
  { id: 'c-4', title: 'Elena’s birthday', description: 'Annual recurring event.', targetDate: '2027-09-12', category: 'Personal', recurrence: 'ANNUAL', isPinned: false },
  { id: 'c-5', title: 'Leap Day anniversary', description: 'Demonstrates Feb 29 recurrence policy (observed Feb 28 in non-leap years).', targetDate: '2028-02-29', category: 'Personal', recurrence: 'ANNUAL', isPinned: false },
  { id: 'c-6', title: 'Started 2027 tracker', description: 'Day 1 anchor.', targetDate: '2027-01-01', category: 'Milestone', recurrence: 'NONE', isPinned: false },
];
