import { describe, expect, it } from 'vitest';
import { computeGoalProgressPct } from './goal-progress.calculator';

describe('goal-progress.calculator', () => {
  it('computes weighted milestone progress', () => {
    expect(
      computeGoalProgressPct({
        progressMode: 'MILESTONE',
        milestones: [
          { weight: 1, isCompleted: true },
          { weight: 3, isCompleted: false },
        ],
      }),
    ).toBe(25);
  });

  it('computes increasing numeric goals (e.g., 0 -> 24 books)', () => {
    expect(
      computeGoalProgressPct({
        progressMode: 'NUMERIC',
        startValue: 0,
        currentValue: 8,
        targetValue: 24,
      }),
    ).toBe(33);
  });

  it('computes decreasing numeric goals (e.g., ₹2,00,000 debt -> ₹0)', () => {
    expect(
      computeGoalProgressPct({
        progressMode: 'NUMERIC',
        startValue: 200000,
        currentValue: 120000,
        targetValue: 0,
      }),
    ).toBe(40);
  });

  it('clamps overachieved numeric goals to 100 and negative progress to 0', () => {
    expect(
      computeGoalProgressPct({
        progressMode: 'NUMERIC',
        startValue: 0,
        currentValue: 30,
        targetValue: 24,
      }),
    ).toBe(100);
    expect(
      computeGoalProgressPct({
        progressMode: 'NUMERIC',
        startValue: 10,
        currentValue: 5,
        targetValue: 20,
      }),
    ).toBe(0);
  });

  it('computes habit-linked progress capped per habit', () => {
    expect(
      computeGoalProgressPct({
        progressMode: 'HABIT_LINKED',
        linkedHabits: [
          { completions: 150, targetCompletions: 100 }, // capped at 1.0
          { completions: 25, targetCompletions: 50 }, // 0.5
        ],
      }),
    ).toBe(75);
  });
});
