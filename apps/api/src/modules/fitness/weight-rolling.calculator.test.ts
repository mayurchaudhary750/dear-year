import { describe, expect, it } from 'vitest';
import { computeRollingWeightAverage } from './weight-rolling.calculator';

describe('weight-rolling.calculator', () => {
  it('requires at least 3 logs within 7-day calendar window before emitting rolling average', () => {
    const res = computeRollingWeightAverage([
      { logDate: '2027-04-01', weightGrams: 68800 },
      { logDate: '2027-04-03', weightGrams: 68500 },
      { logDate: '2027-04-05', weightGrams: 68200 },
      { logDate: '2027-04-15', weightGrams: 67800 },
    ]);
    expect(res[0]?.rolling7DayAvgGrams).toBeNull();
    expect(res[1]?.rolling7DayAvgGrams).toBeNull();
    expect(res[2]?.rolling7DayAvgGrams).toBe(68500);
    expect(res[2]?.windowSampleSize).toBe(3);
    expect(res[3]?.rolling7DayAvgGrams).toBeNull();
    expect(res[3]?.windowSampleSize).toBe(1);
  });
});
