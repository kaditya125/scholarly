import { useEffect, useState } from 'react';
import { hash, type BookSpec } from '../../lib/library3d/bookSpec';
import { DOT_EMBLEMS } from '../../lib/library3d/dotEmblems';
import journalUrl from '../../assets/books/journal.webp';
import journalLight from '../../assets/books/journal-light.webp';
import journalShadow from '../../assets/books/journal-shadow.webp';
import notebookUrl from '../../assets/books/notebook.webp';
import notebookLight from '../../assets/books/notebook-light.webp';
import notebookShadow from '../../assets/books/notebook-shadow.webp';
import portfolioUrl from '../../assets/books/portfolio.webp';
import portfolioLight from '../../assets/books/portfolio-light.webp';
import portfolioShadow from '../../assets/books/portfolio-shadow.webp';

/**
 * Prints a document's own cover onto one of Sadhya's 3D books: notes become the Study Journal,
 * papers the Revision Notebook and an exam's archive the Document Portfolio.
 *
 * Each book was photographed once from its 3D model with bare covers. `base` holds what does not depend
 * on the colour (pages, ribbon, brass, shine). `light` stacks four grey pictures: how much light the
 * covers receive, where the front is, where the strap is, and the foil on the spine. A finished book is
 * base + light x cover, so any title and colour sits in the model's own light without running 3D.
 */
const W = 800;
const H = 500;
const PW = 512;
const PH = 680;

export type BookForm = 'journal' | 'notebook' | 'portfolio';

/** `map` takes a point of the picture to the cover's own coordinates; `face` outlines the front board. */
const GEOMETRY: Record<BookForm, { map: number[]; face: string }> = {
  journal: { map: [2.4209, -0.67832, -0.29269, 0.78831, 1.73411, -0.47823, -0.0, 0.44297, 1.0], face: '17.58% 19.59%, 54.66% 2.73%, 82.96% 63.84%, 37.72% 91.46%' },
  notebook: { map: [2.41755, -0.67205, -0.28026, 0.79318, 1.73616, -0.50079, 0.0, 0.44297, 1.0], face: '17.4% 20.89%, 54.73% 3.84%, 83.0% 65.14%, 37.47% 93.07%' },
  portfolio: { map: [2.4008, 0.97849, -1.03857, -0.71002, 1.79965, 0.14453, 0.0, 0.44297, 1.0], face: '40.09% 7.78%, 79.69% 23.41%, 63.44% 96.26%, 14.47% 70.63%' },
};
const PICTURES: Record<BookForm, [string, string]> = {
  journal: [journalUrl, journalLight],
  notebook: [notebookUrl, notebookLight], portfolio: [portfolioUrl, portfolioLight],
};
const SHADOWS: Record<BookForm, string> = { journal: journalShadow, notebook: notebookShadow, portfolio: portfolioShadow };

export function formOf(spec: BookSpec): BookForm {
  if (spec.kind === 'archive') return 'portfolio';
  if (spec.kind === 'booklet') return 'notebook';
  return 'journal';
}
export const shadowOf = (form: BookForm) => SHADOWS[form];
export const faceOf = (form: BookForm) => `polygon(${GEOMETRY[form].face})`;

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const css = (c: Rgb, k = 1) => `rgb(${c.map((v) => Math.round(Math.min(255, v * k))).join(',')})`;

const context = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d', { willReadFrequently: true })!;
};

interface Photo { base: Uint8ClampedArray; light: Uint8Array }
const photos = new Map<BookForm, Promise<Photo>>();
const picture = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error('picture not loaded'));
  img.src = src;
});
function photo(form: BookForm) {
  let p = photos.get(form);
  if (!p) {
    p = Promise.all(PICTURES[form].map(picture)).then(([base, light]) => {
      const a = context(W, H);
      a.drawImage(base, 0, 0);
      const b = context(W, H * 4);
      b.drawImage(light, 0, 0);
      const d = b.getImageData(0, 0, W, H * 4).data;
      const grey = new Uint8Array(W * H * 4);
      for (let i = 0; i < grey.length; i++) grey[i] = d[i * 4];
      return { base: a.getImageData(0, 0, W, H).data, light: grey };
    });
    p.catch(() => photos.delete(form));
    photos.set(form, p);
  }
  return p;
}

let lettering: Promise<unknown> | undefined;
const fonts = () => (lettering ??= (async () => {
  const anton = new FontFace('Cover Anton', "url('/fonts/anton-latin-400.woff2')");
  document.fonts.add(await anton.load());
})().catch(() => undefined));

const DISPLAY = '"Cover Anton", "Arial Narrow", "Nirmala UI", "Noto Sans Devanagari", sans-serif';
const SANS = 'Inter, "Nirmala UI", "Noto Sans Devanagari", system-ui, sans-serif';
const MONO = '"IBM Plex Mono", ui-monospace, monospace';
const LIME = '#d5ee7d';

/** Breaks a title into at most three lines and finds the largest size that fits the cover. */
function setTitle(g: CanvasRenderingContext2D, title: string, width: number, height: number) {
  const words = title.replace(/\s*·\s*/g, ' ').trim().toUpperCase().split(/\s+/);
  let best = { size: 0, lines: [title] };
  for (let n = 1; n <= Math.min(3, words.length); n++) {
    g.font = `400 100px ${DISPLAY}`;
    let lines: string[] = [];
    // narrowest column that still breaks into n lines
    for (let col = Math.max(...words.map((w) => g.measureText(w).width)); ; col *= 1.06) {
      lines = [];
      for (const w of words) {
        const last = lines[lines.length - 1];
        if (last !== undefined && g.measureText(`${last} ${w}`).width <= col) lines[lines.length - 1] = `${last} ${w}`;
        else lines.push(w);
      }
      if (lines.length <= n) break;
    }
    const wide = Math.max(...lines.map((l) => g.measureText(l).width));
    const size = Math.min(84, (width / wide) * 100, height / (lines.length * 1.1));
    if (size > best.size * 1.08) best = { size, lines };
  }
  return best;
}

type Dot = 'foil' | 'sun' | null;
/** The three emblems of the originals: twin peaks under a sun, a compass, and peaks inside a ring. */
function originalDots(kind: 'peaks' | 'compass' | 'seal'): Dot[][] {
  const [cols, rows] = [31, 27];
  return Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c): Dot => {
    const x = (c - 15) / 15.5;
    const y = (r - 13) / 13.5;
    if (kind === 'peaks') {
      const [u, v] = [(c + 0.5) / cols, (r + 0.5) / rows];
      if (Math.hypot((u - 0.72) * cols, (v - 0.21) * rows) <= 3) return 'sun';
      const peak = (v >= 0.3 && v <= 0.88 && Math.abs(u - 0.34) <= (v - 0.27) * 0.56) || (v >= 0.49 && v <= 0.88 && Math.abs(u - 0.65) <= (v - 0.46) * 0.49);
      return peak && Math.hypot((u - 0.355) * 1.12, v - 0.87) >= 0.195 ? 'foil' : null;
    }
    const ring = Math.hypot(x, y);
    if (ring > 0.87 && ring <= 1.02) return 'foil';
    if (kind === 'compass') {
      const [ax, ay] = [Math.abs(x), Math.abs(y)];
      const star = ax / 0.2 + ay / 0.82 <= 1 || ax / 0.62 + ay / 0.24 <= 1 || ax + ay <= 0.3;
      return star || (r === 13 && ring < 0.9) ? 'foil' : null;
    }
    if (Math.hypot(c - 20, r - 8.5) <= 2.7) return 'sun';
    return y > -0.28 && y < 0.42 && Math.abs(x + 0.1) <= (y + 0.3) * 0.62 ? 'foil' : null;
  }));
}

function printDots(g: CanvasRenderingContext2D, dots: Dot[][], cx: number, cy: number, width: number, height: number, ink: string, deep: string, sun: string) {
  const pitch = Math.min(width / dots[0].length, height / dots.length);
  const x0 = cx - (dots[0].length * pitch) / 2 + pitch / 2;
  const y0 = cy - (dots.length * pitch) / 2 + pitch / 2;
  dots.forEach((row, r) => row.forEach((dot, c) => {
    if (!dot) return;
    const [x, y] = [x0 + c * pitch, y0 + r * pitch];
    g.fillStyle = 'rgba(0,0,0,0.36)';
    g.beginPath();
    g.arc(x + 0.8, y + 1.4, pitch * 0.4, 0, 7);
    g.fill();
    g.fillStyle = dot === 'sun' ? sun : r / dots.length > 0.62 ? deep : ink;
    g.beginPath();
    g.arc(x, y, pitch * 0.4, 0, 7);
    g.fill();
  }));
}

/** The flat front cover, exactly as it would leave the printer. */
function flatCover(spec: BookSpec, form: BookForm, color: Rgb) {
  const g = context(PW, PH);
  const bg = g.createLinearGradient(0, 0, PW, PH);
  bg.addColorStop(0, css(color, 1.22));
  bg.addColorStop(0.48, css(color));
  bg.addColorStop(1, css(color, 0.74));
  g.fillStyle = bg;
  g.fillRect(0, 0, PW, PH);

  const framed = form !== 'notebook';
  const [ink, deep] = framed ? ['#f3dc9c', '#d3ad5c'] : ['#f6f8ff', '#c6d0ea'];
  const joint = g.createLinearGradient(37, 0, 58, 0);
  joint.addColorStop(0, 'rgba(0,0,0,0)');
  joint.addColorStop(0.44, 'rgba(0,0,0,0.5)');
  joint.addColorStop(0.6, 'rgba(255,255,255,0.2)');
  joint.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = joint;
  g.fillRect(37, 0, 21, PH);

  const cx = PW / 2 + 15;
  if (framed) {
    g.strokeStyle = 'rgba(243,220,156,0.5)';
    g.lineWidth = 2;
    g.setLineDash([9, 6]);
    g.beginPath();
    g.roundRect(60, 20, PW - 80, PH - 40, 16);
    g.stroke();
    g.setLineDash([]);
    g.strokeStyle = 'rgba(243,220,156,0.75)';
    g.beginPath();
    g.roundRect(70, 64, PW - 100, PH - 128, 7);
    g.stroke();
  }
  let emblemInk = ink;
  let emblemDeep = deep;
  let sun = LIME;
  if (form === 'notebook') {
    g.fillStyle = '#f4f0e6';
    g.fillRect(0, 226, PW, 246);
    g.fillStyle = '#c6df4e';
    g.fillRect(0, 220, PW, 7);
    g.fillRect(0, 471, PW, 5);
    g.fillStyle = 'rgba(0,0,0,0.2)';
    g.fillRect(0, 476, PW, 4);
    emblemInk = css(color, 0.95);
    emblemDeep = css(color, 0.72);
    sun = '#b3cf3c';
  }

  const answers = spec.kind === 'booklet' && /answer|solution/i.test(spec.overline ?? '');
  const own = answers ? 'key' as const : null;
  const dots: Dot[][] = own
    ? DOT_EMBLEMS[own].map((row) => [...row].map((c) => (c === '.' ? null : c === 'o' ? 'sun' : 'foil')))
    : originalDots(form === 'journal' ? 'compass' : form === 'portfolio' ? 'seal' : 'peaks');
  printDots(g, dots, cx, form === 'notebook' ? 346 : 372, own ? 268 : 246, form === 'notebook' ? 196 : 222, emblemInk, emblemDeep, sun);

  const corner = { journal: 'NOTES', portfolio: 'ARCHIVE', notebook: spec.footline ?? 'PYQ' }[form];
  g.fillStyle = ink;
  g.textBaseline = 'middle';
  g.font = `700 17px ${SANS}`;
  g.textAlign = 'left';
  g.fillText('SADHYA', 72, 42);
  g.textAlign = 'right';
  g.fillText(corner.toUpperCase(), PW - 34, 42);

  g.textAlign = 'center';
  const top = framed ? 78 : 66;
  const room = (form === 'notebook' ? 212 : 246) - top;
  const { size, lines } = setTitle(g, spec.title, form === 'journal' ? 292 : framed ? 372 : 404, room);
  g.font = `400 ${size}px ${DISPLAY}`;
  const tx = form === 'journal' ? 236 : cx; // clear of the elastic strap
  const first = top + (room - (lines.length - 1) * size * 1.1) / 2;
  lines.forEach((l, i) => {
    g.fillStyle = 'rgba(0,0,0,0.34)';
    g.fillText(l, tx + 1.5, first + i * size * 1.1 + 2.5);
    g.fillStyle = ink;
    g.fillText(l, tx, first + i * size * 1.1);
  });

  const [small, line] = {
    journal: ['FIELD NOTES', 'STUDY JOURNAL'],
    portfolio: [spec.footline ?? 'PREVIOUS YEARS', 'QUESTION PAPERS'],
    notebook: ['PREVIOUS YEAR', spec.overline ?? 'QUESTION PAPER'],
  }[form];
  g.fillStyle = ink;
  g.font = `600 15px ${MONO}`;
  g.fillText(small.toUpperCase(), cx, 556);
  g.font = `700 22px ${SANS}`;
  g.fillText(line.toUpperCase(), cx, 584, 372);
  return g.getImageData(0, 0, PW, PH).data;
}

async function press(spec: BookSpec) {
  const form = formOf(spec);
  const [{ base, light }] = await Promise.all([photo(form), fonts()]);
  const color = rgb(spec.kind === 'booklet' ? spec.foil : spec.color).map((v) => v * 1.12) as Rgb;
  const flat = flatCover(spec, form, color);
  const gold = form !== 'notebook' ? [243, 220, 156] : [238, 243, 255];
  const g = context(W, H);
  const out = g.createImageData(W, H);
  const o = out.data;
  const m = GEOMETRY[form].map;
  const N = W * H;
  for (let y = 0, i = 0; y < H; y++) {
    const fy = (y + 0.5) / H;
    for (let x = 0; x < W; x++, i++) {
      const p = i * 4;
      const alpha = base[p + 3];
      if (!alpha) continue;
      o[p + 3] = alpha;
      const lit = light[i] / 255;
      const front = light[i + N] / 255;
      const strap = light[i + 2 * N] / 255;
      const spine = light[i + 3 * N] / 255;
      let q = 0;
      let a = 0;
      let b = 0;
      if (front > 0) {
        const fx = (x + 0.5) / W;
        const k = m[6] * fx + m[7] * fy + m[8];
        const u = Math.min(PW - 1.01, Math.max(0, ((m[0] * fx + m[1] * fy + m[2]) / k) * PW - 0.5));
        const v = Math.min(PH - 1.01, Math.max(0, ((m[3] * fx + m[4] * fy + m[5]) / k) * PH - 0.5));
        q = ((v | 0) * PW + (u | 0)) * 4;
        a = u % 1;
        b = v % 1;
      }
      for (let c = 0; c < 3; c++) {
        let t = color[c] * (1 - spine) + gold[c] * spine;
        if (strap > 0) t += (color[c] * 0.8 + 62 - t) * strap;
        if (front > 0) {
          const r = q + PW * 4;
          const print = (flat[q + c] * (1 - a) + flat[q + 4 + c] * a) * (1 - b) + (flat[r + c] * (1 - a) + flat[r + 4 + c] * a) * b;
          t += (print - t) * front;
        }
        o[p + c] = base[p + c] + lit * t * 1.12;
      }
    }
  }
  g.putImageData(out, 0, 0);
  const blob = await new Promise<Blob | null>((r) => g.canvas.toBlob(r, 'image/webp', 0.9));
  if (!blob) throw new Error('cover not made');
  return URL.createObjectURL(blob);
}

const KEEP = 180;
const shelf = new Map<string, { url: string; users: number }>();
const pending = new Map<string, Promise<string>>();
/** One cover at a time with a breath between them, so the page stays free to scroll. */
let line: Promise<unknown> = Promise.resolve();
const breath = () => new Promise<void>((r) => { window.setTimeout(r, 0); });

function order(spec: BookSpec, wanted: () => boolean) {
  let p = pending.get(spec.key);
  if (!p) {
    p = line.then(breath).then(async () => {
      if (!wanted()) throw new Error('no longer needed');
      const url = await press(spec);
      shelf.set(spec.key, { url, users: 0 });
      for (const [key, book] of shelf) {
        if (shelf.size <= KEEP) break;
        if (book.users || key === spec.key) continue;
        URL.revokeObjectURL(book.url);
        shelf.delete(key);
      }
      return url;
    });
    line = p.catch(() => undefined);
    pending.set(spec.key, p);
    p.then(() => pending.delete(spec.key), () => pending.delete(spec.key));
  }
  return p;
}

/** The finished picture of a document's book, or undefined while it is being printed. */
export function useCover(spec: BookSpec) {
  const [url, setUrl] = useState(() => shelf.get(spec.key)?.url);
  useEffect(() => {
    let on = true;
    let held: { users: number } | undefined;
    const take = () => {
      const book = shelf.get(spec.key);
      if (!on || !book || held) return !!book;
      held = book;
      book.users++;
      setUrl(book.url);
      return true;
    };
    const ask = (again: boolean) => {
      if (take()) return;
      order(spec, () => on).then(take, () => { if (on && again) ask(false); });
    };
    ask(true);
    return () => { on = false; if (held) held.users--; };
  }, [spec.key]);
  return url;
}

/** Which way a book's loose sticker peeks out, and other small differences between neighbours. */
export const seedOf = (spec: BookSpec) => hash(spec.title + spec.kind);
