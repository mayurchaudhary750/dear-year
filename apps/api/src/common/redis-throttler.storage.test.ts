import * as net from 'node:net';
import { describe, expect, it } from 'vitest';
import { RedisThrottlerStorage, tryParseResp } from './redis-throttler.storage';

describe('RedisThrottlerStorage & RESP2 parser', () => {
  it('parses simple strings, integers, bulk strings, nulls, and nested arrays using byte lengths', () => {
    const ok = tryParseResp(Buffer.from('+OK\r\n'));
    expect(ok?.value).toBe('OK');

    const num = tryParseResp(Buffer.from(':42\r\n'));
    expect(num?.value).toBe(42);

    // Multi-byte UTF-8 bulk string ("₹9" = 4 bytes: 3 for ₹ + 1 for 9)
    const utf8 = Buffer.from('$4\r\n₹9\r\n', 'utf8');
    expect(tryParseResp(utf8)?.value).toBe('₹9');

    const arr = tryParseResp(Buffer.from('*2\r\n:3\r\n:45000\r\n'));
    expect(arr?.value).toEqual([3, 45000]);

    expect(tryParseResp(Buffer.from('$-1\r\n'))?.value).toBeNull();
    expect(tryParseResp(Buffer.from('$5\r\nabc'))).toBeNull();
    expect(() => tryParseResp(Buffer.from('-ERR boom\r\n'))).toThrow('ERR boom');
  });

  it('sends AUTH/SELECT preamble and executes atomic Lua EVAL against a mock Redis TCP server', async () => {
    const received: string[] = [];
    const server = net.createServer((socket) => {
      let buf = '';
      socket.on('data', (chunk) => {
        buf += chunk.toString('utf8');
        // Count commands received (each starts with *N\r\n)
        const count = (buf.match(/^\*\d+\r\n/gm) ?? []).length;
        if (count >= 3) {
          received.push(buf);
          socket.write('+OK\r\n+OK\r\n*2\r\n:6\r\n:90000\r\n');
        }
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as net.AddressInfo).port;
    try {
      const storage = new RedisThrottlerStorage(`redis://user:pass@127.0.0.1:${port}/3`);
      const rec = await storage.increment('ip1', 60_000, 5, 90_000, 'default');
      expect(rec).toEqual({
        totalHits: 6,
        timeToExpire: 90,
        isBlocked: true,
        timeToBlockExpire: 90,
      });
      const wire = received.join('');
      expect(wire).toContain('AUTH');
      expect(wire).toContain('SELECT');
      expect(wire).toContain('EVAL');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('falls back cleanly when Redis disconnects prematurely without hanging', async () => {
    const server = net.createServer((socket) => {
      socket.once('data', () => socket.end());
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as net.AddressInfo).port;
    try {
      const storage = new RedisThrottlerStorage(`redis://127.0.0.1:${port}/0`);
      const r1 = await storage.increment('k', 5_000, 2, 10_000, 'default');
      const r2 = await storage.increment('k', 5_000, 2, 10_000, 'default');
      const r3 = await storage.increment('k', 5_000, 2, 10_000, 'default');
      expect(r1).toMatchObject({ totalHits: 1, isBlocked: false });
      expect(r2).toMatchObject({ totalHits: 2, isBlocked: false });
      expect(r3).toMatchObject({ totalHits: 3, isBlocked: true, timeToBlockExpire: 10 });
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
