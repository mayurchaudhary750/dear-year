/**
 * Branded ISO calendar date string ("YYYY-MM-DD").
 * Never convert through local-timezone Date getters.
 */
export type LocalDateString = `${number}-${string}-${string}`;

export type Feb29RecurrencePolicy = 'FEB_28' | 'MAR_01';

export const DEFAULT_LAUNCH_YEAR = 2027;
export const MIN_TRACKING_YEAR = 2000;
export const MAX_TRACKING_YEAR = 2100;

export const LOCAL_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface ParsedLocalDate {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInYear(year: number): 365 | 366 {
  return isLeapYear(year) ? 366 : 365;
}

export function daysInMonth(year: number, month: number): number {
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError(`Invalid month: ${month}`);
  }
  switch (month) {
    case 2:
      return isLeapYear(year) ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

export function parseLocalDate(dateStr: string): ParsedLocalDate {
  const match = LOCAL_DATE_REGEX.exec(dateStr);
  if (!match) {
    throw new RangeError(`Invalid LocalDateString format: "${dateStr}"`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) {
    throw new RangeError(`Month out of range in "${dateStr}"`);
  }
  const maxDay = daysInMonth(year, month);
  if (day < 1 || day > maxDay) {
    throw new RangeError(`Day out of range in "${dateStr}"`);
  }
  return { year, month, day };
}

export function isValidLocalDate(dateStr: string): dateStr is LocalDateString {
  try {
    parseLocalDate(dateStr);
    return true;
  } catch {
    return false;
  }
}

export function formatLocalDate(year: number, month: number, day: number): LocalDateString {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}` as LocalDateString;
}

/**
 * Converts a Gregorian calendar date to an integer UTC day number (days since 1970-01-01).
 * Uses pure UTC math so host timezone and DST transitions never shift the result.
 */
function toEpochDay(dateStr: LocalDateString): number {
  const { year, month, day } = parseLocalDate(dateStr);
  const dt = new Date(0);
  dt.setUTCFullYear(year, month - 1, day);
  return Math.floor(dt.getTime() / 86_400_000);
}

function fromEpochDay(epochDay: number): LocalDateString {
  const dt = new Date(epochDay * 86_400_000);
  return formatLocalDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function addDays(dateStr: LocalDateString, deltaDays: number): LocalDateString {
  if (!Number.isInteger(deltaDays)) {
    throw new RangeError(`deltaDays must be an integer, received ${deltaDays}`);
  }
  return fromEpochDay(toEpochDay(dateStr) + deltaDays);
}

/**
 * Returns signed integer days (b - a).
 */
export function diffDays(a: LocalDateString, b: LocalDateString): number {
  return toEpochDay(b) - toEpochDay(a);
}

export function compareLocalDates(a: LocalDateString, b: LocalDateString): -1 | 0 | 1 {
  const da = toEpochDay(a);
  const db = toEpochDay(b);
  if (da < db) return -1;
  if (da > db) return 1;
  return 0;
}

/**
 * 1..365 (or 1..366 in leap years).
 */
export function dayOfYear(dateStr: LocalDateString): number {
  const { year } = parseLocalDate(dateStr);
  return diffDays(formatLocalDate(year, 1, 1), dateStr) + 1;
}

/**
 * ISO weekday: 1 = Monday, ..., 7 = Sunday.
 */
export function isoWeekday(dateStr: LocalDateString): 1 | 2 | 3 | 4 | 5 | 6 | 7 {
  const { year, month, day } = parseLocalDate(dateStr);
  const dt = new Date(0);
  dt.setUTCFullYear(year, month - 1, day);
  const utcDay = dt.getUTCDay();
  return (utcDay === 0 ? 7 : utcDay) as 1 | 2 | 3 | 4 | 5 | 6 | 7;
}

/**
 * weekStartsOn: 0 = Sunday, 1 = Monday.
 */
export function startOfWeek(dateStr: LocalDateString, weekStartsOn: 0 | 1 = 1): LocalDateString {
  const iso = isoWeekday(dateStr); // 1..7 (Mon..Sun)
  const offset = weekStartsOn === 1 ? iso - 1 : iso % 7;
  return addDays(dateStr, -offset);
}

export function getAllDatesInYear(year: number): LocalDateString[] {
  const total = daysInYear(year);
  const start = formatLocalDate(year, 1, 1);
  const result: LocalDateString[] = new Array(total);
  for (let i = 0; i < total; i++) {
    result[i] = addDays(start, i);
  }
  return result;
}

export function getTodayInTimezone(timeZone: string, nowUtc: Date = new Date()): LocalDateString {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = formatter.formatToParts(nowUtc);
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  if (!year || !month || !day) {
    throw new Error(`Unable to format local date for timezone "${timeZone}"`);
  }
  return `${year}-${month}-${day}` as LocalDateString;
}

export interface YearProgress {
  year: number;
  totalDays: 365 | 366;
  dayNumber: number; // 0 if future year, totalDays if past year, 1..totalDays if current
  daysCompleted: number;
  daysRemaining: number;
  completionPct: number; // 0..100 rounded to 1 decimal
  isLeap: boolean;
  relationToToday: 'PAST' | 'CURRENT' | 'FUTURE';
}

export function computeYearProgress(year: number, todayLocal: LocalDateString): YearProgress {
  const totalDays = daysInYear(year);
  const isLeap = isLeapYear(year);
  const { year: currentYear } = parseLocalDate(todayLocal);

  if (year < currentYear) {
    return {
      year,
      totalDays,
      dayNumber: totalDays,
      daysCompleted: totalDays,
      daysRemaining: 0,
      completionPct: 100,
      isLeap,
      relationToToday: 'PAST',
    };
  }

  if (year > currentYear) {
    return {
      year,
      totalDays,
      dayNumber: 0,
      daysCompleted: 0,
      daysRemaining: totalDays,
      completionPct: 0,
      isLeap,
      relationToToday: 'FUTURE',
    };
  }

  const d = dayOfYear(todayLocal);
  const daysCompleted = Math.max(0, d - 1);
  const daysRemaining = totalDays - d;
  const completionPct = Math.round((d / totalDays) * 1000) / 10;

  return {
    year,
    totalDays,
    dayNumber: d,
    daysCompleted,
    daysRemaining,
    completionPct,
    isLeap,
    relationToToday: 'CURRENT',
  };
}

/**
 * Resolves an annual recurring event date into a target year, handling Feb 29 cleanly.
 */
export function resolveAnnualEventDate(
  baseDate: LocalDateString,
  targetYear: number,
  feb29Policy: Feb29RecurrencePolicy = 'FEB_28',
): LocalDateString {
  const { month, day } = parseLocalDate(baseDate);
  if (month === 2 && day === 29 && !isLeapYear(targetYear)) {
    return feb29Policy === 'MAR_01'
      ? formatLocalDate(targetYear, 3, 1)
      : formatLocalDate(targetYear, 2, 28);
  }
  return formatLocalDate(targetYear, month, day);
}
