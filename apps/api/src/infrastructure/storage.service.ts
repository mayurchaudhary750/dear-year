import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import * as path from 'node:path';
import { Injectable } from '@nestjs/common';
import { deriveSubkey } from '../common/crypto';
import { getEnv } from '../common/env.schema';

function sha256HexBuf(data: Buffer | string): string {
  return createHash('sha256').update(data).digest('hex');
}

function hmacBuf(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data, 'utf8').digest();
}

export function encodeRfc3986(segment: string): string {
  return encodeURIComponent(segment).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

export function buildS3CanonicalUri(endpoint: string, bucket: string, storageKey: string): { url: string; pathUri: string; host: string; protocol: string } {
  const baseUrl = new URL(endpoint);
  const prefix = baseUrl.pathname.replace(/\/+$/, '');
  const cleanKey = storageKey.replace(/^\/+/, '');
  const encodedKey = cleanKey.split('/').map(encodeRfc3986).join('/');
  const pathUri = `${prefix}/${encodeRfc3986(bucket)}/${encodedKey}`;
  return {
    protocol: baseUrl.protocol,
    host: baseUrl.host,
    pathUri,
    url: `${baseUrl.protocol}//${baseUrl.host}${pathUri}`,
  };
}

/**
 * Minimal AWS Signature v4 signer for S3 / Cloudflare R2 / MinIO / Backblaze B2 over native fetch.
 */
async function s3Request(
  method: 'PUT' | 'GET' | 'DELETE',
  storageKey: string,
  body?: Buffer,
): Promise<Response> {
  const env = getEnv();
  const { url, pathUri, host } = buildS3CanonicalUri(env.S3_ENDPOINT!, env.S3_BUCKET!, storageKey);

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const region = env.S3_REGION;
  const service = 's3';
  const payloadHash = sha256HexBuf(body ?? Buffer.alloc(0));

  const canonicalHeaders = `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = [method, pathUri, '', canonicalHeaders, signedHeaders, payloadHash].join('\n');

  const scope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256HexBuf(canonicalRequest)].join('\n');

  const kDate = hmacBuf(`AWS4${env.S3_SECRET_ACCESS_KEY!}`, dateStamp);
  const kRegion = hmacBuf(kDate, region);
  const kService = hmacBuf(kRegion, service);
  const kSigning = hmacBuf(kService, 'aws4_request');
  const signature = createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');
  const authorization = `AWS4-HMAC-SHA256 Credential=${env.S3_ACCESS_KEY_ID!}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return fetch(url, {
    method,
    headers: {
      'x-amz-date': amzDate,
      'x-amz-content-sha256': payloadHash,
      Authorization: authorization,
    },
    ...(body ? { body: new Uint8Array(body) } : {}),
    signal: AbortSignal.timeout(15_000),
  });
}

@Injectable()
export class PrivateStorageService {
  private getRootDir(): string {
    return path.resolve(process.cwd(), getEnv().STORAGE_LOCAL_DIR);
  }

  /**
   * Prevents path traversal attacks by asserting no parent segments and resolved path stays inside rootDir.
   */
  resolveSafePath(storageKey: string): string {
    if (
      !storageKey ||
      storageKey.includes('\0') ||
      storageKey.includes('\\') ||
      path.isAbsolute(storageKey) ||
      storageKey.split('/').some((seg) => seg === '..')
    ) {
      throw new Error('Invalid storage key.');
    }
    const root = this.getRootDir();
    const resolved = path.resolve(root, storageKey);
    if (!resolved.startsWith(`${root}${path.sep}`)) {
      throw new Error('Storage path traversal blocked.');
    }
    return resolved;
  }

  async putObject(storageKey: string, data: Buffer): Promise<void> {
    if (getEnv().STORAGE_DRIVER === 's3') {
      const res = await s3Request('PUT', storageKey, data);
      if (!res.ok) throw new Error(`S3 PUT failed (${res.status}).`);
      return;
    }
    const filePath = this.resolveSafePath(storageKey);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, data);
  }

  async getObject(storageKey: string): Promise<Buffer> {
    if (getEnv().STORAGE_DRIVER === 's3') {
      const res = await s3Request('GET', storageKey);
      if (!res.ok) throw new Error(`S3 GET failed (${res.status}).`);
      return Buffer.from(await res.arrayBuffer());
    }
    const filePath = this.resolveSafePath(storageKey);
    return readFile(filePath);
  }

  async deleteObject(storageKey: string | null | undefined): Promise<void> {
    if (!storageKey) return;
    if (getEnv().STORAGE_DRIVER === 's3') {
      try {
        await s3Request('DELETE', storageKey);
      } catch {
        // Best-effort purge.
      }
      return;
    }
    try {
      const filePath = this.resolveSafePath(storageKey);
      await rm(filePath, { force: true });
    } catch {
      // Missing files on purge are safe to ignore.
    }
  }

  signActionToken(assetId: string, action: 'upload' | 'read', ttlSeconds?: number): { token: string; expiresAt: string } {
    const ttl = ttlSeconds ?? getEnv().MEDIA_SIGNED_URL_TTL_SECONDS;
    const expMs = Date.now() + ttl * 1000;
    const payload = Buffer.from(JSON.stringify({ id: assetId, act: action, exp: expMs }), 'utf8').toString('base64url');
    const key = deriveSubkey(getEnv().AUTH_SESSION_SECRET, 'lt:media-token');
    const sig = createHmac('sha256', key).update(payload).digest('base64url');
    return { token: `${payload}.${sig}`, expiresAt: new Date(expMs).toISOString() };
  }

  verifyActionToken(token: string, expectedAssetId: string, expectedAction: 'upload' | 'read'): boolean {
    if (typeof token !== 'string') return false;
    const parts = token.split('.');
    if (parts.length !== 2) return false;
    const [payload, sig] = parts;
    if (!payload || !sig) return false;

    const key = deriveSubkey(getEnv().AUTH_SESSION_SECRET, 'lt:media-token');
    const expectedSig = createHmac('sha256', key).update(payload).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return false;

    try {
      const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
        id?: unknown;
        act?: unknown;
        exp?: unknown;
      };
      return (
        parsed.id === expectedAssetId &&
        parsed.act === expectedAction &&
        typeof parsed.exp === 'number' &&
        parsed.exp > Date.now()
      );
    } catch {
      return false;
    }
  }
}
