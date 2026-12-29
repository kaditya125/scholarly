import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { COMPANION_MODELS, type CompanionId } from '../dashboard/StudentMascotStage';
import { EMOTIONS, type Emotion, type Face } from '../../lib/companion/emotions';

function Bust({ companion, emotion, still }: { companion: CompanionId; emotion: Emotion; still: boolean }) {
  const { scene, animations } = useGLTF(COMPANION_MODELS[companion]);
  const { camera } = useThree();
  const actor = useMemo(() => cloneSkinned(scene) as THREE.Group, [scene]);
  const parts = useMemo(() => {
    const keys: { name: string; at: number[]; index: number; felt: number }[] = [];
    actor.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.frustumCulled = false;
      if (!mesh.isMesh) return;
      if (/logo|patch/i.test(mesh.name)) mesh.visible = false; // out of the picture; needs settings of its own
      for (const [name, index] of Object.entries(mesh.morphTargetDictionary ?? {})) keys.push({ name, at: mesh.morphTargetInfluences!, index, felt: 0 });
    });
    const mixer = new THREE.AnimationMixer(actor);
    const idle = animations.find((c) => c.name === 'Idle_Breathing');
    if (idle) {
      // The clip's own face would fight the expression
      const body = idle.clone();
      body.tracks = body.tracks.filter((t) => !t.name.includes('morphTargetInfluences'));
      mixer.clipAction(body).play();
    }
    return { keys, mixer, neck: actor.getObjectByName('Neck'), tilt: 0, before: null as THREE.Quaternion | null };
  }, [actor, animations]);
  useEffect(() => () => { parts.mixer.stopAllAction(); parts.mixer.uncacheRoot(actor); }, [parts, actor]);

  useEffect(() => {
    actor.updateWorldMatrix(true, true);
    const head = actor.getObjectByName('Head')!.getWorldPosition(new THREE.Vector3());
    camera.position.set(0, head.y + 0.14, 1.75);
    camera.lookAt(0, head.y + 0.09, 0);
  }, [actor, camera]);

  const time = useRef(0);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    time.current += dt;
    if (parts.neck && parts.before) parts.neck.quaternion.copy(parts.before);
    parts.mixer.update(still ? 0 : dt);
    const { face, tilt } = EMOTIONS[emotion];
    const u = (time.current % 4.2) / 0.17;
    const blink = !still && u < 1 ? Math.sin(Math.PI * u) : 0;
    for (const k of parts.keys) {
      const lid = k.name.startsWith('Blink');
      k.felt = THREE.MathUtils.damp(k.felt, (lid ? face.lids : face[k.name as keyof Face]) ?? 0, 8, dt);
      k.at[k.index] = lid ? Math.max(k.felt, blink) : k.felt;
    }
    parts.tilt = THREE.MathUtils.damp(parts.tilt, tilt, 5, dt);
    if (parts.neck) {
      parts.before = parts.neck.quaternion.clone();
      parts.neck.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), parts.tilt);
    }
  });
  return <primitive object={actor} />;
}

/** The companion's head and shoulders, wearing one expression. */
export default function CompanionFace({ companion, emotion, still = false }: { companion: CompanionId; emotion: Emotion; still?: boolean }) {
  return (
    <Canvas dpr={[1, 2]} camera={{ fov: 24, near: 0.1, far: 10 }} gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
      onCreated={({ gl }) => { gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.18; }}>
      <hemisphereLight args={['#ffffff', '#e2e8f0', 1.25]} />
      <directionalLight position={[0, 0.9, 4.2]} intensity={1.05} color="#fff9f2" />
      <directionalLight position={[-2, 2.8, 3.6]} intensity={1.6} color="#fff7ed" />
      <directionalLight position={[2.5, 1.7, 2.2]} intensity={0.75} color="#e0ecff" />
      <React.Suspense fallback={null}><Bust companion={companion} emotion={emotion} still={still} /></React.Suspense>
    </Canvas>
  );
}
