export interface SharePrivacyFlags {
  showDisplayName: boolean;
  showExactCounts: boolean;
  showReflection: boolean;
  showFinance: boolean;
}

export interface ShareCardHighlightItem {
  label: string;
  value: string;
}

export interface RawShareSource {
  trackingYear: number;
  cardType: string;
  displayName?: string;
  eyebrow: string;
  headline: string;
  privateHeadline?: string;
  subtitle: string;
  privateSubtitle?: string;
  primaryStatLabel: string;
  primaryStatCaption: string;
  lowDataMode: boolean;
  daysLogged?: number;
  habitCompletions?: number;
  goalsCompleted?: number;
  journalEntries?: number;
  learningHours?: number;
  reflectionSnippet?: string;
  highlights?: ShareCardHighlightItem[];
  pixelLevels?: number[]; // 0..4 intensity per day (max 366), no dates/notes leaked
  stripLevels?: number[]; // 7-day or 31-day compact strip levels
  financeSavingsRatePct?: number | null;
  financeCurrency?: string | null;
  weightGrams?: number | null; // NEVER leaked to public snapshots
}

/**
 * Pure allowlist redactor for Share Cards & opt-in public share links.
 * Private fields (weight, reflections/intentions, name, exact counts, pixel intensity, finance)
 * NEVER leak unless explicitly enabled.
 */
export function buildRedactedShareSnapshot(
  source: RawShareSource,
  privacy: SharePrivacyFlags,
): Record<string, unknown> {
  const safeHeadline = privacy.showReflection
    ? source.privateHeadline ?? source.headline
    : source.headline;
  const safeSubtitle = privacy.showExactCounts
    ? source.privateSubtitle ?? source.subtitle
    : source.subtitle;

  const snapshot: Record<string, unknown> = {
    trackingYear: source.trackingYear,
    cardType: source.cardType,
    eyebrow: source.eyebrow,
    headline: safeHeadline.slice(0, 140),
    subtitle: safeSubtitle.slice(0, 140),
    primaryStatLabel: privacy.showExactCounts
      ? source.primaryStatLabel
      : source.lowDataMode
        ? 'Day 1 started'
        : 'In progress',
    primaryStatCaption: source.primaryStatCaption,
    lowDataMode: source.lowDataMode,
  };

  if (privacy.showDisplayName && source.displayName) {
    snapshot.displayName = source.displayName.slice(0, 60);
  }
  if (privacy.showExactCounts) {
    if (source.daysLogged !== undefined) snapshot.daysLogged = source.daysLogged;
    if (source.habitCompletions !== undefined) snapshot.habitCompletions = source.habitCompletions;
    if (source.goalsCompleted !== undefined) snapshot.goalsCompleted = source.goalsCompleted;
    if (source.journalEntries !== undefined) snapshot.journalEntries = source.journalEntries;
    if (source.learningHours !== undefined) snapshot.learningHours = source.learningHours;
    if (source.highlights?.length) {
      snapshot.highlights = source.highlights.slice(0, 4).map((h) => ({
        label: h.label.slice(0, 32),
        value: h.value.slice(0, 32),
      }));
    }
    if (source.pixelLevels?.length) {
      snapshot.pixelLevels = source.pixelLevels.slice(0, 366).map((lv) => Math.max(0, Math.min(4, Math.round(lv))));
    }
    if (source.stripLevels?.length) {
      snapshot.stripLevels = source.stripLevels.slice(0, 31).map((lv) => Math.max(0, Math.min(4, Math.round(lv))));
    }
  }
  if (privacy.showReflection && source.reflectionSnippet) {
    snapshot.reflectionSnippet = source.reflectionSnippet.slice(0, 180);
  }
  if (privacy.showFinance && source.financeSavingsRatePct !== undefined && source.financeSavingsRatePct !== null) {
    snapshot.financeSavingsRatePct = source.financeSavingsRatePct;
    if (source.financeCurrency) {
      snapshot.financeCurrency = source.financeCurrency;
    }
  }

  return snapshot;
}
