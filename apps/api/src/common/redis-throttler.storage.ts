import type { ThrottlerStorage } from '@nestjs/throttler';
import * as net from 'node:net';
import * as tls from 'node:tls';

interface ThrottlerStorageRecord {
  totalHits: number;
  timeToExpire: number;
  isBlocked: boolean;
  timeToBlockExpire: number;
}

type RespValue = number | string | null | RespValue[];

function encodeResp(args: string[]): Buffer {
  const parts: Buffer[] = [Buffer.from(`*${args.length}\r\n`, 'ascii')];
  for (const a of args) {
    const payload = Buffer.from(a, 'utf8');
    parts.push(Buffer.from(`$${payload.length}\r\n`, 'ascii'), payload, Buffer.from('\r\n', 'ascii'));
  }
  return Buffer.concat(parts);
}

/**
 * Byte-accurate RESP2 parser supporting simple strings, errors, integers, bulk strings, and arrays.
 */
export function tryParseResp(buf: Buffer, offset = 0): { value: RespValue; nextOffset: number } | null {
  if (offset >= buf.length) return null;
  const crlf = buf.indexOf('\r\n', offset);
  if (crlf === -1) return null;

  const prefix = String.fromCharCode(buf[offset]!);
  const line = buf.subarray(offset + 1, crlf).toString('utf8');
  const afterLine = crlf + 2;

  if (prefix === '+') return { value: line, nextOffset: afterLine };
  if (prefix === ':') return { value: Number(line), nextOffset: afterLine };
  if (prefix === '-') throw new Error(line);

  if (prefix === '$') {
    const len = Number(line);
    if (len === -1) return { value: null, nextOffset: afterLine };
    if (!Number.isInteger(len) || len < 0) throw new Error(`Invalid RESP bulk length: ${line}`);
    const end = afterLine + len;
    if (buf.length < end + 2) return null;
    return { value: buf.subarray(afterLine, end).toString('utf8'), nextOffset: end + 2 };
  }

  if (prefix === '*') {
    const count = Number(line);
    if (count === -1) return { value: null, nextOffset: afterLine };
    if (!Number.isInteger(count) || count < 0) throw new Error(`Invalid RESP array length: ${line}`);
    const items: RespValue[] = [];
    let cur = afterLine;
    for (let i = 0; i < count; i++) {
      const parsed = tryParseResp(buf, cur);
      if (!parsed) return null;
      items.push(parsed.value);
      cur = parsed.nextOffset;
    }
    return { value: items, nextOffset: cur };
  }

  throw new Error(`Unsupported RESP prefix: ${prefix}`);
}

// Atomic increment + initial TTL + optional blockDuration extension when limit exceeded.
const THROTTLE_LUA = `
local hits = redis.call('INCR', KEYS[1])
local pttl = redis.call('PTTL', KEYS[1])
local ttl = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
local blockMs = tonumber(ARGV[3])
if hits == 1 or pttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ttl)
  pttl = ttl
end
if hits > limit and blockMs > pttl then
  redis.call('PEXPIRE', KEYS[1], blockMs)
  pttl = blockMs
end
return {hits, pttl}
`;

/**
 * Zero-dependency Redis RESP2 ThrottlerStorage for multi-instance deployments (redis:// or rediss://).
 * Falls back safely to a bounded local in-memory map when Redis is momentarily unreachable.
 */
export class RedisThrottlerStorage implements ThrottlerStorage {
  private readonly url: URL;
  private readonly fallback = new Map<string, { hits: number; expiresAt: number }>();
  private lastSweepAt = 0;

  constructor(redisUrl: string) {
    this.url = new URL(redisUrl);
  }

  private async exec(commands: string[][]): Promise<RespValue[]> {
    const useTls = this.url.protocol === 'rediss:';
    const port = Number(this.url.port) || 6379;
    const host = this.url.hostname;
    const password = this.url.password ? decodeURIComponent(this.url.password) : null;
    const username = this.url.username ? decodeURIComponent(this.url.username) : null;
    const dbRaw = this.url.pathname.replace(/^\/+/, '');
    const dbIndex = /^\d+$/.test(dbRaw) ? Number(dbRaw) : 0;

    const allCmds: string[][] = [];
    if (password) {
      allCmds.push(username ? ['AUTH', username, password] : ['AUTH', password]);
    }
    if (dbIndex > 0) {
      allCmds.push(['SELECT', String(dbIndex)]);
    }
    const preambleCount = allCmds.length;
    allCmds.push(...commands);

    return new Promise((resolve, reject) => {
      const socket = useTls
        ? tls.connect({ host, port, servername: host })
        : net.createConnection({ host, port });
      let settled = false;
      const done = (err?: Error, val?: RespValue[]) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        socket.removeAllListeners();
        socket.destroy();
        if (err) reject(err);
        else resolve(val ?? []);
      };

      const timer = setTimeout(() => done(new Error('Redis timeout')), 1500);
      let buf = Buffer.alloc(0);
      const results: RespValue[] = [];

      socket.on('error', (err) => done(err));
      socket.on('close', () => {
        if (!settled) done(new Error('Redis connection closed prematurely'));
      });
      socket.on('data', (chunk: Buffer) => {
        buf = Buffer.concat([buf, chunk]);
        try {
          while (true) {
            const parsed = tryParseResp(buf, 0);
            if (!parsed) break;
            results.push(parsed.value);
            buf = buf.subarray(parsed.nextOffset);
            if (results.length >= allCmds.length) {
              done(undefined, results.slice(preambleCount));
              return;
            }
          }
        } catch (err) {
          done(err instanceof Error ? err : new Error(String(err)));
        }
      });

      socket.write(Buffer.concat(allCmds.map(encodeResp)));
    });
  }

  private sweepExpired(now: number): void {
    if (now - this.lastSweepAt < 30_000 && this.fallback.size < 10_000) return;
    this.lastSweepAt = now;
    for (const [k, v] of this.fallback.entries()) {
      if (v.expiresAt <= now) this.fallback.delete(k);
    }
  }

  private memoryIncrement(key: string, ttlMs: number, limit: number, blockDurationMs: number): ThrottlerStorageRecord {
    const now = Date.now();
    this.sweepExpired(now);
    const cur = this.fallback.get(key);
    if (!cur || cur.expiresAt <= now) {
      this.fallback.set(key, { hits: 1, expiresAt: now + ttlMs });
      return { totalHits: 1, timeToExpire: Math.max(1, Math.ceil(ttlMs / 1000)), isBlocked: false, timeToBlockExpire: 0 };
    }
    cur.hits++;
    const blocked = cur.hits > limit;
    if (blocked && blockDurationMs > cur.expiresAt - now) {
      cur.expiresAt = now + blockDurationMs;
    }
    const remMs = Math.max(0, cur.expiresAt - now);
    return {
      totalHits: cur.hits,
      timeToExpire: Math.max(1, Math.ceil(remMs / 1000)),
      isBlocked: blocked,
      timeToBlockExpire: blocked ? Math.max(1, Math.ceil(remMs / 1000)) : 0,
    };
  }

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const ttlMs = Math.max(1, Math.ceil(ttl));
    const blockMs = Math.max(0, Math.ceil(blockDuration));
    const redisKey = `lt:rl:${throttlerName}:${key}`;
    try {
      const [reply] = await this.exec([
        ['EVAL', THROTTLE_LUA, '1', redisKey, String(ttlMs), String(limit), String(blockMs)],
      ]);
      const arr = Array.isArray(reply) ? reply : [];
      const totalHits = typeof arr[0] === 'number' ? arr[0] : 1;
      const pttl = typeof arr[1] === 'number' && arr[1] > 0 ? arr[1] : ttlMs;
      const isBlocked = totalHits > limit;
      return {
        totalHits,
        timeToExpire: Math.max(1, Math.ceil(pttl / 1000)),
        isBlocked,
        timeToBlockExpire: isBlocked ? Math.max(1, Math.ceil(pttl / 1000)) : 0,
      };
    } catch {
      return this.memoryIncrement(redisKey, ttlMs, limit, blockMs);
    }
  }
}
