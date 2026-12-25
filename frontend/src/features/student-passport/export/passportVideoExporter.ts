/**
 * Real animated video exporter (MP4 preferred, WebM fallback) for Sadhya Student Passport.
 *
 * Uses actual rendered DOM chapter canvases captured via html-to-image (never screen recording,
 * never a static image renamed as video) and composites them on an offscreen 1280x720 30fps canvas:
 *   - Botanical cutting mat background + delicate ruler grid
 *   - Front hardcover swinging open into Chapter 01
 *   - Smooth dual-sided curved-illusion page turns between key chapters
 *   - Closing Founder's Note (signature + official seal) & 2027 Closing Card
 */

export interface VideoFormatChoice {
  mimeType: string;
  extension: 'mp4' | 'webm';
  label: string;
  isMp4: boolean;
}

export function detectSupportedVideoFormat(): VideoFormatChoice | null {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    return null;
  }
  const candidates: VideoFormatChoice[] = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E', extension: 'mp4', label: 'MP4 (H.264)', isMp4: true },
    { mimeType: 'video/mp4;codecs=avc1', extension: 'mp4', label: 'MP4 (H.264)', isMp4: true },
    { mimeType: 'video/mp4', extension: 'mp4', label: 'MP4', isMp4: true },
    { mimeType: 'video/webm;codecs=vp9', extension: 'webm', label: 'WebM (VP9 fallback)', isMp4: false },
    { mimeType: 'video/webm;codecs=vp8', extension: 'webm', label: 'WebM (VP8 fallback)', isMp4: false },
    { mimeType: 'video/webm', extension: 'webm', label: 'WebM fallback', isMp4: false },
  ];
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
    } catch {
      // Continue checking fallbacks
    }
  }
  return null;
}

export interface CapturedVideoSlide {
  id: string;
  label: string;
  canvas: HTMLCanvasElement;
  kind: 'cover' | 'spread' | 'end';
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function drawCuttingMat(ctx: CanvasRenderingContext2D, W: number, H: number, studentLine: string) {
  const grad = ctx.createRadialGradient(W * 0.5, H * 0.44, 40, W * 0.5, H * 0.5, W * 0.65);
  grad.addColorStop(0, '#528868');
  grad.addColorStop(0.56, '#417256');
  grad.addColorStop(1, '#2c543e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  const mX = 44;
  const mY = 38;
  const mW = W - mX * 2;
  const mH = H - mY * 2;
  const cols = 22;
  const rows = 12;
  const cX = mW / cols;
  const cY = mH / rows;

  ctx.save();
  ctx.strokeStyle = 'rgba(232,250,238,0.16)';
  ctx.lineWidth = 1;
  for (let i = 1; i < cols; i += 1) {
    const x = mX + i * cX;
    ctx.beginPath();
    ctx.moveTo(x, mY);
    ctx.lineTo(x, mY + mH);
    ctx.stroke();
  }
  for (let j = 1; j < rows; j += 1) {
    const y = mY + j * cY;
    ctx.beginPath();
    ctx.moveTo(mX, y);
    ctx.lineTo(mX + mW, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(238,252,243,0.58)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(mX, mY, mW, mH);

  ctx.font = '600 10px monospace';
  ctx.fillStyle = 'rgba(236,252,242,0.56)';
  ctx.textAlign = 'center';
  for (let i = 0; i < cols; i += 2) {
    const x = mX + (i + 0.5) * cX;
    ctx.fillText(String(i + 1), x, mY - 12);
    ctx.fillText(String(i + 1), x, mY + mH + 18);
  }
  ctx.textAlign = 'left';
  ctx.fillText('SADHYA.APP · STUDENT PASSPORT', mX + 12, mY + mH - 12);
  ctx.textAlign = 'right';
  ctx.fillText(studentLine, mX + mW - 12, mY + mH - 12);
  ctx.restore();
}

function drawCenteredSlide(
  ctx: CanvasRenderingContext2D,
  slide: HTMLCanvasElement,
  cx: number,
  cy: number,
  targetW: number,
  targetH: number,
  alpha = 1,
  scaleX = 1,
) {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(cx, cy);
  ctx.scale(scaleX, 1);
  ctx.shadowColor = 'rgba(6, 20, 14, 0.5)';
  ctx.shadowBlur = 38;
  ctx.shadowOffsetY = 16;
  ctx.drawImage(slide, -targetW / 2, -targetH / 2, targetW, targetH);
  ctx.restore();
}

function drawPageFlipFrame(
  ctx: CanvasRenderingContext2D,
  fromCanvas: HTMLCanvasElement,
  toCanvas: HTMLCanvasElement,
  W: number,
  H: number,
  drawW: number,
  drawH: number,
  progress: number,
) {
  const e = easeInOutCubic(Math.max(0, Math.min(1, progress)));
  const x0 = (W - drawW) / 2;
  const y0 = (H - drawH) / 2;
  const halfDrawW = drawW / 2;
  const srcHalfFrom = fromCanvas.width / 2;
  const srcHalfTo = toCanvas.width / 2;
  const cx = W / 2;

  ctx.save();
  ctx.shadowColor = 'rgba(6, 20, 14, 0.5)';
  ctx.shadowBlur = 38;
  ctx.shadowOffsetY = 16;
  ctx.fillStyle = '#293e8c';
  ctx.fillRect(x0 + 2, y0 + 2, drawW - 4, drawH - 4);
  ctx.restore();

  // Stationary LEFT half = outgoing left page
  ctx.drawImage(fromCanvas, 0, 0, srcHalfFrom, fromCanvas.height, x0, y0, halfDrawW, drawH);
  // Stationary RIGHT half = incoming right page
  ctx.drawImage(toCanvas, srcHalfTo, 0, srcHalfTo, toCanvas.height, cx, y0, halfDrawW, drawH);

  // Soft cast shadow sweeping over pages underneath
  const shadowAlpha = Math.sin(e * Math.PI) * 0.34;
  ctx.fillStyle = `rgba(10, 14, 28, ${shadowAlpha.toFixed(3)})`;
  if (e < 0.5) {
    const sw = halfDrawW * (1 - e * 1.4);
    ctx.fillRect(cx, y0, Math.max(0, sw), drawH);
  } else {
    const sw = halfDrawW * ((e - 0.5) * 1.4);
    ctx.fillRect(cx - Math.max(0, sw), y0, Math.max(0, sw), drawH);
  }

  // Dual-sided hinged turning leaf rotating around center spine
  const angle = e * Math.PI; // 0 -> PI
  const cos = Math.cos(angle);
  const leafW = Math.max(1.5, Math.abs(cos) * halfDrawW);
  const liftY = Math.sin(e * Math.PI) * 14;

  ctx.save();
  if (cos >= 0) {
    // Front face (outgoing RIGHT half closing toward spine)
    ctx.drawImage(fromCanvas, srcHalfFrom, 0, srcHalfFrom, fromCanvas.height, cx, y0 - liftY * 0.35, leafW, drawH + liftY * 0.35);
    const sheen = ctx.createLinearGradient(cx, 0, cx + leafW, 0);
    sheen.addColorStop(0, `rgba(10,16,32,${(0.28 * (1 - cos)).toFixed(3)})`);
    sheen.addColorStop(1, 'rgba(255,253,246,0.12)');
    ctx.fillStyle = sheen;
    ctx.fillRect(cx, y0 - liftY * 0.35, leafW, drawH + liftY * 0.35);
  } else {
    // Back face (incoming LEFT half landing on left side)
    ctx.drawImage(toCanvas, 0, 0, srcHalfTo, toCanvas.height, cx - leafW, y0 - liftY * 0.35, leafW, drawH + liftY * 0.35);
    const sheen = ctx.createLinearGradient(cx - leafW, 0, cx, 0);
    sheen.addColorStop(0, 'rgba(255,253,246,0.12)');
    sheen.addColorStop(1, `rgba(10,16,32,${(0.28 * (1 + cos)).toFixed(3)})`);
    ctx.fillStyle = sheen;
    ctx.fillRect(cx - leafW, y0 - liftY * 0.35, leafW, drawH + liftY * 0.35);
  }
  ctx.restore();
}

export interface RenderPassportVideoOptions {
  slides: CapturedVideoSlide[];
  studentLabel: string;
  year: number;
  format: VideoFormatChoice;
  signal?: AbortSignal;
  onProgress?: (pct: number, stage: string) => void;
}

export async function renderPassportVideo(opts: RenderPassportVideoOptions): Promise<Blob> {
  const { slides, studentLabel, year, format, signal, onProgress } = opts;
  if (slides.length < 2) {
    throw new Error('At least two slides are required to render the animated video.');
  }

  const W = 1280;
  const H = 720;
  const FPS = 30;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable for video export.');

  const stream = canvas.captureStream(FPS);
  const recorder = new MediaRecorder(stream, {
    mimeType: format.mimeType,
    videoBitsPerSecond: 4_500_000,
  });

  const chunks: BlobPart[] = [];
  const donePromise = new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onerror = () => reject(new Error('MediaRecorder failed while encoding video.'));
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: format.mimeType.split(';')[0] }));
    };
  });

  const waitFrame = (ms: number) =>
    new Promise<void>((res, rej) => {
      if (signal?.aborted) return rej(new Error('Export cancelled.'));
      window.setTimeout(res, ms);
    });

  // Compute uniform drawing boxes preserving natural proportions inside 1280x720 mat
  const fitBox = (c: HTMLCanvasElement, maxW: number, maxH: number) => {
    const r = Math.min(maxW / c.width, maxH / c.height);
    return { w: c.width * r, h: c.height * r };
  };

  // Pre-build timeline segments so progress reporting is exact
  interface Seg {
    frames: number;
    draw: (t: number) => void;
    stage: string;
  }
  const segs: Seg[] = [];

  // 1. Cover entrance + swing open into first spread
  const cover = slides[0];
  const firstSpread = slides[1];
  const coverBox = fitBox(cover.canvas, 440, 560);
  const spreadBox = fitBox(firstSpread.canvas, 960, 566);

  segs.push({
    frames: 45, // 1.5s hold on cover with subtle settle
    stage: 'Opening passport cover…',
    draw: (t) => {
      drawCuttingMat(ctx, W, H, `${studentLabel.toUpperCase()} · ${year}`);
      const e = easeInOutCubic(Math.min(1, t * 2));
      const scale = 0.94 + e * 0.06;
      drawCenteredSlide(ctx, cover.canvas, W / 2, H / 2, coverBox.w * scale, coverBox.h * scale, Math.min(1, t * 3));
    },
  });

  segs.push({
    frames: 24, // 0.8s cover swinging open -> first spread
    stage: 'Opening passport cover…',
    draw: (t) => {
      drawCuttingMat(ctx, W, H, `${studentLabel.toUpperCase()} · ${year}`);
      const e = easeInOutCubic(t);
      drawCenteredSlide(ctx, firstSpread.canvas, W / 2, H / 2, spreadBox.w, spreadBox.h, Math.min(1, e * 1.4));
      if (e < 0.88) {
        const sx = Math.max(0.02, 1 - e / 0.88);
        drawCenteredSlide(ctx, cover.canvas, W / 2 - (coverBox.w * 0.45 * e), H / 2, coverBox.w, coverBox.h, 1 - e * 0.7, sx);
      }
    },
  });

  // 2. Inner spreads with smooth dual-sided page flips
  for (let i = 1; i < slides.length; i += 1) {
    const cur = slides[i];
    const next = slides[i + 1];
    const curBox = fitBox(cur.canvas, 980, 566);

    segs.push({
      frames: i === slides.length - 1 ? 60 : 42, // 1.4s hold per spread, 2.0s closing hold
      stage: `Recording ${cur.label}…`,
      draw: (t) => {
        drawCuttingMat(ctx, W, H, `${studentLabel.toUpperCase()} · ${year}`);
        drawCenteredSlide(ctx, cur.canvas, W / 2, H / 2, curBox.w, curBox.h, 1);
        if (i === slides.length - 1 && t > 0.6) {
          const fade = easeInOutCubic((t - 0.6) / 0.4);
          ctx.save();
          ctx.fillStyle = `rgba(14, 28, 22, ${(fade * 0.35).toFixed(3)})`;
          ctx.fillRect(0, 0, W, H);
          ctx.restore();
        }
      },
    });

    if (next) {
      if (cur.kind === 'spread' && next.kind === 'spread') {
        segs.push({
          frames: 22, // 0.73s smooth dual-sided page turn
          stage: `Turning to ${next.label}…`,
          draw: (t) => {
            drawCuttingMat(ctx, W, H, `${studentLabel.toUpperCase()} · ${year}`);
            drawPageFlipFrame(ctx, cur.canvas, next.canvas, W, H, curBox.w, curBox.h, t);
          },
        });
      } else {
        const nextBox = fitBox(next.canvas, 980, 566);
        segs.push({
          frames: 20, // Smooth crossfade into Closing Card
          stage: `Closing passport…`,
          draw: (t) => {
            drawCuttingMat(ctx, W, H, `${studentLabel.toUpperCase()} · ${year}`);
            const e = easeInOutCubic(t);
            drawCenteredSlide(ctx, cur.canvas, W / 2, H / 2, curBox.w, curBox.h, 1 - e);
            drawCenteredSlide(ctx, next.canvas, W / 2, H / 2, nextBox.w, nextBox.h, e);
          },
        });
      }
    }
  }

  const totalFrames = segs.reduce((sum, s) => sum + s.frames, 0);
  let frameCursor = 0;

  recorder.start();
  try {
    for (const seg of segs) {
      onProgress?.(Math.min(99, Math.round((frameCursor / totalFrames) * 100)), seg.stage);
      for (let f = 0; f < seg.frames; f += 1) {
        if (signal?.aborted) {
          recorder.stop();
          throw new Error('Export cancelled.');
        }
        const t = seg.frames > 1 ? f / (seg.frames - 1) : 1;
        seg.draw(t);
        frameCursor += 1;
        await waitFrame(Math.round(1000 / FPS));
      }
    }
    recorder.stop();
    const blob = await donePromise;
    stream.getTracks().forEach((tr) => tr.stop());
    onProgress?.(100, 'Video ready!');
    return blob;
  } catch (err) {
    try {
      if (recorder.state !== 'inactive') recorder.stop();
    } catch {
      // Ignore secondary stop errors
    }
    stream.getTracks().forEach((tr) => tr.stop());
    throw err;
  }
}
