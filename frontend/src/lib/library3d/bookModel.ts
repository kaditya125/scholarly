import * as THREE from 'three';
import type { BookSpec } from './bookSpec';
import { coverGrain, disposeSurface, printFront, printSpine, type Edition } from './coverArt';
import { pageEdges } from './surfaces';

/**
 * A book as an object: two boards, a square modern spine and a block of pages. It stands upright, its front
 * faces +Z and its spine is on the left (-X); the origin is its centre.
 */
export interface BookModel {
  group: THREE.Group;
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

export function buildBook(spec: BookSpec, ed: Edition): BookModel {
  const [w, h, d] = spec.size;
  const board = 0.016;
  const lip = 0.016;

  const front = printFront(spec, ed);
  const spine = printSpine(spec, ed);
  const bumpMap = coverGrain();
  const matte = (extra: THREE.MeshStandardMaterialParameters) =>
    new THREE.MeshStandardMaterial({ roughness: 0.58, bumpMap, bumpScale: 0.3, ...extra });
  const frontMat = matte({ map: front.map });
  const spineMat = matte({ map: spine.map });
  const coverMat = matte({ color: ed.cover });
  const edgeMat = new THREE.MeshStandardMaterial({ map: pageEdges(), roughness: 0.92 });
  const accentMat = new THREE.MeshStandardMaterial({ color: ed.accent, roughness: 0.7, side: THREE.DoubleSide });
  const materials = [frontMat, spineMat, coverMat, edgeMat, accentMat];
  const geometries: THREE.BufferGeometry[] = [];
  const group = new THREE.Group();
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => {
    geometries.push(g);
    const out = new THREE.Mesh(g, m);
    out.castShadow = out.receiveShadow = true;
    group.add(out);
    return out;
  };

  const boardGeo = flat(w, h, 0.012, board, 0.004);
  mesh(boardGeo, frontMat).position.z = d / 2 - board / 2;
  mesh(boardGeo, coverMat).position.z = -d / 2 + board / 2;

  // Spine: a flat back with softened corners, set a hair's breadth outside the boards
  const back = new THREE.Shape();
  const [x0, x1, half, r] = [-w / 2 - 0.007, -w / 2 + board, d / 2 - 0.0008, 0.012];
  back.moveTo(x1, -half);
  back.lineTo(x0 + r, -half);
  back.quadraticCurveTo(x0, -half, x0, -half + r);
  back.lineTo(x0, half - r);
  back.quadraticCurveTo(x0, half, x0 + r, half);
  back.lineTo(x1, half);
  back.closePath();
  const spineGeo = upright(back, h - 0.001, 0.003);
  {
    const p = spineGeo.attributes.position;
    // Seen from outside, the front cover is on the right of the spine
    for (let i = 0; i < p.count; i++) spineGeo.attributes.uv.setXY(i, p.getZ(i) / d + 0.5, p.getY(i) / h + 0.5);
  }
  mesh(spineGeo, spineMat);

  const pd = d / 2 - board;
  const pages = new THREE.BoxGeometry(w - lip - board, h - lip * 2, pd * 2);
  {
    const p = pages.attributes.position;
    const n = pages.attributes.normal;
    for (let i = 0; i < p.count; i++) pages.attributes.uv.setXY(i, Math.abs(n.getY(i)) > 0.5 ? p.getX(i) : p.getY(i), p.getZ(i) * 4.6);
  }
  mesh(pages, edgeMat).position.x = (board - lip) / 2;
  for (const side of [1, -1]) {
    const band = mesh(new THREE.CapsuleGeometry(0.006, pd * 2 - 0.012, 3, 8), accentMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(-w / 2 + board + 0.004, side * (h / 2 - lip + 0.002), 0);
  }
  if (h > 1) {
    // A ribbon that slips out of the pages and hangs over the edge
    const ribbon = new THREE.PlaneGeometry(0.03, 1, 1, 14);
    const p = ribbon.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const s = 0.5 - p.getY(i);
      const bend = Math.min(1, s / 0.45);
      const down = Math.max(0, s - 0.3) * 0.24;
      p.setXYZ(i, p.getX(i) + Math.sin(s * 5) * 0.012, -h / 2 + lip + 0.02 - bend * 0.055 - down * 0.12, -down);
    }
    ribbon.computeVertexNormals();
    mesh(ribbon, accentMat).position.x = w * 0.12;
  }

  return {
    group,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      [front, spine].forEach(disposeSurface);
    },
  };
}
