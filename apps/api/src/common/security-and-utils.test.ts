import { describe, expect, it } from 'vitest';
import { loadAndValidateEnv } from './env.schema';
import { deriveSubkey, hashPassword, sha256Hex, verifyPassword } from './crypto';
import { dbDateToLocalString, decodeCursor, encodeCursor, localStringToDbDate } from './pagination';
import { signAccessToken, verifyAccessToken } from './auth.guard';
import { parseSentryDsn } from './error-tracker';
import { redactLogText, safeFormatLogValue } from './structured-logger';

describe('API security, crypto, date & env helpers', () => {
  it('fails fast on missing required env vars or short secret', () => {
    expect(() => loadAndValidateEnv({ NODE_ENV: 'test' })).toThrow(/Invalid environment/);
    const env = loadAndValidateEnv({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://localhost:5432/life_tracker',
      AUTH_SESSION_SECRET: 'a-very-secure-test-secret-with-32-plus-chars',
    });
    expect(env.DEFAULT_LAUNCH_YEAR).toBe(2027);
  });

  it('hashes and verifies passwords with Argon2id', async () => {
    const digest = await hashPassword('CorrectHorseBattery99!', 8192);
    expect(digest).toContain('$argon2id$');
    expect(await verifyPassword(digest, 'CorrectHorseBattery99!')).toBe(true);
    expect(await verifyPassword(digest, 'WrongPassword')).toBe(false);
    expect(sha256Hex('token')).toHaveLength(64);
  });

  it('signs, verifies, and rejects tampered or expired access tokens', () => {
    loadAndValidateEnv({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://localhost:5432/life_tracker',
      AUTH_SESSION_SECRET: 'a-very-secure-test-secret-with-32-plus-chars',
    });
    const token = signAccessToken('sid-1', 'uid-1', Date.now() + 60_000);
    expect(verifyAccessToken(token)).toMatchObject({ sid: 'sid-1', uid: 'uid-1' });
    expect(verifyAccessToken(token + 'x')).toBeNull();
    const expired = signAccessToken('sid-1', 'uid-1', Date.now() - 1_000);
    expect(verifyAccessToken(expired)).toBeNull();
  });

  it('round-trips DB @db.Date UTC strings and cursors without TZ drift', () => {
    const d = localStringToDbDate('2028-02-29');
    expect(dbDateToLocalString(d)).toBe('2028-02-29');
    const sampleUuid = '11111111-2222-3333-4444-555555555555';
    const c = encodeCursor({ d: '2027-04-18', id: sampleUuid, t: '2027-04-18T10:00:00.000Z' });
    expect(decodeCursor(c)).toEqual({ d: '2027-04-18', id: sampleUuid, t: '2027-04-18T10:00:00.000Z' });
    expect(decodeCursor(encodeCursor({ d: '2027-04-18', id: 'uuid-123' }))).toBeNull();
    expect(decodeCursor('invalid!!!')).toBeNull();
  });

  it('derives distinct HKDF subkeys and redacts secrets from logs', () => {
    const k1 = deriveSubkey('master-secret-at-least-32-chars-long', 'lt:access-token');
    const k2 = deriveSubkey('master-secret-at-least-32-chars-long', 'lt:media-token');
    expect(k1.equals(k2)).toBe(false);
    expect(redactLogText('Authorization: Bearer secret123')).toContain('[REDACTED]');
    expect(redactLogText('/api/v1/media/1/file?token=abc123&x=1')).toContain('token=[REDACTED]');
    expect(redactLogText('{"password":"mysecretvalue"}')).toContain('"password":"[REDACTED]"');
    expect(redactLogText('{"password":"abc\\"LEAKED_PART"}')).toBe('{"password":"[REDACTED]"}');
    expect(redactLogText('{"confirmPassword":"s1","x-csrf-token":"tok","resetToken":"rst"}')).toBe(
      '{"confirmPassword":"[REDACTED]","x-csrf-token":"[REDACTED]","resetToken":"[REDACTED]"}',
    );
    expect(safeFormatLogValue(Object.create(null))).toBe('{}');
    expect(parseSentryDsn('https://pub@o1.ingest.sentry.io/sentry/42/')).toEqual({
      endpoint: 'https://o1.ingest.sentry.io/sentry/api/42/envelope/',
      publicKey: 'pub',
    });
    const normalized = loadAndValidateEnv({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://localhost:5432/life_tracker',
      AUTH_SESSION_SECRET: 'a-very-secure-test-secret-with-32-plus-chars',
      WEB_ORIGIN: 'https://app.example.com/',
      API_BASE_URL: 'https://api.example.com///',
      PUBLIC_APP_URL: 'https://app.example.com/',
    });
    expect(normalized.WEB_ORIGIN).toBe('https://app.example.com');
    expect(normalized.API_BASE_URL).toBe('https://api.example.com');
    expect(normalized.PUBLIC_APP_URL).toBe('https://app.example.com');
    expect(() =>
      loadAndValidateEnv({
        NODE_ENV: 'test',
        DATABASE_URL: 'postgresql://localhost:5432/life_tracker',
        AUTH_SESSION_SECRET: 'a-very-secure-test-secret-with-32-plus-chars',
        EMAIL_DRIVER: 'resend',
      }),
    ).toThrow(/RESEND_API_KEY/);
  });
});
