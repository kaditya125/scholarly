import * as THREE from 'three';
import type { BookSpec, Motif } from './bookSpec';
import { canvas, grain } from './surfaces';

/** Colour, foil and relief of one printed surface. */
export interface PrintedSurface {
  map: THREE.CanvasTexture;
  /** Green: roughness. Blue: metal, where the foil is. */
  orm: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
}

const SERIF = '"Library Serif", "Noto Serif Devanagari", "Nirmala UI", Georgia, serif';
const SANS = 'Inter, "Noto Sans Devanagari", "Nirmala UI", system-ui, sans-serif';
let fonts: Promise<unknown> | null = null;
/** Text is drawn into pictures, so its fonts have to be there first. */
export const loadCoverFonts = () =>
  (fonts ??= Promise.all([
    new FontFace('Library Serif', 'url(/fonts/instrument-serif-latin-400.woff2)').load().then((f) => document.fonts.add(f)).catch(() => {}),
    document.fonts.load('600 20px Inter').catch(() => {}),
  ]));

/** Everything is drawn three times: as colour, as shine and as relief. */
class Press {
  readonly layers: CanvasRenderingContext2D[];
  constructor(readonly w: number, readonly h: number, spec: BookSpec, tile: number) {
    this.layers = [0, 1, 2].map(() => canvas(w, h).getContext('2d')!);
    const [color, orm, bump] = this.layers;
    color.fillStyle = spec.color;
    color.fillRect(0, 0, w, h);
    const kind = spec.kind === 'journal' ? 'leather' : spec.kind === 'booklet' ? 'paper' : 'linen';
    const cloth = (ctx: CanvasRenderingContext2D, alpha: number, mode: GlobalCompositeOperation) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.globalCompositeOperation = mode;
      ctx.fillStyle = ctx.createPattern(grain(kind), 'repeat')!;
      ctx.scale(tile / 256, tile / 256);
      ctx.fillRect(0, 0, (w * 256) / tile, (h * 256) / tile);
      ctx.restore();
    };
    // Dye settles unevenly in the grain and wears off along the edges
    cloth(color, kind === 'paper' ? 0.1 : 0.3, 'overlay');
    const wear = color.createRadialGradient(w * 0.42, h * 0.4, w * 0.2, w * 0.5, h * 0.5, h * 0.78);
    wear.addColorStop(0, 'rgba(255,255,255,0.06)');
    wear.addColorStop(1, 'rgba(0,0,0,0.2)');
    color.fillStyle = wear;
    color.fillRect(0, 0, w, h);
    orm.fillStyle = kind === 'leather' ? 'rgb(0,122,0)' : kind === 'paper' ? 'rgb(0,190,0)' : 'rgb(0,205,0)';
    orm.fillRect(0, 0, w, h);
    cloth(bump, 1, 'source-over');
  }
  /** Stamps a shape in foil: shiny, and pressed into the cloth. */
  foil(style: string, draw: (ctx: CanvasRenderingContext2D) => void, metal = true) {
    const inks = [style, metal ? 'rgb(0,92,205)' : 'rgb(0,165,0)', 'rgb(38,38,38)'];
    this.layers.forEach((ctx, i) => {
      ctx.save();
      ctx.fillStyle = ctx.strokeStyle = inks[i];
      if (i === 2) ctx.globalAlpha = 0.85;
      draw(ctx);
      ctx.restore();
    });
  }
  finish(): PrintedSurface {
    const [map, orm, bump] = this.layers.map((ctx, i) => {
      const t = new THREE.CanvasTexture(ctx.canvas);
      if (i === 0) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      return t;
    });
    return { map, orm, bump };
  }
}

/** Breaks a title into lines and finds the largest size at which it fits. */
export function fitTitle(ctx: CanvasRenderingContext2D, text: string, font: (px: number) => string, width: number, maxLines: number, from: number, to: number) {
  const words = text.trim().split(/\s+/);
  for (let px = from; ; px -= 2) {
    ctx.font = font(px);
    const lines: string[] = [];
    let line = '';
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > width) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
    const fits = lines.length <= maxLines && lines.every((l) => ctx.measureText(l).width <= width);
    if (fits || px <= to) {
      const shown = lines.slice(0, maxLines).map((l) => {
        let s = l;
        while (s.length > 1 && ctx.measureText(s).width > width) s = s.slice(0, -1);
        return s === l ? l : `${s.slice(0, -1).trimEnd()}…`;
      });
      if (lines.length > maxLines && !shown[maxLines - 1].endsWith('…')) shown[maxLines - 1] += '…';
      return { px, lines: shown };
    }
  }
}

const TAU = Math.PI * 2;
/** Line ornaments, drawn within a circle of radius r around the origin. */
function motif(ctx: CanvasRenderingContext2D, kind: Motif, r: number) {
  ctx.lineWidth = r * 0.028;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const ring = (radius: number, x = 0, y = 0) => { ctx.beginPath(); ctx.arc(x, y, radius, 0, TAU); ctx.stroke(); };
  const dot = (x: number, y: number, radius = r * 0.05) => { ctx.beginPath(); ctx.arc(x, y, radius, 0, TAU); ctx.fill(); };
  const line = (...p: number[]) => { ctx.beginPath(); ctx.moveTo(p[0] * r, p[1] * r); for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i] * r, p[i + 1] * r); ctx.stroke(); };
  const letter = (s: string, font: string) => {
    ring(r); ring(r * 0.93);
    ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    const m = ctx.measureText(s);
    ctx.fillText(s, 0, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  };
  switch (kind) {
    case 'orbits':
      for (let i = 0; i < 3; i++) {
        ctx.save(); ctx.rotate((i * Math.PI) / 3); ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.36, 0, 0, TAU); ctx.stroke();
        dot(r * Math.cos(0.7 + i), r * 0.36 * Math.sin(0.7 + i)); ctx.restore();
      }
      dot(0, 0, r * 0.12); ring(r * 0.18);
      break;
    case 'lattice': {
      const s = r * 0.36;
      const hex = (x: number, y: number) => { ctx.beginPath(); for (let i = 0; i <= 6; i++) { const a = (i * Math.PI) / 3 + Math.PI / 6; ctx.lineTo(x + s * Math.cos(a), y + s * Math.sin(a)); } ctx.stroke(); };
      hex(0, 0);
      for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; hex(Math.cos(a) * s * Math.sqrt(3), Math.sin(a) * s * Math.sqrt(3)); }
      for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3 + Math.PI / 6; dot(s * Math.cos(a), s * Math.sin(a)); }
      break;
    }
    case 'helix': {
      const x = (t: number, side: number) => Math.sin(t * Math.PI * 1.5) * 0.42 * side;
      for (const side of [1, -1]) { ctx.beginPath(); for (let t = -1; t <= 1.001; t += 0.05) ctx.lineTo(x(t, side) * r, t * r); ctx.stroke(); }
      for (let t = -0.95; t < 1; t += 0.13) if (Math.abs(x(t, 1)) > 0.08) { line(x(t, 1), t, x(t, -1), t); dot(x(t, 1) * r, t * r, r * 0.035); dot(x(t, -1) * r, t * r, r * 0.035); }
      break;
    }
    case 'circles':
      for (let i = 0; i < 6; i++) ring(r / 2, (Math.cos((i * TAU) / 6) * r) / 2, (Math.sin((i * TAU) / 6) * r) / 2);
      ring(r); ring(r / 2);
      for (const o of [0, Math.PI]) { ctx.beginPath(); for (let i = 0; i <= 3; i++) ctx.lineTo(r * Math.sin(o + (i * TAU) / 3), -r * Math.cos(o + (i * TAU) / 3)); ctx.stroke(); }
      break;
    case 'flask':
      line(-0.22, -0.9, 0.22, -0.9); line(-0.14, -0.9, -0.14, -0.25, -0.66, 0.68, -0.56, 0.84, 0.56, 0.84, 0.66, 0.68, 0.14, -0.25, 0.14, -0.9);
      ctx.beginPath(); ctx.moveTo(-r * 0.44, r * 0.28); ctx.quadraticCurveTo(-r * 0.15, r * 0.12, 0, r * 0.28); ctx.quadraticCurveTo(r * 0.2, r * 0.44, r * 0.44, r * 0.28); ctx.stroke();
      dot(-r * 0.15, r * 0.55, r * 0.07); dot(r * 0.2, r * 0.62, r * 0.05); ring(r * 0.06, r * 0.02, -r * 0.05);
      break;
    case 'globe':
      ring(r * 0.95);
      for (const k of [0.3, 0.68]) { ctx.beginPath(); ctx.ellipse(0, 0, r * 0.95 * k, r * 0.95, 0, 0, TAU); ctx.stroke(); }
      line(0, -0.95, 0, 0.95); for (const y of [-0.55, 0, 0.55]) { const w = Math.sqrt(0.9025 - y * y); line(-w, y, w, y); }
      break;
    case 'columns':
      line(-0.95, -0.5, 0, -0.98, 0.95, -0.5, -0.95, -0.5); line(-0.85, -0.38, 0.85, -0.38);
      for (const x of [-0.7, -0.35, 0, 0.35, 0.7]) { line(x - 0.07, -0.3, x - 0.07, 0.62); line(x + 0.07, -0.3, x + 0.07, 0.62); }
      line(-0.88, 0.7, 0.88, 0.7); line(-1, 0.84, 1, 0.84);
      break;
    case 'scales':
      line(0, -0.9, 0, 0.8); line(-0.35, 0.82, 0.35, 0.82); line(-0.75, -0.6, 0.75, -0.6); dot(0, -r * 0.92, r * 0.07);
      for (const s of [-0.75, 0.75]) { line(s, -0.6, s - 0.28, 0.1); line(s, -0.6, s + 0.28, 0.1); ctx.beginPath(); ctx.arc(s * r, 0.1 * r, 0.28 * r, 0, Math.PI); ctx.closePath(); ctx.stroke(); }
      break;
    case 'curve':
      line(-0.9, -0.85, -0.9, 0.8, 0.95, 0.8);
      [0.25, 0.42, 0.36, 0.62, 0.9].forEach((h, i) => { ctx.strokeRect((-0.72 + i * 0.33) * r, (0.8 - h) * r, 0.17 * r, h * r); });
      ctx.beginPath(); ctx.moveTo(-0.72 * r, 0.3 * r); ctx.bezierCurveTo(-0.1 * r, 0.25 * r, 0.2 * r, -0.2 * r, 0.85 * r, -0.75 * r); ctx.stroke(); dot(0.85 * r, -0.75 * r);
      break;
    case 'letter-a': letter('Aa', `${r * 1.0}px ${SERIF}`); break;
    case 'letter-hi': letter('अ', `${r * 1.05}px "Noto Serif Devanagari", "Nirmala UI", "Kohinoor Devanagari", serif`); break;
    case 'leaf':
      ctx.beginPath(); ctx.moveTo(0, -r); ctx.bezierCurveTo(r * 0.95, -r * 0.4, r * 0.6, r * 0.55, 0, r * 0.65); ctx.bezierCurveTo(-r * 0.6, r * 0.55, -r * 0.95, -r * 0.4, 0, -r); ctx.stroke();
      line(0, -0.85, 0, 1); for (let i = 0; i < 5; i++) { const y = 0.45 - i * 0.24; const w = 0.5 - i * 0.07; line(0, y, w, y - 0.24); line(0, y, -w, y - 0.24); }
      break;
    case 'rays':
      ring(r * 0.3);
      for (let i = 0; i < 24; i++) { const a = (i * TAU) / 24; const l = i % 2 ? 0.74 : 0.98; line(Math.cos(a) * 0.42, Math.sin(a) * 0.42, Math.cos(a) * l, Math.sin(a) * l); }
      break;
  }
}

const spaced = (ctx: CanvasRenderingContext2D, px: number) => { try { ctx.letterSpacing = `${px}px`; } catch { /* older browsers: normal spacing */ } };

/** Exam volumes are half-bound: darker leather over the spine and the corners. */
function leatherPart(p: Press, draw: (ctx: CanvasRenderingContext2D) => void) {
  const [color, orm, bump] = p.layers;
  color.save(); color.globalAlpha = 0.62; color.fillStyle = '#17110d'; color.shadowColor = 'rgba(0,0,0,0.6)'; color.shadowBlur = 5; draw(color); color.restore();
  orm.save(); orm.fillStyle = 'rgb(0,120,0)'; draw(orm); orm.restore();
  bump.save(); bump.fillStyle = bump.createPattern(grain('leather'), 'repeat')!; draw(bump); bump.restore();
}

function frontLayout(p: Press, spec: BookSpec) {
  const { w, h } = p;
  const cx = w * 0.52; // the hinge takes a strip on the left
  const center = (ctx: CanvasRenderingContext2D) => { ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; };
  const caps = (text: string, y: number, px: number, color: string, metal: boolean) =>
    p.foil(color, (ctx) => {
      center(ctx); let size = px;
      do { ctx.font = `600 ${size}px ${SANS}`; spaced(ctx, size * 0.16); size -= 1; } while (ctx.measureText(text.toUpperCase()).width > w * 0.74 && size > 10);
      ctx.fillText(text.toUpperCase(), cx, y);
    }, metal);
  const title = (text: string, y: number, width: number, lines: number, from: number, color: string, metal: boolean, family = SERIF) => {
    const fit = fitTitle(p.layers[0], text, (px) => `${px}px ${family}`, width, lines, from, 26);
    const step = fit.px * 1.02;
    p.foil(color, (ctx) => {
      center(ctx); ctx.font = `${fit.px}px ${family}`;
      // The serif is a light one; a hairline around it keeps it readable at the size of a thumbnail
      ctx.lineWidth = fit.px * (metal ? 0.018 : 0.035); ctx.lineJoin = 'round';
      fit.lines.forEach((l, i) => { const at = y + (i - (fit.lines.length - 1) / 2) * step + fit.px * 0.34; ctx.fillText(l, cx, at); ctx.strokeText(l, cx, at); });
    }, metal);
  };
  const frame = (inset: number, width: number, radius = 6) =>
    p.foil(spec.foil, (ctx) => { ctx.lineWidth = width; ctx.beginPath(); ctx.roundRect(cx - w / 2 + inset + w * 0.035, inset, w - inset * 2 - w * 0.07, h - inset * 2, radius); ctx.stroke(); });

  if (spec.kind === 'journal') {
    frame(w * 0.07, 2.2, 10);
    title(spec.title, h * 0.4, w * 0.66, 4, 78, spec.foil, true);
    p.foil(spec.foil, (ctx) => { ctx.fillRect(cx - w * 0.07, h * 0.665, w * 0.14, 2.4); });
    p.foil(spec.foil, (ctx) => { ctx.translate(cx, h * 0.8); motif(ctx, 'rays', w * 0.06); });
  } else if (spec.kind === 'archive') {
    leatherPart(p, (ctx) => {
      const c = w * 0.17;
      ctx.beginPath(); ctx.rect(0, 0, w * 0.13, h);
      ctx.moveTo(w - c, 0); ctx.lineTo(w, 0); ctx.lineTo(w, c); ctx.closePath();
      ctx.moveTo(w - c, h); ctx.lineTo(w, h); ctx.lineTo(w, h - c); ctx.closePath(); ctx.fill();
    });
    // A paper label pasted onto the cloth
    const lw = w * 0.7, lh = h * 0.4, lx = cx - lw / 2, ly = h * 0.15;
    p.layers.forEach((ctx, i) => {
      ctx.save();
      if (i === 0) { ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 7; ctx.shadowOffsetY = 2; }
      ctx.fillStyle = ['#f0e8d5', 'rgb(0,215,0)', 'rgb(205,205,205)'][i];
      ctx.beginPath(); ctx.roundRect(lx, ly, lw, lh, 5); ctx.fill(); ctx.restore();
      if (i === 0) { ctx.strokeStyle = spec.color; ctx.lineWidth = 2.4; ctx.strokeRect(lx + 13, ly + 13, lw - 26, lh - 26); ctx.lineWidth = 0.9; ctx.strokeRect(lx + 18, ly + 18, lw - 36, lh - 36); }
    });
    if (spec.overline) caps(spec.overline, ly + lh * 0.22, 22, spec.color, false);
    title(spec.title, ly + lh * 0.52, lw * 0.8, 3, 74, '#2b2622', false);
    if (spec.footline) caps(spec.footline, ly + lh * 0.86, 26, spec.color, false);
  } else if (spec.kind === 'booklet') {
    p.foil(spec.foil, (ctx) => { ctx.fillRect(w * 0.1, h * 0.08, w * 0.82, 9); ctx.fillRect(w * 0.1, h * 0.105, w * 0.82, 1.6); }, false);
    if (spec.overline) caps(spec.overline, h * 0.185, 28, '#4a443a', false);
    title(spec.title, h * 0.42, w * 0.8, 5, 72, '#24211d', false);
    if (spec.footline) p.foil(spec.foil, (ctx) => { center(ctx); ctx.font = `92px ${SERIF}`; ctx.fillText(spec.footline!, cx, h * 0.8); }, false);
    p.foil(spec.foil, (ctx) => { ctx.fillRect(w * 0.1, h * 0.9, w * 0.82, 1.6); }, false);
  } else {
    frame(w * 0.055, 2.4); frame(w * 0.072, 1);
    if (spec.overline) caps(spec.overline, h * 0.14, 27, spec.foil, true);
    title(spec.title, h * (spec.overline ? 0.265 : 0.21), w * 0.76, 3, 94, spec.foil, true);
    p.foil(spec.foil, (ctx) => { ctx.translate(cx, h * 0.59); motif(ctx, spec.motif, w * 0.235); });
    if (spec.footline) caps(spec.footline, h * 0.9, 28, spec.foil, true);
  }
}

export function printFront(spec: BookSpec, photo?: HTMLImageElement | null): PrintedSurface {
  const w = 560;
  const h = Math.round((w * spec.size[1]) / spec.size[0]);
  const p = new Press(w, h, spec, spec.kind === 'journal' ? 150 : 256);
  if (photo) {
    // The real cover, printed edge to edge on a smooth laminated board
    const [color, orm, bump] = p.layers;
    const scale = Math.max(w / photo.naturalWidth, h / photo.naturalHeight);
    color.drawImage(photo, (w - photo.naturalWidth * scale) / 2, 0, photo.naturalWidth * scale, photo.naturalHeight * scale);
    orm.fillStyle = 'rgb(0,88,0)'; orm.fillRect(0, 0, w, h);
    bump.fillStyle = 'rgb(128,128,128)'; bump.fillRect(0, 0, w, h);
  } else frontLayout(p, spec);
  // The board bends here when the book is opened, so it is worn a little
  const hinge = p.layers[0].createLinearGradient(0, 0, w * 0.075, 0);
  hinge.addColorStop(0, 'rgba(0,0,0,0.28)'); hinge.addColorStop(0.45, 'rgba(0,0,0,0.02)'); hinge.addColorStop(0.62, 'rgba(0,0,0,0.24)'); hinge.addColorStop(0.8, 'rgba(255,255,255,0.12)'); hinge.addColorStop(1, 'rgba(0,0,0,0)');
  p.layers[0].fillStyle = hinge; p.layers[0].fillRect(0, 0, w * 0.075, h);
  return p.finish();
}

/** Spine: the title reads from top to bottom, as on English-language books. */
export function printSpine(spec: BookSpec): PrintedSurface {
  const h = 760;
  const w = Math.max(56, Math.round((h * spec.size[2] * 1.25) / spec.size[1]));
  const p = new Press(w, h, spec, spec.kind === 'journal' ? 150 : 256);
  const ink = spec.foil;
  if (spec.kind === 'archive') leatherPart(p, (ctx) => ctx.fillRect(0, 0, w, h));
  const metal = spec.kind !== 'booklet';
  if (spec.size[2] > 0.06) {
    const fit = fitTitle(p.layers[0], spec.title, (px) => `${px}px ${SERIF}`, h * 0.6, 1, Math.min(58, w * 0.52), 15);
    p.foil(ink, (ctx) => { ctx.translate(w / 2, h * 0.46); ctx.rotate(Math.PI / 2); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `${fit.px}px ${SERIF}`; ctx.fillText(fit.lines[0], 0, 0); }, metal);
    for (const y of [0.07, 0.085, 0.83, 0.845]) p.foil(ink, (ctx) => ctx.fillRect(0, h * y, w, y === 0.085 || y === 0.83 ? 1.4 : 3), metal);
    if (spec.motif !== 'none' && w > 70) p.foil(ink, (ctx) => { ctx.translate(w / 2, h * 0.91); motif(ctx, spec.motif, Math.min(w * 0.26, 34)); }, metal);
  }
  return p.finish();
}

/** Plain cloth for the back, the inside and the turn-ins. */
export function plainCloth(spec: BookSpec): PrintedSurface {
  return new Press(256, 256, spec, 256).finish();
}
export const disposeSurface = (s: PrintedSurface) => { s.map.dispose(); s.orm.dispose(); s.bump.dispose(); };
