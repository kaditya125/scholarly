import * as THREE from 'three';
import type { OwlPose, OwlZone } from '../../lib/owlMotion';
import { lightOwl, loadOwl, type OwlMoment } from './owlModel';

export interface OwlStage {
  draw: (pose: OwlPose, moment: OwlMoment) => void;
  /** Which part is at this point of the window. */
  zoneAt: (clientX: number, clientY: number) => OwlZone;
  dispose: () => void;
}

interface Framing {
  reach: { left: number; right: number; top: number; bottom: number };
  stand: { x: number; y: number; scale: number };
  aspect: number;
}

const DISTANCE = 3.4;

/** Sets the owl up in its canvas so that it stands where the page wants it. */
export async function createOwlStage(canvas: HTMLCanvasElement, { reach, stand, aspect }: Framing): Promise<OwlStage> {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  try {
    const owl = await loadOwl();
    const scene = new THREE.Scene();
    lightOwl(scene);
    scene.add(owl.root);

    const tall = (1 + reach.top + reach.bottom) / stand.scale; // metres the canvas shows, top to bottom
    const wide = (1 + reach.left + reach.right) * (aspect / stand.scale);
    const camera = new THREE.PerspectiveCamera((2 * Math.atan(tall / 2 / DISTANCE) * 180) / Math.PI, wide / tall, 0.1, 20);
    const middle = (stand.y - (1 + reach.bottom - reach.top) / 2) / stand.scale;
    camera.position.set(0, middle + 0.25, DISTANCE);
    camera.lookAt(0, middle, 0);
    // The owl does not stand in the middle of the canvas: shift the film, not the camera, to keep it seen square on
    camera.updateMatrixWorld();
    const aside = (((1 + reach.right - reach.left) / 2 - stand.x) * aspect) / stand.scale;
    camera.setViewOffset(wide, tall, aside, 0, wide, tall);
    await renderer.compileAsync(scene, camera);

    const size = { w: 0, h: 0, dpr: 0 };
    const point = new THREE.Vector3();
    return {
      draw: (pose, moment) => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        if (w && h && (w !== size.w || h !== size.h || dpr !== size.dpr)) {
          Object.assign(size, { w, h, dpr });
          renderer.setPixelRatio(dpr);
          renderer.setSize(w, h, false);
        }
        owl.apply(pose, moment);
        renderer.render(scene, camera);
      },
      zoneAt: (clientX, clientY) => {
        const r = canvas.getBoundingClientRect();
        let best: OwlZone = 'belly';
        let least = Infinity;
        for (const spot of owl.spots) {
          spot.on.localToWorld(point.copy(spot.at)).project(camera);
          const dx = ((clientX - r.left) / r.width - (point.x + 1) / 2) * wide;
          const dy = ((clientY - r.top) / r.height - (1 - point.y) / 2) * tall;
          const away = Math.hypot(dx, dy) / spot.size;
          if (away < least) [least, best] = [away, spot.zone];
        }
        return best;
      },
      dispose: () => {
        owl.dispose();
        renderer.dispose();
      },
    };
  } catch (err) {
    renderer.dispose();
    throw err;
  }
}
