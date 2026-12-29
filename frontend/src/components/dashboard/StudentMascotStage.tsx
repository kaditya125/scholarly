import React, { useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import type { TouchZone } from '../../lib/companionGuide';
import { EMOTIONS, type Emotion, type Face } from '../../lib/companion/emotions';
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js';

export type CompanionId = 'male' | 'female';

// ?v= makes returning browsers fetch a replaced model instead of a cached one; bump it with the files.
export const COMPANION_MODELS: Record<CompanionId, string> = {
  male: '/models/sadhya-male-companion.glb?v=7',
  female: '/models/sadhya-female-companion.glb?v=7',
};

export type MascotActionName =
  | 'Idle_Breathing'
  | 'Walk_In'
  | 'Walk_In_Right'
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
  | 'Point_Down_Right'
  | 'Stumble'
  | 'Trip'
  | 'Angry'
  | 'Dizzy'
  | 'Fall_And_Rise';

export type EntranceClip = 'Walk_In' | 'Walk_In_Right';

export interface CrossOptions {
  /** How far the canvas has to be carried along, in pixels; the walk itself covers the rest. */
  carry: (px: number) => void;
  onDone: () => void;
}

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
  /**
   * Waves goodbye, walks off to the right and fades out. `onLeaving` runs at the first step, when the
   * other companion can set off; `onGone` once this one has left. Waits for a fall or an entrance to end.
   * `hurry` skips the goodbye, and fades out at once when there is no time to finish a walk or fall.
   */
  playWalkAway: (onGone?: () => void, onLeaving?: () => void, opts?: { hurry?: boolean }) => void;
  /**
   * Leaves on foot: 'out' turns right, walks a few steps and fades out, as when Boy and Girl change
   * places; 'back' turns round from wherever it is and walks home. Can be reversed mid-walk.
   * False when it cannot walk (still loading, or the still picture).
   */
  cross: (way: 'out' | 'back', opts: CrossOptions) => boolean;
  /** Starts afresh in a new place: strolls in from the left, or from beyond the right edge. `quiet` skips the wave. */
  enter: (clip: EntranceClip, opts?: { quiet?: boolean }) => void;
  /**
   * Its place has just moved: walks there from `px` to the right (negative: left) of the new place, turns
   * to the front and stops. False, without moving, when it is too near to walk or is busy travelling.
   */
  walkFrom: (px: number, opts: CrossOptions) => boolean;
  /**
   * Turns eyes, then head, then shoulders to a point on screen; null looks back at the student.
   * `whileActing` keeps looking there through a gesture too, as when talking to someone beside it.
   */
  lookAt: (point: { x: number; y: number } | null, opts?: { whileActing?: boolean }) => void;
  playHoverAck: () => void;
  /** Wears an expression for a few seconds, on top of whatever the body is doing. */
  express: (emotion: Emotion) => void;
  /**
   * Plays clips one after another. `afterCurrent` lets an entrance or gesture finish first.
   * `hint` marks a pointer hint: a newer hint replaces it, and it never interrupts a reaction.
   */
  playReaction: (clips: MascotActionName[], opts?: { afterCurrent?: boolean; hint?: boolean }) => void;
}

/** Starts fetching a companion before it is shown, so it can walk in as the other walks out. */
export const preloadCompanion = (id: CompanionId) => useGLTF.preload(COMPANION_MODELS[id]);

const RESTING: MascotActionName[] = ['Idle_Breathing', 'Look_Around', 'Blink', 'Smile'];
/** The body travels in these: cutting in would drag the planted feet across the floor. */
const TRAVELLING: MascotActionName[] = ['Walk_In', 'Walk_In_Right', 'Walk_Away', 'Fall_And_Rise', 'Stumble'];
/** Seconds into the walk clips; the first step of Walk_Away is at 1.4 s. */
const FADE_IN = [0.15, 1.0] as const;
const LEAVING_AT = 1.5;
const FADE_OUT = [1.65, 3.0] as const;
/** Where Walk_Away has said goodbye and turns to go. */
const AFTER_GOODBYE = 1.2;
const VANISH_SEC = 0.3;
/** One full left-right step cycle of steady walking in each clip, repeated for longer distances. */
const STRIDE = { Walk_Away: [2.3, 3.1667], Walk_In_Right: [1.067, 2.217], Walk_In: [0, 0.97] } as const;
/** Gestures made mostly with the head: turning it elsewhere at the same time would undo them. */
const HEAD_GESTURES: MascotActionName[] = ['Look_Around', 'Nod_Yes', 'Shake_No', 'Dizzy', 'Thinking'];
/** Shorter than this, in the model's units, is a shuffle and not a walk. */
const MIN_WALK = 0.3;
/** Smooths over the small difference between the last and first pose of a repeated step cycle. */
const SEAM_SEC = 0.2;
const HALF_VIEW = Math.tan(THREE.MathUtils.degToRad(35 / 2)) * 2.58;

/** How far to the side the body is at a moment of a walk clip, in the model's own units. */
const rootX = (clip: THREE.AnimationClip, time: number) => {
  const track = clip.tracks.find((t) => t.name === 'Root.position');
  if (!track) return 0;
  const { times, values } = track;
  let i = 0;
  while (i < times.length - 2 && times[i + 1] <= time) i++;
  const k = THREE.MathUtils.clamp((time - times[i]) / (times[i + 1] - times[i]), 0, 1);
  return THREE.MathUtils.lerp(values[i * 3], values[i * 3 + 3], k);
};

/** Critically damped spring: starts and stops gently and never overshoots. */
type Spring = { x: number; v: number };
const spring = (s: Spring, target: number, omega: number, dt: number) => {
  // Exact solution, so a slow frame cannot make it jump
  const d = s.x - target;
  const c = s.v + omega * d;
  const e = Math.exp(-omega * dt);
  s.x = target + (d + c * dt) * e;
  s.v = (s.v - omega * c * dt) * e;
};
const newSpring = (): Spring => ({ x: 0, v: 0 });
const GREETED_KEY = 'sadhya_mascot_greeted_v1';

export interface MascotTouchHandlers {
  /** Tapped. `walking` means it was caught mid-walk and is already tripping. */
  onTouch?: (zone: TouchZone, walking: boolean) => void;
  /** Turned by dragging; `turns` is how many full turns the drag made. */
  onSpin?: (turns: number) => void;
}

interface SceneProps extends MascotTouchHandlers {
  companion: CompanionId;
  isDarkMode: boolean;
  isCompact: boolean;
  controllerRef: React.MutableRefObject<StudentMascotHandle | null>;
  initialClip: EntranceClip | 'Wave_Greeting' | 'Idle_Breathing';
  onReady?: () => void;
  onActionChange?: (clip: MascotActionName) => void;
  /** Loaded and waiting out of sight until the other companion sets off. */
  held?: boolean;
  /** Receives taps and drags; the canvas itself is wider than the companion and lets them through. */
  hitArea?: HTMLElement | null;
}

function StudentRigActor({
  modelUrl,
  controllerRef,
  initialClip,
  onReady,
  onActionChange,
  onTouch,
  onSpin,
  held = false,
  hitArea,
  shadowRef,
}: MascotTouchHandlers & {
  held?: boolean;
  hitArea?: HTMLElement | null;
  shadowRef: React.RefObject<THREE.Mesh | null>;
  modelUrl: string;
  controllerRef: React.MutableRefObject<StudentMascotHandle | null>;
  initialClip: EntranceClip | 'Wave_Greeting' | 'Idle_Breathing';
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
  const onLeavingRef = useRef<(() => void) | null>(null);
  /** Asked to leave while falling or walking in: goes as soon as it stands. */
  const leaveNextRef = useRef(false);
  /** Seconds left of a quick fade when there is no time to walk off. */
  const vanishRef = useRef<number | null>(null);
  const waveOnArrivalRef = useRef(true);
  /** Walking across the page. `carried` is the part of the way that repeated step cycles have covered. */
  const crossRef = useRef<(CrossOptions & { clip: keyof typeof STRIDE; carried: number; turning: number; at: number; stroll?: boolean }) | null>(null);
  const seamRef = useRef<{ left: number; from: Map<THREE.Object3D, THREE.Quaternion>; turn: Map<THREE.Object3D, THREE.Quaternion> | null } | null>(null);
  const heldRef = useRef(held);
  heldRef.current = held;
  const idleTimerRef = useRef<number | null>(null);
  const startedUrlRef = useRef<string | null>(null);
  const readyFiredRef = useRef(false);
  const onReadyRef = useRef(onReady);
  const onActionChangeRef = useRef(onActionChange);
  onReadyRef.current = onReady;
  const onTouchRef = useRef(onTouch);
  const onSpinRef = useRef(onSpin);
  onTouchRef.current = onTouch;
  onSpinRef.current = onSpin;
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

  /** Bones that turn towards what the student is looking at, plus the ones that carry the body. */
  const bones = useMemo(() => {
    const get = (n: string) => clonedScene.getObjectByName(n) ?? null;
    return {
      root: get('Root'),
      hips: get('Hips'),
      spine: get('Spine'),
      chest: get('Chest'),
      neck: get('Neck'),
      head: get('Head'),
      eyes: [get('Eye_L'), get('Eye_R')],
    };
  }, [clonedScene]);
  /** A walk interrupted by a trip, resumed from the same step afterwards. */
  const walkRef = useRef<{ clip: MascotActionName; time: number; pos: THREE.Vector3; quat: THREE.Quaternion; holdUntil: number } | null>(null);
  const trippedRef = useRef(false);
  const lookPointRef = useRef<{ x: number; y: number } | null>(null);
  const lookWhileActingRef = useRef(false);
  const quietArrivalRef = useRef(false);
  const lookRef = useRef({
    eyes: [newSpring(), newSpring()],
    head: [newSpring(), newSpring()],
    neck: [newSpring(), newSpring()],
    chest: newSpring(),
  });
  const poseRef = useRef(new Map<THREE.Object3D, THREE.Quaternion>());
  const spinRef = useRef({ yaw: 0, velocity: 0, dragging: false });
  /** Shape keys of the face. `clip` is what the animation wanted, put back before it runs again. */
  const faceKeys = useMemo(() => {
    const keys: { name: string; mesh: THREE.Mesh; index: number; clip: number; felt: number }[] = [];
    clonedScene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      for (const [name, index] of Object.entries(mesh.morphTargetDictionary ?? {})) {
        const influence = mesh.morphTargetInfluences![index];
        keys.push({ name, mesh, index, clip: influence, felt: 0 });
      }
    });
    return keys;
  }, [clonedScene]);
  const feltRef = useRef<{ face: Face; left: number; weight: number }>({ face: {}, left: 0, weight: 0 });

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
      const next: MascotActionName = r < 0.42 && !lookPointRef.current ? 'Look_Around' : r < 0.78 ? 'Smile' : 'Blink';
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
      const walk = walkRef.current;
      if (finishedName === 'Trip' && walk) {
        playClip(walk.clip, false, 0.3);
        const action = actionsRef.current[walk.clip];
        if (action) action.time = walk.time;
        walk.holdUntil = performance.now() + 320;
        return;
      }
      if (leaveNextRef.current && finishedName !== 'Walk_Away') {
        leaveNextRef.current = false;
        queueRef.current = [];
        playClip('Walk_Away', false, 0.3);
        if (crossRef.current) actionsRef.current.Walk_Away!.time = AFTER_GOODBYE;
        return;
      }
      const crossing = crossRef.current;
      if (crossing && crossing.clip !== 'Walk_Away' && finishedName === crossing.clip) {
        // Home again
        crossRef.current = null;
        crossing.carry(0);
        if (crossing.stroll && !queueRef.current.length) playClip('Idle_Breathing', true, 0.32);
        else playClip(queueRef.current.length ? queueRef.current.shift()!.clip : 'Smile', false, 0.3);
        crossing.onDone();
        return;
      }
      if (((finishedName === 'Walk_In' || finishedName === 'Walk_In_Right') && quietArrivalRef.current) || (finishedName === 'Walk_In_Right' && !waveOnArrivalRef.current)) {
        // Already said hello once
        quietArrivalRef.current = false;
        playClip(queueRef.current.length ? queueRef.current.shift()!.clip : 'Smile', false, 0.3);
        return;
      }
      if ((finishedName === 'Walk_In' || finishedName === 'Walk_In_Right') && actionsRef.current.Wave_Greeting) {
        if (finishedName === 'Walk_In_Right') waveOnArrivalRef.current = false;
        // Arrived: say hello before anything that was waiting
        playingHintRef.current = false;
        playClip('Wave_Greeting', false, 0.3);
        return;
      }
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
      } else if (initialClip === 'Walk_In_Right' && map.Walk_In_Right) {
        playClip('Walk_In_Right', false, 0.1);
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

  const isTravelling = () =>
    walkRef.current !== null || (currentClipRef.current !== null && TRAVELLING.includes(currentClipRef.current));
  const gesture = (name: MascotActionName, fadeSec: number) => {
    if (isTravelling()) return;
    playingHintRef.current = false;
    playClip(name, false, fadeSec);
  };

  /** Feet touched mid-walk: stumble on the spot, then carry on from the same step. */
  const tripWalk = () => {
    const clip = currentClipRef.current;
    const action = clip ? actionsRef.current[clip] : undefined;
    if ((clip !== 'Walk_In' && clip !== 'Walk_In_Right' && clip !== 'Walk_Away') || !action || !bones.root || !actionsRef.current.Trip) return false;
    if (trippedRef.current || walkRef.current) return false;
    trippedRef.current = true;
    walkRef.current = {
      clip,
      time: action.time,
      pos: bones.root.position.clone(),
      quat: bones.root.quaternion.clone(),
      holdUntil: Infinity,
    };
    playClip('Trip', false, 0.14);
    return true;
  };

  // Tap, drag to turn, and catching the feet mid-walk
  useEffect(() => {
    const el = hitArea;
    if (!el) return;
    el.style.touchAction = 'pan-y'; // phones can still scroll the page from here
    let start: { x: number; y: number; lastX: number; lastT: number; turned: number } | null = null;

    const zoneAt = (e: PointerEvent): TouchZone | null => {
      const r = gl.domElement.getBoundingClientRect();
      const half = Math.tan(THREE.MathUtils.degToRad(35 / 2)) * 2.58;
      const x = ((e.clientX - r.left) / r.width * 2 - 1) * half * (r.width / r.height);
      const y = (1 - (e.clientY - r.top) / r.height * 2) * half + 0.02;
      const walkX = bones.root ? bones.root.getWorldPosition(new THREE.Vector3()).x : 0;
      if (Math.abs(x - walkX) > 0.38) return null;
      return y > 0.32 ? 'head' : y < -0.46 ? 'feet' : 'body';
    };
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || heldRef.current) return;
      start = { x: e.clientX, y: e.clientY, lastX: e.clientX, lastT: e.timeStamp, turned: 0 };
      el.setPointerCapture?.(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!start) {
        if (e.pointerType === 'mouse' && !trippedRef.current && isTravelling() && zoneAt(e) === 'feet' && tripWalk()) {
          onTouchRef.current?.('feet', true);
        }
        return;
      }
      const spin = spinRef.current;
      if (!spin.dragging) {
        if (Math.abs(e.clientX - start.x) < 8 || isTravelling()) return;
        spin.dragging = true;
        start.lastX = e.clientX;
        el.style.cursor = 'grabbing';
      }
      const turn = (e.clientX - start.lastX) * 0.028;
      const dt = Math.max(8, e.timeStamp - start.lastT) / 1000;
      spin.yaw += turn;
      spin.velocity = THREE.MathUtils.lerp(spin.velocity, turn / dt, 0.5);
      start.turned += turn;
      start.lastX = e.clientX;
      start.lastT = e.timeStamp;
    };
    const up = (e: PointerEvent) => {
      const s = start;
      start = null;
      el.style.cursor = 'grab';
      if (!s) return;
      const spin = spinRef.current;
      if (spin.dragging) {
        spin.dragging = false;
        if (e.timeStamp - s.lastT > 90) spin.velocity = 0;
        spin.velocity = THREE.MathUtils.clamp(spin.velocity, -14, 14);
        onSpinRef.current?.(Math.abs(s.turned) / (Math.PI * 2));
        return;
      }
      if (e.type === 'pointercancel' || Math.hypot(e.clientX - s.x, e.clientY - s.y) > 10) return;
      const zone = zoneAt(e);
      if (!zone) return;
      if (isTravelling()) {
        if (zone === 'feet' && tripWalk()) onTouchRef.current?.('feet', true);
        return;
      }
      onTouchRef.current?.(zone, false);
    };
    el.style.cursor = 'grab';
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, bones, hitArea]);

  /** Turns a bone in the companion's own frame, on top of the running clip. */
  const turnBone = (bone: THREE.Object3D | null, yaw: number, pitch: number) => {
    if (!bone?.parent || !groupRef.current) return;
    if (!poseRef.current.has(bone)) poseRef.current.set(bone, bone.quaternion.clone());
    const facing = groupRef.current.getWorldQuaternion(new THREE.Quaternion());
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
    const world = facing.clone().multiply(turn).multiply(facing.invert());
    const parent = bone.parent.getWorldQuaternion(new THREE.Quaternion());
    bone.quaternion.premultiply(parent.clone().invert().multiply(world).multiply(parent));
  };

  useImperativeHandle(controllerRef, () => ({
    playGreeting: () => gesture('Wave_Greeting', 0.25),
    playIdle: () => {
      if (!isTravelling()) playClip('Idle_Breathing', true, 0.32);
    },
    playWave: () => gesture('Wave_Greeting', 0.25),
    playSmile: () => gesture('Smile', 0.28),
    playBlink: () => gesture('Blink', 0.08),
    playLookAround: () => gesture('Look_Around', 0.3),
    playPoint: (dir) => gesture(dir === 'left' ? 'Point_Left' : 'Point_Right', 0.24),
    playThinking: () => gesture('Thinking', 0.26),
    playCelebrate: () => gesture('Celebrate', 0.22),
    playWalkAway: (onGone, onLeaving, opts) => {
      if (!actionsRef.current.Walk_Away) {
        onLeaving?.();
        onGone?.();
        return;
      }
      onGoneRef.current = onGone ?? null;
      onLeavingRef.current = onLeaving ?? null;
      queueRef.current = [];
      crossRef.current?.carry(0);
      crossRef.current = null;
      if (isTravelling()) {
        if (opts?.hurry) vanishRef.current = VANISH_SEC;
        else leaveNextRef.current = true;
        return;
      }
      playClip('Walk_Away', false, 0.28);
      if (opts?.hurry) actionsRef.current.Walk_Away!.time = AFTER_GOODBYE;
    },
    cross: (way, opts) => {
      const actions = actionsRef.current;
      const clip = way === 'out' ? 'Walk_Away' : 'Walk_In_Right';
      const action = actions[clip];
      if (!action || !actions[way === 'out' ? 'Walk_In_Right' : 'Walk_Away'] || !bones.root || heldRef.current) return false;
      const before = crossRef.current;
      const at = before ? rootX(actions[before.clip]!.getClip(), actions[before.clip]!.time) + before.carried : 0;
      const [from, to] = STRIDE[clip];
      const track = action.getClip();
      queueRef.current = [];
      onGoneRef.current = null;
      onLeavingRef.current = null;
      if (walkRef.current || (!before && isTravelling())) {
        // Mid-trip, falling or still arriving: finish that first
        if (way === 'back') return false;
        if (before) return false;
        crossRef.current = { ...opts, clip, carried: 0, turning: 0, at: 0 };
        leaveNextRef.current = true;
        return true;
      }
      if (way === 'back' && at < 0.04) {
        // It had only just turned to go
        crossRef.current = null;
        leaveNextRef.current = false;
        opts.carry(0);
        if (currentClipRef.current === 'Walk_Away') playClip('Smile', false, 0.35);
        opts.onDone();
        return true;
      }
      let time = AFTER_GOODBYE;
      let carried = 0;
      if (at >= 0.04) {
        // Pick the clip up at the step where it stands now, whole step cycles away from the rest
        const first = rootX(track, way === 'out' ? 1.5 : from);
        const last = rootX(track, way === 'out' ? to : track.duration);
        const stride = Math.abs(rootX(track, to) - rootX(track, from));
        while (at - carried > Math.max(first, last)) carried += stride;
        time = way === 'out' ? 1.5 : from;
        const falls = way === 'back';
        while (time < track.duration && (falls ? rootX(track, time) > at - carried : rootX(track, time) < at - carried)) time += 1 / 120;
      }
      crossRef.current = { ...opts, clip, carried, turning: at >= 0.04 ? 1 : 0, at: before?.at ?? 0 };
      leaveNextRef.current = false;
      seamRef.current = null;
      playClip(clip, false, 0.32);
      action.time = time;
      return true;
    },
    enter: (clip, opts) => {
      if (!actionsRef.current[clip]) return;
      quietArrivalRef.current = opts?.quiet ?? false;
      if (opts?.quiet) queueRef.current = [];
      crossRef.current?.carry(0);
      crossRef.current = null;
      seamRef.current = null;
      // Nothing to blend from: it was somewhere else a moment ago
      mixerRef.current?.stopAllAction();
      currentClipRef.current = null;
      walkRef.current = null;
      trippedRef.current = false;
      leaveNextRef.current = false;
      vanishRef.current = null;
      onGoneRef.current = null;
      onLeavingRef.current = null;
      spinRef.current = { yaw: 0, velocity: 0, dragging: false };
      gl.domElement.style.opacity = '0';
      playClip(clip, false, 0.1);
    },
    walkFrom: (px, opts) => {
      const clip = px > 0 ? 'Walk_In_Right' : 'Walk_In';
      const action = actionsRef.current[clip];
      if (!action || !bones.root || heldRef.current || isTravelling()) return false;
      const perUnit = (gl.domElement.clientHeight / (2 * HALF_VIEW)) * (groupRef.current?.scale.x ?? 1);
      const far = Math.abs(px) / perUnit;
      if (!(far >= MIN_WALK)) return false;
      const track = action.getClip();
      const [from, to] = STRIDE[clip];
      const stride = Math.abs(rootX(track, to) - rootX(track, from));
      // Whole step cycles first; the rest is the end of the clip, picked up where that much is left to go
      let cycles = 0;
      while (far - cycles * stride > Math.abs(rootX(track, from))) cycles++;
      let time: number = from;
      while (time < track.duration && Math.abs(rootX(track, time)) > far - cycles * stride) time += 1 / 120;
      const carried = Math.sign(px) * cycles * stride;
      crossRef.current = { ...opts, clip, carried, turning: 1, at: 0, stroll: true };
      seamRef.current = null;
      playClip(clip, false, 0.32);
      action.time = time;
      opts.carry(carried * perUnit);
      return true;
    },
    lookAt: (point, opts) => {
      lookPointRef.current = point;
      lookWhileActingRef.current = opts?.whileActing ?? false;
    },
    express: (emotion) => {
      feltRef.current.face = EMOTIONS[emotion].face;
      feltRef.current.left = EMOTIONS[emotion].seconds;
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
      // A pointer hint is about right now; it would make no sense after a fall
      if (hint && isTravelling() && cur !== 'Walk_In' && cur !== 'Walk_In_Right') return;
      if (isTravelling() || busyWithReaction || (opts?.afterCurrent && cur && cur !== 'Idle_Breathing')) {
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
    if (heldRef.current) {
      // Draw one frame out of sight, so shaders and textures are ready before the first step
      gl.domElement.style.opacity = '0';
      return;
    }
    const dt = Math.min(delta, 0.05);
    // The mixer skips bones whose value did not change, so take last frame's extra turn off first
    poseRef.current.forEach((q, bone) => bone.quaternion.copy(q));
    poseRef.current.clear();
    const felt = feltRef.current;
    if (felt.weight) for (const k of faceKeys) k.mesh.morphTargetInfluences![k.index] = k.clip;
    const cross = crossRef.current;
    const crossAction = cross && currentClipRef.current === cross.clip && !walkRef.current ? actionsRef.current[cross.clip] : undefined;
    if (cross && crossAction) {
      // Turning round takes the speed out of a walk first
      cross.turning = Math.max(0, cross.turning - dt / 0.6);
      crossAction.timeScale = 1 - 0.85 * THREE.MathUtils.smoothstep(cross.turning, 0, 0.8);
    }
    mixerRef.current.update(dt);
    felt.left -= dt;
    felt.weight = THREE.MathUtils.damp(felt.weight, felt.left > 0 ? 0.85 : 0, 6, dt);
    if (felt.weight < 0.002) felt.weight = 0;
    if (felt.weight) {
      for (const k of faceKeys) {
        const at = k.mesh.morphTargetInfluences!;
        k.clip = at[k.index];
        const lid = k.name.startsWith('Blink');
        k.felt = THREE.MathUtils.damp(k.felt, (lid ? felt.face.lids : felt.face[k.name as keyof Face]) ?? 0, 9, dt);
        at[k.index] = lid ? Math.max(k.clip, k.felt * felt.weight) : THREE.MathUtils.lerp(k.clip, k.felt, felt.weight);
      }
    }
    if (cross && crossAction && crossRef.current === cross && bones.root) {
      const track = crossAction.getClip();
      const [from, to] = STRIDE[cross.clip];
      const stride = Math.abs(rootX(track, to) - rootX(track, from));
      const again = cross.clip === 'Walk_Away' || Math.abs(cross.carried) > 0.001;
      if (again && crossAction.time >= to) {
        // Same leg forward as one cycle ago: repeat it, and carry the canvas on by the ground it covered
        const pose = new Map<THREE.Object3D, THREE.Quaternion>();
        clonedScene.traverse((o) => { if ((o as THREE.Bone).isBone && o !== bones.root) pose.set(o, o.quaternion.clone()); });
        crossAction.time -= to - from;
        cross.carried += cross.clip === 'Walk_In_Right' ? -stride : stride;
        if (cross.clip !== 'Walk_Away' && Math.abs(cross.carried) < 0.001) cross.carried = 0;
        mixerRef.current.update(0);
        seamRef.current = { left: SEAM_SEC, from: pose, turn: null };
      }
      const x = rootX(track, crossAction.time);
      bones.root.position.x = x; // not blended with the clip before, so the feet stay where they were put
      const perUnit = (gl.domElement.clientHeight / (2 * HALF_VIEW)) * (groupRef.current?.scale.x ?? 1);
      cross.carry(cross.carried * perUnit);
      cross.at = x + cross.carried;
      if (cross.clip === 'Walk_Away' && cross.at >= rootX(track, FADE_OUT[1])) {
        gl.domElement.style.opacity = '0';
        cross.onDone();
        return;
      }
    }
    const seam = seamRef.current;
    if (seam) {
      seam.turn ??= new Map([...seam.from].map(([bone, was]) => [bone, was.clone().multiply(bone.quaternion.clone().invert())]));
      const k = THREE.MathUtils.smoothstep(seam.left / SEAM_SEC, 0, 1);
      seam.turn.forEach((turn, bone) => {
        poseRef.current.set(bone, bone.quaternion.clone());
        bone.quaternion.premultiply(new THREE.Quaternion().slerp(turn, k));
      });
      seam.left -= dt;
      if (seam.left <= 0) seamRef.current = null;
    }

    const walk = walkRef.current;
    if (walk && bones.root) {
      if (performance.now() > walk.holdUntil) walkRef.current = null;
      else {
        bones.root.position.copy(walk.pos);
        bones.root.quaternion.copy(walk.quat);
      }
    }
    const cur = currentClipRef.current;
    if (!walk && cur !== 'Walk_In' && cur !== 'Walk_In_Right' && cur !== 'Walk_Away') trippedRef.current = false;

    // Keep turning after a drag, then settle facing the student
    const spin = spinRef.current;
    if (!spin.dragging) {
      if (Math.abs(spin.velocity) > 1.2) {
        spin.yaw += spin.velocity * dt;
        spin.velocity *= Math.exp(-2.2 * dt);
      } else {
        spin.velocity = 0;
        const front = Math.round(spin.yaw / (Math.PI * 2)) * Math.PI * 2;
        spin.yaw = THREE.MathUtils.damp(spin.yaw, front, 4.5, dt);
        if (Math.abs(spin.yaw - front) < 0.002) spin.yaw = 0;
      }
    }
    if (groupRef.current) groupRef.current.rotation.y = spin.yaw;

    // Turn to the thing being pointed at: eyes first, then head and neck, shoulders only for a wide turn
    const l = lookRef.current;
    const free = cur !== null && ((RESTING.includes(cur) && cur !== 'Look_Around') || (lookWhileActingRef.current && !TRAVELLING.includes(cur) && !HEAD_GESTURES.includes(cur)));
    const at = free && Math.cos(spin.yaw) > 0.5 ? lookPointRef.current : null;
    let yaw = 0;
    let pitch = 0;
    if (at) {
      const r = gl.domElement.getBoundingClientRect();
      const clamp = THREE.MathUtils.clamp;
      yaw = clamp(Math.atan2(at.x - (r.left + r.width / 2), 420), -0.8, 0.8);
      pitch = clamp(Math.atan2(at.y - (r.top + r.height * 0.28), 620), -0.32, 0.42);
    }
    const wide = Math.sign(yaw) * Math.max(0, Math.abs(yaw) - 0.3);
    // While the head catches up the eyes carry the difference, then settle back to centre
    spring(l.head[0], yaw * 0.56, 7.5, dt);
    spring(l.head[1], pitch * 0.62, 7.5, dt);
    spring(l.neck[0], yaw * 0.24, 6, dt);
    spring(l.neck[1], pitch * 0.26, 6, dt);
    spring(l.chest, wide * 0.3, 4.5, dt);
    spring(l.eyes[0], THREE.MathUtils.clamp((yaw - l.head[0].x - l.neck[0].x - l.chest.x) * 0.7, -0.19, 0.19), 22, dt);
    spring(l.eyes[1], THREE.MathUtils.clamp((pitch - l.head[1].x - l.neck[1].x) * 0.7, -0.1, 0.12), 22, dt);
    const moving = [l.head[0], l.head[1], l.neck[0], l.neck[1], l.chest, l.eyes[0], l.eyes[1]].some((q) => Math.abs(q.x) > 0.002);
    if (moving) {
      clonedScene.updateWorldMatrix(true, true);
      const chain: [THREE.Object3D | null, number, number][] = [
        [bones.spine, l.chest.x * 0.4, 0],
        [bones.chest, l.chest.x * 0.6, 0],
        [bones.neck, l.neck[0].x, l.neck[1].x],
        [bones.head, l.head[0].x, l.head[1].x],
      ];
      for (const [bone, y, p] of chain) {
        turnBone(bone, y, p);
        bone?.updateWorldMatrix(false, true);
      }
      bones.eyes.forEach((eye) => turnBone(eye, l.eyes[0].x, l.eyes[1].x));
    }

    // Fade with the walk itself, so opacity and steps can never drift apart
    const walkName = walk?.clip ?? cur;
    let opacity = heldRef.current ? 0 : 1;
    if (crossRef.current?.stroll) {
      // Stays in view all the way
    } else if (crossRef.current) {
      // Tied to the ground covered, so turning back brings it into view again just as gradually
      const away = actionsRef.current.Walk_Away!.getClip();
      opacity *= 1 - THREE.MathUtils.smoothstep(crossRef.current.at, rootX(away, FADE_OUT[0]), rootX(away, FADE_OUT[1]));
    } else if ((walkName === 'Walk_In' || walkName === 'Walk_In_Right' || walkName === 'Walk_Away')) {
      const time = walk && walk.holdUntil === Infinity ? walk.time : actionsRef.current[walkName]?.time ?? 0;
      if (walkName === 'Walk_In_Right') opacity *= THREE.MathUtils.smoothstep(time, 0.1, 0.5); // still off screen
      else if (walkName === 'Walk_In') opacity *= THREE.MathUtils.smoothstep(time, FADE_IN[0], FADE_IN[1]);
      else {
        opacity *= 1 - THREE.MathUtils.smoothstep(time, FADE_OUT[0], FADE_OUT[1]);
        if (time >= LEAVING_AT && onLeavingRef.current) {
          const onLeaving = onLeavingRef.current;
          onLeavingRef.current = null;
          onLeaving();
        }
      }
    }
    if (vanishRef.current !== null) {
      vanishRef.current -= dt;
      opacity *= Math.max(0, vanishRef.current / VANISH_SEC);
      if (vanishRef.current <= 0 && onGoneRef.current) {
        const onGone = onGoneRef.current;
        onGoneRef.current = null;
        onGone();
      }
    }
    gl.domElement.style.opacity = opacity.toFixed(3);

    // The contact shadow stays under the body's weight
    if (shadowRef.current && bones.hips) {
      const hips = bones.hips.getWorldPosition(new THREE.Vector3());
      const low = THREE.MathUtils.clamp(1 - (hips.y + 0.78) / 0.6, 0, 1);
      shadowRef.current.position.set(hips.x, -0.785, hips.z * 0.6);
      shadowRef.current.scale.set(0.92 + 0.25 * low, 0.42 + 0.2 * low, 1);
    }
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

function GroundContactShadow({ isDarkMode, meshRef }: { isDarkMode: boolean; meshRef: React.RefObject<THREE.Mesh | null> }) {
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
    <mesh ref={meshRef} position={[0, -0.785, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.92, 0.42, 1]}>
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
  /** Stops drawing, for when it is scrolled out of view. */
  paused?: boolean;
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
  onTouch,
  onSpin,
  held,
  hitArea,
  paused = false,
}: StudentMascotStageProps) {
  const shadowRef = useRef<THREE.Mesh | null>(null);
  const modelUrl = COMPANION_MODELS[companion];

  return (
    <Canvas
      frameloop={paused ? 'never' : 'always'}
      dpr={isCompact ? [1, 1.5] : [1, 2]}
      camera={{ position: [0, 0.02, 2.58], fov: 35, near: 0.1, far: 20 }}
      gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
      style={{ background: 'transparent', width: '100%', height: '100%' }}
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0);
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = isDarkMode ? 1.24 : 1.18;
        gl.domElement.style.opacity = '0'; // the actor shows itself on its first frame
      }}
    >
      <ExposureSync isDarkMode={isDarkMode} />
      {/* Bright studio portrait rig — front beauty fill illuminates face & eyes cleanly behind glasses */}
      <hemisphereLight args={['#ffffff', isDarkMode ? '#475569' : '#e2e8f0', isDarkMode ? 1.28 : 1.22]} />
      <directionalLight position={[0.0, 0.9, 4.2]} intensity={isDarkMode ? 1.15 : 1.05} color="#fff9f2" />
      <directionalLight position={[-2.0, 2.8, 3.6]} intensity={isDarkMode ? 1.72 : 1.62} color="#fff7ed" />
      <directionalLight position={[2.5, 1.7, 2.2]} intensity={isDarkMode ? 0.82 : 0.75} color="#e0ecff" />
      <directionalLight position={[0.4, 2.3, -3.0]} intensity={isDarkMode ? 1.15 : 0.82} color="#ffffff" />

      <GroundContactShadow isDarkMode={isDarkMode} meshRef={shadowRef} />
      <StudentRigActor
        key={modelUrl}
        modelUrl={modelUrl}
        controllerRef={controllerRef}
        initialClip={initialClip}
        onReady={onReady}
        onActionChange={onActionChange}
        onTouch={onTouch}
        onSpin={onSpin}
        held={held}
        hitArea={hitArea}
        shadowRef={shadowRef}
      />
    </Canvas>
  );
}
