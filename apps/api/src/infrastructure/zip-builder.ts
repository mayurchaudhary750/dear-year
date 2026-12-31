import { promisify } from 'node:util';
import { deflateRaw, deflateRawSync } from 'node:zlib';

const deflateRawAsync = promisify(deflateRaw);
const UTF8_FLAG = 0x0800;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function sanitizeZipEntryName(raw: string): string {
  return raw
    .replace(/\0/g, '')
    .replace(/\\/g, '/')
    .replace(/^[A-Za-z]:/, '')
    .replace(/^\/+/, '')
    .replace(/\.\./g, '_');
}

function deduplicateEntryName(raw: string, seen: Set<string>): string {
  const base = sanitizeZipEntryName(raw) || 'entry';
  if (!seen.has(base)) {
    seen.add(base);
    return base;
  }
  const dotIdx = base.lastIndexOf('.');
  const stem = dotIdx > 0 ? base.slice(0, dotIdx) : base;
  const ext = dotIdx > 0 ? base.slice(dotIdx) : '';
  let n = 2;
  while (seen.has(`${stem}_${n}${ext}`)) n++;
  const candidate = `${stem}_${n}${ext}`;
  seen.add(candidate);
  return candidate;
}

export interface ZipEntry {
  name: string;
  data: Buffer;
}

function appendEntryHeaders(
  localParts: Buffer[],
  centralParts: Buffer[],
  nameBuf: Buffer,
  crc: number,
  compressed: Buffer,
  rawLen: number,
  offset: number,
): number {
  const localHeader = Buffer.alloc(30);
  localHeader.writeUInt32LE(0x04034b50, 0);
  localHeader.writeUInt16LE(20, 4);
  localHeader.writeUInt16LE(UTF8_FLAG, 6);
  localHeader.writeUInt16LE(8, 8);
  localHeader.writeUInt32LE(crc, 14);
  localHeader.writeUInt32LE(compressed.length, 18);
  localHeader.writeUInt32LE(rawLen, 22);
  localHeader.writeUInt16LE(nameBuf.length, 26);

  localParts.push(localHeader, nameBuf, compressed);

  const centralHeader = Buffer.alloc(46);
  centralHeader.writeUInt32LE(0x02014b50, 0);
  centralHeader.writeUInt16LE(20, 4);
  centralHeader.writeUInt16LE(20, 6);
  centralHeader.writeUInt16LE(UTF8_FLAG, 8);
  centralHeader.writeUInt16LE(8, 10);
  centralHeader.writeUInt32LE(crc, 16);
  centralHeader.writeUInt32LE(compressed.length, 20);
  centralHeader.writeUInt32LE(rawLen, 24);
  centralHeader.writeUInt16LE(nameBuf.length, 28);
  centralHeader.writeUInt32LE(offset, 42);

  centralParts.push(centralHeader, nameBuf);
  return offset + localHeader.length + nameBuf.length + compressed.length;
}

function finalizeZip(localParts: Buffer[], centralParts: Buffer[], entryCount: number, offset: number): Buffer {
  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entryCount, 8);
  eocd.writeUInt16LE(entryCount, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, centralDir, eocd]);
}

/**
 * Pure Node.js ZIP builder (DEFLATE, UTF-8 names, collision-safe, zero external deps).
 */
export function buildZipBuffer(entries: ZipEntry[]): Buffer {
  if (entries.length > 65535) {
    throw new Error('ZIP archive exceeds 65,535 entry limit.');
  }
  const seen = new Set<string>();
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const safeName = deduplicateEntryName(entry.name, seen);
    const nameBuf = Buffer.from(safeName, 'utf8');
    const crc = crc32(entry.data);
    const compressed = deflateRawSync(entry.data);
    offset = appendEntryHeaders(localParts, centralParts, nameBuf, crc, compressed, entry.data.length, offset);
  }
  return finalizeZip(localParts, centralParts, entries.length, offset);
}

/**
 * Non-blocking ZIP builder using async zlib DEFLATE so large exports do not stall the event loop.
 */
export async function buildZipBufferAsync(entries: ZipEntry[]): Promise<Buffer> {
  if (entries.length > 65535) {
    throw new Error('ZIP archive exceeds 65,535 entry limit.');
  }
  const seen = new Set<string>();
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const safeName = deduplicateEntryName(entry.name, seen);
    const nameBuf = Buffer.from(safeName, 'utf8');
    const crc = crc32(entry.data);
    const compressed = (await deflateRawAsync(entry.data)) as Buffer;
    offset = appendEntryHeaders(localParts, centralParts, nameBuf, crc, compressed, entry.data.length, offset);
  }
  return finalizeZip(localParts, centralParts, entries.length, offset);
}

function isDecimalLike(val: object): val is { toFixed: () => string; toString: () => string } {
  return typeof (val as { toFixed?: unknown }).toFixed === 'function' && typeof val.toString === 'function';
}

const bigIntReplacer = (_k: string, v: unknown) => (typeof v === 'bigint' ? v.toString() : v);

/**
 * Escapes CSV cells safely: handles nested BigInt, Prisma Decimal, union keys,
 * and neutralizes spreadsheet formula injection (=, +, -, @, \t, \r).
 */
export function toCsv(rows: Array<Record<string, unknown>>): string {
  if (rows.length === 0) return '';
  const headerSet = new Set<string>();
  for (const row of rows) {
    for (const k of Object.keys(row)) headerSet.add(k);
  }
  const headers = Array.from(headerSet);
  const escapeCell = (raw: unknown): string => {
    if (raw === null || raw === undefined) return '';
    let str = '';
    if (raw instanceof Date) str = raw.toISOString();
    else if (typeof raw === 'bigint') str = raw.toString();
    else if (typeof raw === 'object') str = isDecimalLike(raw) ? raw.toString() : JSON.stringify(raw, bigIntReplacer);
    else str = String(raw);

    // Neutralize formula injection while preserving plain numeric strings such as "-42.50"
    if (/^[=+\-@\t\r]/.test(str) && !/^-\d+(?:\.\d+)?$/.test(str)) {
      str = `'${str}`;
    }
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCell(row[h])).join(','));
  }
  return `${lines.join('\n')}\n`;
}
