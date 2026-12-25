/**
 * Physically articulated 32-strip curved-paper page-turn simulation (pure 2D Canvas, zero WebGL).
 *
 * Models an inextensible paper sheet pinned permanently at the central spine (u = 0)
 * curling upward and sweeping across the spine under bright neutral midday upper-left daylight:
 *   - Stage 1 (p 0.00 -> 0.22): outer corner lifts off the stack with growing underside shadow
 *   - Stage 2 (p 0.22 -> 0.50): smooth cylindrical C-arch ridge; outer edge moves faster than spine
 *   - Stage 3 (p 0.50 -> 0.78): strips smoothly cross vertical spine, exposing actual back surface
 *   - Stage 4 (p 0.78 -> 1.00): inner binding settles first, outer corner eases flat onto opposite stack
 */

export const TURN_PAGE_W = 412;
export const TURN_PAGE_H = 530;
export const TURN_PAD_X = 56;
export const TURN_PAD_Y = 72;
export const TURN_CANVAS_W = TURN_PAGE_W * 2 + TURN_PAD_X * 2; // 936
export const TURN_CANVAS_H = TURN_PAGE_H + TURN_PAD_Y * 2; // 674
export const TURN_STRIPS = 64;

export interface StripVertex {
  /** Horizontal offset from center spine (px; +right, -left) */
  x: number;
  /** Height lifted toward camera above page stack (px) */
  z: number;
  /** Local sheet tangent angle in radians (0 = flat right, PI/2 = vertical, PI = flat left) */
  theta: number;
  /** Perspective scale factor (camera directly overhead) */
  scale: number;
  /** Subtle diagonal corner peel vertical shift at outer bottom edge (px) */
  cornerShift: number;
}

export function easeInOutPaper(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 2.6 * c * c * (1.28 - 0.56 * c) : 1 - Math.pow(-2 * c + 2, 2.7) / 2;
}

/**
 * Computes inextensible strip coordinates along the curved turning page for progress `p` in [0, 1]
 * (0 = flat on RIGHT side, 1 = flat on LEFT side). Reverse turns simply animate `p` from 1 -> 0!
 */
export function computeCurvedSheetVertices(
  progress: number,
  pageW = TURN_PAGE_W,
  strips = TURN_STRIPS,
  cameraDist = 1120,
): StripVertex[] {
  const p = Math.max(0, Math.min(1, progress));
  const eased = easeInOutPaper(p);
  const baseAngle = eased * Math.PI;
  const bell = Math.sin(p * Math.PI);
  const curlSign = 1 - 2 * p; // +1 during lifting (outer leads upward), -1 during settling (outer trails down)
  const ds = pageW / strips;

  const verts: StripVertex[] = [];
  let x = 0;
  let z = 0;

  // Vertex 0 is permanently pinned at the spine (x=0, z=0)
  verts.push({ x: 0, z: 0, theta: baseAngle, scale: 1, cornerShift: 0 });

  for (let i = 0; i < strips; i += 1) {
    const u = (i + 0.5) / strips;
    // Outer edge peels faster when lifting and relaxes slower when landing
    const leadCurl = bell * curlSign * 0.92 * Math.pow(u, 1.32);
    // Gentle continuous convex ridge across mid-sheet so the page never reads as a flat plank
    const archBow = -bell * 0.44 * Math.sin(u * Math.PI);
    // Soft damping near very start & very end so pages settle smoothly with zero snap
    const theta = Math.max(0, Math.min(Math.PI, baseAngle + leadCurl + archBow));

    x += ds * Math.cos(theta);
    z += Math.max(0, ds * Math.sin(theta));
    // Clamp max height safely below camera plane
    const safeZ = Math.min(cameraDist * 0.55, z);
    const scale = cameraDist / (cameraDist - safeZ);

    // Subtle organic corner peel offset peaking at Stage 1 lift & Stage 4 settle
    const cornerBell = Math.sin(p * Math.PI * 2);
    const cornerShift = cornerBell * 7.5 * Math.pow(u, 2.2) * (bell * 0.9 + 0.1);

    verts.push({ x, z: safeZ, theta, scale, cornerShift });
  }

  return verts;
}

export interface RenderCurvedTurnParams {
  ctx: CanvasRenderingContext2D;
  /** Pre-captured canvas of the spread initially on the RIGHT (outgoing forward, incoming backward) */
  rightSpreadCanvas: HTMLCanvasElement;
  /** Pre-captured canvas of the spread on the LEFT target (incoming forward, outgoing backward) */
  leftSpreadCanvas: HTMLCanvasElement;
  /** Progress in [0, 1]: 0 = right page flat on right, 1 = left page flat on left */
  progress: number;
  /** Inner page-block horizontal padding inside the captured hardcover spread canvas */
  srcPadXRatio?: number;
  srcPadYRatio?: number;
  srcInnerWRatio?: number;
  srcInnerHRatio?: number;
  /** Logical canvas pixel ratio (typically min(devicePixelRatio, 2)) */
  dpr?: number;
}

/**
 * Draws a single 60fps frame of the curved paper sheet lifting, bending, crossing the spine,
 * casting a moving lower-right midday shadow, and settling cleanly on the opposite side.
 */
export function renderCurvedTurnFrame(params: RenderCurvedTurnParams): void {
  const {
    ctx,
    rightSpreadCanvas,
    leftSpreadCanvas,
    progress,
    srcPadXRatio = 11 / 846,
    srcPadYRatio = 9 / 548,
    srcInnerWRatio = 824 / 846,
    srcInnerHRatio = 530 / 548,
    dpr = 1,
  } = params;

  const p = Math.max(0, Math.min(1, progress));
  const spineX = TURN_PAD_X + TURN_PAGE_W;
  const pageTopY = TURN_PAD_Y;
  const pageMidY = pageTopY + TURN_PAGE_H / 2;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, TURN_CANVAS_W, TURN_CANVAS_H);

  // Source pixel rectangles for single RIGHT page of rightSpreadCanvas and LEFT page of leftSpreadCanvas
  const rSrcX0 = rightSpreadCanvas.width * (srcPadXRatio + srcInnerWRatio * 0.5);
  const rSrcY0 = rightSpreadCanvas.height * srcPadYRatio;
  const rSrcW = rightSpreadCanvas.width * (srcInnerWRatio * 0.5);
  const rSrcH = rightSpreadCanvas.height * srcInnerHRatio;

  const lSrcX0 = leftSpreadCanvas.width * srcPadXRatio;
  const lSrcY0 = leftSpreadCanvas.height * srcPadYRatio;
  const lSrcW = leftSpreadCanvas.width * (srcInnerWRatio * 0.5);
  const lSrcH = leftSpreadCanvas.height * srcInnerHRatio;

  const verts = computeCurvedSheetVertices(p);
  const bell = Math.sin(p * Math.PI);

  // 1. Soft directional cast shadow thrown lower-right onto the stationary page well
  if (bell > 0.01) {
    let minX = spineX;
    let maxX = spineX;
    let maxZ = 0;
    for (const v of verts) {
      const px = spineX + v.x;
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (v.z > maxZ) maxZ = v.z;
    }
    const sunShiftX = maxZ * 0.19;
    const sunShiftY = maxZ * 0.11;
    const grad = ctx.createLinearGradient(
      minX + sunShiftX - 18,
      0,
      maxX + sunShiftX + 38,
      0,
    );
    const peakA = 0.28 * bell;
    grad.addColorStop(0, 'rgba(10, 22, 18, 0)');
    grad.addColorStop(0.28, `rgba(10, 22, 18, ${(peakA * 0.85).toFixed(3)})`);
    grad.addColorStop(0.55, `rgba(10, 22, 18, ${peakA.toFixed(3)})`);
    grad.addColorStop(1, 'rgba(10, 22, 18, 0)');

    ctx.save();
    ctx.beginPath();
    ctx.rect(TURN_PAD_X, pageTopY, TURN_PAGE_W * 2, TURN_PAGE_H);
    ctx.clip();
    ctx.fillStyle = grad;
    ctx.fillRect(
      minX + sunShiftX - 20,
      pageTopY + Math.min(18, sunShiftY * 0.35),
      Math.max(24, maxX - minX + 64),
      TURN_PAGE_H,
    );
    ctx.restore();
  }

  // 2. Render curved strips back-to-front (lower z first so arching crest cleanly overlaps valley)
  const indices = Array.from({ length: TURN_STRIPS }, (_, i) => i);
  indices.sort((a, b) => {
    const za = (verts[a].z + verts[a + 1].z) * 0.5;
    const zb = (verts[b].z + verts[b + 1].z) * 0.5;
    return za - zb;
  });

  // Neutral midday diagonal upper-left light vector
  const lightX = -0.52;
  const lightZ = 0.85;

  for (const i of indices) {
    const v0 = verts[i];
    const v1 = verts[i + 1];
    const sx0 = spineX + v0.x;
    const sx1 = spineX + v1.x;
    const rawW = sx1 - sx0;
    const isFront = rawW >= 0;
    const drawX = Math.min(sx0, sx1) - 0.35;
    const drawW = Math.max(0.85, Math.abs(rawW) + 0.7);

    const h0 = TURN_PAGE_H * v0.scale;
    const h1 = TURN_PAGE_H * v1.scale;
    const yTop0 = pageMidY - h0 / 2 - v0.cornerShift * 0.25;
    const yBot0 = yTop0 + h0;
    const yTop1 = pageMidY - h1 / 2 - v1.cornerShift * 0.25;
    const yBot1 = yTop1 + h1;

    const minY = Math.min(yTop0, yTop1);
    const maxY = Math.max(yBot0, yBot1);
    const spanH = Math.max(1, maxY - minY);

    // Clip to smooth continuous trapezoid matching adjacent vertex heights (zero stair-stepping!)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(sx0 - (isFront ? 0.35 : -0.35), yTop0);
    ctx.lineTo(sx1 + (isFront ? 0.35 : -0.35), yTop1);
    ctx.lineTo(sx1 + (isFront ? 0.35 : -0.35), yBot1);
    ctx.lineTo(sx0 - (isFront ? 0.35 : -0.35), yBot0);
    ctx.closePath();
    ctx.clip();

    const u = (i + 0.5) / TURN_STRIPS;
    if (isFront) {
      const srcX = rSrcX0 + (i / TURN_STRIPS) * rSrcW;
      const srcW = Math.max(1, rSrcW / TURN_STRIPS);
      ctx.drawImage(rightSpreadCanvas, srcX, rSrcY0, srcW, rSrcH, drawX, minY, drawW, spanH);
    } else {
      const backU = (TURN_STRIPS - 1 - i) / TURN_STRIPS;
      const srcX = lSrcX0 + backU * lSrcW;
      const srcW = Math.max(1, lSrcW / TURN_STRIPS);
      ctx.drawImage(leftSpreadCanvas, srcX, lSrcY0, srcW, lSrcH, drawX, minY, drawW, spanH);
    }

    // Per-strip normal-based midday illumination & spine AO (smooth, no overlapping stripes!)
    const theta = (v0.theta + v1.theta) * 0.5;
    const nx = isFront ? Math.sin(theta) : -Math.sin(theta);
    const nz = Math.abs(Math.cos(theta));
    const ndl = Math.max(-1, Math.min(1, nx * lightX + nz * lightZ));
    const spineAo = (1 - Math.min(1, u / 0.20)) * 0.14 * bell;

    const shadeX = Math.min(sx0, sx1);
    const shadeW = Math.max(0.85, Math.abs(rawW) + 0.15);
    if (ndl > 0.56) {
      const hl = ((ndl - 0.56) / 0.44) * 0.12 * bell;
      ctx.fillStyle = `rgba(255, 255, 252, ${hl.toFixed(3)})`;
      ctx.fillRect(shadeX, minY, shadeW, spanH);
    } else {
      const sh = Math.max(0, (0.56 - ndl) * 0.20 * bell) + spineAo;
      if (sh > 0.006) {
        ctx.fillStyle = `rgba(12, 20, 36, ${Math.min(0.38, sh).toFixed(3)})`;
        ctx.fillRect(shadeX, minY, shadeW, spanH);
      }
    }
    ctx.restore();

    // Crisp outer paper-edge thickness strip on strip u = 1
    if (i === TURN_STRIPS - 1 && bell > 0.02) {
      ctx.fillStyle = '#e5dcc8';
      ctx.fillRect(isFront ? sx1 - 1.2 : sx1 - 1.6, yTop1, 2.8, h1);
      ctx.fillStyle = 'rgba(255, 253, 246, 0.55)';
      ctx.fillRect(isFront ? sx1 - 1.2 : sx1 - 1.6, yTop1, 1.0, h1);
    }
  }

  // 3. Tiny stitched spine anchor crease line directly over x = spineX so the sheet never looks detached
  ctx.fillStyle = 'rgba(14, 20, 36, 0.26)';
  ctx.fillRect(spineX - 0.8, pageTopY, 1.6, TURN_PAGE_H);

  ctx.restore();
}
