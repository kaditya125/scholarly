import * as THREE from 'three';
import type { BookSpec } from './bookSpec';
import { DOT_EMBLEMS } from './dotEmblems';
import { canvas, grain } from './surfaces';

/**
 * Covers of the companion's pile: a set of contemporary hardbacks in matte colours with large plain type.
 * The titles are the student's own; the colours are chosen per place in the pile, so neighbours always
 * go together whatever the library holds.
 */
export interface Edition {
  cover: string;
  ink: string;
  /** The block at the foot of the spine, the head band and the ribbon. */
  accent: string;
}
export const EDITIONS = {
  cobalt: { cover: '#2540a0', ink: '#f7f5ee', accent: '#d5ee7d' },
  bone: { cover: '#efe8da', ink: '#1f2a5c', accent: '#d9603b' },
  burgundy: { cover: '#8c2740', ink: '#f8eee2', accent: '#efb9a6' },
  forest: { cover: '#1f6149', ink: '#f3f1e4', accent: '#f0c65a' },
  ink: { cover: '#2a2e3a', ink: '#f2f0ea', accent: '#d5ee7d' },
  clay: { cover: '#cf5c3a', ink: '#fff5e8', accent: '#2a2e3a' },
  lime: { cover: '#bfd760', ink: '#20301c', accent: '#1f6149' },
  sky: { cover: '#9dbfe3', ink: '#1f2a5c', accent: '#f7f5ee' },
} satisfies Record<string, Edition>;

export interface PrintedSurface { map: THREE.CanvasTexture }

const DISPLAY = '"Cover Anton", "Arial Narrow", "Noto Sans Devanagari", "Nirmala UI", sans-serif';
const SANS = 'Inter, "Noto Sans Devanagari", "Nirmala UI", system-ui, sans-serif';
let fonts: Promise<unknown> | null = null;
/** Text is drawn into pictures, so its fonts have to be there first. */
export const loadCoverFonts = () =>
  (fonts ??= Promise.all([
    new FontFace('Cover Anton', 'url(/fonts/anton-latin-400.woff2)').load().then((f) => document.fonts.add(f)).catch(() => {}),
    document.fonts.load('600 20px Inter').catch(() => {}),
  ]));

let pebbles: THREE.CanvasTexture | null = null;
/** The fine grain all covers share. */
export function coverGrain() {
  if (pebbles) return pebbles;
  pebbles = new THREE.CanvasTexture(grain('leather'));
  pebbles.wrapS = pebbles.wrapT = THREE.RepeatWrapping;
  pebbles.repeat.set(3, 3);
  pebbles.anisotropy = 8;
  return pebbles;
}

const sheet = (w: number, h: number, color: string) => {
  const g = canvas(w, h).getContext('2d')!;
  g.fillStyle = color;
  g.fillRect(0, 0, w, h);
  return g;
};
const finish = (g: CanvasRenderingContext2D): PrintedSurface => {
  const map = new THREE.CanvasTexture(g.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return { map };
};

/** The largest size at which a line fits; a line too long for the smallest size is cut short. */
function fitLine(g: CanvasRenderingContext2D, text: string, family: string, width: number, from: number, to: number) {
  g.font = `400 100px ${family}`;
  const size = Math.max(to, Math.min(from, (width / g.measureText(text).width) * 100));
  g.font = `400 ${size}px ${family}`;
  let shown = text;
  while (shown.length > 2 && g.measureText(shown).width > width) shown = `${shown.replace(/…$/, '').slice(0, -1).trimEnd()}…`;
  return { size, shown };
}

function dots(g: CanvasRenderingContext2D, spec: BookSpec, x: number, y: number, width: number, ink: string, accent: string) {
  const name = spec.kind === 'journal' ? 'notes' : spec.kind === 'archive' ? 'exam' : spec.motif === 'none' ? 'rays' : spec.motif;
  const rows = DOT_EMBLEMS[name];
  const pitch = width / rows[0].length;
  rows.forEach((row, r) => [...row].forEach((c, i) => {
    if (c === '.') return;
    g.fillStyle = c === 'o' ? accent : ink;
    g.beginPath();
    g.arc(x + (i + 0.5) * pitch, y + (r + 0.5) * pitch, pitch * 0.4, 0, 7);
    g.fill();
  }));
  return rows.length * pitch;
}

export function printFront(spec: BookSpec, ed: Edition): PrintedSurface {
  const w = 384;
  const h = Math.round((w * spec.size[1]) / spec.size[0]);
  const g = sheet(w, h, ed.cover);
  const m = w * 0.13;
  // The groove where the board bends open
  const hinge = g.createLinearGradient(w * 0.03, 0, w * 0.075, 0);
  hinge.addColorStop(0, 'rgba(0,0,0,0)');
  hinge.addColorStop(0.45, 'rgba(0,0,0,0.3)');
  hinge.addColorStop(0.7, 'rgba(255,255,255,0.16)');
  hinge.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = hinge;
  g.fillRect(0, 0, w * 0.08, h);
  g.textBaseline = 'alphabetic';
  g.fillStyle = ed.ink;
  const words = spec.title.toUpperCase().split(/\s+/);
  const half = Math.ceil(words.length / 2);
  const lines = spec.title.length > 11 && words.length > 1 ? [words.slice(0, half).join(' '), words.slice(half).join(' ')] : [words.join(' ')];
  let y = h * 0.06;
  for (const l of lines) {
    const { size, shown } = fitLine(g, l, DISPLAY, w * 0.79, 112, 26);
    y += size * 1.02;
    g.fillText(shown, m, y);
  }
  dots(g, spec, m, h * 0.42, w * 0.5, ed.ink, ed.accent);
  g.fillStyle = ed.accent;
  g.fillRect(m, h * 0.88, w * 0.79, 4);
  g.fillStyle = ed.ink;
  g.font = `600 19px ${SANS}`;
  g.fillText('Sadhya', m, h * 0.94);
  if (spec.footline) { g.textAlign = 'right'; g.fillText(spec.footline, m + w * 0.79, h * 0.94); }
  return finish(g);
}

/** Spine: a large title from the head, the number of books, and a block of accent colour at the foot. */
export function printSpine(spec: BookSpec, ed: Edition): PrintedSurface {
  const h = spec.size[1] > 1 ? 1024 : 512;
  const w = Math.max(64, Math.round((h * spec.size[2]) / spec.size[1]));
  const g = sheet(w, h, ed.cover);
  const block = Math.min(h * 0.09, w);
  g.fillStyle = ed.accent;
  g.fillRect(0, h - block, w, block);
  g.save();
  g.translate(w / 2, 0);
  g.rotate(Math.PI / 2);
  g.textBaseline = 'middle';
  g.fillStyle = ed.ink;
  const at = h * 0.045;
  const side = spec.footline && h > 1000 ? spec.footline : '';
  const { size, shown } = fitLine(g, spec.title.toUpperCase(), DISPLAY, h * (side ? 0.6 : 0.8) - at, w * 0.64, 18);
  g.fillText(shown, at, size * 0.05);
  if (side) {
    g.font = `600 ${Math.min(30, w * 0.24)}px ${SANS}`;
    g.textAlign = 'right';
    g.fillText(side, h - block - h * 0.03, 0);
  }
  g.restore();
  // Cloth pulled over the boards darkens towards both joints
  const round = g.createLinearGradient(0, 0, w, 0);
  round.addColorStop(0, 'rgba(0,0,0,0.26)');
  round.addColorStop(0.12, 'rgba(255,255,255,0.08)');
  round.addColorStop(0.88, 'rgba(0,0,0,0)');
  round.addColorStop(1, 'rgba(0,0,0,0.26)');
  g.fillStyle = round;
  g.fillRect(0, 0, w, h);
  return finish(g);
}

export const disposeSurface = (s: PrintedSurface) => s.map.dispose();
