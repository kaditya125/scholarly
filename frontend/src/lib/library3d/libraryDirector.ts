import * as THREE from 'three';
import type { BookSpec } from './bookSpec';
import { buildBook, type BookModel } from './bookModel';
import { CompanionRig, handTurn, vec, type HandGoal, type Side } from './companionRig';
import { EDITIONS } from './coverArt';
import { EMOTIONS, type Emotion, type EmotionLook, type Face } from '../companion/emotions';
import { PAGE, ReadingBook } from './readingBook';
import {
  beatAt, BODY, BOOK_AT, BOOK_OPEN, BOOK_TURN, CURL_L, CURL_R, FACE, GAZE, HAND_L, HAND_R, HIPS, HOLD_L, HOLD_R,
  LAP, SHELF, SIT, STAND, stateAt, STEPS_L, STEPS_R, STORY_END, type StoryState,
} from './libraryStory';
import { footAt, sample, sample1, smooth, swell, type Key, type Plant } from './timeline';

const { lerp, clamp } = THREE.MathUtils;
const quat = () => new THREE.Quaternion();
const euler = (x: number, y: number, z: number, order: THREE.EulerOrder = 'YXZ') => quat().setFromEuler(new THREE.Euler(x, y, z, order));
/** The male companion's hip height; the set is measured against it. */
const HIP_HEIGHT = 0.66;
const WALK = 'Walk_In_Right';
const FACE_KEYS = ['Smile', 'Smile_Broad', 'Jaw_Open', 'Mouth_O', 'Brow_Up', 'Brow_Furrow', 'Frown', 'Brow_Sad', 'lids'] as const;

/** Books of the pile: which way they lie, slightly askew as if put down by hand. */
const PILE: { size: [number, number, number]; x: number; y: number; z: number; turn: number; look: keyof typeof EDITIONS }[] = [
  { size: [0.92, 1.36, 0.15], x: -0.42, y: 0.075, z: 0.0, turn: 0.015, look: 'cobalt' },
  { size: [0.84, 1.2, 0.12], x: -0.4, y: 0.21, z: 0.02, turn: -0.035, look: 'bone' },
  { size: [0.5, 0.64, 0.12], x: -0.32, y: 0.33, z: -0.15, turn: 0.05, look: 'burgundy' },
  { size: [0.48, 0.6, 0.1], x: -0.31, y: 0.44, z: -0.14, turn: -0.06, look: 'forest' },
  { size: [0.46, 0.57, 0.08], x: -0.32, y: 0.53, z: -0.13, turn: 0.035, look: 'ink' },
  // The little stack beside the seat
  { size: [0.4, 0.3, 0.13], x: -0.83, y: 0.335, z: 0.02, turn: 0.09, look: 'clay' },
  { size: [0.36, 0.29, 0.12], x: -0.82, y: 0.46, z: 0.03, turn: -0.12, look: 'lime' },
  { size: [0.33, 0.27, 0.1], x: -0.82, y: 0.57, z: 0.03, turn: 0.07, look: 'sky' },
  // On the floor at the back, by the way in
  { size: [0.5, 0.68, 0.12], x: 0.98, y: 0.06, z: -0.62, turn: -0.12, look: 'burgundy' },
  { size: [0.42, 0.58, 0.09], x: 1.0, y: 0.165, z: -0.6, turn: 0.1, look: 'lime' },
];
export const PILE_BOOKS = PILE.length;

interface Pose {
  hips: THREE.Vector3;
  body: number[];
  gaze: THREE.Vector3;
  tilt: number;
  face: number[];
  /** Shaking the head: a quick turn on top of where it looks. */
  turn?: number;
}

/** Runs the story: every frame it works out where everything is at that moment and poses the skeleton. */
export class LibraryDirector {
  readonly set = new THREE.Group();
  /** Fades the companion in while it comes through the edge of the picture. */
  presence = 0;
  state: StoryState = 'PAGE_ENTER';
  time = 0;
  readonly walkSeconds: number;
  private rig: CompanionRig;
  private mixer: THREE.AnimationMixer;
  private walk: THREE.AnimationAction;
  private idle: THREE.AnimationAction;
  private feet: Record<Side, Plant>;
  private hipsShift: THREE.Vector3;
  private hipsRestTurn: THREE.Quaternion;
  private chestRest: THREE.Quaternion;
  private books: BookModel[];
  private reading: ReadingBook;
  private clipPose = new Map<THREE.Bone, THREE.Quaternion>();
  private hipsClip: THREE.Vector3 | null = null;
  private rootClip: THREE.Vector3 | null = null;
  /** An expression laid over the story: its look, how far it has come in, and how long it has left. */
  private look: EmotionLook = EMOTIONS.happy;
  private feltFor = Infinity;
  private feltAge = 0;
  private felt = 0;
  private feltFace: Record<string, number> = {};
  private asleep = false;
  /** Where the pointer is, as a point in the room, and how much it holds the companion's attention. */
  private pointer: THREE.Vector3 | null = null;
  private watching = 0;
  /** Breathing goes on while an expression holds the story still. */
  private alive = 0;
  private blinkAt = 1.2;
  private blinkClock = 0;

  constructor(readonly actor: THREE.Object3D, clips: THREE.AnimationClip[], specs: BookSpec[], readerSpec: BookSpec) {
    const hips = actor.getObjectByName('Hips')!;
    const holder = new THREE.Group();
    holder.scale.setScalar(HIP_HEIGHT / hips.position.y);
    holder.add(actor);
    this.set.add(holder);
    this.rig = new CompanionRig(actor, clips);
    this.hipsRestTurn = this.rig.hipsWorld().quat;
    this.chestRest = this.rig.bones.Chest.getWorldQuaternion(quat());
    this.mixer = new THREE.AnimationMixer(actor);
    const clip = (n: string) => clips.find((c) => c.name === n)!;
    this.walk = this.mixer.clipAction(clip(WALK));
    this.walk.setLoop(THREE.LoopOnce, 1);
    this.walk.clampWhenFinished = true;
    this.idle = this.mixer.clipAction(clip('Idle_Breathing'));
    this.walkSeconds = clip(WALK).duration;

    // Where the walk really ends decides where the story starts, so nothing jumps
    this.basePose(0);
    const plant = (s: Side): Plant => {
      const p = this.rig.bones[`Foot_${s}`].getWorldPosition(vec());
      const toe = this.rig.bones[`Toe_${s}`].getWorldPosition(vec()).sub(p);
      return { x: p.x + STAND.x, y: p.y - this.rig.ankle, z: p.z + STAND.z, yaw: Math.atan2(toe.x, toe.z) };
    };
    this.feet = { L: plant('L'), R: plant('R') };
    const start = this.rig.hipsWorld().pos;
    const [x, y, z] = sample(HIPS, 0);
    this.hipsShift = vec(start.x + STAND.x - x, start.y - y, start.z + STAND.z - z);

    this.books = PILE.map((p, i) => {
      const model = buildBook({ ...specs[i % specs.length], size: p.size }, EDITIONS[p.look]);
      model.group.rotation.set(-Math.PI / 2, Math.PI / 2 + p.turn, 0, 'YXZ');
      model.group.position.set(p.x, p.y, p.z);
      // The companion needs a brighter light than cloth does
      model.group.traverse((o) => ((o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined)?.color.multiplyScalar(0.62));
      this.set.add(model.group);
      return model;
    });
    this.reading = new ReadingBook(readerSpec, EDITIONS.clay);
    this.set.add(this.reading.group);
  }

  /** The clip underneath: the walk, then quiet breathing. `t` counts from the end of the walk. */
  private basePose(t: number) {
    const blend = smooth(t, 0, 0.6);
    this.walk.enabled = blend < 1;
    this.walk.play();
    this.walk.paused = true;
    this.walk.time = clamp(this.walkSeconds + t, 0, this.walkSeconds);
    this.walk.setEffectiveWeight(1 - blend);
    this.idle.play();
    this.idle.paused = true;
    this.idle.time = ((Math.max(0, t) % this.idle.getClip().duration) + this.idle.getClip().duration) % this.idle.getClip().duration;
    this.idle.setEffectiveWeight(blend);
    // The mixer writes a bone only when the clip's value changed, so first take back what the story added
    this.clipPose.forEach((q, bone) => bone.quaternion.copy(q));
    if (this.hipsClip) this.rig.bones.Hips.position.copy(this.hipsClip);
    if (this.rootClip) this.rig.bones.Root.position.copy(this.rootClip);
    this.mixer.update(0);
    for (const bone of Object.values(this.rig.bones)) {
      const q = this.clipPose.get(bone);
      if (q) q.copy(bone.quaternion);
      else this.clipPose.set(bone, bone.quaternion.clone());
    }
    this.hipsClip = this.rig.bones.Hips.position.clone();
    this.rootClip = this.rig.bones.Root.position.clone();
    this.actor.updateWorldMatrix(true, true);
  }

  /** Shows an expression for a moment, then goes back to reading. */
  feel(emotion: Emotion) {
    this.look = EMOTIONS[emotion];
    this.feltFor = this.look.seconds;
    this.feltAge = 0;
  }

  sleep(asleep: boolean) {
    if (asleep === this.asleep) return;
    this.asleep = asleep;
    if (asleep) this.look = EMOTIONS.sleepy;
    else this.feltFor = 0;
  }

  /** Lets the eyes follow the pointer now and then; null when it has gone or rests. */
  notice(at: THREE.Vector3 | null) {
    this.pointer = at;
  }

  /** How fast the story runs: it waits while the companion reacts, so a page is never turned mid-sulk. */
  get pace() {
    return this.time - this.walkSeconds < STORY_END ? 1 : 1 - this.felt;
  }

  private feeling(dt: number) {
    this.alive += dt;
    this.feltAge += dt;
    if (!this.asleep) this.feltFor -= dt;
    const on = this.asleep || this.feltFor > 0;
    this.felt = THREE.MathUtils.damp(this.felt, on ? 1 : 0, this.asleep ? 1.4 : 7, dt);
    if (this.felt < 0.001) this.felt = 0;
    // From one expression straight into the next, without passing through a blank face
    for (const k of FACE_KEYS) this.feltFace[k] = THREE.MathUtils.damp(this.feltFace[k] ?? 0, (this.look.face as Face)[k] ?? 0, 9, dt);
    this.watching = THREE.MathUtils.damp(this.watching, this.pointer && !on ? 0.62 : 0, 3.2, dt);
  }

  /** Lays the expression over the story's own. */
  private express(story: number[], dt: number) {
    const mix = (k: string, v = 0) => clamp(lerp(clamp(v, 0, 1), this.feltFace[k] ?? 0, this.felt), 0, 1);
    const [smile, broad, jaw, round, up, knit] = story;
    const lids = this.felt * (this.feltFace.lids ?? 0);
    const { Blink_L, Blink_R } = this.blink(dt);
    this.rig.face({
      Smile: mix('Smile', smile), Smile_Broad: mix('Smile_Broad', broad), Jaw_Open: mix('Jaw_Open', jaw), Mouth_O: mix('Mouth_O', round),
      Brow_Up: mix('Brow_Up', up), Brow_Furrow: mix('Brow_Furrow', knit), Frown: mix('Frown'), Brow_Sad: mix('Brow_Sad'),
      Blink_L: Math.max(Blink_L, lids), Blink_R: Math.max(Blink_R, lids),
    });
  }

  /** The body's share of an expression, once it sits and reads. */
  private embody(pose: Pose, camera: THREE.Vector3) {
    if (this.pointer) pose.gaze.lerp(this.pointer, this.watching);
    const w = this.felt;
    if (!w) return;
    const { gaze, tilt, lean, shake = 0, bounce = 0 } = this.look;
    const fade = 1 - smooth(this.feltAge, 0.9, 1.9);
    const at = gaze === 'student' ? camera : gaze === 'up' ? vec(-0.75, 1.55, 1.7) : gaze === 'down' ? vec(-0.36, 0.5, 0.6) : pose.gaze;
    pose.gaze.lerp(at, w * 0.9);
    pose.tilt = lerp(pose.tilt, tilt + (this.asleep ? 0.03 * Math.sin(this.alive * 0.8) : 0), w);
    pose.body[1] += lean * w;
    pose.turn = shake * 0.34 * w * fade * Math.sin(this.feltAge * 13);
    pose.hips.y += bounce * 0.012 * w * fade * Math.abs(Math.sin(this.feltAge * 8));
  }

  /** Moves to a moment. Everything follows from the time, so a slow frame can only skip, never drift. */
  update(seconds: number, dt: number, camera: THREE.Vector3) {
    this.time = seconds;
    const t = seconds - this.walkSeconds;
    this.feeling(dt);
    this.basePose(t);
    this.placeBook(Math.max(0, t), null);
    if (t < 0) {
      this.state = seconds < 0.15 ? 'PAGE_ENTER' : 'WALK_IN_FROM_RIGHT';
      const { pos, quat: q } = this.rig.hipsWorld();
      this.presence = 1 - smooth(pos.x + STAND.x, 1.36, 1.72);
      this.toLocal(pos.add(vec(STAND.x, 0, STAND.z)), q);
      this.express([0.25 * smooth(t, -1.5, 0), 0, 0, 0, 0, 0], dt);
      return;
    }
    this.presence = 1;
    this.state = stateAt(t);

    const s = Math.min(t, STORY_END);
    const pose: Pose = {
      hips: vec(...(sample(HIPS, s) as [number, number, number])),
      body: sample(BODY, s),
      gaze: vec(...(sample(GAZE, s) as [number, number, number])),
      tilt: 0.16 * swell(t, 3.6, 5.2, 0.5) - 0.1 * swell(t, 0.9, 1.9, 0.35) + 0.12 * swell(t, 13.9, 15, 0.35),
      face: sample(FACE, s),
    };
    pose.hips.addScaledVector(this.hipsShift, 1 - smooth(t, 0, 1.2));
    let turnPage: number | null = null;
    let pinch = 0;
    let think = 0;
    let watch = 0;
    if (t >= STORY_END) {
      const { beat, at, read } = beatAt(t - STORY_END);
      this.state = beat.state;
      const env = swell(at, 0, beat.seconds, 0.5, 0.65);
      const f = pose.face; // smile, broad smile, jaw, rounded lips, brows up, brows knitted
      const b = pose.body; // yaw, lean, lean right, twist
      // Pages are read line by line: a slow sweep and a quick jump back
      const line = (t * 0.62) % 1;
      const sweep = line < 0.8 ? line / 0.8 : 1 - smooth(line, 0.8, 1);
      // Left page, then across to the top of the right one; back to the left while the page turns
      const u = beat.state === 'PAGE_TURN' ? smooth(read, 0.3, 0.9) : read;
      const over = beat.state === 'PAGE_TURN' ? u : smooth(u, 0.47, 0.53);
      const down = beat.state === 'PAGE_TURN' ? u : u * 2 - over;
      const spot = vec((over * 2 - 1) * PAGE.w * 0.5 + (sweep - 0.5) * PAGE.w * 0.7, PAGE.h * (0.36 - down * 0.72), 0.02);
      pose.gaze.copy(this.reading.group.localToWorld(spot));
      pose.tilt += 0.035 * Math.sin(t * 0.37);
      switch (beat.state) {
        case 'HAPPY_REACTION':
          f[0] += 0.35 * env; f[1] += 0.5 * env; f[4] += 0.55 * env; f[2] += 0.06 * env;
          b[1] += 0.03 * env; pose.tilt += 0.12 * env;
          pose.gaze.lerp(camera, 0.16 * env);
          pose.hips.y += 0.004 * env * Math.sin(at * 9);
          break;
        case 'SURPRISED_REACTION': {
          const pop = smooth(at, 0.1, 0.32) * (1 - smooth(at, 1.7, 2.6));
          f[0] -= 0.3 * pop; f[2] += 0.5 * pop; f[3] += 1 * pop; f[4] += 1 * pop;
          b[1] -= 0.13 * pop;
          // Looks up from the page as if to say "did you know this?"
          pose.gaze.lerp(camera, 0.42 * smooth(at, 0.45, 0.95) * (1 - smooth(at, 1.7, 2.4)));
          break;
        }
        case 'THOUGHTFUL_REACTION':
          think = swell(at, 0.1, 4.3, 0.85, 0.8);
          f[0] -= 0.1 * env; f[5] += 0.45 * env; f[4] += 0.15 * env;
          pose.gaze.lerp(vec(-0.75, 1.55, 1.7), swell(at, 0.7, 3.6, 0.4));
          pose.tilt -= 0.13 * env; b[1] -= 0.05 * env;
          break;
        case 'LOOK_AT_USER':
          watch = swell(at, 0, beat.seconds, 0.45, 0.5);
          f[0] += 0.45 * env; f[1] += 0.35 * env; f[4] += 0.5 * env * (0.6 + 0.4 * Math.sin(at * 2));
          b[1] -= 0.06 * env; pose.tilt += 0.15 * env;
          break;
        case 'SMALL_LAUGH': {
          const shake = env * Math.max(0, Math.sin(at * 15)) * (1 - smooth(at, 1.6, 2.6));
          f[1] += 0.95 * env; f[2] += env * 0.22 + shake * 0.25; f[4] += 0.55 * env;
          pose.gaze.lerp(camera, 0.3 * env); pose.tilt -= 0.1 * env;
          b[1] += 0.05 * env - shake * 0.035; pose.hips.y += shake * 0.004;
          break;
        }
        case 'PAGE_TURN':
          turnPage = smooth(at, 0.55, 1.5);
          pinch = smooth(at, 0, 0.5) * (1 - smooth(at, 1.25, 1.95));
          b[3] -= 0.07 * Math.sin(Math.PI * clamp((at - 0.4) / 1.5, 0, 1));
          f[0] += 0.15 * env;
          if (at < 0.02 || at > 1.55) turnPage = null;
          break;
      }
      pose.gaze.lerp(camera, watch);
      const bob = 0.5 + 0.5 * Math.sin(this.alive * (this.asleep ? 0.8 : 1.15));
      b[1] += 0.012 * bob;
      this.embody(pose, camera);
      this.placeBook(t, { lower: 0.03 * Math.max(watch, this.look.gaze === 'student' ? this.felt : 0), near: this.state === 'SURPRISED_REACTION' ? 0.015 * env : 0, breathe: 0.004 * bob });
    }
    this.reading.setLeaf(turnPage);
    this.body(pose, t);
    this.legs(t, pose);
    this.arms(t, pinch, turnPage ?? (pinch ? 1 : 0), think);
    this.head(pose);
    this.express(pose.face, dt);
  }

  private toLocal(pos: THREE.Vector3, q: THREE.Quaternion) {
    this.rig.placeHips(pos.divideScalar(this.actor.parent!.scale.x), q);
  }

  private body(p: Pose, t: number) {
    const [yaw, lean, side, twist] = p.body;
    const sitting = smooth(t, 12.4, 13.1);
    const base = this.rig.hipsWorld().quat.multiply(this.hipsRestTurn.clone().invert());
    // A clip may leave the hips turned at the end of the walk; the story takes over from there
    const facing = euler(0, yaw, 0);
    const k = lerp(0.36, 0.14, sitting);
    this.toLocal(p.hips, facing.clone().multiply(euler(lean * k, 0, side * 0.12)).multiply(base).multiply(this.hipsRestTurn));
    const part = (name: string, l: number, s: number, w: number) =>
      this.rig.turn(name, facing.clone().multiply(euler(lean * l, -twist * w, side * s)).multiply(facing.clone().invert()));
    const rest = (1 - k) / 2;
    part('Spine', rest, 0.48, 0.45);
    part('Chest', rest, 0.4, 0.55);
  }

  private legs(t: number, p: Pose) {
    const weight = smooth(t, 0, 0.35);
    for (const s of ['L', 'R'] as const) {
      const f = footAt(this.feet[s], s === 'L' ? STEPS_L : STEPS_R, t);
      let pitch = f.pitch;
      // Heels leave the ground in the happy little hop, and the back foot pushes off while climbing
      pitch += 0.5 * swell(t, 5.5, 5.98, 0.2, 0.22);
      if (s === 'L') pitch += 0.7 * swell(t, 8.0, 9.3, 0.7, 0.35);
      const yaw = lerp(p.body[0], f.yaw, 0.6) + (s === 'L' ? 0.1 : -0.1);
      this.rig.leg(s, { at: vec(f.x, f.y, f.z), yaw: f.yaw, pitch }, vec(Math.sin(yaw), 0.25, Math.cos(yaw)), weight);
    }
  }

  /** Hands on the open book: under its lower outer corners, fingers up along the back of the cover. */
  private grip(side: Side) {
    const half = side === 'R' ? 'right' : 'left';
    const s = side === 'R' ? 1 : -1;
    const turn = this.reading.group.quaternion.clone().multiply(this.reading.halfTurn(half));
    const at = this.reading.group.localToWorld(this.reading.onHalf(half, vec(s * PAGE.w * 0.86, -PAGE.h * 0.5, -0.03)));
    return { at, turn: handTurn(vec(-s * 0.32, 0.95, 0.02).applyQuaternion(turn), vec(0, 0, 1).applyQuaternion(turn)) };
  }

  private arms(t: number, pinch: number, leaf: number, think: number) {
    const chest = this.rig.bones.Chest.getWorldQuaternion(quat()).multiply(this.chestRest.clone().invert());
    for (const side of ['L', 'R'] as const) {
      const out = side === 'L' ? 1 : -1;
      const keys: readonly Key[] = side === 'L' ? HAND_L : HAND_R;
      const [weight, x, y, z, fx, fy, fz, px, py, pz] = sample(keys, t);
      const goal: HandGoal = {
        at: vec(x, y, z),
        turn: handTurn(vec(fx, fy, fz), vec(px, py, pz)),
        elbow: vec(out * 0.75, -0.55, -0.65).applyQuaternion(chest),
        weight,
      };
      const hold = sample1(side === 'L' ? HOLD_L : HOLD_R, t);
      if (hold > 0) {
        const g = this.grip(side);
        goal.at.lerp(g.at, hold).add(vec(out * 0.05, 0.07, 0.03).multiplyScalar(Math.sin(Math.PI * hold)));
        goal.turn.slerp(g.turn, hold);
      }
      if (side === 'R' && pinch > 0) {
        const book = this.reading.group;
        const edge = this.reading.leafPoint(leaf, 1);
        const along = edge.clone().sub(this.reading.leafPoint(leaf, 0.7)).normalize();
        // Finger and thumb hold the free edge; the hand points along the arm, first up the page, then across
        const across = smooth(leaf, 0, 0.6);
        const fingers = vec(lerp(-0.5, -0.98, across), lerp(0.75, -0.02, across), -0.2).normalize();
        const at = book.localToWorld(edge.addScaledVector(along, 0.012).addScaledVector(fingers, -0.095).add(vec(0, -0.02, 0.02)));
        const turn = handTurn(fingers.clone().applyQuaternion(book.quaternion), vec(lerp(-0.4, 0, leaf), -0.15, -0.9).applyQuaternion(book.quaternion));
        const around = vec(0.075, -0.02, 0.02).applyQuaternion(book.quaternion).multiplyScalar(Math.sin(Math.PI * pinch));
        goal.at.lerp(at, pinch).add(around);
        goal.elbow.lerp(vec(-1, -0.35, -0.15).applyQuaternion(chest), pinch);
        goal.turn.slerp(turn, pinch);
      }
      if (side === 'R' && think > 0) {
        const head = this.rig.bones.Head;
        const face = head.getWorldPosition(vec());
        const facing = euler(0, SIT.yaw, 0);
        const at = face.add(vec(-0.055, -0.06, 0.135).applyQuaternion(facing));
        goal.at.lerp(at, think).add(vec(-0.05, 0, 0.06).applyQuaternion(facing).multiplyScalar(Math.sin(Math.PI * think)));
        goal.turn.slerp(handTurn(vec(0.35, 0.9, 0.05).applyQuaternion(facing), vec(0.15, 0.1, -1).applyQuaternion(facing)), think);
      }
      this.rig.arm(side, goal);
      let curl = sample1(side === 'L' ? CURL_L : CURL_R, t);
      if (side === 'R') curl = lerp(lerp(curl, 0.42, pinch), 0.62, think);
      this.rig.fingers(side, curl, Math.max(goal.weight, 0.0));
    }
  }

  private head(p: Pose) {
    const from = this.rig.bones.Head.getWorldPosition(vec()).add(vec(0, 0.12, 0));
    const chest = this.rig.bones.Chest.getWorldQuaternion(quat()).multiply(this.chestRest.clone().invert());
    const d = p.gaze.clone().sub(from).applyQuaternion(chest.clone().invert());
    // Soft limits: the neck slows down as it nears the end of its range
    const soft = (v: number, max: number) => max * Math.tanh(v / max);
    const yaw = soft(Math.atan2(d.x, Math.max(d.z, -0.2)), 1.15);
    const pitch = soft(Math.atan2(-d.y, Math.hypot(d.x, d.z)), 0.62);
    const inv = chest.clone().invert();
    const by = (name: string, y: number, x: number, roll: number) => this.rig.turn(name, chest.clone().multiply(euler(x, y, roll)).multiply(inv));
    const shake = p.turn ?? 0;
    by('Neck', yaw * 0.32 + shake * 0.35, pitch * 0.3, p.tilt * 0.4);
    by('Head', yaw * 0.5 + shake * 0.65, pitch * 0.48, p.tilt * 0.6);
    for (const eye of ['Eye_L', 'Eye_R']) by(eye, clamp(yaw * 0.22, -0.2, 0.2), clamp(pitch * 0.35, -0.1, 0.16), 0);
    // Long hair hangs down the back instead of sticking out when the head bows
    const hang = chest.clone().multiply(euler(-Math.max(0, pitch) * 0.62, 0, -p.tilt * 0.6)).multiply(inv);
    for (const hair of ['Hair_B', 'Hair_L', 'Hair_R']) if (this.rig.bones[hair]) this.rig.turn(hair, hang);
  }

  private placeBook(t: number, extra: { lower: number; near: number; breathe: number } | null) {
    const { group } = this.reading;
    const [x, y, z] = sample(BOOK_AT, t);
    group.position.set(x, y, z);
    // On the shelf the back cover is up; on the lap the pages face the reader
    const up = vec(0, 1, 0);
    const along = vec(Math.sin(SHELF.along), 0, Math.cos(SHELF.along));
    const lying = quat().setFromRotationMatrix(new THREE.Matrix4().makeBasis(up, along, up.clone().cross(along)));
    const read = euler(-(Math.PI / 2 - LAP.tilt), Math.PI + SIT.yaw, 0);
    group.quaternion.copy(lying).slerp(read, sample1(BOOK_TURN, t));
    if (extra) {
      group.position.y += extra.breathe - extra.lower + extra.near;
      group.position.z -= extra.near;
    }
    this.reading.setOpen(sample1(BOOK_OPEN, t));
    group.updateWorldMatrix(true, true);
  }

  private blink(dt: number) {
    this.blinkClock += dt;
    const u = (this.blinkClock - this.blinkAt) / 0.17;
    if (u >= 1) this.blinkAt = this.blinkClock + 1.8 + Math.random() * 3.4;
    const v = u > 0 && u < 1 ? Math.sin(Math.PI * u) ** 0.7 : 0;
    return { Blink_L: v, Blink_R: v };
  }

  /** The middle of the head, where the speech bubble's tail points. */
  headAt() {
    return this.rig.bones.Head.getWorldPosition(vec()).add(vec(0, 0.12, 0));
  }

  /** The companion's weight on the floor, for its soft shadow. */
  weightAt() {
    const p = this.rig.bones.Hips.getWorldPosition(vec());
    return p;
  }

  dispose() {
    this.mixer.stopAllAction();
    this.books.forEach((b) => b.dispose());
    this.reading.dispose();
  }
}
