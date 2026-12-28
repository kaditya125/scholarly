import * as THREE from 'three';
import type { BookSpec } from './bookSpec';
import { disposeSurface, plainCloth, printFront, printSpine, type PrintedSurface } from './coverArt';
import { pageEdges } from './surfaces';

/**
 * A book as an object: two boards, a rounded spine and a block of pages. It stands upright, its front
 * faces +Z and its spine is on the left (-X); the origin is its centre.
 */
export interface BookModel {
  group: THREE.Group;
  /** Turned around the hinge to open the front cover. */
  cover: THREE.Group;
  dispose: () => void;
}

const flat = (w: number, h: number, r: number, depth: number, bevel: number) => {
  const x = w / 2 - bevel;
  const y = h / 2 - bevel;
  const s = new THREE.Shape();
  // Only the outer corners are rounded; the left side is the hinge
  s.moveTo(-x, -y);
  s.lineTo(x - r, -y);
  s.quadraticCurveTo(x, -y, x, -y + r);
  s.lineTo(x, y - r);
  s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x, y);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: depth - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 6 });
  g.translate(0, 0, -depth / 2 + bevel);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
  return g;
};

/** Extrudes an outline drawn in the X/Z plane upwards, centred on the origin. */
const upright = (outline: THREE.Shape, h: number, bevel: number) => {
  const g = new THREE.ExtrudeGeometry(outline, { depth: h - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 14 });
  g.translate(0, 0, -h / 2 + bevel);
  g.rotateX(-Math.PI / 2); // drawn y becomes -z, extrusion becomes +y
  return g;
};

const printed = (s: PrintedSurface, bumpScale: number) =>
  new THREE.MeshStandardMaterial({ map: s.map, roughnessMap: s.orm, metalnessMap: s.orm, roughness: 1, metalness: 1, bumpMap: s.bump, bumpScale });

export function buildBook(spec: BookSpec, photo?: HTMLImageElement | null): BookModel {
  const [w, h, d] = spec.size;
  const booklet = spec.kind === 'booklet';
  const journal = spec.kind === 'journal';
  const board = booklet ? 0.005 : journal ? 0.026 : 0.02;
  const lip = booklet ? 0 : 0.022;
  const radius = journal ? 0.055 : booklet ? 0.004 : 0.014;
  const bulge = booklet ? 0.004 : Math.min(0.05, d * 0.22);

  const front = printFront(spec, photo);
  const spine = printSpine(spec);
  const cloth = plainCloth(spec);
  const relief = journal ? 3.2 : booklet ? 0.3 : 1.6;
  const frontMat = printed(front, photo ? 0.1 : relief);
  const spineMat = printed(spine, relief);
  const clothMat = printed(cloth, relief);
  const edgeMat = new THREE.MeshStandardMaterial({ map: pageEdges(), roughness: 0.92 });
  const paperMat = new THREE.MeshStandardMaterial({ color: '#f3ecdc', roughness: 0.95 });
  const geometries: THREE.BufferGeometry[] = [];
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], parent: THREE.Object3D) => {
    geometries.push(g);
    const out = new THREE.Mesh(g, m);
    out.castShadow = out.receiveShadow = true;
    parent.add(out);
    return out;
  };

  const group = new THREE.Group();
  const cover = new THREE.Group();
  cover.position.set(-w / 2, 0, d / 2 - board);
  group.add(cover);
  const boardGeo = flat(w, h, radius, board, Math.min(0.006, board * 0.3));
  // Front of the board, then a paper lining on its inside
  mesh(boardGeo, frontMat, cover).position.set(w / 2, 0, board / 2);
  if (!booklet) {
    const lining = mesh(new THREE.PlaneGeometry(w - lip * 1.6, h - lip * 1.6), paperMat, cover);
    lining.rotation.y = Math.PI;
    lining.position.set(w / 2, 0, -0.0012);
  }
  const back = mesh(boardGeo, clothMat, group);
  back.position.set(0, 0, -d / 2 + board / 2);

  // Spine: a crescent wrapped around the back of the pages
  const crescent = new THREE.Shape();
  const half = d / 2 - 0.0005;
  crescent.moveTo(-w / 2 + 0.004, -half);
  crescent.bezierCurveTo(-w / 2 - bulge * 1.3, -half, -w / 2 - bulge * 1.3, half, -w / 2 + 0.004, half);
  crescent.lineTo(-w / 2 + 0.004, half - board);
  crescent.bezierCurveTo(-w / 2 - bulge * 1.3 + board, half - board, -w / 2 - bulge * 1.3 + board, -half + board, -w / 2 + 0.004, -half + board);
  crescent.closePath();
  const spineGeo = upright(crescent, h - 0.002, booklet ? 0 : 0.003);
  {
    const p = spineGeo.attributes.position;
    // Seen from outside, the front cover is on the right of the spine
    for (let i = 0; i < p.count; i++) spineGeo.attributes.uv.setXY(i, p.getZ(i) / d + 0.5, p.getY(i) / h + 0.5);
  }
  mesh(spineGeo, spineMat, group);

  // Pages: rounded at the back like the spine, hollow at the front like a real sewn block
  const pd = d / 2 - board;
  const px = w / 2 - lip;
  const hollow = booklet ? 0 : Math.min(0.022, pd * 0.25);
  const block = new THREE.Shape();
  block.moveTo(-w / 2 + 0.004, -pd);
  block.lineTo(px, -pd);
  block.quadraticCurveTo(px - hollow * 2, 0, px, pd);
  block.lineTo(-w / 2 + 0.004, pd);
  block.quadraticCurveTo(-w / 2 - bulge * 0.9, 0, -w / 2 + 0.004, -pd);
  const pages = upright(block, h - lip * 2, 0);
  {
    const p = pages.attributes.position;
    const n = pages.attributes.normal;
    for (let i = 0; i < p.count; i++) pages.attributes.uv.setXY(i, Math.abs(n.getY(i)) > 0.5 ? p.getX(i) : p.getY(i), p.getZ(i) * 4.6);
  }
  mesh(pages, edgeMat, group);
  const first = mesh(new THREE.PlaneGeometry(px + w / 2 - 0.01, h - lip * 2 - 0.002), paperMat, group);
  first.position.set((px - w / 2) / 2, 0, pd + 0.0006);

  const foil = new THREE.MeshStandardMaterial({ color: spec.foil, roughness: 0.6 });
  if (!booklet && d > 0.08) {
    // Striped cloth band where the pages meet the spine
    for (const side of [1, -1]) {
      const band = mesh(new THREE.CapsuleGeometry(0.009, d - board * 3.4, 3, 8), foil, group);
      band.rotation.x = Math.PI / 2;
      band.position.set(-w / 2 + 0.004 - bulge * 0.35, side * (h / 2 - lip + 0.004), 0);
    }
  }
  if (journal) {
    // The elastic that keeps a notebook shut
    const elasticMat = new THREE.MeshStandardMaterial({ color: '#1d1a18', roughness: 0.75 });
    const strap = mesh(new THREE.BoxGeometry(0.026, h + 0.008, 0.005), elasticMat, cover);
    strap.position.set(w * 0.885, 0, board + 0.002);
    strap.name = 'elastic';
  }
  if (booklet) {
    const steel = new THREE.MeshStandardMaterial({ color: '#c3c8cf', metalness: 1, roughness: 0.3 });
    for (const y of [0.24, -0.24]) {
      const staple = mesh(new THREE.CapsuleGeometry(0.0045, 0.055, 2, 6), steel, group);
      staple.position.set(-w / 2 + 0.03, y * h, d / 2 + 0.001);
    }
  }

  return {
    group,
    cover,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      group.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; m?.dispose(); });
      [front, spine, cloth].forEach(disposeSurface);
    },
  };
}
