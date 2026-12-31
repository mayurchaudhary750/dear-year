import { describe, expect, it } from 'vitest';
import {
  escapeXml,
  getCardDimensions,
  renderShareCardSvg,
  wrapText,
  type ShareCardType,
} from './card-svg-renderer';

const ALL_TYPES: ShareCardType[] = [
  'STARTER_PACK',
  'DAILY',
  'WEEKLY',
  'MONTHLY',
  'YEAR_IN_PIXELS',
  'GOAL_COMPLETION',
  'WRAPPED',
];

describe('card-svg-renderer', () => {
  it('returns exact Instagram Story and Square dimensions', () => {
    expect(getCardDimensions('STORY_9_16')).toEqual({ width: 1080, height: 1920 });
    expect(getCardDimensions('SQUARE_1_1')).toEqual({ width: 1080, height: 1080 });
  });

  it('renders all 7 card templates in both formats', () => {
    for (const cardType of ALL_TYPES) {
      for (const format of ['STORY_9_16', 'SQUARE_1_1'] as const) {
        const svg = renderShareCardSvg(
          {
            trackingYear: 2027,
            cardType,
            headline: `Sample ${cardType}`,
            subtitle: 'Quiet progress',
            primaryStatLabel: '42',
            primaryStatCaption: 'logged',
            highlights: [
              { label: 'Habits', value: '42' },
              { label: 'Journal', value: '12' },
            ],
            pixelLevels: cardType === 'YEAR_IN_PIXELS' ? Array.from({ length: 365 }, (_, i) => i % 5) : undefined,
            stripLevels:
              cardType === 'WEEKLY'
                ? [1, 2, 3, 4, 2, 0, 3]
                : cardType === 'MONTHLY'
                  ? Array.from({ length: 30 }, (_, i) => i % 5)
                  : undefined,
          },
          format,
        );
        const dims = getCardDimensions(format);
        expect(svg).toContain(`width="${dims.width}" height="${dims.height}"`);
        expect(svg).toContain('DEARYEAR 2027');
        expect(svg).toContain('#FAF9F7');
        expect(svg).toContain('#2F5D46');
      }
    }
  });

  it('supports leap year 2028 (366 cells) in YEAR_IN_PIXELS matrix', () => {
    const svg2028 = renderShareCardSvg(
      {
        trackingYear: 2028,
        cardType: 'YEAR_IN_PIXELS',
        headline: 'Leap year',
        primaryStatLabel: '120',
        pixelLevels: Array.from({ length: 366 }, () => 3),
      },
      'STORY_9_16',
    );
    const cellMatches = svg2028.match(/width="26" height="26"/g);
    expect(cellMatches).toHaveLength(366);
    expect(svg2028).toContain('DEARYEAR 2028');
  });

  it('neutralizes XSS payloads via XML escaping', () => {
    expect(escapeXml('<script>"xss"</script>')).toBe('&lt;script&gt;&quot;xss&quot;&lt;/script&gt;');
    expect(escapeXml('hello\u0000\u0008\u001Fworld')).toBe('helloworld');
    const svg = renderShareCardSvg(
      {
        trackingYear: 2027,
        cardType: 'DAILY',
        headline: '<script>alert(1)</script>',
        reflectionSnippet: '<img src=x onerror=alert(2)>',
        primaryStatLabel: '1',
        financeSavingsRatePct: Number.NaN,
      },
      'SQUARE_1_1',
    );
    expect(svg).not.toContain('NaN');
    expect(svg).not.toContain('<script>');
    expect(svg).not.toContain('<img ');
    expect(svg).toContain('&lt;script&gt;');
  });

  it('omits redacted fields cleanly and renders dignified low-data layout', () => {
    const svg = renderShareCardSvg(
      {
        trackingYear: 2027,
        cardType: 'WRAPPED',
        headline: 'A calm beginning',
        primaryStatLabel: 'Day 1 started',
        lowDataMode: true,
      },
      'STORY_9_16',
    );
    expect(svg).toContain('Day 1 started');
    expect(svg).not.toContain('Savings rate');
  });

  it('fills final wrapText line with ellipsis instead of truncating to one word, and shrinks compact SQUARE_1_1 grids', () => {
    const wrapped = wrapText('One two three four five six seven eight nine ten eleven', 14, 2);
    expect(wrapped).toHaveLength(2);
    expect(wrapped[0]).toBe('One two three');
    expect(wrapped[1]).toBe('four five six…');
    expect(Array.from(wrapped[1]!).length).toBeLessThanOrEqual(14);

    const svgCompact = renderShareCardSvg(
      {
        trackingYear: 2027,
        cardType: 'YEAR_IN_PIXELS',
        headline: 'Full year logged',
        primaryStatLabel: '300',
        pixelLevels: Array.from({ length: 365 }, () => 2),
        reflectionSnippet: 'Consistent quiet mornings paid off across the whole year.',
        financeSavingsRatePct: 28,
      },
      'SQUARE_1_1',
    );
    expect(svgCompact).toContain('width="15" height="15"');
  });
});
