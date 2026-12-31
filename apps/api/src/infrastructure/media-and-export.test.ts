import { describe, expect, it } from 'vitest';
import { loadAndValidateEnv } from '../common/env.schema';
import { detectSafeImageMime, reencodeSafeImage, stripImageMetadata } from './image-sanitizer';
import { buildS3CanonicalUri, encodeRfc3986, PrivateStorageService } from './storage.service';
import { buildZipBuffer, buildZipBufferAsync, toCsv } from './zip-builder';

describe('media sanitization, storage security, CSV & ZIP helpers', () => {
  it('accepts real JPEG/PNG/WebP magic bytes and rejects SVG/HTML/spoofed payloads', () => {
    expect(detectSafeImageMime(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
    expect(detectSafeImageMime(Buffer.from('<html><script>alert(1)</script></html>'))).toBeNull();
    expect(
      detectSafeImageMime(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1])),
    ).toBe('image/jpeg');
    expect(
      detectSafeImageMime(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])),
    ).toBe('image/png');
    expect(detectSafeImageMime(Buffer.from('RIFF1234WEBPxxxx'))).toBe('image/webp');
  });

  it('strips JPEG APP1 EXIF/GPS segment cleanly', () => {
    const soi = Buffer.from([0xff, 0xd8]);
    const app1Payload = Buffer.from('Exif\0\0GPS_SECRET');
    const app1Header = Buffer.alloc(4);
    app1Header[0] = 0xff;
    app1Header[1] = 0xe1;
    app1Header.writeUInt16BE(app1Payload.length + 2, 2);
    const sosAndBody = Buffer.from([0xff, 0xda, 0x00, 0x08, 1, 2, 3, 4, 0xff, 0xd9]);
    const jpeg = Buffer.concat([soi, app1Header, app1Payload, sosAndBody]);

    const cleaned = stripImageMetadata(jpeg, 'image/jpeg');
    expect(cleaned.includes(Buffer.from('GPS_SECRET'))).toBe(false);
    expect(cleaned[0]).toBe(0xff);
    expect(cleaned[1]).toBe(0xd8);
    expect(cleaned[cleaned.length - 1]).toBe(0xd9);
  });

  it('blocks storage path traversal and verifies HMAC signed tokens', () => {
    loadAndValidateEnv({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://localhost:5432/life_tracker',
      AUTH_SESSION_SECRET: 'test-secret-with-more-than-32-characters-long',
    });
    const svc = new PrivateStorageService();
    expect(() => svc.resolveSafePath('../etc/passwd')).toThrow();
    expect(() => svc.resolveSafePath('/etc/passwd')).toThrow();
    expect(() => svc.resolveSafePath('u/user-1/../../secret')).toThrow();
    expect(() => svc.resolveSafePath('u/bad\0name.png')).toThrow();
    expect(svc.resolveSafePath('u/user-1/a..b.png')).toContain('a..b.png');
    expect(encodeRfc3986("a!b'c(d)e*f")).toBe('a%21b%27c%28d%29e%2Af');
    expect(buildS3CanonicalUri('https://minio.local/minio/', 'my-bucket', "u/a!b'c.png").pathUri).toBe(
      '/minio/my-bucket/u/a%21b%27c.png',
    );

    const { token } = svc.signActionToken('asset-1', 'read', 60);
    expect(svc.verifyActionToken(token, 'asset-1', 'read')).toBe(true);
    expect(svc.verifyActionToken(token, 'asset-2', 'read')).toBe(false);
    expect(svc.verifyActionToken(token, 'asset-1', 'upload')).toBe(false);
  });

  it('neutralizes CSV formula injection and outputs valid ZIP signature', () => {
    const csv = toCsv([
      { note: '=HYPERLINK("http://evil")', safe: 'Hello, "world"', neg: -42.5, dec: { toFixed: () => '2.50', toString: () => '2.50' } },
      { note: 'row2', extra: { amt: 100n } },
    ]);
    expect(csv).toContain('\'=HYPERLINK');
    expect(csv).toContain('"Hello, ""world"""');
    expect(csv).toContain('-42.5');
    expect(csv).not.toContain('\'-42.5');
    expect(csv).toContain('2.50');
    expect(csv).not.toContain('"""2.50"""');
    expect(csv).toContain('extra');
    expect(csv).toContain('100');

    const zip = buildZipBuffer([
      { name: 'manifest.json', data: Buffer.from('{"ok":true}') },
      { name: 'notes.csv', data: Buffer.from(csv) },
      { name: 'notes.csv', data: Buffer.from('dup') },
    ]);
    // Local file header PK\x03\x04 and UTF-8 flag bit 0x0800
    expect(zip.readUInt32LE(0)).toBe(0x04034b50);
    expect(zip.readUInt16LE(6) & 0x0800).toBe(0x0800);
    expect(zip.toString('utf8')).toContain('notes_2.csv');
    // End of central directory signature near end PK\x05\x06
    expect(zip.readUInt32LE(zip.length - 22)).toBe(0x06054b50);
  });

  it('re-encodes valid PNG via sharp, rejects corrupt polyglots, and builds async ZIPs', async () => {
    const validPng = Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c63f8cfc0f01f00050001ff89993d1d0000000049454e44ae426082',
      'hex',
    );
    const out = await reencodeSafeImage(validPng, 'image/png');
    expect(out.width).toBe(1);
    expect(out.height).toBe(1);
    expect(detectSafeImageMime(out.data)).toBe('image/png');

    await expect(reencodeSafeImage(Buffer.from('RIFF1234WEBPcorrupt'), 'image/webp')).rejects.toThrow();

    const asyncZip = await buildZipBufferAsync([{ name: 'a\\..\\b.txt', data: Buffer.from('ok') }]);
    expect(asyncZip.readUInt32LE(0)).toBe(0x04034b50);

    expect(() =>
      loadAndValidateEnv({
        NODE_ENV: 'test',
        DATABASE_URL: 'postgresql://localhost:5432/life_tracker',
        AUTH_SESSION_SECRET: 'test-secret-with-more-than-32-characters-long',
        STORAGE_DRIVER: 's3',
      }),
    ).toThrow(/S3_ENDPOINT/);
  });
});
