/**
 * CORS-safe cobalt halftone portrait processor.
 *
 * Privacy & permission discipline:
 *   - Loads directly with `crossOrigin = 'anonymous'` — never routes student photos through a proxy.
 *   - If the host blocks CORS, the image fails to load, or canvas readback throws SecurityError,
 *     returns `null` silently so callers fall back cleanly to the Sadhya monogram portrait.
 */

export async function loadPermittedProfileImage(photoURL: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!photoURL || typeof window === 'undefined') return null;
  // Allow only https/http/data/blob URLs
  if (!/^(https?:|data:image\/|blob:)/i.test(photoURL.trim())) return null;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    const timer = window.setTimeout(() => {
      resolve(null);
    }, 5000);

    img.onload = () => {
      window.clearTimeout(timer);
      if (img.naturalWidth < 8 || img.naturalHeight < 8) {
        resolve(null);
        return;
      }
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = photoURL.trim();
  });
}

/**
 * Draws a crisp editorial cobalt-blue halftone portrait onto `ctx` inside (x, y, w, h).
 * Returns `false` if tainted/blocked by CORS so caller falls back safely to monogram silhouette.
 */
export function drawCobaltHalftonePortrait(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  dotPitch = 8,
): boolean {
  try {
    const sampleW = Math.max(12, Math.floor(w / dotPitch));
    const sampleH = Math.max(12, Math.floor(h / dotPitch));
    const off = document.createElement('canvas');
    off.width = sampleW;
    off.height = sampleH;
    const octx = off.getContext('2d', { willReadFrequently: true });
    if (!octx) return false;

    // Center-crop (object-fit: cover)
    const imgAspect = img.naturalWidth / img.naturalHeight;
    const boxAspect = sampleW / sampleH;
    let sx = 0;
    let sy = 0;
    let sw = img.naturalWidth;
    let sh = img.naturalHeight;
    if (imgAspect > boxAspect) {
      sw = img.naturalHeight * boxAspect;
      sx = (img.naturalWidth - sw) / 2;
    } else {
      sh = img.naturalWidth / boxAspect;
      sy = (img.naturalHeight - sh) / 2;
    }

    octx.drawImage(img, sx, sy, sw, sh, 0, 0, sampleW, sampleH);
    const pixels = octx.getImageData(0, 0, sampleW, sampleH).data; // throws SecurityError if tainted!

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    // Warm archival white base
    ctx.fillStyle = '#fcfaf4';
    ctx.fillRect(x, y, w, h);

    // Cobalt halftone screen rotated subtly (classic risograph print look)
    const ink = '#2d47c9';
    const maxR = dotPitch * 0.49;

    for (let gy = 0; gy < sampleH; gy += 1) {
      for (let gx = 0; gx < sampleW; gx += 1) {
        const idx = (gy * sampleW + gx) * 4;
        const a = pixels[idx + 3];
        if (a < 32) continue;

        // Perceptual luminance with gentle S-curve contrast for crisp editorial pop
        let lum = (0.299 * pixels[idx] + 0.587 * pixels[idx + 1] + 0.114 * pixels[idx + 2]) / 255;
        lum = Math.max(0, Math.min(1, (lum - 0.5) * 1.32 + 0.5));
        const density = 1 - lum;
        if (density < 0.08) continue;

        const r = Math.sqrt(density) * maxR;
        const cx = x + (gx + 0.5) * dotPitch;
        const cy = y + (gy + 0.5) * dotPitch;

        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Gentle vignette frame inside portrait box
    ctx.strokeStyle = 'rgba(23, 38, 75, 0.08)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.restore();
    return true;
  } catch {
    // Tainted canvas / CORS SecurityError — fail gracefully without console noise
    return false;
  }
}
