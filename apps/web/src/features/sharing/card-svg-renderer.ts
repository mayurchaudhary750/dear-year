export type ShareCardFormat = 'STORY_9_16' | 'SQUARE_1_1';

export type ShareCardType =
  | 'STARTER_PACK'
  | 'DAILY'
  | 'WEEKLY'
  | 'MONTHLY'
  | 'YEAR_IN_PIXELS'
  | 'GOAL_COMPLETION'
  | 'WRAPPED';

export interface ShareCardHighlight {
  label: string;
  value: string;
}

export interface ShareCardSnapshotModel {
  trackingYear: number;
  cardType: ShareCardType | string;
  eyebrow?: string;
  headline: string;
  subtitle?: string;
  primaryStatLabel: string;
  primaryStatCaption?: string;
  displayName?: string;
  lowDataMode?: boolean;
  highlights?: ShareCardHighlight[];
  pixelLevels?: number[]; // 0..4, up to 366 days
  stripLevels?: number[]; // 0..4, 7 or 28..31 days
  reflectionSnippet?: string;
  financeSavingsRatePct?: number;
}

const HEAT_COLORS = ['#F1EFEA', '#DDE8E0', '#B2CEBC', '#6D9E81', '#2F5D46'] as const;

export function escapeXml(raw: string): string {
  // Strip XML 1.0 illegal control characters before escaping markup chars.
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function wrapText(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0 || maxLines <= 0) return [];
  const lines: string[] = [];
  let current = '';
  let truncated = false;

  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    const candidate = current ? `${current} ${w}` : w;
    if (Array.from(candidate).length <= maxChars) {
      current = candidate;
    } else if (lines.length < maxLines - 1) {
      if (current) lines.push(current);
      current = Array.from(w).length > maxChars ? Array.from(w).slice(0, maxChars).join('') : w;
    } else {
      // Last allowed line: keep what already fits and add ellipsis instead of discarding earlier words.
      const base = current ? Array.from(current) : Array.from(w);
      const clipped = base.length >= maxChars ? base.slice(0, Math.max(0, maxChars - 1)) : base;
      current = `${clipped.join('').trimEnd()}…`;
      truncated = true;
      break;
    }
  }
  if (current) {
    if (!truncated && lines.length >= maxLines) {
      return lines.slice(0, maxLines);
    }
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

export function getCardDimensions(format: ShareCardFormat): { width: number; height: number } {
  return format === 'STORY_9_16' ? { width: 1080, height: 1920 } : { width: 1080, height: 1080 };
}

function renderPixelMatrix(
  levels: number[],
  centerX: number,
  topY: number,
  isStory: boolean,
  compact = false,
): string {
  const cols = isStory ? 21 : compact ? 31 : 27;
  const cell = isStory ? 26 : compact ? 15 : 19;
  const gap = isStory ? 7 : compact ? 4 : 5;
  const gridW = cols * cell + (cols - 1) * gap;
  const startX = Math.round(centerX - gridW / 2);

  return levels
    .slice(0, 366)
    .map((lv, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = startX + col * (cell + gap);
      const y = topY + row * (cell + gap);
      const fill = HEAT_COLORS[Math.max(0, Math.min(4, Math.round(lv)))] ?? HEAT_COLORS[0];
      return `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="${isStory ? 5 : compact ? 3 : 4}" fill="${fill}" />`;
    })
    .join('');
}

function renderStrip(levels: number[], centerX: number, topY: number, compact = false): string {
  const count = levels.length;
  if (count === 0) return '';
  const isWeekly = count <= 7;
  const cols = isWeekly ? count : 7;
  const cell = isWeekly ? (compact ? 52 : 64) : compact ? 28 : 38;
  const gap = isWeekly ? 14 : compact ? 7 : 9;
  const gridW = cols * cell + (cols - 1) * gap;
  const startX = Math.round(centerX - gridW / 2);

  return levels
    .slice(0, 31)
    .map((lv, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = startX + col * (cell + gap);
      const y = topY + row * (cell + gap);
      const fill = HEAT_COLORS[Math.max(0, Math.min(4, Math.round(lv)))] ?? HEAT_COLORS[0];
      return `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="${isWeekly ? 14 : 7}" fill="${fill}" />`;
    })
    .join('');
}

/**
 * Pure declarative SVG poster generator for all 7 share cards.
 * Single source of truth powering live React preview, PNG export, and /s/[token].
 */
export function renderShareCardSvg(
  snapshot: ShareCardSnapshotModel,
  format: ShareCardFormat,
): string {
  const { width, height } = getCardDimensions(format);
  const isStory = format === 'STORY_9_16';
  const cx = width / 2;

  // Respect Instagram Story top/bottom chrome safe zones!
  const padX = isStory ? 84 : 76;
  const padTop = isStory ? 180 : 72;
  const padBottom = isStory ? 220 : 72;
  const cardX = padX;
  const cardY = padTop;
  const cardW = width - padX * 2;
  const cardH = height - padTop - padBottom;

  const fontStack = "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
  const monoStack = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";

  const rawEyebrow = (snapshot.eyebrow || `${snapshot.trackingYear} · ${String(snapshot.cardType).replace(/_/g, ' ')}`).toUpperCase();
  const eyebrow = escapeXml(rawEyebrow);
  const headlineLines = wrapText(snapshot.headline, isStory ? 26 : 32, 3);
  const subtitle = snapshot.subtitle ? escapeXml(snapshot.subtitle) : '';
  const primaryStat = escapeXml(snapshot.primaryStatLabel);
  const primaryCaption = snapshot.primaryStatCaption ? escapeXml(snapshot.primaryStatCaption) : '';

  const isPixels = snapshot.cardType === 'YEAR_IN_PIXELS' && (snapshot.pixelLevels?.length ?? 0) > 0;
  const isStrip =
    (snapshot.cardType === 'WEEKLY' || snapshot.cardType === 'MONTHLY') &&
    (snapshot.stripLevels?.length ?? 0) > 0;

  const badgeY = cardY + (isStory ? 96 : 70);
  const nameY = badgeY + 56;
  const statY = isStory
    ? isPixels
      ? cardY + 280
      : cardY + 420
    : isPixels
      ? cardY + 210
      : cardY + 275;

  const statFontSize = primaryStat.length > 12 ? (isStory ? 74 : 58) : isStory ? 128 : 96;
  const headlineStartY = statY + (isStory ? 128 : 96);

  const headlineSvg = headlineLines
    .map(
      (line, i) =>
        `<text x="${cx}" y="${headlineStartY + i * (isStory ? 62 : 48)}" text-anchor="middle" font-family="${fontStack}" font-size="${isStory ? 50 : 38}" font-weight="600" letter-spacing="-1.2" fill="#171715">${escapeXml(line)}</text>`,
    )
    .join('');

  const subtitleY = headlineStartY + headlineLines.length * (isStory ? 62 : 48) + 12;

  const hasReflection = Boolean(snapshot.reflectionSnippet);
  const hasFinance = typeof snapshot.financeSavingsRatePct === 'number' && Number.isFinite(snapshot.financeSavingsRatePct);
  const compactSquare = !isStory && (hasReflection || hasFinance);

  let visualBlockSvg = '';
  const visualTop = subtitleY + (isStory ? 56 : compactSquare ? 22 : 34);
  if (isPixels && snapshot.pixelLevels) {
    visualBlockSvg = renderPixelMatrix(snapshot.pixelLevels, cx, visualTop, isStory, compactSquare);
  } else if (isStrip && snapshot.stripLevels) {
    visualBlockSvg = renderStrip(snapshot.stripLevels, cx, visualTop, compactSquare);
  } else if (snapshot.highlights?.length) {
    const items = snapshot.highlights.slice(0, 4);
    const cols = items.length >= 2 ? 2 : 1;
    const tileW = cols === 2 ? Math.floor((cardW - 140) / 2) : cardW - 160;
    const tileH = isStory ? 132 : 96;
    const gap = 24;
    const totalW = cols * tileW + (cols - 1) * gap;
    const startX = Math.round(cx - totalW / 2);

    visualBlockSvg = items
      .map((item, idx) => {
        const c = idx % cols;
        const r = Math.floor(idx / cols);
        const x = startX + c * (tileW + gap);
        const y = visualTop + r * (tileH + gap);
        return `
          <rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="20" fill="#FAF9F7" stroke="#E6E4DF" stroke-width="2" />
          <text x="${x + tileW / 2}" y="${y + (isStory ? 58 : 44)}" text-anchor="middle" font-family="${fontStack}" font-size="${isStory ? 44 : 34}" font-weight="600" fill="#171715">${escapeXml(item.value)}</text>
          <text x="${x + tileW / 2}" y="${y + (isStory ? 98 : 74)}" text-anchor="middle" font-family="${fontStack}" font-size="${isStory ? 22 : 18}" font-weight="500" fill="#6B6A63">${escapeXml(item.label)}</text>
        `;
      })
      .join('');
  }

  let optInNotesSvg = '';
  const footerY = cardY + cardH - (isStory ? 76 : 52);
  if (hasReflection && snapshot.reflectionSnippet) {
    const refLines = wrapText(`“${snapshot.reflectionSnippet}”`, 38, 2);
    optInNotesSvg += refLines
      .map(
        (line, i) =>
          `<text x="${cx}" y="${footerY - 110 + i * 32}" text-anchor="middle" font-family="${fontStack}" font-size="24" fill="#575650">${escapeXml(line)}</text>`,
      )
      .join('');
  }
  if (hasFinance) {
    optInNotesSvg += `<text x="${cx}" y="${footerY - 56}" text-anchor="middle" font-family="${fontStack}" font-size="22" font-weight="500" fill="#2F5D46">Savings rate · ${snapshot.financeSavingsRatePct}%</text>`;
  }

  const badgeW = Math.min(cardW - 80, Math.max(240, Array.from(rawEyebrow).length * 14 + 56));
  const badgeX = Math.round(cx - badgeW / 2);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escapeXml(snapshot.headline)}">
  <rect width="${width}" height="${height}" fill="#FAF9F7" />
  <rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="36" fill="#FFFFFF" stroke="#E6E4DF" stroke-width="2" />

  <!-- Minimalist 4-square brand mark -->
  <g transform="translate(${cx - 22}, ${cardY + 34})">
    <rect x="0" y="0" width="18" height="18" rx="4" fill="#DDE8E0" />
    <rect x="26" y="0" width="18" height="18" rx="4" fill="#B2CEBC" />
    <rect x="0" y="26" width="18" height="18" rx="4" fill="#6D9E81" />
    <rect x="26" y="26" width="18" height="18" rx="4" fill="#2F5D46" />
  </g>

  <!-- Eyebrow pill -->
  <rect x="${badgeX}" y="${badgeY}" width="${badgeW}" height="46" rx="23" fill="#EAF1EC" />
  <text x="${cx}" y="${badgeY + 30}" text-anchor="middle" font-family="${fontStack}" font-size="20" font-weight="600" letter-spacing="1.4" fill="#244937">${eyebrow}</text>

  ${snapshot.displayName ? `<text x="${cx}" y="${nameY + 26}" text-anchor="middle" font-family="${fontStack}" font-size="26" font-weight="500" fill="#575650">${escapeXml(snapshot.displayName)}</text>` : ''}

  <!-- Hero stat -->
  <text x="${cx}" y="${statY}" text-anchor="middle" font-family="${fontStack}" font-size="${statFontSize}" font-weight="600" letter-spacing="-3" fill="#2F5D46">${primaryStat}</text>
  ${primaryCaption ? `<text x="${cx}" y="${statY + 46}" text-anchor="middle" font-family="${fontStack}" font-size="25" font-weight="500" fill="#6B6A63">${primaryCaption}</text>` : ''}

  <!-- Headline & subtitle -->
  ${headlineSvg}
  ${subtitle ? `<text x="${cx}" y="${subtitleY}" text-anchor="middle" font-family="${fontStack}" font-size="${isStory ? 26 : 22}" fill="#575650">${subtitle}</text>` : ''}

  <!-- Visual block (matrix / strip / highlights) -->
  ${visualBlockSvg}

  <!-- Optional redacted notes / finance -->
  ${optInNotesSvg}

  <!-- Subtle wordmark footer -->
  <line x1="${cardX + 80}" y1="${footerY - 30}" x2="${cardX + cardW - 80}" y2="${footerY - 30}" stroke="#E6E4DF" stroke-width="1.5" />
  <text x="${cx}" y="${footerY + 8}" text-anchor="middle" font-family="${monoStack}" font-size="18" letter-spacing="2.6" fill="#6B6A63">${escapeXml(`DEARYEAR ${snapshot.trackingYear} · MAKE EVERY DAY COUNT`)}</text>
</svg>`;
}
