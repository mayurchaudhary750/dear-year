import { describe, expect, it } from 'vitest';
import { getCuratedDailyThought, resolveDailyThought } from './daily-thought';

describe('daily-thought resolver', () => {
  it('returns deterministic curated thought per date and cycles cleanly with offset', () => {
    const a = getCuratedDailyThought('2027-01-15', 0);
    const b = getCuratedDailyThought('2027-01-15', 0);
    const next = getCuratedDailyThought('2027-01-15', 1);
    const prev = getCuratedDailyThought('2027-01-15', -1);

    expect(a).toEqual(b);
    expect(a.source).toBe('curated');
    expect(a.text.length).toBeGreaterThan(10);
    expect(next.index).not.toBe(a.index);
    expect(prev.index).not.toBe(a.index);
    expect(a.totalCurated).toBeGreaterThanOrEqual(50);
  });

  it('falls back safely when external API is disabled or offset is non-zero', async () => {
    const disabled = await resolveDailyThought('2027-06-01', 0, { enableExternalApi: false });
    expect(disabled.source).toBe('curated');
    const cycled = await resolveDailyThought('2027-06-01', 3, { enableExternalApi: true });
    expect(cycled.source).toBe('curated');
  });
});
