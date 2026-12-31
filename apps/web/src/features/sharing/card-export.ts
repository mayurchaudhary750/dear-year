import { getCardDimensions, renderShareCardSvg, type ShareCardFormat, type ShareCardSnapshotModel } from './card-svg-renderer';

/**
 * Renders the deterministic SVG poster to an exact 1080×1920 or 1080×1080 PNG Blob
 * via an offscreen canvas (same-origin Blob URL = zero CORS taint!).
 */
export async function exportShareCardPng(
  snapshot: ShareCardSnapshotModel,
  format: ShareCardFormat,
  filename: string,
): Promise<void> {
  const { width, height } = getCardDimensions(format);
  const svgMarkup = renderShareCardSvg(snapshot, format);
  const svgBlob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = new Image();
    img.width = width;
    img.height = height;

    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Unable to rasterize share card SVG.'));
      img.src = svgUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.drawImage(img, 0, 0, width, height);

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('PNG export failed.'))),
        'image/png',
        1,
      );
    });

    const dlUrl = URL.createObjectURL(pngBlob);
    const a = document.createElement('a');
    a.href = dlUrl;
    a.download = filename.endsWith('.png') ? filename : `${filename}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Defer object URL revocation so browsers finish reading the Blob for download.
    window.setTimeout(() => URL.revokeObjectURL(dlUrl), 1000);
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}
