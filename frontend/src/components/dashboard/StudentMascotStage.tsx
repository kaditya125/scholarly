import React, { useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js';

export type CompanionId = 'male' | 'female';

// ?v= makes returning browsers fetch a replaced model instead of a cached one; bump it with the files.
export const COMPANION_MODELS: Record<CompanionId, string> = {
  male: '/models/sadhya-male-companion.glb?v=4',
  female: '/models/sadhya-female-companion.glb?v=4',
};

export type MascotActionName =
  | 'Idle_Breathing'
  | 'Walk_In'
  | 'Wave_Greeting'
  | 'Smile'
  | 'Blink'
  | 'Look_Around'
  | 'Point_Left'
  | 'Point_Right'
  | 'Thinking'
  | 'Celebrate'
  | 'Walk_Away'
  | 'Nod_Yes'
  | 'Shake_No'
  | 'Thumbs_Up'
  | 'Clap'
  | 'Explain'
  | 'Confused_Shrug'
  | 'Sad'
  | 'Surprised'
  | 'Laugh'
  | 'Point_Down'
  | 'Point_Down_Right';

export interface StudentMascotHandle {
  playGreeting: () => void;
  playIdle: () => void;
  playWave: () => void;
  playSmile: () => void;
  playBlink: () => void;
  playLookAround: () => void;
  playPoint: (direction: 'left' | 'right') => void;
  playThinking: () => void;
  playCelebrate: () => void;
  /** Walks out of frame; `onGone` runs once the companion has left. */
  playWalkAway: (onGone?: () => void) => void;
  playHoverAck: () => void;
  /**
   * Plays clips one after another. `afterCurrent` lets an entrance or gesture finish first.
   * `hint` marks a pointer hint: a newer hint replaces it, and it never interrupts a reaction.
   */
  playReaction: (clips: MascotActionName[], opts?: { afterCurrent?: boolean; hint?: boolean }) => void;
}

/** Starts fetching a companion before it is shown, so it can walk in as the other walks out. */
export const preloadCompanion = (id: CompanionId) => useGLTF.preload(COMPANION_MODELS[id]);

const RESTING: MascotActionName[] = ['Idle_Breathing', 'Look_Around', 'Blink', 'Smile'];
const GREETED_KEY = 'sadhya_mascot_greeted_v1';

interface SceneProps {
  companion: CompanionId;
  isDarkMode: boolean;
  isCompact: boolean;
  controllerRef: React.MutableRefObject<StudentMascotHandle | null>;
  initialClip: 'Walk_In' | 'Wave_Greeting' | 'Idle_Breathing';
  onReady?: () => void;
  onActionChange?: (clip: MascotActionName) => void;
}

function StudentRigActor({
  modelUrl,
  controllerRef,
  initialClip,
  onReady,
  onActionChange,
}: {
  modelUrl: string;
  controllerRef: React.MutableRefObject<StudentMascotHandle | null>;
  initialClip: 'Walk_In' | 'Wave_Greeting' | 'Idle_Breathing';
  onReady?: () => void;
  onActionChange?: (clip: MascotActionName) => void;
}) {
  const { gl } = useThree();
  const { scene, animations } = useGLTF(modelUrl);
  const groupRef = useRef<THREE.Group | null>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<Partial<Record<MascotActionName, THREE.AnimationAction>>>({});
  const currentClipRef = useRef<MascotActionName | null>(null);
  const queueRef = useRef<{ clip: MascotActionName; hint: boolean }[]>([]);
  const playingHintRef = useRef(false);
  const onGoneRef = useRef<(() => void) | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const startedUrlRef = useRef<string | null>(null);
  const readyFiredRef = useRef(false);
  const onReadyRef = useRef(onReady);
  const onActionChangeRef = useRef(onActionChange);
  onReadyRef.current = onReady;
  onActionChangeRef.current = onActionChange;

  // Properly clone skeleton + skinned meshes so AnimationMixer drives cloned bones & morph targets
  const clonedScene = useMemo(() => {
    const maxAniso = Math.min(8, gl.capabilities.getMaxAnisotropy?.() || 4);
    const c = skeletonClone(scene) as THREE.Group;
    c.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.frustumCulled = false;

        const isDecal = /logo|patch/i.test(mesh.name);
        const isEyelid = /eyelid/i.test(mesh.name);
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const clonedMats = mats.map((mat) => {
          if (!mat) return mat;
          const m = mat.clone();
          const std = m as THREE.MeshStandardMaterial;
          if (std.map) {
            std.map.anisotropy = maxAniso;
          }
          if (isDecal) {
            std.transparent = true;
            std.depthWrite = false;
            std.polygonOffset = true;
            std.polygonOffsetFactor = -2;
            std.polygonOffsetUnits = -2;
            std.alphaTest = 0.02;
            std.roughness = 0.88;
          } else if (isEyelid) {
            std.side = THREE.DoubleSide;
          }
          return m;
        });
        mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
      }
    });
    return c;
  }, [scene, gl]);

  // Dispose cloned materials on unmount / companion switch
  useEffect(() => {
    return () => {
      clonedScene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mats = Array.isArray((obj as THREE.Mesh).material)
            ? ((obj as THREE.Mesh).material as THREE.Material[])
            : [(obj as THREE.Mesh).material as THREE.Material];
          mats.forEach((m) => m?.dispose?.());
        }
      });
    };
  }, [clonedScene]);

  const scheduleAmbientLife = () => {
    if (idleTimerRef.current != null) window.clearTimeout(idleTimerRef.current);
    // Gentle occasional glance, smile, or blink every 9–14 s while idle
    const delay = 9000 + Math.random() * 5000;
    idleTimerRef.current = window.setTimeout(() => {
      if (document.hidden || currentClipRef.current !== 'Idle_Breathing') {
        scheduleAmbientLife();
        return;
      }
      const r = Math.random();
      const next: MascotActionName = r < 0.42 ? 'Look_Around' : r < 0.78 ? 'Smile' : 'Blink';
      playClip(next, false);
    }, delay);
  };

  const playClip = (name: MascotActionName, loop: boolean, fadeSec = 0.28) => {
    const actions = actionsRef.current;
    const nextAction = actions[name];
    if (!nextAction) return;

    const prevName = currentClipRef.current;
    // Restarting the running clip would snap the body back to its first frame
    if (prevName === name) return;

    if (idleTimerRef.current != null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }

    const prevAction = prevName ? actions[prevName] : undefined;
    nextAction.reset();
    nextAction.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    // Hold the last frame so the next clip blends from it; otherwise the body snaps to the bind pose
    nextAction.clampWhenFinished = !loop;
    nextAction.setEffectiveTimeScale(1);
    nextAction.setEffectiveWeight(1);
    nextAction.fadeIn(prevAction ? fadeSec : 0.08).play();

    if (prevAction && prevAction !== nextAction) {
      prevAction.fadeOut(fadeSec);
    }

    currentClipRef.current = name;
    onActionChangeRef.current?.(name);

    if (loop && name === 'Idle_Breathing') {
      scheduleAmbientLife();
    }
  };

  useEffect(() => {
    const mixer = new THREE.AnimationMixer(clonedScene);
    mixerRef.current = mixer;
    readyFiredRef.current = false;

    const map: Partial<Record<MascotActionName, THREE.AnimationAction>> = {};
    for (const clip of animations) {
      const n = clip.name as MascotActionName;
      map[n] = mixer.clipAction(clip);
    }
    actionsRef.current = map;

    const handleFinished = (e: { action: THREE.AnimationAction }) => {
      const finishedName = e.action.getClip().name as MascotActionName;
      // A clip that was already replaced can still finish while fading out; it must not cut the new one
      if (finishedName !== currentClipRef.current) return;
      if (finishedName === 'Walk_Away') {
        const onGone = onGoneRef.current;
        onGoneRef.current = null;
        onGone?.();
        return;
      }
      const queued = queueRef.current.shift();
      playingHintRef.current = queued?.hint ?? false;
      if (queued) playClip(queued.clip, false, 0.3);
      else if (finishedName !== 'Idle_Breathing') playClip('Idle_Breathing', true, 0.32);
    };
    mixer.addEventListener('finished', handleFinished);

    if (startedUrlRef.current !== modelUrl) {
      startedUrlRef.current = modelUrl;
      currentClipRef.current = null;
      if (initialClip === 'Walk_In' && map.Walk_In) {
        try {
          sessionStorage.setItem(GREETED_KEY, '1');
        } catch {
          // ignore storage quota/privacy restrictions
        }
        playClip('Walk_In', false, 0.1);
      } else if (initialClip === 'Wave_Greeting' && map.Wave_Greeting) {
        playClip('Wave_Greeting', false, 0.15);
      } else {
        playClip('Idle_Breathing', true, 0.1);
      }
    }

    return () => {
      if (idleTimerRef.current != null) window.clearTimeout(idleTimerRef.current);
      mixer.removeEventListener('finished', handleFinished);
      mixer.stopAllAction();
      mixer.uncacheRoot(clonedScene);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clonedScene, animations, modelUrl]);

  /** Never cut a walk: any other clip would teleport the body to the centre. */
  const isWalking = () => currentClipRef.current === 'Walk_In' || currentClipRef.current === 'Walk_Away';
  const gesture = (name: MascotActionName, fadeSec: number) => {
    if (isWalking()) return;
    playingHintRef.current = false;
    playClip(name, false, fadeSec);
  };

  useImperativeHandle(controllerRef, () => ({
    playGreeting: () => playClip(actionsRef.current.Walk_In ? 'Walk_In' : 'Wave_Greeting', false, 0.15),
    playIdle: () => playClip('Idle_Breathing', true, 0.32),
    playWave: () => gesture('Wave_Greeting', 0.25),
    playSmile: () => gesture('Smile', 0.28),
    playBlink: () => gesture('Blink', 0.08),
    playLookAround: () => gesture('Look_Around', 0.3),
    playPoint: (dir) => gesture(dir === 'left' ? 'Point_Left' : 'Point_Right', 0.24),
    playThinking: () => gesture('Thinking', 0.26),
    playCelebrate: () => gesture('Celebrate', 0.22),
    playWalkAway: (onGone) => {
      if (!actionsRef.current.Walk_Away) {
        onGone?.();
        return;
      }
      onGoneRef.current = onGone ?? null;
      queueRef.current = [];
      playClip('Walk_Away', false, 0.28);
    },
    playHoverAck: () => {
      const cur = currentClipRef.current;
      // Hovering only livens up a resting companion; it never cuts off a gesture
      if (cur !== 'Idle_Breathing' && cur !== 'Look_Around' && cur !== 'Blink') return;
      playClip(Math.random() < 0.55 ? 'Smile' : 'Wave_Greeting', false, 0.26);
    },
    playReaction: (clips, opts) => {
      const known = clips.filter((c) => actionsRef.current[c]);
      if (known.length === 0) return;
      const cur = currentClipRef.current;
      const hint = opts?.hint ?? false;
      const items = known.map((clip) => ({ clip, hint }));
      // Only the latest hint matters: the pointer has moved on from the previous one
      if (hint) queueRef.current = queueRef.current.filter((q) => !q.hint);
      const busyWithReaction = hint && cur !== null && !RESTING.includes(cur) && !playingHintRef.current;
      if (isWalking() || busyWithReaction || (opts?.afterCurrent && cur && cur !== 'Idle_Breathing')) {
        queueRef.current.push(...items.filter((i) => !queueRef.current.some((q) => q.clip === i.clip)));
        return;
      }
      // Keep what was already waiting, so a tap does not swallow a test-result reaction
      queueRef.current.unshift(...items.slice(1));
      playingHintRef.current = hint;
      playClip(known[0], false, 0.26);
    },
  }));

  useFrame((_, delta) => {
    if (document.hidden || !mixerRef.current) return;
    mixerRef.current.update(Math.min(delta, 0.05));
    if (!readyFiredRef.current && startedUrlRef.current === modelUrl) {
      readyFiredRef.current = true;
      onReadyRef.current?.();
    }
  });

  // Both companions exported Z-up -> Y-up, facing +Z toward camera at +Z, feet flat at Y=0.
  const isFemale = /female/i.test(modelUrl);
  return (
    <group ref={groupRef} position={[0, -0.78, 0]} scale={isFemale ? 1.07 : 1.0}>
      <primitive object={clonedScene} />
    </group>
  );
}

function GroundContactShadow({ isDarkMode }: { isDarkMode: boolean }) {
  const tex = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
      grad.addColorStop(0, 'rgba(15, 23, 42, 0.72)');
      grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.24)');
      grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
    }
    const t = new THREE.CanvasTexture(canvas);
    t.needsUpdate = true;
    return t;
  }, []);

  useEffect(() => () => tex.dispose(), [tex]);

  return (
    <mesh position={[0, -0.785, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.92, 0.42, 1]}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial
        map={tex}
        transparent
        opacity={isDarkMode ? 0.56 : 0.22}
        depthWrite={false}
      />
    </mesh>
  );
}

export interface StudentMascotStageProps extends Omit<SceneProps, 'companion'> {
  companion?: CompanionId;
}

function ExposureSync({ isDarkMode }: { isDarkMode: boolean }) {
  const { gl } = useThree();
  useEffect(() => {
    gl.toneMappingExposure = isDarkMode ? 1.24 : 1.18;
  }, [gl, isDarkMode]);
  return null;
}

export default function StudentMascotStage({
  companion = 'male',
  isDarkMode,
  isCompact,
  controllerRef,
  initialClip = 'Idle_Breathing',
  onReady,
  onActionChange,
}: StudentMascotStageProps) {
  const modelUrl = COMPANION_MODELS[companion];

  return (
    <Canvas
      dpr={isCompact ? [1, 1.5] : [1, 2]}
      camera={{ position: [0, 0.02, 2.58], fov: 35, near: 0.1, far: 20 }}
      gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
      style={{ background: 'transparent', width: '100%', height: '100%' }}
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0);
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = isDarkMode ? 1.24 : 1.18;
      }}
    >
      <ExposureSync isDarkMode={isDarkMode} />
      {/* Bright studio portrait rig — front beauty fill illuminates face & eyes cleanly behind glasses */}
      <hemisphereLight args={['#ffffff', isDarkMode ? '#475569' : '#e2e8f0', isDarkMode ? 1.28 : 1.22]} />
      <directionalLight position={[0.0, 0.9, 4.2]} intensity={isDarkMode ? 1.15 : 1.05} color="#fff9f2" />
      <directionalLight position={[-2.0, 2.8, 3.6]} intensity={isDarkMode ? 1.72 : 1.62} color="#fff7ed" />
      <directionalLight position={[2.5, 1.7, 2.2]} intensity={isDarkMode ? 0.82 : 0.75} color="#e0ecff" />
      <directionalLight position={[0.4, 2.3, -3.0]} intensity={isDarkMode ? 1.15 : 0.82} color="#ffffff" />

      <GroundContactShadow isDarkMode={isDarkMode} />
      <StudentRigActor
        key={modelUrl}
        modelUrl={modelUrl}
        controllerRef={controllerRef}
        initialClip={initialClip}
        onReady={onReady}
        onActionChange={onActionChange}
      />
    </Canvas>
  );
}
