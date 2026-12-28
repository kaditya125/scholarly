import * as THREE from 'three';
import matTileUrl from '../../features/student-passport/assets/green-cutting-mat-tile.jpg';

/** Small tileable height maps for the materials a book is made of, drawn once and shared. */
type Grain = 'leather';
const grains = new Map<Grain, HTMLCanvasElement>();
const SIZE = 256;

const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

export function grain(kind: Grain): HTMLCanvasElement {
  const known = grains.get(kind);
  if (known) return known;
  const c = canvas(SIZE, SIZE);
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(SIZE, SIZE);
  const rnd = random(kind.length * 977);
  const put = (i: number, v: number) => {
    const b = Math.max(0, Math.min(255, v * 255));
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = b;
    img.data[i * 4 + 3] = 255;
  };
  // Pebbles: distance to the nearest two of a jittered, wrapping grid of points
  const n = 26;
  const cell = SIZE / n;
  const pts = Array.from({ length: n * n }, () => [rnd(), rnd(), 0.85 + rnd() * 0.3]);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const cx = Math.floor(x / cell);
      const cy = Math.floor(y / cell);
      let a = 9;
      let b = 9;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const p = pts[((cy + j + n) % n) * n + ((cx + i + n) % n)];
          const d = Math.hypot(cx + i + p[0] - x / cell, cy + j + p[1] - y / cell) * p[2];
          if (d < a) [a, b] = [d, a];
          else if (d < b) b = d;
        }
      put(y * SIZE + x, 0.25 + Math.min(1, (b - a) * 2.6) * 0.6 + (rnd() - 0.5) * 0.05);
    }
  ctx.putImageData(img, 0, 0);
  grains.set(kind, c);
  return c;
}

let edges: THREE.CanvasTexture | null = null;
/** The cut edge of a block of pages: hundreds of slightly uneven off-white lines. */
export function pageEdges() {
  if (edges) return edges;
  const c = canvas(256, 256);
  const ctx = c.getContext('2d')!;
  const rnd = random(41);
  ctx.fillStyle = '#efe6d2';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i++) {
    const shade = rnd();
    ctx.globalAlpha = 0.1 + rnd() * 0.32;
    ctx.fillStyle = shade < 0.5 ? '#a8987a' : shade < 0.62 ? '#7d6d52' : '#fffaf0';
    // A few leaves are cut a little short, so their line breaks off
    ctx.fillRect(rnd() < 0.2 ? rnd() * 200 : 0, i, rnd() < 0.2 ? 60 + rnd() * 160 : 256, 1);
  }
  edges = new THREE.CanvasTexture(c);
  edges.colorSpace = THREE.SRGBColorSpace;
  edges.wrapS = edges.wrapT = THREE.RepeatWrapping;
  edges.anisotropy = 8;
  return edges;
}

/** A blurred rectangle: the shadow of something box-shaped under a large soft lamp. */
export function softShadow(blur: number) {
  const c = canvas(128, 128);
  const ctx = c.getContext('2d')!;
  // Drawn out of view so that only its shadow lands on the canvas
  ctx.shadowColor = '#000';
  ctx.shadowBlur = blur;
  ctx.shadowOffsetX = 256;
  ctx.fillRect(-256 + 32, 32, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** The passport's green cutting mat as a real sheet lying under the books. Its top is the floor. */
export function cuttingMat() {
  const [w, d] = [2.95, 1.7];
  const shape = new THREE.Shape();
  const [x, y, r] = [w / 2, d / 2, 0.09];
  shape.moveTo(-x + r, -y);
  shape.lineTo(x - r, -y); shape.quadraticCurveTo(x, -y, x, -y + r);
  shape.lineTo(x, y - r); shape.quadraticCurveTo(x, y, x - r, y);
  shape.lineTo(-x + r, y); shape.quadraticCurveTo(-x, y, -x, y - r);
  shape.lineTo(-x, -y + r); shape.quadraticCurveTo(-x, -y, -x + r, -y);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.014, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 8 });
  const uv = geometry.attributes.uv;
  const at = geometry.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, at.getX(i) / w + 0.5, at.getY(i) / d + 0.5);

  const g = canvas(1024, 590).getContext('2d')!;
  const map = new THREE.CanvasTexture(g.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  g.scale(1024 / 1320, 590 / 700);
  const print = (tile?: HTMLImageElement) => {
    g.fillStyle = '#5c8b62';
    g.fillRect(0, 0, 1320, 700);
    if (tile) for (let a = 0; a < 1320; a += 440) for (let b = 0; b < 700; b += 440) g.drawImage(tile, a, b, 440, 440);
    g.strokeStyle = 'rgba(244,255,240,0.5)';
    g.lineWidth = 2;
    g.strokeRect(40, 40, 1240, 620);
    g.strokeStyle = 'rgba(244,255,240,0.3)';
    g.beginPath();
    for (let a = 102; a < 1280; a += 62) { g.moveTo(a, 40); g.lineTo(a, 660); }
    for (let b = 102; b < 660; b += 62) { g.moveTo(40, b); g.lineTo(1280, b); }
    g.stroke();
    map.needsUpdate = true;
  };
  print();
  const tile = new Image();
  tile.onload = () => print(tile);
  tile.src = matTileUrl;

  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.85, color: '#a2a6a2' });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0.22, -0.018, -0.2);
  mesh.receiveShadow = true;
  return { mesh, dispose: () => { tile.onload = null; geometry.dispose(); material.dispose(); map.dispose(); } };
}
