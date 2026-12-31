import {
  addDays,
  compareLocalDates,
  diffDays,
  isoWeekday,
  startOfWeek,
  type LocalDateString,
  type WeekStart,
} from '@life-tracker/shared-types';

export type ScheduleKind = 'DAILY' | 'WEEKDAYS' | 'WEEKLY_COUNT' | 'INTERVAL';
export type LogStatus = 'COMPLETED' | 'PARTIAL' | 'SKIPPED' | 'MISSED';

export interface HabitScheduleRule {
  effectiveFrom: LocalDateString;
  scheduleKind: ScheduleKind;
  weekdaysMask?: number | null; // Mon=1, Tue=2, Wed=4, Thu=8, Fri=16, Sat=32, Sun=64
  timesPerWeek?: number | null;
  intervalDays?: number | null;
  intervalAnchorDate?: LocalDateString | null;
  targetValueOverride?: number | null;
}

export interface HabitPausePeriod {
  startDate: LocalDateString;
  endDate: LocalDateString | null;
  status: 'PAUSED' | 'ARCHIVED';
}

export interface HabitLogRecord {
  logDate: LocalDateString;
  status: LogStatus;
  value?: number | null;
}

export interface HabitStatsInput {
  startDate: LocalDateString;
  endDate: LocalDateString | null;
  schedules: HabitScheduleRule[];
  statusPeriods: HabitPausePeriod[];
  logs: HabitLogRecord[];
  todayLocal: LocalDateString;
  rangeStart: LocalDateString;
  rangeEnd: LocalDateString;
  weekStartsOn?: WeekStart;
}

export interface HabitStatsResult {
  currentStreak: number;
  longestStreak: number;
  completionRate: number; // 0..100 rounded to 1 decimal
  dueCount: number;
  completedCount: number;
  partialCount: number;
  skippedCount: number;
  pausedCount: number;
  missedCount: number;
  streakUnit: 'DAYS' | 'WEEKS';
}

export function getEffectiveSchedule(
  schedules: HabitScheduleRule[],
  date: LocalDateString,
): HabitScheduleRule | null {
  let matched: HabitScheduleRule | null = null;
  for (const s of schedules) {
    if (compareLocalDates(s.effectiveFrom, date) <= 0) {
      if (!matched || compareLocalDates(s.effectiveFrom, matched.effectiveFrom) > 0) {
        matched = s;
      }
    }
  }
  return matched;
}

export function isPausedOnDate(periods: HabitPausePeriod[], date: LocalDateString): boolean {
  return periods.some((p) => {
    if (compareLocalDates(date, p.startDate) < 0) return false;
    if (p.endDate && compareLocalDates(date, p.endDate) > 0) return false;
    return true;
  });
}

export function isDueOnDate(
  startDate: LocalDateString,
  endDate: LocalDateString | null,
  schedules: HabitScheduleRule[],
  periods: HabitPausePeriod[],
  date: LocalDateString,
): boolean {
  if (compareLocalDates(date, startDate) < 0) return false;
  if (endDate && compareLocalDates(date, endDate) > 0) return false;
  if (isPausedOnDate(periods, date)) return false;

  const schedule = getEffectiveSchedule(schedules, date);
  if (!schedule) return false;

  switch (schedule.scheduleKind) {
    case 'DAILY':
    case 'WEEKLY_COUNT':
      return true;
    case 'WEEKDAYS': {
      const bit = 1 << (isoWeekday(date) - 1);
      return ((schedule.weekdaysMask ?? 0) & bit) !== 0;
    }
    case 'INTERVAL': {
      if (!schedule.intervalDays || !schedule.intervalAnchorDate) return false;
      const d = diffDays(schedule.intervalAnchorDate, date);
      return d >= 0 && d % schedule.intervalDays === 0;
    }
  }
}

export function computeHabitStats(input: HabitStatsInput): HabitStatsResult {
  const logMap = new Map<LocalDateString, HabitLogRecord>();
  for (const l of input.logs) logMap.set(l.logDate, l);

  const effectiveRangeEnd =
    compareLocalDates(input.rangeEnd, input.todayLocal) > 0 ? input.todayLocal : input.rangeEnd;

  let dueCount = 0;
  let completedCount = 0;
  let partialCount = 0;
  let skippedCount = 0;
  let pausedCount = 0;
  let missedCount = 0;

  if (compareLocalDates(input.rangeStart, effectiveRangeEnd) <= 0) {
    for (
      let cursor = input.rangeStart;
      compareLocalDates(cursor, effectiveRangeEnd) <= 0;
      cursor = addDays(cursor, 1)
    ) {
      if (compareLocalDates(cursor, input.startDate) < 0) continue;
      if (input.endDate && compareLocalDates(cursor, input.endDate) > 0) continue;

      if (isPausedOnDate(input.statusPeriods, cursor)) {
        pausedCount++;
        continue;
      }

      const schedule = getEffectiveSchedule(input.schedules, cursor);
      if (!schedule) continue;

      const log = logMap.get(cursor);
      const isDue = isDueOnDate(
        input.startDate,
        input.endDate,
        input.schedules,
        input.statusPeriods,
        cursor,
      );

      if (!isDue) continue;

      if (log?.status === 'SKIPPED') {
        skippedCount++;
        continue;
      }

      if (schedule.scheduleKind !== 'WEEKLY_COUNT') {
        dueCount++;
      }

      if (log?.status === 'COMPLETED') {
        completedCount++;
        if (schedule.scheduleKind === 'WEEKLY_COUNT') dueCount++;
      } else if (log?.status === 'PARTIAL') {
        partialCount++;
        if (schedule.scheduleKind === 'WEEKLY_COUNT') dueCount++;
      } else if (log?.status === 'MISSED') {
        missedCount++;
      } else if (
        compareLocalDates(cursor, input.todayLocal) < 0 &&
        schedule.scheduleKind !== 'WEEKLY_COUNT'
      ) {
        missedCount++;
      }
    }
  }

  // Determine streak mode from effective schedule at effectiveRangeEnd
  const currentSchedule = getEffectiveSchedule(input.schedules, effectiveRangeEnd);
  if (currentSchedule?.scheduleKind === 'WEEKLY_COUNT') {
    const weeklyTarget = currentSchedule.timesPerWeek ?? 1;
    const { currentStreak, longestStreak } = computeWeeklyCountStreaks(
      input,
      logMap,
      weeklyTarget,
      effectiveRangeEnd,
    );
    // Compute due completions from elapsed active weeks in range rather than logged-only rows
    const periodStart = compareLocalDates(input.startDate, input.rangeStart) > 0 ? input.startDate : input.rangeStart;
    const periodEnd =
      input.endDate && compareLocalDates(input.endDate, effectiveRangeEnd) < 0
        ? input.endDate
        : effectiveRangeEnd;
    let expectedWeeklyDue = 0;
    if (compareLocalDates(periodStart, periodEnd) <= 0) {
      let activeDaysInRange = 0;
      for (let c = periodStart; compareLocalDates(c, periodEnd) <= 0; c = addDays(c, 1)) {
        if (isPausedOnDate(input.statusPeriods, c)) continue;
        activeDaysInRange++;
      }
      expectedWeeklyDue = Math.max(missedCount + completedCount + partialCount, Math.ceil((activeDaysInRange / 7) * weeklyTarget));
    }
    const effectiveDue = Math.max(0, expectedWeeklyDue - skippedCount);
    const weekRate =
      effectiveDue === 0
        ? 0
        : Math.min(100, Math.round((completedCount / Math.max(1, effectiveDue)) * 1000) / 10);
    return {
      currentStreak,
      longestStreak,
      completionRate: weekRate,
      dueCount: effectiveDue,
      completedCount,
      partialCount,
      skippedCount,
      pausedCount,
      missedCount: Math.max(missedCount, Math.max(0, effectiveDue - completedCount - partialCount)),
      streakUnit: 'WEEKS',
    };
  }

  // Day-based streaks crossing year boundaries cleanly from habit.startDate..todayLocal
  const streakEnd =
    input.endDate && compareLocalDates(input.endDate, input.todayLocal) < 0
      ? input.endDate
      : input.todayLocal;

  let longestStreak = 0;
  let running = 0;

  if (compareLocalDates(input.startDate, streakEnd) <= 0) {
    for (
      let cursor = input.startDate;
      compareLocalDates(cursor, streakEnd) <= 0;
      cursor = addDays(cursor, 1)
    ) {
      if (!isDueOnDate(input.startDate, input.endDate, input.schedules, input.statusPeriods, cursor)) {
        continue; // Non-scheduled or paused day preserves streak
      }
      const log = logMap.get(cursor);
      if (log?.status === 'COMPLETED') {
        running++;
        if (running > longestStreak) longestStreak = running;
      } else if (log?.status === 'SKIPPED') {
        continue; // Excused skip preserves streak without inflating it
      } else if (cursor === input.todayLocal && !log) {
        continue; // Today unlogged does not prematurely break yesterday's carried streak
      } else {
        running = 0;
      }
    }
  }

  const denominator = completedCount + partialCount + missedCount;
  const completionRate = denominator === 0 ? 0 : Math.round((completedCount / denominator) * 1000) / 10;

  return {
    currentStreak: running,
    longestStreak,
    completionRate,
    dueCount: denominator,
    completedCount,
    partialCount,
    skippedCount,
    pausedCount,
    missedCount,
    streakUnit: 'DAYS',
  };
}

function computeWeeklyCountStreaks(
  input: HabitStatsInput,
  logMap: Map<LocalDateString, HabitLogRecord>,
  defaultTarget: number,
  rangeEndLimit: LocalDateString,
): { currentStreak: number; longestStreak: number } {
  const weekStartOn = input.weekStartsOn ?? 1;
  const firstWeek = startOfWeek(input.startDate, weekStartOn);
  const effectiveEnd =
    input.endDate && compareLocalDates(input.endDate, rangeEndLimit) < 0
      ? input.endDate
      : rangeEndLimit;
  const currentWeek = startOfWeek(effectiveEnd, weekStartOn);
  const todayWeek = startOfWeek(input.todayLocal, weekStartOn);

  let running = 0;
  let longest = 0;

  for (
    let week = firstWeek;
    compareLocalDates(week, currentWeek) <= 0;
    week = addDays(week, 7)
  ) {
    const sched = getEffectiveSchedule(input.schedules, addDays(week, 6)) ?? getEffectiveSchedule(input.schedules, week);
    const target = sched?.timesPerWeek ?? defaultTarget;
    let completions = 0;
    let allPaused = true;

    for (let i = 0; i < 7; i++) {
      const day = addDays(week, i);
      if (compareLocalDates(day, input.startDate) < 0) continue;
      if (input.endDate && compareLocalDates(day, input.endDate) > 0) continue;
      if (!isPausedOnDate(input.statusPeriods, day)) {
        allPaused = false;
      }
      if (logMap.get(day)?.status === 'COMPLETED') {
        completions++;
      }
    }

    if (allPaused) continue;
    if (completions >= target) {
      running++;
      if (running > longest) longest = running;
    } else if (week === todayWeek) {
      continue; // Current in-progress week does not break streak prematurely
    } else {
      running = 0;
    }
  }

  return { currentStreak: running, longestStreak: longest };
}
