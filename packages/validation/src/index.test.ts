import { describe, expect, it } from 'vitest';
import {
  createGoalSchema,
  createHabitSchema,
  currencySchema,
  ianaTimezoneSchema,
  localDateSchema,
  signupSchema,
  updateHabitSchema,
} from './index';

describe('@life-tracker/validation schemas', () => {
  it('validates real calendar dates including leap days and rejects non-leap Feb 29', () => {
    expect(localDateSchema.safeParse('2028-02-29').success).toBe(true);
    expect(localDateSchema.safeParse('2027-02-29').success).toBe(false);
    expect(localDateSchema.safeParse('2027-13-01').success).toBe(false);
  });

  it('validates IANA timezones and supported ISO-4217 currencies', () => {
    expect(ianaTimezoneSchema.safeParse('Asia/Kolkata').success).toBe(true);
    expect(ianaTimezoneSchema.safeParse('Invalid/Zone').success).toBe(false);

    const parsed = currencySchema.safeParse('inr');
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data).toBe('INR');
    expect(currencySchema.safeParse('XYZ').success).toBe(false);
  });

  it('enforces matching signup password confirmation', () => {
    expect(
      signupSchema.safeParse({
        displayName: 'Mayur',
        email: 'Mayur@Example.com',
        password: 'StrongPassword123',
        confirmPassword: 'DifferentPassword123',
      }).success,
    ).toBe(false);

    const ok = signupSchema.safeParse({
      displayName: 'Mayur',
      email: 'Mayur@Example.com',
      password: 'StrongPassword123',
      confirmPassword: 'StrongPassword123',
    });
    expect(ok.success).toBe(true);
    if (ok.success) expect(ok.data.email).toBe('mayur@example.com');
  });

  it('validates habit creation and startDate updates cleanly', () => {
    expect(
      createHabitSchema.safeParse({
        title: 'Read',
        startDate: '2027-01-10',
        endDate: '2027-01-05',
      }).success,
    ).toBe(false);

    expect(
      createHabitSchema.safeParse({
        title: 'Water',
        habitType: 'QUANTITATIVE',
        startDate: '2027-01-01',
      }).success,
    ).toBe(false);

    expect(
      updateHabitSchema.safeParse({
        title: 'Morning walk',
        startDate: '2026-12-31',
      }).success,
    ).toBe(true);
  });

  it('validates goal date ordering', () => {
    expect(
      createGoalSchema.safeParse({
        trackingYear: 2027,
        title: 'Half marathon',
        startDate: '2027-05-01',
        targetDate: '2027-04-01',
      }).success,
    ).toBe(false);
  });
});
