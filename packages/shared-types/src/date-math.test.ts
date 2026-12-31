import { describe, expect, it } from 'vitest';
import {
  addDays,
  compareLocalDates,
  computeYearProgress,
  dayOfYear,
  daysInMonth,
  daysInYear,
  diffDays,
  getAllDatesInYear,
  getTodayInTimezone,
  isLeapYear,
  isValidLocalDate,
  isoWeekday,
  resolveAnnualEventDate,
  startOfWeek,
} from './date-math';
import { formatMinorCurrency } from './domain';

describe('date-math leap year & calendar rules', () => {
  it('detects leap years and dynamic year lengths accurately', () => {
    expect(isLeapYear(2026)).toBe(false);
    expect(daysInYear(2026)).toBe(365);

    expect(isLeapYear(2027)).toBe(false);
    expect(daysInYear(2027)).toBe(365);

    expect(isLeapYear(2028)).toBe(true);
    expect(daysInYear(2028)).toBe(366);

    expect(isLeapYear(2000)).toBe(true);
    expect(daysInYear(2000)).toBe(366);

    expect(isLeapYear(2100)).toBe(false);
    expect(daysInYear(2100)).toBe(365);
  });

  it('validates Feb 29 only in leap years', () => {
    expect(daysInMonth(2027, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(isValidLocalDate('2027-02-29')).toBe(false);
    expect(isValidLocalDate('2028-02-29')).toBe(true);
    expect(isValidLocalDate('2027-13-01')).toBe(false);
  });

  it('generates full year arrays including Feb 29 for leap years', () => {
    const y2027 = getAllDatesInYear(2027);
    expect(y2027).toHaveLength(365);
    expect(y2027[0]).toBe('2027-01-01');
    expect(y2027[364]).toBe('2027-12-31');

    const y2028 = getAllDatesInYear(2028);
    expect(y2028).toHaveLength(366);
    expect(y2028[59]).toBe('2028-02-29');
    expect(y2028[365]).toBe('2028-12-31');
  });

  it('steps across year boundaries and computes dayOfYear reliably', () => {
    expect(addDays('2027-12-31', 1)).toBe('2028-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2028-02-29', 1)).toBe('2028-03-01');
    expect(diffDays('2027-12-30', '2028-01-03')).toBe(4);
    expect(dayOfYear('2027-12-31')).toBe(365);
    expect(dayOfYear('2028-12-31')).toBe(366);
    expect(compareLocalDates('2027-01-01', '2028-01-01')).toBe(-1);
    expect(addDays('0050-01-01', 1)).toBe('0050-01-02');
    expect(isoWeekday('0050-01-01')).toBe(6);
  });

  it('computes ISO weekday and week start consistently', () => {
    // 2027-01-01 is a Friday (ISO 5)
    expect(isoWeekday('2027-01-01')).toBe(5);
    expect(startOfWeek('2027-01-01', 1)).toBe('2026-12-28');
    expect(startOfWeek('2027-01-01', 0)).toBe('2026-12-27');
  });

  it('resolves local today cleanly across extreme IANA timezones', () => {
    const instant = new Date('2027-01-01T00:30:00.000Z');
    expect(getTodayInTimezone('UTC', instant)).toBe('2027-01-01');
    expect(getTodayInTimezone('Asia/Kolkata', instant)).toBe('2027-01-01');
    expect(getTodayInTimezone('America/New_York', instant)).toBe('2026-12-31');
    expect(getTodayInTimezone('Pacific/Honolulu', instant)).toBe('2026-12-31');

    const nearMidnight = new Date('2027-01-01T19:00:00.000Z');
    expect(getTodayInTimezone('Asia/Kolkata', nearMidnight)).toBe('2027-01-02');
    expect(getTodayInTimezone('Pacific/Kiritimati', nearMidnight)).toBe('2027-01-02');
  });

  it('handles DST transition dates without shifting calendar days', () => {
    // US spring forward: 2027-03-14
    expect(addDays('2027-03-14', 1)).toBe('2027-03-15');
    expect(diffDays('2027-03-13', '2027-03-15')).toBe(2);
    // US fall back: 2027-11-07
    expect(addDays('2027-11-07', 1)).toBe('2027-11-08');
    expect(diffDays('2027-11-06', '2027-11-08')).toBe(2);
  });

  it('computes year progress for past, current, and future years', () => {
    expect(computeYearProgress(2026, '2027-01-14')).toMatchObject({
      relationToToday: 'PAST',
      daysCompleted: 365,
      daysRemaining: 0,
      completionPct: 100,
    });
    expect(computeYearProgress(2027, '2027-01-03')).toMatchObject({
      relationToToday: 'CURRENT',
      totalDays: 365,
      dayNumber: 3,
      daysCompleted: 2,
      daysRemaining: 362,
      completionPct: 0.8,
    });
    expect(computeYearProgress(2028, '2027-01-14')).toMatchObject({
      relationToToday: 'FUTURE',
      totalDays: 366,
      dayNumber: 0,
      daysCompleted: 0,
      daysRemaining: 366,
      completionPct: 0,
      isLeap: true,
    });
  });

  it('applies Feb 29 annual recurrence policy properly', () => {
    expect(resolveAnnualEventDate('2028-02-29', 2027, 'FEB_28')).toBe('2027-02-28');
    expect(resolveAnnualEventDate('2028-02-29', 2027, 'MAR_01')).toBe('2027-03-01');
    expect(resolveAnnualEventDate('2028-02-29', 2032, 'FEB_28')).toBe('2032-02-29');
  });

  it('formats minor currency units accurately and supports masking', () => {
    expect(formatMinorCurrency(12345, 'USD')).toBe('$123.45');
    expect(formatMinorCurrency(5000, 'JPY')).toBe('¥5,000');
    expect(formatMinorCurrency(12345, 'USD', { masked: true })).toBe('USD ••••');
    expect(formatMinorCurrency('1234567890123456789012', 'INR')).toContain('.12');
  });
});
