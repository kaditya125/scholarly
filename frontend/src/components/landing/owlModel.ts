import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { OwlPose, OwlZone } from '../../lib/owlMotion';

// ?v= makes returning browsers fetch a replaced model instead of a cached one; bump it with the file.
const MODEL_URL = '/models/sadhya-owl.glb?v=1';
const RAD = Math.PI / 180;

/**
 * The model stands with its wings half open. These turn the owl's left wing in against its side;
 * the right one mirrors them. Shoulder, elbow, wrist; degrees about x, y, z.
 */
const FOLDED = [[24, -52, -30], [6, -8, -10], [10, -6, -10]].map(([x, y, z]) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x * RAD, y * RAD, z * RAD, 'ZXY')));
const OPEN = new THREE.Quaternion();

/** Soft-tissue movement the bones cannot make: breathing, fluffed feathers, brows and cheeks. */
const SOFT = `
  vec3 op = position * uUnpack.w + uUnpack.xyz;
  vec3 on = normalize(normal);
  float ax = abs(op.x);
  float trunk = 1. - smoothstep(.2, .25, ax);
  float legs = smoothstep(.08, .16, op.y);
  vec3 od = on * trunk * legs * (uSoft.x * .007 * exp(-pow((op.y - .3) / .13, 2.)) + uSoft.y * (.02 - .008 * smoothstep(.5, .6, op.y)) * (1. - smoothstep(.2, .3, op.z) * smoothstep(.5, .56, op.y)));
  float face = smoothstep(.2, .27, op.z) * smoothstep(.5, .56, op.y);
  float inner = face * exp(-pow((ax - .05) / .034, 2.) - pow((op.y - .668) / .034, 2.));
  float outer = face * exp(-pow((ax - .115) / .04, 2.) - pow((op.y - .69) / .034, 2.));
  od.y += .020 * uFace.x * (inner + outer) + .020 * uFace.y * (inner - .8 * outer);
  od.z += .010 * max(0., -uFace.y) * inner;
  float cheek = smoothstep(.17, .24, op.z) * exp(-pow((ax - .105) / .05, 2.) - pow((op.y - .525) / .042, 2.));
  od += uFace.z * cheek * vec3(sign(op.x) * .006, .017, .008);
  transformed += od / uUnpack.w;
`;

export interface OwlMoment {
  breath: number; // -1..1
  blink: number; // 0..1
  /** Turns the eyeballs ahead of the head, in degrees. */
  gazeX: number;
  gazeY: number;
}

export interface OwlModel {
  root: THREE.Object3D;
  apply: (pose: OwlPose, moment: OwlMoment) => void;
  /** Middles of the parts one can touch, and how big each is, in metres. */
  spots: { zone: OwlZone; on: THREE.Object3D; at: THREE.Vector3; size: number }[];
  dispose: () => void;
}

export async function loadOwl(): Promise<OwlModel> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const { scene } = await loader.loadAsync(MODEL_URL);

  const get = (name: string) => {
    const o = scene.getObjectByName(name);
    if (!o) throw new Error(`Owl model has no ${name}`);
    return o;
  };
  const rest = new Map<THREE.Object3D, THREE.Vector3>();
  const bone = (name: string) => {
    const b = get(name);
    rest.set(b, b.position.clone());
    return b;
  };
  const b = {
    root: bone('Root'), body: bone('Body'), chest: bone('Chest'), neck: bone('Neck'), head: bone('Head'), tail: bone('Tail'), jaw: bone('Jaw'),
    foot: [bone('Foot_L'), bone('Foot_R')], tuft: [bone('Tuft_L'), bone('Tuft_R')],
    wing: ['L', 'R'].map((s) => ['WingA_', 'WingB_', 'WingC_'].map((n) => bone(n + s))),
  };
  const eyes = ['L', 'R'].map((s) => ({ ball: get(`Ball_${s}`), pupil: get(`Pupil_${s}`), upper: get(`LidU_${s}`), lower: get(`LidL_${s}`) }));

  const skinned = scene.getObjectByProperty('isSkinnedMesh', true) as THREE.SkinnedMesh;
  skinned.frustumCulled = false;
  // Positions are stored compressed; this is how to read them in model space
  scene.updateMatrixWorld(true);
  const first = skinned.skeleton.bones[0];
  const unpack = first.matrixWorld.clone().multiply(skinned.skeleton.boneInverses[0]);
  const at = new THREE.Vector3().setFromMatrixPosition(unpack);
  const uniforms = {
    uUnpack: { value: new THREE.Vector4(at.x, at.y, at.z, unpack.elements[0]) },
    uSoft: { value: new THREE.Vector2() },
    uFace: { value: new THREE.Vector3() },
  };
  const feathers = skinned.material as THREE.MeshStandardMaterial;
  feathers.normalScale.set(0.8, 0.8);
  if (feathers.map) feathers.map.anisotropy = 4;
  feathers.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uUnpack; uniform vec2 uSoft; uniform vec3 uFace;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SOFT}`);
  };

  const clamp01 = (v: number) => Math.min(1.1, Math.max(0, v));
  const euler = new THREE.Euler();
  const q = new THREE.Quaternion();
  const turn = (o: THREE.Object3D, x: number, y: number, z: number) => o.rotation.set(x * RAD, y * RAD, z * RAD, 'YXZ');
  const move = (o: THREE.Object3D, x: number, y: number, z: number) => {
    const r = rest.get(o)!;
    o.position.set(r.x + x / 100, r.y + y / 100, r.z + z / 100);
  };
  const wing = (bones: THREE.Object3D[], side: 1 | -1, open: number, raise: number, wrist: number) => {
    bones.forEach((o, i) => {
      o.quaternion.copy(FOLDED[i]).slerp(OPEN, clamp01(open));
      euler.set(0, 0, (i === 0 ? raise : wrist * (i === 1 ? 0.45 : 0.75)) * RAD);
      o.quaternion.premultiply(q.setFromEuler(euler));
      if (side < 0) {
        o.quaternion.y *= -1;
        o.quaternion.z *= -1;
      }
    });
  };

  return {
    root: scene,
    apply: (p, { breath, blink, gazeX, gazeY }) => {
      move(b.root, p.shiftX, p.lift, 0);
      turn(b.root, 0, p.turn, 0);
      move(b.body, p.sway * 0.12, -p.crouch, 0);
      turn(b.body, p.lean * 0.7, 0, -p.sway * 0.6);
      turn(b.chest, p.lean * 0.3 - breath * 0.35, p.yaw * 0.08, -p.sway * 0.4);
      // The neck takes a share of every head turn, so the feathers twist instead of tearing
      move(b.neck, 0, p.neck * 0.5, 0);
      turn(b.neck, p.pitch * 0.25, p.yaw * 0.32, -p.roll * 0.25);
      move(b.head, 0, p.neck * 0.5 + breath * 0.12, p.pitch > 0 ? p.pitch * 0.05 : 0);
      turn(b.head, p.pitch * 0.75 - p.lean * 0.6, p.yaw * 0.6, -p.roll * 0.75 + p.sway * 0.6);
      turn(b.tail, p.tail, p.tailYaw, 0);
      b.foot.forEach((f, i) => {
        const step = i === 0 ? p.stepL : p.stepR;
        move(f, 0, step, 0);
        turn(f, step * 6 + (p.lift > 0.5 ? Math.min(28, p.lift * 3) : 0), 0, 0);
      });
      b.tuft.forEach((o, i) => turn(o, -p.tuft * 13, 0, (i === 0 ? -1 : 1) * p.tuft * -11));
      wing(b.wing[0], 1, p.openL, p.raiseL, p.wristL);
      wing(b.wing[1], -1, p.openR, p.raiseR, p.wristR);
      // Shut, the lower beak hides behind the hook of the upper one
      const open = clamp01(p.beak);
      turn(b.jaw, open * 46, 0, 0);
      b.jaw.scale.setScalar(0.6 + open * 0.85);
      eyes.forEach((e, i) => {
        const shut = Math.max(p.lidU, blink, i === 0 ? p.wink : 0);
        e.upper.rotation.x = -(54 - 64 * Math.min(1, shut)) * RAD;
        e.lower.rotation.x = Math.min(56 - 44 * Math.min(1, shut), 56 - 50 * Math.min(1, Math.max(p.lidL, i === 0 ? p.wink : 0))) * RAD;
        const wide = Math.min(1.5, Math.max(0.45, 1 + p.pupil));
        e.pupil.scale.set(wide, wide, 1);
        e.ball.rotation.set(gazeY * RAD, gazeX * RAD, 0);
      });
      uniforms.uSoft.value.set(breath, p.puff);
      uniforms.uFace.value.set(p.brow, p.browTilt, p.cheek);
    },
    spots: [
      { zone: 'head', on: b.head, at: new THREE.Vector3(0, 0.1, 0.06), size: 0.19 },
      { zone: 'belly', on: b.chest, at: new THREE.Vector3(0, -0.12, 0.1), size: 0.17 },
      ...b.foot.map((on) => ({ zone: 'feet' as const, on, at: new THREE.Vector3(0, -0.03, 0.04), size: 0.09 })),
      ...b.wing.flatMap((bones) => bones.slice(1).map((on) => ({ zone: 'wing' as const, on, at: new THREE.Vector3(), size: 0.1 }))),
    ],
    dispose: () => {
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.geometry.dispose();
        for (const mat of [m.material].flat() as THREE.MeshStandardMaterial[]) {
          mat.map?.dispose();
          mat.normalMap?.dispose();
          mat.dispose();
        }
      });
      skinned.skeleton.dispose();
    },
  };
}

export function lightOwl(scene: THREE.Scene) {
  scene.add(new THREE.HemisphereLight('#ffffff', '#d8c7ae', 1.5));
  for (const [x, y, z, power, colour] of [[-1.6, 2.4, 3, 2.1, '#fff6ea'], [2.6, 1.2, 2, 0.8, '#e6efff'], [0.5, 2.2, -3, 1.5, '#ffffff']] as const) {
    const light = new THREE.DirectionalLight(colour, power);
    light.position.set(x, y, z);
    scene.add(light);
  }
}
