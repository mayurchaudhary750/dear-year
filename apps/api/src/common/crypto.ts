import { createHash, createHmac, hkdfSync, randomBytes } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export function hmacSha256Hex(value: string, secret: string): string {
  return createHmac('sha256', secret).update(value, 'utf8').digest('hex');
}

const subkeyCache = new Map<string, Buffer>();
/**
 * Derives a domain-separated 32-byte subkey via HKDF-SHA256 so AUTH_SESSION_SECRET
 * is never directly reused across access tokens, IP hashes, and signed media tokens.
 */
export function deriveSubkey(masterSecret: string, purpose: string): Buffer {
  const cacheKey = `${sha256Hex(masterSecret)}:${purpose}`;
  const cached = subkeyCache.get(cacheKey);
  if (cached) return cached;
  const derived = Buffer.from(hkdfSync('sha256', masterSecret, 'life-tracker-v1', purpose, 32));
  if (subkeyCache.size > 32) subkeyCache.clear();
  subkeyCache.set(cacheKey, derived);
  return derived;
}

export function generateOpaqueToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

export async function hashPassword(plain: string, memoryCostKb = 65536): Promise<string> {
  return hash(plain, {
    algorithm: 2, // Argon2id
    memoryCost: memoryCostKb,
    timeCost: 3,
    parallelism: 1,
  });
}

export async function verifyPassword(digest: string, plain: string): Promise<boolean> {
  try {
    return await verify(digest, plain);
  } catch {
    return false;
  }
}
