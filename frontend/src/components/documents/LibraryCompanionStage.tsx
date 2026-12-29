import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { COMPANION_MODELS, type CompanionId } from '../dashboard/StudentMascotStage';
import type { BookSpec } from '../../lib/library3d/bookSpec';
import { prepareScene } from '../../lib/library3d/prepare';
import { cuttingMat, softShadow } from '../../lib/library3d/surfaces';
import { LibraryDirector } from '../../lib/library3d/libraryDirector';
import type { StoryState } from '../../lib/library3d/libraryStory';
import type { Emotion } from '../../lib/companion/emotions';

/** What the page can ask of the companion while it reads. */
export interface LibraryCompanionHandle {
  feel: (emotion: Emotion) => void;
  sleep: (asleep: boolean) => void;
  /** The pointer, in pixels on the screen; null when there is nothing to look at. */
  notice: (point: { x: number; y: number } | null) => void;
  /** Its head and body on the screen, in pixels from the corner of the stage, for taps and the bubble. */
  place: () => { x: number; y: number; width: number; height: number } | null;
}

export interface LibraryCompanionStageProps {
  handle?: React.MutableRefObject<LibraryCompanionHandle | null>;
  companion: CompanionId;
  isDark: boolean;
  /** Real documents whose covers the pile wears. */
  books: BookSpec[];
  /** Stops drawing while the stage is out of sight. */
  active: boolean;
  /** Starts with the companion already reading, for someone who has seen the way up. */
  settled?: boolean;
  /** One quiet picture of the companion reading, for people who prefer no motion. */
  still?: boolean;
  onState?: (state: StoryState) => void;
  onReady?: () => void;
  /** For tests and still pictures: shows one moment instead of playing. */
  moment?: number;
}

/**
 * In the male model part of the hair at the back of the head is tied to the chest, so it stretches when
 * the head turns or nods. Ties everything above the neck to the head instead, in a copy of the mesh.
 */
function looseHairFollowsHead(mesh: THREE.SkinnedMesh) {
  const names = mesh.skeleton.bones.map((b) => b.name);
  const [head, chest] = [names.indexOf('Head'), names.indexOf('Chest')];
  if (head < 0 || chest < 0) return;
  const neck = mesh.skeleton.bones[head].getWorldPosition(new THREE.Vector3()).y;
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  const [index, weight] = [skinIndex.clone(), skinWeight.clone()];
  const v = new THREE.Vector3();
  let changed = false;
  for (let i = 0; i < position.count; i++) {
    let onChest = 0;
    for (let c = 0; c < 4; c++) if (skinIndex.getComponent(i, c) === chest) onChest += skinWeight.getComponent(i, c);
    if (onChest < 0.01) continue;
    mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
    if (v.y < neck + 0.012) continue;
    index.setXYZW(i, head, 0, 0, 0);
    weight.setXYZW(i, 1, 0, 0, 0);
    changed = true;
  }
  if (!changed) return;
  const geometry = mesh.geometry.clone();
  geometry.setAttribute('skinIndex', index);
  geometry.setAttribute('skinWeight', weight);
  mesh.geometry = geometry;
}

/** Three soft lamps in a grey room, for reflections. Unlit planes, because a lit room took a second to compile. */
function studio() {
  const room = new THREE.Scene();
  room.background = new THREE.Color(0.62, 0.62, 0.62);
  const plane = new THREE.PlaneGeometry(1, 1);
  const lamps: [number, number, number, number, number, number][] = [[-3, 4, 3, 4, 4, 5], [3, 2, 2, 3, 3, 2], [0, 5, -3, 5, 2, 4]];
  const paints = lamps.map(([x, y, z, w, h, power]) => {
    const paint = new THREE.MeshBasicMaterial({ color: new THREE.Color(power, power, power), side: THREE.DoubleSide });
    const lamp = new THREE.Mesh(plane, paint);
    lamp.position.set(x, y, z);
    lamp.scale.set(w, h, 1);
    lamp.lookAt(0, 0, 0);
    room.add(lamp);
    return paint;
  });
  return { room, dispose: () => { plane.dispose(); paints.forEach((p) => p.dispose()); } };
}

function Scene({ companion, isDark, books, settled, still, onPrepared, onState, onReady, moment, handle }: Omit<LibraryCompanionStageProps, 'active'> & { onPrepared: () => void }) {
  const { gl, scene, camera, size } = useThree();
  const model = useGLTF(COMPANION_MODELS[companion]);
  const callbacks = useRef({ onState, onReady });
  callbacks.current = { onState, onReady };

  const director = useMemo(() => {
    const actor = cloneSkinned(model.scene) as THREE.Group;
    actor.updateWorldMatrix(true, true);
    actor.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      if ((mesh as THREE.SkinnedMesh).isSkinnedMesh && /^Sadhya/.test(mesh.name)) looseHairFollowsHead(mesh as THREE.SkinnedMesh);
      mesh.frustumCulled = false;
      const decal = /logo|patch/i.test(mesh.name);
      mesh.castShadow = !decal;
      mesh.receiveShadow = !decal;
      const list = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((m) => {
        const c = m.clone() as THREE.MeshStandardMaterial;
        if (decal) Object.assign(c, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, alphaTest: 0.02 });
        return c;
      });
      mesh.material = Array.isArray(mesh.material) ? list : list[0];
    });
    return new LibraryDirector(actor, model.animations, books, books[Math.min(5, books.length - 1)]);
    // The set is built once per companion; new data must not restart the story
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model]);

  useEffect(() => () => {
    director.dispose();
    director.actor.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      (Array.isArray(m) ? m : m ? [m] : []).forEach((x) => x.dispose());
    });
  }, [director]);

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const lamps = studio();
    const env = pmrem.fromScene(lamps.room, 0.05).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.34;
    lamps.dispose();
    pmrem.dispose();
    return () => { scene.environment = null; env.dispose(); };
  }, [gl, scene]);

  const shade = useMemo(() => {
    const map = softShadow(26);
    const make = (w: number, d: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map, color: '#0b1220', transparent: true, depthWrite: false, toneMapped: false }));
      m.rotation.x = -Math.PI / 2;
      m.scale.set(w, d, 1);
      return m;
    };
    const pile = make(0.98, 0.86);
    pile.position.set(-0.36, 0.002, 0.02);
    const small = make(0.44, 0.52);
    small.position.set(0.99, 0.002, -0.58);
    const feet = make(0.42, 0.34);
    feet.position.y = 0.003;
    return { map, pile, small, feet };
  }, []);
  const mat = useMemo(cuttingMat, []);
  useEffect(() => mat.dispose, [mat]);

  useEffect(() => () => {
    shade.map.dispose();
    [shade.pile, shade.small, shade.feet].forEach((m) => { m.geometry.dispose(); m.material.dispose(); });
  }, [shade]);

  // Frames the whole mat: the pile on the left, the way in on the right
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const aspect = size.width / size.height;
    // High enough for the companion on the pile, wide enough for the whole mat
    const height = Math.max(2.24, 3.25 / aspect);
    const dist = height / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)));
    const x = 0.22;
    cam.position.set(x, 0.8 + dist * 0.2, dist * 0.98);
    cam.lookAt(x, 0.8, 0);
    cam.updateProjectionMatrix();
  }, [camera, size]);

  // The graphics card gets the materials ready on the side; drawing before that would freeze the page
  const prepared = useRef(onPrepared);
  prepared.current = onPrepared;
  useEffect(() => {
    let gone = false;
    let release = () => {};
    prepareScene(gl, scene, camera, () => gone)
      .then((r) => { if (gone) r(); else release = r; }, () => {})
      .then(() => { if (!gone) prepared.current(); });
    return () => { gone = true; release(); };
  }, [gl, scene, camera, director]);

  useEffect(() => {
    if (!handle) return;
    const ray = new THREE.Vector3();
    const project = (v: THREE.Vector3) => {
      v.project(camera);
      return { x: (v.x * 0.5 + 0.5) * size.width, y: (0.5 - v.y * 0.5) * size.height };
    };
    handle.current = {
      feel: (emotion) => director.feel(emotion),
      sleep: (asleep) => director.sleep(asleep),
      notice: (point) => {
        if (!point) return director.notice(null);
        const r = gl.domElement.getBoundingClientRect();
        // A point in the air between the companion and the glass, under the pointer
        ray.set(((point.x - r.left) / r.width) * 2 - 1, 1 - ((point.y - r.top) / r.height) * 2, 0.5).unproject(camera).sub(camera.position).normalize();
        director.notice(camera.position.clone().addScaledVector(ray, (camera.position.z - 1.5) / Math.max(0.2, -ray.z)));
      },
      place: () => {
        if (!ready.current) return null;
        const head = project(director.headAt().add(new THREE.Vector3(0, 0.24, 0)));
        const hips = project(director.weightAt().add(new THREE.Vector3(0, -0.12, 0)));
        const height = hips.y - head.y;
        return { x: (head.x + hips.x) / 2, y: head.y, width: height * 0.85, height };
      },
    };
    return () => { handle.current = null; };
  }, [handle, director, camera, size, gl]);

  const clock = useRef(settled || still ? director.walkSeconds + 20 : 0);
  const last = useRef<StoryState | null>(null);
  const ready = useRef(false);
  /** Tells when the graphics card has really finished the first drawings, before anyone sees the stage. */
  const drawn = useRef<WebGLSync | null>(null);
  const frames = useRef(0);
  const hidden = useRef(0);
  useFrame((_, delta) => {
    // After a pause or a slow frame carry on from the same pose instead of jumping ahead
    const dt = Math.min(delta, 1 / 20);
    if (moment !== undefined) clock.current = moment;
    else if (ready.current && !still) clock.current += dt * director.pace;
    director.update(clock.current, dt, camera.position);
    gl.toneMappingExposure = isDark ? 1.08 : 1.12;
    // Drawn even before coming in: the first drawing is the slow one, and nobody is watching yet
    director.actor.visible = !ready.current || director.presence > 0.01;
    const at = director.weightAt();
    shade.feet.position.x = at.x;
    shade.feet.position.z = at.z;
    const onFloor = 1 - THREE.MathUtils.smoothstep(0.75 - at.x, 0.35, 0.65);
    shade.feet.material.opacity = (isDark ? 0.6 : 0.3) * onFloor * director.presence;
    shade.pile.material.opacity = shade.small.material.opacity = isDark ? 0.8 : 0.62;
    if (last.current !== director.state) {
      last.current = director.state;
      callbacks.current.onState?.(director.state);
    }
    if (!ready.current) {
      hidden.current += delta;
      const gl2 = gl.getContext() as WebGL2RenderingContext;
      if (++frames.current === 3) {
        drawn.current = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl2.flush();
      }
      const finished = drawn.current && gl2.getSyncParameter(drawn.current, gl2.SYNC_STATUS) === gl2.SIGNALED;
      if (!finished && hidden.current < 4) return;
      if (drawn.current) gl2.deleteSync(drawn.current);
      ready.current = true;
      callbacks.current.onReady?.();
    }
  });

  return (
    <>
      <hemisphereLight args={['#ffffff', isDark ? '#475569' : '#dbe4f0', 0.95]} />
      <directionalLight position={[0, 1.4, 4.2]} intensity={0.75} color="#fff9f2" />
      <directionalLight
        position={[-1.6, 4.2, 3]}
        intensity={1.75}
        color="#fff6ea"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-radius={4}
        shadow-bias={-0.0008}
        shadow-normalBias={0.014}
        shadow-camera-left={-2}
        shadow-camera-right={2}
        shadow-camera-top={2}
        shadow-camera-bottom={-2}
        shadow-camera-near={1}
        shadow-camera-far={9}
      />
      <directionalLight position={[2.6, 1.9, 1.4]} intensity={0.6} color="#dbe8ff" />
      <directionalLight position={[0.4, 2.3, -3]} intensity={0.7} color="#eaf2ff" />
      <primitive object={mat.mesh} />
      <primitive object={shade.pile} />
      <primitive object={shade.small} />
      <primitive object={shade.feet} />
      <primitive object={director.set} />
    </>
  );
}

/** The companion among its books: comes in, climbs the pile, sits down and reads. */
export default function LibraryCompanionStage({ active, ...scene }: LibraryCompanionStageProps) {
  const [prepared, setPrepared] = useState(false);
  return (
    <Canvas
      shadows={{ type: THREE.PCFShadowMap }}
      frameloop={active && prepared ? 'always' : 'never'}
      dpr={[1, 1.75]}
      camera={{ fov: 24, near: 0.5, far: 20, position: [0, 1.6, 4.6] }}
      gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
      style={{ width: '100%', height: '100%', pointerEvents: 'none' }}
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0);
        // Before anything is compiled: reading back compiler logs waits for the graphics card
        gl.debug.checkShaderErrors = import.meta.env.DEV;
        // Dropping the context waits for the graphics card and held the next page up for over a second.
        // It must happen, as a browser allows only 16 of them, but it can wait until that page is there.
        const drop = gl.forceContextLoss.bind(gl);
        gl.forceContextLoss = () => { window.setTimeout(drop, 2500); };
        gl.toneMapping = THREE.ACESFilmicToneMapping;
      }}
    >
      <Scene key={scene.companion} {...scene} onPrepared={() => setPrepared(true)} />
    </Canvas>
  );
}
