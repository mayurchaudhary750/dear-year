import { describe, expect, it } from 'vitest';
import { computeHabitStats, isDueOnDate } from './habit-streak.calculator';

describe('habit-streak.calculator', () => {
  it('computes cross-year streak across 2027-12-30 -> 2028-01-03 and leap day 2028-02-29', () => {
    const res = computeHabitStats({
      startDate: '2027-12-30',
      endDate: null,
      schedules: [{ effectiveFrom: '2027-12-30', scheduleKind: 'DAILY' }],
      statusPeriods: [],
      logs: [
        { logDate: '2027-12-30', status: 'COMPLETED' },
        { logDate: '2027-12-31', status: 'COMPLETED' },
        { logDate: '2028-01-01', status: 'COMPLETED' },
        { logDate: '2028-01-02', status: 'COMPLETED' },
        { logDate: '2028-01-03', status: 'COMPLETED' },
      ],
      todayLocal: '2028-01-03',
      rangeStart: '2027-12-30',
      rangeEnd: '2028-01-03',
    });

    expect(res.currentStreak).toBe(5);
    expect(res.longestStreak).toBe(5);
    expect(res.completionRate).toBe(100);
    expect(
      isDueOnDate(
        '2028-01-01',
        null,
        [{ effectiveFrom: '2028-01-01', scheduleKind: 'DAILY' }],
        [],
        '2028-02-29',
      ),
    ).toBe(true);
  });

  it('preserves historical rates when schedule changes effective mid-month', () => {
    // Mon–Fri (mask 31) from 2027-01-04..2027-01-10 (Mon..Sun = 5 due days)
    // Daily from 2027-01-11..2027-01-12 (2 due days) -> total 7 due days
    const res = computeHabitStats({
      startDate: '2027-01-04',
      endDate: null,
      schedules: [
        { effectiveFrom: '2027-01-04', scheduleKind: 'WEEKDAYS', weekdaysMask: 31 },
        { effectiveFrom: '2027-01-11', scheduleKind: 'DAILY' },
      ],
      statusPeriods: [],
      logs: [
        { logDate: '2027-01-04', status: 'COMPLETED' },
        { logDate: '2027-01-05', status: 'COMPLETED' },
        { logDate: '2027-01-06', status: 'COMPLETED' },
        { logDate: '2027-01-07', status: 'COMPLETED' },
        { logDate: '2027-01-08', status: 'COMPLETED' },
        // Weekend Jan 9–10 not due under original schedule!
        { logDate: '2027-01-11', status: 'COMPLETED' },
        { logDate: '2027-01-12', status: 'COMPLETED' },
      ],
      todayLocal: '2027-01-12',
      rangeStart: '2027-01-04',
      rangeEnd: '2027-01-12',
    });

    expect(res.dueCount).toBe(7);
    expect(res.missedCount).toBe(0);
    expect(res.currentStreak).toBe(7);
    expect(res.completionRate).toBe(100);
  });

  it('preserves streak across paused window and explicit SKIPPED log without inflating', () => {
    const res = computeHabitStats({
      startDate: '2027-01-01',
      endDate: null,
      schedules: [{ effectiveFrom: '2027-01-01', scheduleKind: 'DAILY' }],
      statusPeriods: [{ startDate: '2027-01-03', endDate: '2027-01-04', status: 'PAUSED' }],
      logs: [
        { logDate: '2027-01-01', status: 'COMPLETED' },
        { logDate: '2027-01-02', status: 'COMPLETED' },
        { logDate: '2027-01-05', status: 'SKIPPED' },
        { logDate: '2027-01-06', status: 'COMPLETED' },
      ],
      todayLocal: '2027-01-07', // today unlogged — carried streak stays 3!
      rangeStart: '2027-01-01',
      rangeEnd: '2027-01-07',
    });

    expect(res.currentStreak).toBe(3);
    expect(res.pausedCount).toBe(2);
    expect(res.skippedCount).toBe(1);
    expect(res.missedCount).toBe(0);
    expect(res.completionRate).toBe(100);
  });

  it('handles unlogged past day as streak break', () => {
    const res = computeHabitStats({
      startDate: '2027-01-01',
      endDate: null,
      schedules: [{ effectiveFrom: '2027-01-01', scheduleKind: 'DAILY' }],
      statusPeriods: [],
      logs: [
        { logDate: '2027-01-01', status: 'COMPLETED' },
        { logDate: '2027-01-02', status: 'COMPLETED' },
        // Jan 3 missed
        { logDate: '2027-01-04', status: 'COMPLETED' },
      ],
      todayLocal: '2027-01-04',
      rangeStart: '2027-01-01',
      rangeEnd: '2027-01-04',
    });

    expect(res.longestStreak).toBe(2);
    expect(res.currentStreak).toBe(1);
    expect(res.missedCount).toBe(1);
    expect(res.completionRate).toBe(75);
  });

  it('evaluates INTERVAL (every 2 days) cadence accurately', () => {
    const rule = [{ effectiveFrom: '2027-01-01' as const, scheduleKind: 'INTERVAL' as const, intervalDays: 2, intervalAnchorDate: '2027-01-01' as const }];
    expect(isDueOnDate('2027-01-01', null, rule, [], '2027-01-01')).toBe(true);
    expect(isDueOnDate('2027-01-01', null, rule, [], '2027-01-02')).toBe(false);
    expect(isDueOnDate('2027-01-01', null, rule, [], '2027-01-03')).toBe(true);
  });

  it('calculates WEEKLY_COUNT streaks in weeks', () => {
    const res = computeHabitStats({
      startDate: '2027-01-04', // Monday
      endDate: null,
      schedules: [{ effectiveFrom: '2027-01-04', scheduleKind: 'WEEKLY_COUNT', timesPerWeek: 3 }],
      statusPeriods: [],
      logs: [
        // Week 1: 3 completions
        { logDate: '2027-01-04', status: 'COMPLETED' },
        { logDate: '2027-01-06', status: 'COMPLETED' },
        { logDate: '2027-01-08', status: 'COMPLETED' },
        // Week 2: 3 completions
        { logDate: '2027-01-11', status: 'COMPLETED' },
        { logDate: '2027-01-13', status: 'COMPLETED' },
        { logDate: '2027-01-15', status: 'COMPLETED' },
      ],
      todayLocal: '2027-01-19', // Week 3 still in progress
      rangeStart: '2027-01-04',
      rangeEnd: '2027-01-19',
      weekStartsOn: 1,
    });

    expect(res.streakUnit).toBe('WEEKS');
    expect(res.currentStreak).toBe(2);
    expect(res.longestStreak).toBe(2);
  });
});
