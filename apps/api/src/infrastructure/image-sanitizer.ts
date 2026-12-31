import sharp from 'sharp';

export type SafeImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

/**
 * Inspects actual magic bytes — never trusts client Content-Type or filename extension.
 * Explicitly rejects SVG, HTML, scripts, GIFs, PDFs, and executables.
 */
export function detectSafeImageMime(buf: Buffer): SafeImageMime | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

/**
 * Synchronous binary metadata stripper retained for unit-test compatibility and fallback inspection.
 */
export function stripImageMetadata(buf: Buffer, mime: SafeImageMime): Buffer {
  if (mime === 'image/jpeg') {
    const out: Buffer[] = [buf.subarray(0, 2)];
    let offset = 2;
    while (offset + 4 <= buf.length) {
      if (buf[offset] !== 0xff) break;
      const marker = buf[offset + 1]!;
      if (marker === 0xda) {
        out.push(buf.subarray(offset));
        return Buffer.concat(out);
      }
      if (marker === 0xd9) {
        out.push(buf.subarray(offset, offset + 2));
        return Buffer.concat(out);
      }
      const len = buf.readUInt16BE(offset + 2);
      if (len < 2 || offset + 2 + len > buf.length) break;
      const isAppOrCom = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
      if (!isAppOrCom) {
        out.push(buf.subarray(offset, offset + 2 + len));
      }
      offset += 2 + len;
    }
    return Buffer.concat(out);
  }
  return buf;
}

const MAX_FRAME_PIXELS = 25_000_000;
const MAX_TOTAL_ANIMATED_PIXELS = 100_000_000;

/**
 * Full server-side decode & re-encode via sharp:
 * - Rejects truncated/corrupt/polyglot payloads and pixel bombs (>25 MP/frame or >100 MP total across animated frames)
 * - Caps dimensions to 4096px longest side without upscaling
 * - Automatically strips EXIF, GPS, XMP, IPTC, and trailing non-image bytes
 */
export async function reencodeSafeImage(
  buf: Buffer,
  mime: SafeImageMime,
): Promise<{ data: Buffer; width: number; height: number; mime: SafeImageMime }> {
  // Inspect frame dimensions and count first to reject multi-frame APNG / animated WebP bombs before decoding.
  const meta = await sharp(buf, { limitInputPixels: MAX_FRAME_PIXELS, failOn: 'error', pages: -1 }).metadata();
  const frameW = meta.width ?? 0;
  const frameH = meta.pageHeight ?? meta.height ?? 0;
  const frameCount = meta.pages ?? 1;
  if (
    frameW <= 0 ||
    frameH <= 0 ||
    frameW * frameH > MAX_FRAME_PIXELS ||
    frameW * frameH * frameCount > MAX_TOTAL_ANIMATED_PIXELS
  ) {
    throw new Error('Image dimensions or animated frame budget exceeded.');
  }

  const pipeline = sharp(buf, { limitInputPixels: MAX_FRAME_PIXELS, failOn: 'error' })
    .rotate()
    .resize({ width: 4096, height: 4096, fit: 'inside', withoutEnlargement: true });

  const encoded =
    mime === 'image/png'
      ? await pipeline.png({ compressionLevel: 9 }).toBuffer({ resolveWithObject: true })
      : mime === 'image/webp'
        ? await pipeline.webp({ quality: 86 }).toBuffer({ resolveWithObject: true })
        : await pipeline.jpeg({ quality: 86, mozjpeg: true }).toBuffer({ resolveWithObject: true });

  return {
    data: encoded.data,
    width: encoded.info.width,
    height: encoded.info.height,
    mime,
  };
}
