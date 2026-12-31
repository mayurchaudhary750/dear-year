import { describe, expect, it } from 'vitest';
import { buildRedactedShareSnapshot } from './share-redactor';

describe('share-redactor', () => {
  const source = {
    trackingYear: 2027,
    cardType: 'MONTHLY',
    displayName: 'Maya',
    eyebrow: 'Monthly Report · 2027-04',
    headline: 'Consistency over intensity.',
    privateHeadline: 'My private intention',
    subtitle: 'Monthly rhythm · 2027',
    privateSubtitle: '24 of 30 days active',
    primaryStatLabel: '42 / 365',
    primaryStatCaption: 'active days',
    lowDataMode: false,
    daysLogged: 24,
    habitCompletions: 42,
    reflectionSnippet: 'Private quiet thought.',
    pixelLevels: [0, 1, 2, 3, 4],
    stripLevels: [1, 2, 3, 4],
    financeSavingsRatePct: 74,
    financeCurrency: 'INR',
    weightGrams: 67800,
    highlights: [{ label: 'Habits', value: '42' }],
  };

  it('strips all sensitive/opt-in fields by default and never leaks weightGrams', () => {
    const snap = buildRedactedShareSnapshot(source, {
      showDisplayName: false,
      showExactCounts: false,
      showReflection: false,
      showFinance: false,
    });
    expect(snap.primaryStatLabel).toBe('In progress');
    expect(snap.headline).toBe('Consistency over intensity.');
    expect(snap.subtitle).toBe('Monthly rhythm · 2027');
    expect(snap).not.toHaveProperty('displayName');
    expect(snap).not.toHaveProperty('daysLogged');
    expect(snap).not.toHaveProperty('habitCompletions');
    expect(snap).not.toHaveProperty('reflectionSnippet');
    expect(snap).not.toHaveProperty('pixelLevels');
    expect(snap).not.toHaveProperty('stripLevels');
    expect(snap).not.toHaveProperty('financeSavingsRatePct');
    expect(snap).not.toHaveProperty('financeCurrency');
    expect(snap).not.toHaveProperty('weightGrams');
    expect(snap).not.toHaveProperty('highlights');
  });

  it('includes explicitly opted-in fields while still excluding weightGrams', () => {
    const snap = buildRedactedShareSnapshot(source, {
      showDisplayName: true,
      showExactCounts: true,
      showReflection: true,
      showFinance: true,
    });
    expect(snap.displayName).toBe('Maya');
    expect(snap.headline).toBe('My private intention');
    expect(snap.subtitle).toBe('24 of 30 days active');
    expect(snap.daysLogged).toBe(24);
    expect(snap.pixelLevels).toEqual([0, 1, 2, 3, 4]);
    expect(snap.stripLevels).toEqual([1, 2, 3, 4]);
    expect(snap.reflectionSnippet).toBe('Private quiet thought.');
    expect(snap.financeSavingsRatePct).toBe(74);
    expect(snap.financeCurrency).toBe('INR');
    expect(snap).not.toHaveProperty('weightGrams');
  });
});
