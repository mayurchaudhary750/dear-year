import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { parseLocalDate, type LocalDateString } from '@life-tracker/shared-types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const MONTH_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const WEEKDAY_LONG = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export function formatReadableDate(dateStr: LocalDateString, options?: { includeWeekday?: boolean }): string {
  const { year, month, day } = parseLocalDate(dateStr);
  const base = `${MONTH_LONG[month - 1]} ${day}, ${year}`;
  if (!options?.includeWeekday) return base;
  const dt = new Date(0);
  dt.setUTCFullYear(year, month - 1, day);
  const weekdayIdx = dt.getUTCDay();
  return `${WEEKDAY_LONG[weekdayIdx]}, ${base}`;
}

export function formatShortDate(dateStr: LocalDateString): string {
  const { month, day } = parseLocalDate(dateStr);
  return `${MONTH_SHORT[month - 1]} ${day}`;
}

export function getMonthShortLabel(month1To12: number): string {
  return MONTH_SHORT[month1To12 - 1] ?? '';
}

export const COMMON_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Amsterdam',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Australia/Sydney',
  'Pacific/Auckland',
] as const;

export function detectBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}
