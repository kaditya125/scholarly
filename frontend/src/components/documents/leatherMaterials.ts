import { useEffect, useState } from 'react';
import { DOT_EMBLEMS, type EmblemName } from '../../lib/library3d/dotEmblems';
import matTileUrl from '../../features/student-passport/assets/green-cutting-mat-tile.jpg';
import leatherUrl from '../../features/student-passport/assets/cobalt-leather-cover.jpg';

/**
 * The Student Passport's mat and leather, mixed once per colour into small ready pictures. The passport
 * card mixes them live with blend modes, which is fine for one card; with a shelf of them the browser
 * repeats that work for every cover and scrolling drops to a few frames a second.
 */
const pictures = new Map<string, Promise<HTMLImageElement>>();
const picture = (src: string) => {
  let p = pictures.get(src);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => { pictures.delete(src); reject(new Error('picture not loaded')); };
      img.src = src;
    });
    pictures.set(src, p);
  }
  return p;
};

const ready = new Map<string, string>();
const making = new Map<string, Promise<string>>();
function bake(key: string, w: number, h: number, type: string, draw: (g: CanvasRenderingContext2D) => Promise<void>) {
  let p = making.get(key);
  if (!p) {
    p = (async () => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      // Kept off the graphics card: reading a picture back from it stops the page
      await draw(c.getContext('2d', { willReadFrequently: true })!);
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, type, 0.9));
      if (!blob) throw new Error('picture not made');
      const url = `url("${URL.createObjectURL(blob)}")`;
      ready.set(key, url);
      return url;
    })();
    p.catch(() => making.delete(key));
    making.set(key, p);
  }
  return p;
}

/** An elliptical glow placed like a CSS radial-gradient: centre and radii in shares of the picture. */
function glow(g: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, color: string, reach: number) {
  const { width: w, height: h } = g.canvas;
  g.save();
  g.globalCompositeOperation = 'screen';
  g.translate(cx * w, cy * h);
  g.scale(rx * w, ry * h);
  const r = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  r.addColorStop(0, color);
  r.addColorStop(reach, 'rgba(0,0,0,0)');
  g.fillStyle = r;
  g.fillRect(-4, -4, 8, 8);
  g.restore();
}
function shade(g: CanvasRenderingContext2D, light: string, middle: number, dark: string) {
  const { width: w, height: h } = g.canvas;
  const l = g.createLinearGradient(0, 0, w, h);
  l.addColorStop(0, light);
  l.addColorStop(middle, 'rgba(128,128,128,0)');
  l.addColorStop(1, dark);
  g.fillStyle = l;
  g.fillRect(0, 0, w, h);
}

const MAT = 'mat';
const mat = () => bake(MAT, 480, 300, 'image/jpeg', async (g) => {
  const tile = await picture(matTileUrl);
  for (let x = 0; x < 480; x += 440) for (let y = 0; y < 300; y += 440) g.drawImage(tile, x, y, 440, 440);
  g.lineWidth = 1.4;
  g.strokeStyle = 'rgba(248,255,246,0.27)';
  g.beginPath();
  for (let x = 0; x <= 480; x += 48) { g.moveTo(x, 0); g.lineTo(x, 300); }
  for (let y = 0; y <= 300; y += 48) { g.moveTo(0, y); g.lineTo(480, y); }
  for (let x = 24; x < 480; x += 48) for (let y = 24; y < 300; y += 48) { g.moveTo(x - 3, y); g.lineTo(x + 3, y); g.moveTo(x, y - 3); g.lineTo(x, y + 3); }
  g.stroke();
  shade(g, 'rgba(248,255,240,0.08)', 0.44, 'rgba(14,42,22,0.32)');
  glow(g, 0.28, 0.24, 0.76, 0.7, 'rgba(250,255,242,0.24)', 0.76);
});

const leather = (color: string) => bake(color, 288, 354, 'image/jpeg', async (g) => {
  const hide = await picture(leatherUrl);
  const k = Math.max(288 / hide.width, 354 / hide.height);
  g.fillStyle = color;
  g.fillRect(0, 0, 288, 354);
  g.globalCompositeOperation = 'luminosity';
  g.drawImage(hide, 0, 0, hide.width * k, hide.height * k);
  g.globalCompositeOperation = 'source-over';
  shade(g, 'rgba(248,252,255,0.12)', 0.45, 'rgba(8,12,34,0.34)');
  glow(g, 0.22, 0.16, 0.8, 0.66, 'rgba(232,240,255,0.24)', 0.72);
  g.fillStyle = 'rgba(240,246,255,0.3)'; // the lit edge of the board
  g.fillRect(0, 0, 288, 2.4);
  g.fillRect(0, 0, 2.4, 354);
});

/** What a cover or a sticker throws on the mat. Live blurred shadows were the slowest part of a shelf. */
const shadow = () => bake('shadow', 140, 140, 'image/png', async (g) => {
  g.shadowColor = 'rgb(6,20,14)';
  g.shadowBlur = 20;
  g.shadowOffsetX = 1000;
  g.fillRect(20 - 1000, 20, 100, 100);
});

/** Leaves outside the window, already blurred: x, y, half width, half height and turn on a 280 by 180 field. */
const leaves = (key: string, list: number[][]) => bake(key, 280, 180, 'image/png', async (g) => {
  g.fillStyle = '#0a2018';
  g.shadowColor = '#0a2018';
  g.shadowBlur = 20;
  g.shadowOffsetX = 1000; // only the blurred shadow lands on the picture
  for (const [x, y, rx, ry, turn] of list) {
    g.beginPath();
    g.ellipse(x - 1000, y, rx, ry, (turn * Math.PI) / 180, 0, Math.PI * 2);
    g.fill();
  }
});
const left = () => leaves('leaves-left', [[18, 24, 34, 16, -32], [32, 78, 38, 18, 16], [14, 140, 44, 20, -22]]);
const right = () => leaves('leaves-right', [[256, 34, 40, 18, 24], [222, 86, 30, 14, -26], [252, 138, 46, 20, -14]]);

const emblem = (name: EmblemName) => {
  const rows = DOT_EMBLEMS[name];
  return bake(name, rows[0].length * 10, rows.length * 10, 'image/png', async (g) => {
    rows.forEach((row, y) => [...row].forEach((c, x) => {
      if (c === '.') return;
      const depth = (x + y) / 40;
      g.fillStyle = c === 'o' ? '#f3dfa2' : depth > 0.62 ? '#c9d3ee' : depth > 0.36 ? '#e6ebfb' : '#f7f9ff';
      g.beginPath();
      g.arc(x * 10 + 5, y * 10 + 5, 3.8, 0, Math.PI * 2);
      g.fill();
    }));
  });
};

export interface Materials { mat?: string; leather?: string; emblem?: string; shadow?: string; left?: string; right?: string }
const have = (color: string, name: EmblemName): Materials => ({
  mat: ready.get(MAT), leather: ready.get(color), emblem: ready.get(name), shadow: ready.get('shadow'), left: ready.get('leaves-left'), right: ready.get('leaves-right'),
});

/** Ready pictures as CSS images; until they are made the plain colours underneath show. */
export function useMaterials(color: string, name: EmblemName): Materials {
  const [materials, setMaterials] = useState(() => have(color, name));
  useEffect(() => {
    let gone = false;
    void Promise.allSettled([mat(), leather(color), emblem(name), shadow(), left(), right()]).then(() => { if (!gone) setMaterials(have(color, name)); });
    return () => { gone = true; };
  }, [color, name]);
  return materials;
}

const leafPictures = () => ({ left: ready.get('leaves-left'), right: ready.get('leaves-right') });
/** Only the leaves, for scenes that bring their own book. */
export function useLeaves() {
  const [pictures, setPictures] = useState(leafPictures);
  useEffect(() => {
    let gone = false;
    void Promise.allSettled([left(), right()]).then(() => { if (!gone) setPictures(leafPictures()); });
    return () => { gone = true; };
  }, []);
  return pictures;
}
