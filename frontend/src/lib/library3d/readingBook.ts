import * as THREE from 'three';
import type { BookSpec } from './bookSpec';
import { disposeSurface, plainCloth, printFront } from './coverArt';
import { canvas } from './surfaces';

/** The book in the companion's hands. Its spine is the origin, pages face +Z and "up the page" is +Y. */
export const PAGE = { w: 0.19, h: 0.25, board: 0.006, half: 0.011 };
const ROWS = 14;

function printedPage(side: 'left' | 'right') {
  const c = canvas(256, 340);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f6f0e2';
  ctx.fillRect(0, 0, 256, 340);
  const shade = ctx.createLinearGradient(side === 'left' ? 256 : 0, 0, side === 'left' ? 170 : 86, 0);
  shade.addColorStop(0, 'rgba(70,55,35,0.4)');
  shade.addColorStop(1, 'rgba(70,55,35,0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 256, 340);
  // Lines of text too small to read, as they are at this distance
  ctx.fillStyle = 'rgba(48,44,40,0.62)';
  for (let y = 44, i = 0; y < 306; y += 13, i++) {
    const end = i % 6 === 5;
    if (i % 6 === 0 && i) y += 7;
    for (let x = 30; x < (end ? 130 : 222); ) {
      const w = 10 + ((x * 7 + y * 13 + (side === 'left' ? 5 : 0)) % 23);
      ctx.fillRect(x, y, Math.min(w, 226 - x), 3.6);
      x += w + 5;
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export class ReadingBook {
  readonly group = new THREE.Group();
  private halves: Record<'left' | 'right', THREE.Group>;
  private leaf: THREE.Mesh<THREE.PlaneGeometry>;
  private trash: { dispose(): void }[] = [];
  open = 0;

  constructor(spec: BookSpec) {
    const cloth = plainCloth(spec);
    const print = printFront({ ...spec, size: [PAGE.w + 0.01, PAGE.h + 0.014, 0.03] });
    const make = (s: typeof cloth) => new THREE.MeshStandardMaterial({ map: s.map, roughnessMap: s.orm, metalnessMap: s.orm, roughness: 1, metalness: 1, bumpMap: s.bump, bumpScale: 0.8 });
    const [clothMat, frontMat] = [make(cloth), make(print)];
    const edge = new THREE.MeshStandardMaterial({ color: '#e9dfc9', roughness: 0.95 });
    const [leftMap, rightMap] = [printedPage('left'), printedPage('right')];
    this.trash.push({ dispose: () => { disposeSurface(cloth); disposeSurface(print); } }, clothMat, frontMat, edge, leftMap, rightMap);
    const add = (g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], to: THREE.Object3D) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = mesh.receiveShadow = true;
      to.add(mesh);
      this.trash.push(g);
      return mesh;
    };
    const half = (side: 'left' | 'right') => {
      const s = side === 'left' ? -1 : 1;
      const g = new THREE.Group();
      const [bw, bh] = [PAGE.w + 0.01, PAGE.h + 0.014];
      // The outside of the left board is the front cover
      const outside = side === 'left' ? frontMat : clothMat;
      add(new THREE.BoxGeometry(bw, bh, PAGE.board), [clothMat, clothMat, clothMat, clothMat, clothMat, outside], g).position.set((s * bw) / 2, 0, PAGE.board / 2);
      const page = new THREE.MeshStandardMaterial({ map: side === 'left' ? leftMap : rightMap, roughness: 0.95 });
      this.trash.push(page);
      add(new THREE.BoxGeometry(PAGE.w, PAGE.h, PAGE.half), [edge, edge, edge, edge, page, edge], g).position.set((s * PAGE.w) / 2, 0, PAGE.board + PAGE.half / 2);
      this.group.add(g);
      return g;
    };
    this.halves = { left: half('left'), right: half('right') };
    const spine = add(new THREE.BoxGeometry(0.03, PAGE.h + 0.014, PAGE.board * 0.7), clothMat, this.group);
    spine.position.z = PAGE.board * 0.2;
    const leafMat = new THREE.MeshStandardMaterial({ map: rightMap, roughness: 0.95, side: THREE.DoubleSide });
    this.trash.push(leafMat);
    this.leaf = add(new THREE.PlaneGeometry(PAGE.w, PAGE.h, ROWS, 1), leafMat, this.group) as THREE.Mesh<THREE.PlaneGeometry>;
    this.leaf.visible = false;
    this.setOpen(0);
  }

  /** 0 shut, 1 lying open almost flat. */
  setOpen(open: number) {
    this.open = open;
    const fold = (1 - open) * (Math.PI / 2) + 0.1 * open;
    this.halves.right.rotation.y = -fold;
    this.halves.left.rotation.y = fold;
    const apart = (1 - open) * (PAGE.half + PAGE.board);
    this.halves.right.position.x = apart;
    this.halves.left.position.x = -apart;
  }

  /** Bends the turning leaf: 0 lies on the right, 1 on the left. */
  setLeaf(turn: number | null) {
    this.leaf.visible = turn !== null;
    if (turn === null) return;
    const pos = this.leaf.geometry.attributes.position;
    for (let i = 0; i <= ROWS; i++) {
      const p = this.leafPoint(turn, i / ROWS);
      pos.setXYZ(i, p.x, PAGE.h / 2, p.z);
      pos.setXYZ(i + ROWS + 1, p.x, -PAGE.h / 2, p.z);
    }
    pos.needsUpdate = true;
    this.leaf.geometry.computeVertexNormals();
  }

  /** A point of the turning leaf, from the spine (0) to its free edge (1). */
  leafPoint(turn: number, along: number) {
    const angle = 0.11 + turn * (Math.PI - 0.22);
    // The free edge is led by the fingers while the middle of the paper lags behind
    const bend = Math.sin(Math.PI * turn) * 0.95;
    const p = new THREE.Vector3(0, 0, PAGE.board + PAGE.half + 0.001);
    const steps = 14;
    for (let i = 0; i < Math.round(along * steps); i++) {
      const a = angle + bend * ((i + 0.5) / steps - 0.6);
      p.x += (Math.cos(a) * PAGE.w) / steps;
      p.z += (Math.sin(a) * PAGE.w) / steps;
    }
    return p;
  }

  /** Turns a point fixed to one half of the book into the book's own space. */
  onHalf(side: 'left' | 'right', p: THREE.Vector3) {
    const h = this.halves[side];
    return p.applyQuaternion(h.quaternion).add(h.position);
  }
  halfTurn(side: 'left' | 'right') { return this.halves[side].quaternion; }

  dispose() { this.trash.forEach((t) => t.dispose()); }
}
