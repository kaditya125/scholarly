import { StudentPassportSnapshot } from '../types/studentPassport.types';
import { drawCobaltHalftonePortrait } from './photoHalftone';

/**
 * High-DPI Canvas2D page texture renderer for the Immersive 3D passport book.
 * Virtual design space is 1024 x 1320, rendered at 1.5x (1536 x 1980) for razor-sharp
 * typography even during curved 3D page turns.
 * Every pixel comes from verified StudentPassportSnapshot data + self-hosted OFL fonts.
 */

export const PAGE_W = 1024;
export const PAGE_H = 1320;
const TEX_SCALE = 1.5; // 1536 x 1980 physical canvas pixels

const FONT_DISPLAY = '"Anton", "Arial Narrow", sans-serif';
const FONT_SERIF = '"Instrument Serif", Georgia, serif';
const FONT_SANS = '"Inter", system-ui, sans-serif';
const FONT_MONO = '"IBM Plex Mono", ui-monospace, Menlo, monospace';

function makeCanvas(w = PAGE_W, h = PAGE_H): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.round(w * TEX_SCALE);
  c.height = Math.round(h * TEX_SCALE);
  const ctx = c.getContext('2d')!;
  ctx.scale(TEX_SCALE, TEX_SCALE);
  return [c, ctx];
}

function seededRand(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function drawPaperBase(
  ctx: CanvasRenderingContext2D,
  bgColor: string,
  gutterSide: 'left' | 'right' | 'none',
  seed = 101,
) {
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  // Subtle cotton-paper fiber speckle
  const rand = seededRand(seed);
  for (let i = 0; i < 3200; i += 1) {
    const x = rand() * PAGE_W;
    const y = rand() * PAGE_H;
    const isLight = rand() > 0.52;
    ctx.fillStyle = isLight ? 'rgba(255,255,255,0.22)' : 'rgba(40,34,26,0.045)';
    ctx.fillRect(x, y, rand() > 0.85 ? 3 : 1.5, 1.5);
  }

  // Spine crease / center gutter ambient occlusion shadow
  if (gutterSide === 'right') {
    const g = ctx.createLinearGradient(PAGE_W - 110, 0, PAGE_W, 0);
    g.addColorStop(0, 'rgba(20, 24, 38, 0)');
    g.addColorStop(0.75, 'rgba(20, 24, 38, 0.08)');
    g.addColorStop(1, 'rgba(12, 16, 30, 0.24)');
    ctx.fillStyle = g;
    ctx.fillRect(PAGE_W - 110, 0, 110, PAGE_H);
  } else if (gutterSide === 'left') {
    const g = ctx.createLinearGradient(0, 0, 110, 0);
    g.addColorStop(0, 'rgba(12, 16, 30, 0.24)');
    g.addColorStop(0.25, 'rgba(20, 24, 38, 0.08)');
    g.addColorStop(1, 'rgba(20, 24, 38, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 110, PAGE_H);
  }

  // Subtle stitched binding notches near spine edge
  if (gutterSide !== 'none') {
    const sx = gutterSide === 'right' ? PAGE_W - 8 : 8;
    ctx.fillStyle = 'rgba(24, 28, 42, 0.35)';
    for (const sy of [230, 510, 790, 1070]) {
      ctx.fillRect(sx - 2, sy, 4, 32);
    }
  }
}

function drawPillTag(ctx: CanvasRenderingContext2D, x: number, y: number, code: string, label: string, darkBg = '#1a1b20') {
  ctx.font = `700 20px ${FONT_MONO}`;
  const codeW = ctx.measureText(code).width + 32;
  ctx.fillStyle = darkBg;
  roundRect(ctx, x, y, codeW, 38, 19);
  ctx.fill();
  ctx.fillStyle = '#faf8f3';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(code, x + codeW / 2, y + 20);

  ctx.fillStyle = darkBg === '#1a1b20' ? 'rgba(26,27,32,0.75)' : 'rgba(255,255,255,0.9)';
  ctx.font = `600 20px ${FONT_MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText(label, x + codeW + 18, y + 20);
}

function drawVerticalWatermark(ctx: CanvasRenderingContext2D, x: number, startY: number, text = 'SADHYA') {
  ctx.save();
  ctx.font = `600 22px ${FONT_MONO}`;
  ctx.fillStyle = 'rgba(23, 38, 75, 0.24)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < text.length; i += 1) {
    ctx.fillText(text[i], x, startY + i * 38);
  }
  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawDotMatrixEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  width: number,
  height: number,
  variant: 'foil' | 'debossed',
) {
  const cols = 38;
  const rows = 30;
  // Square dot pitch so every dot & circular goal badge stay mathematically true circles
  const pitch = Math.min(width / cols, height / rows);
  const totalW = cols * pitch;
  const totalH = rows * pitch;
  const startX = cx - totalW / 2 + pitch / 2;
  const startY = cy - totalH / 2 + pitch / 2;

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const u = (c + 0.5) / cols;
      const v = (r + 0.5) / rows;
      // Sadhya twin-ridge mountain peak geometry (refined silhouette)
      const inLeftSlope = v >= 0.30 && v <= 0.88 && Math.abs(u - 0.34) <= (v - 0.27) * 0.56;
      const inRightSlope = v >= 0.49 && v <= 0.88 && Math.abs(u - 0.65) <= (v - 0.46) * 0.49;
      const carveGap = Math.hypot((u - 0.355) * 1.12, v - 0.87) < 0.195;
      const isPeakDot = (inLeftSlope || inRightSlope) && !carveGap;
      // True circle in pitch-space coordinates for the Sadhya goal dot
      const goalDx = (u - 0.72) * (totalW / pitch);
      const goalDy = (v - 0.21) * (totalH / pitch);
      const isGoalDot = Math.hypot(goalDx, goalDy) <= 3.65;

      if (!isPeakDot && !isGoalDot) continue;

      const x = startX + c * pitch;
      const y = startY + r * pitch;
      const rad = pitch * (isGoalDot ? 0.39 : 0.365);

      if (variant === 'debossed') {
        ctx.fillStyle = 'rgba(8, 16, 40, 0.5)';
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.beginPath();
        ctx.arc(x, y + 1.4, rad * 0.86, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      // Subtle debossed pit shadow underneath each embossed foil dot
      ctx.fillStyle = 'rgba(7, 13, 36, 0.48)';
      ctx.beginPath();
      ctx.arc(x + 0.8, y + 1.8, rad * 1.02, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      if (isGoalDot) {
        const g = ctx.createRadialGradient(x - rad * 0.32, y - rad * 0.32, 0.5, x, y, rad);
        g.addColorStop(0, '#f8ffd8');
        g.addColorStop(0.55, '#d5ee7d');
        g.addColorStop(1, '#98b244');
        ctx.fillStyle = g;
        ctx.fill();
      } else {
        // Directional metallic foil shimmer matching upper-left studio light
        const wave = 0.5 + 0.5 * Math.sin((u * 1.9 - v * 1.1) * Math.PI);
        const hi = Math.round(218 + wave * 34);
        const lo = Math.round(148 + wave * 36);
        const g = ctx.createRadialGradient(x - rad * 0.3, y - rad * 0.35, 0.5, x, y, rad);
        g.addColorStop(0, `rgb(${hi}, ${Math.min(255, hi + 4)}, ${Math.min(255, hi + 14)})`);
        g.addColorStop(0.65, `rgb(${lo + 24}, ${lo + 32}, ${lo + 52})`);
        g.addColorStop(1, `rgb(${lo - 8}, ${lo}, ${lo + 22})`);
        ctx.fillStyle = g;
        ctx.fill();
      }
    }
  }
}

export function renderFrontCoverCanvas(snapshot: StudentPassportSnapshot): HTMLCanvasElement {
  const [c, ctx] = makeCanvas();

  // Rich cobalt-navy leather base matching AI Studio reference
  const bg = ctx.createLinearGradient(0, 0, PAGE_W, PAGE_H);
  bg.addColorStop(0, '#3a51a6');
  bg.addColorStop(0.45, '#2b408c');
  bg.addColorStop(1, '#1e2e69');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  // Diagonal foil specular sweep
  const sheen = ctx.createLinearGradient(80, 0, 560, 720);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.46, 'rgba(255,255,255,0.06)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.13)');
  sheen.addColorStop(0.54, 'rgba(255,255,255,0.04)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  // Subtle stitched left spine groove (exact 10% from left edge)
  const gx = 92;
  const gg = ctx.createLinearGradient(gx - 22, 0, gx + 18, 0);
  gg.addColorStop(0, 'rgba(0,0,0,0)');
  gg.addColorStop(0.48, 'rgba(8, 12, 32, 0.56)');
  gg.addColorStop(0.6, 'rgba(255,255,255,0.12)');
  gg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gg;
  ctx.fillRect(gx - 22, 0, 40, PAGE_H);

  // Top edge foil typography
  ctx.fillStyle = 'rgba(236, 241, 255, 0.90)';
  ctx.font = `700 22px ${FONT_SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('SADHYA', 132, 72);

  ctx.textAlign = 'right';
  ctx.fillText(String(snapshot.year), PAGE_W - 64, 72);

  // Center stacked condensed title
  ctx.fillStyle = '#eef2ff';
  ctx.textAlign = 'center';
  ctx.font = `800 92px ${FONT_DISPLAY}`;
  ctx.fillText('STUDENT', PAGE_W / 2 + 24, 148);
  ctx.fillText('PASSPORT', PAGE_W / 2 + 24, 242);

  // Center dot-matrix emblem
  drawDotMatrixEmblem(ctx, PAGE_W / 2 + 24, 700, 620, 540, 'foil');

  // Bottom edition + student name in silver foil
  ctx.fillStyle = 'rgba(226, 234, 255, 0.68)';
  ctx.font = `600 18px ${FONT_MONO}`;
  ctx.fillText(`${snapshot.year} EDITION`, PAGE_W / 2 + 24, 1138);

  ctx.fillStyle = 'rgba(242, 246, 255, 0.94)';
  ctx.font = `700 32px ${FONT_SANS}`;
  const name = snapshot.identity.displayName.toUpperCase().slice(0, 26);
  ctx.fillText(name, PAGE_W / 2 + 24, 1178);

  return c;
}

export function renderBackCoverCanvas(snapshot: StudentPassportSnapshot): HTMLCanvasElement {
  const [c, ctx] = makeCanvas();
  const bg = ctx.createLinearGradient(0, 0, PAGE_W, PAGE_H);
  bg.addColorStop(0, '#2a3f8a');
  bg.addColorStop(1, '#1a285c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  // Dark vertical spine groove on right edge
  const gx = PAGE_W - 92;
  const gg = ctx.createLinearGradient(gx - 18, 0, gx + 22, 0);
  gg.addColorStop(0, 'rgba(0,0,0,0)');
  gg.addColorStop(0.5, 'rgba(6, 10, 26, 0.56)');
  gg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gg;
  ctx.fillRect(gx - 18, 0, 40, PAGE_H);

  drawDotMatrixEmblem(ctx, PAGE_W / 2 - 20, 610, 320, 280, 'debossed');

  ctx.fillStyle = 'rgba(232, 238, 255, 0.85)';
  ctx.font = `italic 400 34px ${FONT_SERIF}`;
  ctx.textAlign = 'center';
  ctx.fillText(`Best wishes for ${snapshot.year + 1}, ${snapshot.identity.firstName}.`, PAGE_W / 2 - 20, 1110);

  ctx.fillStyle = 'rgba(218, 228, 255, 0.58)';
  ctx.font = `600 18px ${FONT_MONO}`;
  ctx.fillText('SADHYA STUDENT PASSPORT', PAGE_W / 2 - 20, 1170);
  return c;
}

export function renderCh01LeftCanvas(
  snapshot: StudentPassportSnapshot,
  profileImg?: HTMLImageElement | null,
): HTMLCanvasElement {
  const [c, ctx] = makeCanvas();
  drawPaperBase(ctx, '#f4f0e6', 'right', 11);

  drawPillTag(ctx, 64, 58, 'P 01', 'MEET THE LEARNER');

  // Halftone portrait frame with coral offset shadow (echoes AI Studio reference)
  const px = 68;
  const py = 158;
  const pw = 420;
  const ph = 520;
  ctx.fillStyle = '#ed6b76';
  ctx.fillRect(px + 20, py + 20, pw, ph);
  ctx.fillStyle = '#fcfaf4';
  ctx.fillRect(px, py, pw, ph);
  ctx.strokeStyle = 'rgba(23, 38, 75, 0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(px, py, pw, ph);

  // Attempt CORS-safe cobalt halftone rendering of student's actual profile photo;
  // gracefully fall back to monogram bust if unset, blocked, or tainted.
  const drewHalftonePhoto = profileImg
    ? drawCobaltHalftonePortrait(ctx, profileImg, px + 12, py + 12, pw - 24, ph - 24, 9)
    : false;

  if (!drewHalftonePhoto) {
    // Subtle cobalt dot scatter field
    const rand = seededRand(404);
    ctx.fillStyle = '#3f57d8';
    for (let i = 0; i < 240; i += 1) {
      const dx = px + 18 + rand() * (pw - 36);
      const dy = py + 18 + rand() * (ph - 36);
      ctx.globalAlpha = 0.25 + rand() * 0.45;
      ctx.beginPath();
      ctx.arc(dx, dy, 1.5 + rand() * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Stylized cobalt halftone bust silhouette + monogram circle
    ctx.save();
    ctx.beginPath();
    ctx.rect(px + 12, py + 12, pw - 24, ph - 24);
    ctx.clip();
    ctx.fillStyle = '#3952d6';
    ctx.beginPath();
    ctx.arc(px + pw / 2, py + 545, 200, Math.PI, 0);
    ctx.fill();

    // Head monogram ring
    ctx.fillStyle = '#3952d6';
    ctx.beginPath();
    ctx.arc(px + pw / 2, py + 215, 96, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fcfaf4';
    ctx.lineWidth = 5;
    ctx.setLineDash([10, 6]);
    ctx.beginPath();
    ctx.arc(px + pw / 2, py + 215, 84, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#fcfaf4';
    ctx.font = `800 88px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(snapshot.identity.initials, px + pw / 2, py + 220);

    // Tiny Sadhya peak mark on shoulder
    ctx.strokeStyle = '#fcfaf4';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(px + 292, py + 432);
    ctx.lineTo(px + 306, py + 410);
    ctx.lineTo(px + 318, py + 426);
    ctx.lineTo(px + 330, py + 414);
    ctx.lineTo(px + 344, py + 432);
    ctx.stroke();
    ctx.restore();
  }

  // Corner viewfinder brackets
  ctx.strokeStyle = '#2d45bf';
  ctx.lineWidth = 5;
  const b = 34;
  const corners = [
    [px + 18, py + 18, 1, 1],
    [px + pw - 18, py + 18, -1, 1],
    [px + 18, py + ph - 18, 1, -1],
    [px + pw - 18, py + ph - 18, -1, -1],
  ];
  for (const [cx, cy, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + sy * b);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + sx * b, cy);
    ctx.stroke();
  }

  // Right-side stacked stats next to portrait
  const rx = 548;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(26,27,32,0.56)';
  ctx.font = `600 20px ${FONT_MONO}`;
  ctx.fillText('DAYS ACTIVE', rx, 178);
  ctx.fillStyle = '#3c55db';
  ctx.font = `800 106px ${FONT_DISPLAY}`;
  ctx.fillText(String(snapshot.yearActivity.activeDays), rx, 210);

  ctx.fillStyle = 'rgba(26,27,32,0.56)';
  ctx.font = `600 20px ${FONT_MONO}`;
  ctx.fillText('MILESTONES', rx, 352);
  ctx.fillStyle = '#1b1d24';
  ctx.font = `800 84px ${FONT_DISPLAY}`;
  ctx.fillText(String(snapshot.creations.totalMilestones), rx, 384);

  // Exam badge pill
  const examText = snapshot.identity.targetExam.toUpperCase().slice(0, 18);
  ctx.font = `700 20px ${FONT_MONO}`;
  const ew = Math.min(340, ctx.measureText(examText).width + 38);
  ctx.fillStyle = '#17264b';
  roundRect(ctx, rx, 514, ew, 46, 8);
  ctx.fill();
  ctx.fillStyle = '#fcfaf4';
  ctx.textBaseline = 'middle';
  ctx.fillText(examText, rx + 19, 538);

  if (snapshot.identity.joinedMonthLabel) {
    ctx.fillStyle = 'rgba(26,27,32,0.58)';
    ctx.font = `600 18px ${FONT_MONO}`;
    ctx.textBaseline = 'top';
    ctx.fillText(`SINCE ${snapshot.identity.joinedMonthLabel.toUpperCase()}`, rx, 582);
  }

  // Chromatic-shadowed display name across full width
  const nameUpper = snapshot.identity.displayName.toUpperCase().slice(0, 20);
  ctx.font = `800 104px ${FONT_DISPLAY}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#ed6b76';
  ctx.fillText(nameUpper, 74, 756);
  ctx.fillStyle = '#3b54d8';
  ctx.fillText(nameUpper, 66, 748);

  // Subject tags row (real onboarding subjects only)
  const subjects = snapshot.identity.subjects.slice(0, 4);
  if (subjects.length > 0) {
    let sx = 68;
    const sy = 900;
    ctx.font = `600 17px ${FONT_MONO}`;
    for (const sub of subjects) {
      const label = sub.toUpperCase().slice(0, 16);
      const tw = ctx.measureText(label).width + 26;
      if (sx + tw > PAGE_W - 96) break;
      ctx.fillStyle = 'rgba(23,38,75,0.06)';
      roundRect(ctx, sx, sy, tw, 38, 6);
      ctx.fill();
      ctx.strokeStyle = 'rgba(23,38,75,0.16)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#17264b';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, sx + 13, sy + 20);
      sx += tw + 12;
    }
  }

  // Recessed 2-line 44-char ICAO MRZ strip
  ctx.fillStyle = 'rgba(222, 215, 198, 0.72)';
  roundRect(ctx, 64, 1084, PAGE_W - 148, 138, 10);
  ctx.fill();
  ctx.fillStyle = 'rgba(23, 28, 42, 0.85)';
  ctx.font = `600 26px ${FONT_MONO}`;
  ctx.textBaseline = 'top';
  ctx.fillText(snapshot.identity.mrzLine1, 90, 1116);
  ctx.fillText(snapshot.identity.mrzLine2, 90, 1162);

  return c;
}

export function renderCh01RightCanvas(snapshot: StudentPassportSnapshot): HTMLCanvasElement {
  const [c, ctx] = makeCanvas();
  drawPaperBase(ctx, '#f4f0e6', 'left', 19);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#1b1d24';
  ctx.font = `800 78px ${FONT_DISPLAY}`;
  ctx.fillText('LEARNER', 88, 92);
  ctx.fillText('PROFILE', 88, 174);

  ctx.fillStyle = 'rgba(27,29,36,0.78)';
  ctx.font = `italic 400 34px ${FONT_SERIF}`;
  const intro = snapshot.identity.targetYear
    ? `Issued to ${snapshot.identity.firstName} for the ${snapshot.identity.targetExam} ${snapshot.identity.targetYear} cycle.`
    : `Issued to ${snapshot.identity.firstName} for the ${snapshot.year} Sadhya learning cycle.`;
  wrapText(ctx, intro, 88, 286, PAGE_W - 220, 44);

  // Clean passport identity ledger
  const rows: [string, string][] = [
    ['PASSPORT NO.', snapshot.identity.passportNumber],
    ['ISSUED BY', 'Sadhya · First Edition'],
    ['TARGET EXAM', snapshot.identity.targetExam],
    ['CLASS / LEVEL', snapshot.identity.classLevel || snapshot.identity.preparationLevel || 'Not set'],
    ['LANGUAGE', snapshot.identity.preferredLanguage || 'English'],
    ['PLAN TIER', snapshot.identity.plan === 'pro' ? 'Sadhya Pro' : 'Free Scholar'],
    ['FIRST STAMP', snapshot.yearActivity.firstActivityDate || 'Awaiting activity'],
  ];

  let ry = 420;
  for (const [label, value] of rows) {
    ctx.strokeStyle = 'rgba(23, 38, 75, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(88, ry);
    ctx.lineTo(PAGE_W - 120, ry);
    ctx.stroke();

    ctx.fillStyle = 'rgba(23, 38, 75, 0.56)';
    ctx.font = `600 18px ${FONT_MONO}`;
    ctx.fillText(label, 88, ry + 20);

    ctx.fillStyle = '#17264b';
    ctx.font = `600 26px ${FONT_SANS}`;
    ctx.textAlign = 'right';
    ctx.fillText(value.slice(0, 28), PAGE_W - 120, ry + 16);
    ctx.textAlign = 'left';
    ry += 74;
  }
  ctx.strokeStyle = 'rgba(23, 38, 75, 0.14)';
  ctx.beginPath();
  ctx.moveTo(88, ry);
  ctx.lineTo(PAGE_W - 120, ry);
  ctx.stroke();

  // Tilted "HELLO my name is" sticker (iconic reference detail)
  ctx.save();
  ctx.translate(715, 1085);
  ctx.rotate(-0.11);
  ctx.shadowColor = 'rgba(0,0,0,0.22)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = '#e24c5b';
  roundRect(ctx, -185, -108, 370, 216, 18);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#fcfaf4';
  ctx.fillRect(-171, -30, 342, 106);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 38px ${FONT_DISPLAY}`;
  ctx.fillText('HELLO', 0, -76);
  ctx.font = `italic 400 18px ${FONT_SERIF}`;
  ctx.fillText('my name is', 0, -45);

  ctx.fillStyle = '#161820';
  ctx.font = `italic 700 54px ${FONT_SERIF}`;
  ctx.fillText(snapshot.identity.firstName.slice(0, 14), 0, 24);

  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = `600 12px ${FONT_MONO}`;
  ctx.fillText(`${snapshot.identity.targetExam.toUpperCase().slice(0, 16)} · CLASS OF ${snapshot.year}`, 0, 92);
  ctx.restore();

  drawVerticalWatermark(ctx, PAGE_W - 46, 260, 'SADHYA');
  return c;
}

export function renderCh02LeftCanvas(snapshot: StudentPassportSnapshot): HTMLCanvasElement {
  const [c, ctx] = makeCanvas();
  drawPaperBase(ctx, '#f4f0e6', 'right', 27);

  drawPillTag(ctx, 64, 58, 'P 02', 'YOUR YEAR, STAMPED');

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#181a20';
  ctx.font = `800 76px ${FONT_DISPLAY}`;
  ctx.fillText('YOUR YEAR,', 68, 134);
  ctx.fillText('STAMPED', 68, 214);

  ctx.fillStyle = 'rgba(24,26,32,0.82)';
  ctx.font = `400 34px ${FONT_SERIF}`;
  wrapText(ctx, snapshot.yearActivity.narrative, 68, 314, PAGE_W - 165, 44);

  // 4 x 3 circular monthly ink-stamp grid
  const cols = 4;
  const startX = 165;
  const startY = 530;
  const gapX = 222;
  const gapY = 196;

  snapshot.yearActivity.months.forEach((m, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const cx = startX + col * gapX;
    const cy = startY + row * gapY;
    const r = 70;

    ctx.save();
    ctx.translate(cx, cy);
    // Tiny stamp tilt variation
    if (m.status === 'active' || m.status === 'peak') {
      ctx.rotate(((idx % 3) - 1) * 0.08);
    }

    if (m.status === 'peak') {
      // Filled royal-blue stamp + hand-drawn coral circle
      ctx.fillStyle = '#3b54d8';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#ed6b76';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(2, -1, r + 14, r + 11, -0.14, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = `800 34px ${FONT_DISPLAY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(m.label, 0, -10);
      ctx.font = `600 14px ${FONT_MONO}`;
      ctx.fillText(`${m.activeDays} ${m.activeDays === 1 ? 'DAY' : 'DAYS'}`, 0, 22);
    } else if (m.status === 'active') {
      ctx.strokeStyle = '#3f57d8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#3f57d8';
      ctx.font = `800 32px ${FONT_DISPLAY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(m.label, 0, -10);
      ctx.font = `600 14px ${FONT_MONO}`;
      ctx.fillText(`${m.activeDays} ${m.activeDays === 1 ? 'DAY' : 'DAYS'}`, 0, 22);
    } else {
      ctx.strokeStyle = 'rgba(23, 38, 75, 0.24)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(23, 38, 75, 0.42)';
      ctx.font = `700 28px ${FONT_DISPLAY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(m.label, 0, -10);
      ctx.font = `600 12px ${FONT_MONO}`;
      ctx.fillText(m.status === 'not_started' ? 'NOT STARTED' : 'OFF', 0, 20);
    }
    ctx.restore();
  });

  // Bottom verified consistency summary strip
  const stats = [
    ['ACTIVE DAYS', String(snapshot.yearActivity.activeDays)],
    ['MONTHS', `${snapshot.yearActivity.activeMonths}/12`],
    ['BEST STREAK', `${snapshot.rhythm.longestStreak}D`],
    ['CURRENT', `${snapshot.rhythm.currentStreak}D`],
  ];
  ctx.strokeStyle = 'rgba(23, 38, 75, 0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(68, 1086);
  ctx.lineTo(PAGE_W - 100, 1086);
  ctx.stroke();
  stats.forEach(([lbl, val], i) => {
    const sx = 68 + i * 218;
    ctx.fillStyle = 'rgba(23, 38, 75, 0.56)';
    ctx.font = `600 16px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(lbl, sx, 1112);
    ctx.fillStyle = i === 0 ? '#3b54d8' : '#181a20';
    ctx.font = `800 54px ${FONT_DISPLAY}`;
    ctx.fillText(val, sx, 1140);
  });

  return c;
}

export function renderCh02RightCoralCanvas(snapshot: StudentPassportSnapshot, wallOpen: boolean): HTMLCanvasElement {
  const [c, ctx] = makeCanvas();
  drawPaperBase(ctx, '#ed6b76', 'left', 33);

  drawPillTag(ctx, 88, 58, 'THE WALL', `${snapshot.year} DAILY LOG`, '#1a1b20');

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#1b1a18';
  ctx.font = `800 320px ${FONT_DISPLAY}`;
  ctx.fillText(String(snapshot.yearActivity.activeDays), 82, 168);

  ctx.font = `italic 400 72px ${FONT_SERIF}`;
  ctx.fillText(snapshot.yearActivity.activeDays === 1 ? 'active day.' : 'active days.', 88, 515);

  ctx.fillStyle = 'rgba(27,26,24,0.78)';
  ctx.font = `400 32px ${FONT_SERIF}`;
  wrapText(
    ctx,
    'Every square on the fold-out wall marks a real day you studied, practised, or created on Sadhya.',
    88,
    632,
    PAGE_W - 210,
    44,
  );

  // Clean horizontal data badges
  const streakText = snapshot.rhythm.streakRangeLabel
    ? `BEST STREAK: ${snapshot.rhythm.longestStreak} DAYS (${snapshot.rhythm.streakRangeLabel})`
    : `BEST STREAK: ${snapshot.rhythm.longestStreak} DAYS`;
  ctx.fillStyle = 'rgba(27,26,24,0.12)';
  roundRect(ctx, 88, 818, PAGE_W - 210, 62, 12);
  ctx.fill();
  ctx.fillStyle = '#1b1a18';
  ctx.font = `700 20px ${FONT_MONO}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(streakText, 114, 850);

  if (snapshot.yearActivity.firstActivityDate) {
    ctx.fillStyle = 'rgba(27,26,24,0.12)';
    roundRect(ctx, 88, 898, PAGE_W - 210, 62, 12);
    ctx.fill();
    ctx.fillStyle = '#1b1a18';
    ctx.fillText(`FIRST STAMP: ${snapshot.yearActivity.firstActivityDate} (IST)`, 114, 930);
  }

  // Quiet editorial cue pointing to the single interactive gatefold button (avoids duplicate button chrome in 3D)
  ctx.strokeStyle = 'rgba(27,26,24,0.4)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([8, 7]);
  roundRect(ctx, 88, 1084, PAGE_W - 210, 82, 12);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(27,26,24,0.85)';
  ctx.font = `700 20px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    wallOpen ? 'TAP PAGE OR BUTTON BELOW TO FOLD  ←' : 'TAP PAGE OR BUTTON BELOW TO UNFOLD  →',
    88 + (PAGE_W - 210) / 2,
    1126,
  );

  drawVerticalWatermark(ctx, PAGE_W - 44, 260, 'SADHYA');
  return c;
}

export function renderCh02GatefoldHeatmapCanvas(snapshot: StudentPassportSnapshot): HTMLCanvasElement {
  const [c, ctx] = makeCanvas();
  drawPaperBase(ctx, '#f7f4ec', 'left', 49);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#181a20';
  ctx.font = `800 58px ${FONT_DISPLAY}`;
  ctx.fillText(`${snapshot.year} STUDY WALL`, 84, 58);

  ctx.fillStyle = 'rgba(24,26,32,0.62)';
  ctx.font = `600 18px ${FONT_MONO}`;
  ctx.fillText('EVERY SQUARE IS ONE DAY · ASIA/KOLKATA (IST)', 84, 126);

  const monthNames = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const levelColors = ['#e6e0d2', '#b9c6f2', '#738ce4', '#3d56d8', '#17264b'];

  const startY = 196;
  const rowGap = 78;
  const labelX = 84;
  const gridX = 178;
  const sqSize = 21;
  const sqGap = 4;

  // Group dailyHeatmap by month (0..11)
  const byMonth: { date: string; level: 0 | 1 | 2 | 3 | 4 }[][] = Array.from({ length: 12 }, () => []);
  for (const d of snapshot.yearActivity.dailyHeatmap) {
    const m = Number(d.date.slice(5, 7)) - 1;
    if (m >= 0 && m < 12) byMonth[m].push({ date: d.date, level: d.level });
  }

  for (let m = 0; m < 12; m += 1) {
    const ry = startY + m * rowGap;
    ctx.fillStyle = 'rgba(24,26,32,0.72)';
    ctx.font = `700 20px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(monthNames[m], labelX, ry + sqSize / 2 + 4);

    const days = byMonth[m];
    days.forEach((day, idx) => {
      const col = idx;
      const x = gridX + col * (sqSize + sqGap);
      ctx.fillStyle = levelColors[day.level];
      roundRect(ctx, x, ry + 4, sqSize, sqSize, 4);
      ctx.fill();
    });
  }

  // Bottom legend
  const ly = 1172;
  ctx.fillStyle = 'rgba(24,26,32,0.62)';
  ctx.font = `600 18px ${FONT_MONO}`;
  ctx.textBaseline = 'middle';
  ctx.fillText('LESS', 84, ly);
  levelColors.forEach((col, i) => {
    ctx.fillStyle = col;
    roundRect(ctx, 152 + i * 30, ly - 11, 22, 22, 4);
    ctx.fill();
  });
  ctx.fillStyle = 'rgba(24,26,32,0.62)';
  ctx.fillText('MORE', 316, ly);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#17264b';
  ctx.font = `700 22px ${FONT_MONO}`;
  ctx.fillText(`${snapshot.yearActivity.activeDays} DAYS STAMPED`, PAGE_W - 76, ly);

  return c;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
) {
  const words = text.split(/\s+/);
  let line = '';
  let cy = y;
  for (let i = 0; i < words.length; i += 1) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = words[i];
      cy += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) ctx.fillText(line, x, cy);
}
