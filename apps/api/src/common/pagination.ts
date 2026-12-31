import { isUuid } from './query-validators';

export interface CursorPayload {
  d: string;
  id: string;
  t?: string;
}

export function encodeCursor(payload: CursorPayload): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

export function decodeCursor(raw?: unknown): CursorPayload | null {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as Partial<CursorPayload>;
    if (
      typeof parsed.d === 'string' &&
      isUuid(parsed.id) &&
      (parsed.t === undefined || typeof parsed.t === 'string')
    ) {
      return parsed.t !== undefined
        ? { d: parsed.d, id: parsed.id, t: parsed.t }
        : { d: parsed.d, id: parsed.id };
    }
    return null;
  } catch {
    return null;
  }
}

export function clampLimit(raw?: string | number, fallback = 25, max = 100): number {
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 1) return fallback;
  return Math.min(max, num);
}

/**
 * Formats a Prisma @db.Date JS Date (midnight UTC) to plain LocalDateString "YYYY-MM-DD".
 */
export function dbDateToLocalString(date: Date): `${number}-${string}-${string}` {
  const y = String(date.getUTCFullYear()).padStart(4, '0');
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}` as `${number}-${string}-${string}`;
}

/**
 * Parses a validated "YYYY-MM-DD" string into a midnight UTC Date for Prisma @db.Date columns.
 */
export function localStringToDbDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!));
}
