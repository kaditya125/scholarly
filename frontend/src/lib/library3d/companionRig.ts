import * as THREE from 'three';

/**
 * Poses a companion's own skeleton from goals ("this foot here, that hand on the book"). Legs and arms are
 * solved as two-bone chains that keep their length and only ever bend the way a knee or an elbow bends.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const X = V(1, 0, 0);
const Y = V(0, 1, 0);
const Z = V(0, 0, 1);

export type Side = 'L' | 'R';

export interface HandGoal {
  /** Where the wrist goes. */
  at: THREE.Vector3;
  /** Which way the fingers point and the palm faces; see handTurn. */
  turn: THREE.Quaternion;
  /** The direction the elbow is pushed out to. */
  elbow: THREE.Vector3;
  /** 0 keeps the arm of the clip that is playing, 1 reaches the goal. */
  weight: number;
}

export interface FootGoal {
  /** Where the sole is, under the ankle. */
  at: THREE.Vector3;
  yaw: number;
  /** Heel up is positive. */
  pitch: number;
}

/** Rotation that carries one pair of directions onto another; the first of each pair is matched exactly. */
const m1 = new THREE.Matrix4();
const basis = (main: THREE.Vector3, side: THREE.Vector3) => {
  const a = main.clone().normalize();
  const c = a.clone().cross(side).normalize();
  const b = c.clone().cross(a);
  return new THREE.Quaternion().setFromRotationMatrix(m1.makeBasis(a, b, c));
};

export const handTurn = (fingers: THREE.Vector3, palm: THREE.Vector3) => basis(fingers, palm);

interface Limb {
  upper: THREE.Bone;
  lower: THREE.Bone;
  end: THREE.Bone;
  lenU: number;
  lenL: number;
  /** Undoes the rest direction, so that a wanted direction can be applied to the bone. */
  fixU: THREE.Quaternion;
  fixL: THREE.Quaternion;
}

export class CompanionRig {
  readonly bones: Record<string, THREE.Bone> = {};
  readonly hipsRest: THREE.Vector3;
  private rest = new Map<THREE.Bone, THREE.Quaternion>();
  private restWorld = new Map<THREE.Bone, THREE.Quaternion>();
  private legs: Record<Side, Limb>;
  private arms: Record<Side, Limb>;
  private handFix: Record<Side, THREE.Quaternion>;
  /** How high the ankle is above the sole, and how far the ball of the foot is ahead of it. */
  readonly ankle: number;
  readonly ball: number;
  private fist = new Map<THREE.Bone, THREE.Quaternion>();
  private morphs: { mesh: THREE.Mesh; index: number; name: string }[] = [];

  constructor(readonly root: THREE.Object3D, clips: THREE.AnimationClip[]) {
    root.updateWorldMatrix(true, true);
    root.traverse((o) => {
      if ((o as THREE.Bone).isBone) {
        const b = o as THREE.Bone;
        this.bones[b.name] = b;
        this.rest.set(b, b.quaternion.clone());
        this.restWorld.set(b, b.getWorldQuaternion(new THREE.Quaternion()));
      }
      const mesh = o as THREE.Mesh;
      for (const [name, index] of Object.entries(mesh.morphTargetDictionary ?? {})) this.morphs.push({ mesh, index, name });
    });
    const at = (n: string) => this.bones[n].getWorldPosition(V());
    this.hipsRest = at('Hips');
    const limb = (u: string, l: string, e: string, bend: THREE.Vector3): Limb => {
      const [pu, pl, pe] = [at(u), at(l), at(e)];
      const fix = (from: THREE.Vector3, to: THREE.Vector3, bone: string) =>
        basis(to.clone().sub(from), bend).invert().multiply(this.restWorld.get(this.bones[bone])!);
      return {
        upper: this.bones[u], lower: this.bones[l], end: this.bones[e],
        lenU: pu.distanceTo(pl), lenL: pl.distanceTo(pe),
        fixU: fix(pu, pl, u), fixL: fix(pl, pe, l),
      };
    };
    this.legs = { L: limb('Thigh_L', 'Shin_L', 'Foot_L', Z), R: limb('Thigh_R', 'Shin_R', 'Foot_R', Z) };
    const back = V(0, 0, -1);
    this.arms = { L: limb('UpperArm_L', 'Forearm_L', 'Hand_L', back), R: limb('UpperArm_R', 'Forearm_R', 'Hand_R', back) };
    const hand = (s: Side) => {
      const wrist = at(`Hand_${s}`);
      const fingers = at(`Middle1_${s}`).sub(wrist);
      const across = at(`Index1_${s}`).sub(at(`Pinky1_${s}`));
      const palm = s === 'L' ? fingers.clone().cross(across) : across.cross(fingers);
      return basis(fingers, palm).invert().multiply(this.restWorld.get(this.bones[`Hand_${s}`])!);
    };
    this.handFix = { L: hand('L'), R: hand('R') };
    this.ankle = at('Foot_L').y;
    this.ball = at('Toe_L').z - at('Foot_L').z;
    // The closed hand of an existing gesture shows how these particular fingers bend
    const gesture = clips.find((c) => c.name === 'Thumbs_Up');
    for (const track of gesture?.tracks ?? []) {
      const [bone, prop] = track.name.split('.');
      if (prop !== 'quaternion' || !/^(Index|Middle|Ring|Pinky)\d_R$/.test(bone)) continue;
      const i = Math.floor(track.times.length / 2) * 4;
      const q = new THREE.Quaternion().fromArray(track.values as unknown as number[], i);
      const right = this.bones[bone];
      const turn = this.rest.get(right)!.clone().invert().multiply(q);
      this.fist.set(right, q);
      const left = this.bones[bone.replace('_R', '_L')];
      // Mirrored bones are mirrored across their own X axis
      this.fist.set(left, this.rest.get(left)!.clone().multiply(new THREE.Quaternion(turn.x, -turn.y, -turn.z, turn.w)));
    }
  }

  /** Takes the body where a clip put it, so that everything afterwards works from one place. */
  hipsWorld() {
    this.bones.Root.updateWorldMatrix(true, true);
    return { pos: this.bones.Hips.getWorldPosition(V()), quat: this.bones.Hips.getWorldQuaternion(new THREE.Quaternion()) };
  }

  placeHips(pos: THREE.Vector3, quat: THREE.Quaternion) {
    this.bones.Root.position.set(0, 0, 0);
    this.bones.Root.quaternion.identity();
    this.bones.Hips.position.copy(pos);
    this.bones.Hips.quaternion.copy(quat);
    this.bones.Root.updateWorldMatrix(true, true);
  }

  /** Turns a bone about axes given in the world, keeping what the clip already does to it. */
  turn(name: string, q: THREE.Quaternion) {
    const bone = this.bones[name];
    const parent = bone.parent!.getWorldQuaternion(new THREE.Quaternion());
    bone.quaternion.premultiply(parent.clone().invert().multiply(q).multiply(parent));
    bone.updateWorldMatrix(false, true);
  }

  private setWorld(bone: THREE.Bone, world: THREE.Quaternion, weight: number) {
    const local = bone.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world);
    if (weight >= 1) bone.quaternion.copy(local);
    else bone.quaternion.slerp(local, weight);
    bone.updateWorldMatrix(false, true);
  }

  private solve(l: Limb, target: THREE.Vector3, pole: THREE.Vector3, weight: number) {
    const from = l.upper.getWorldPosition(V());
    const to = target.clone().sub(from);
    // Never fully straight: a locked knee or elbow looks and moves wrong
    // and it slows down on the way there, so the joint does not snap as the limb stretches out
    const full = (l.lenU + l.lenL) * 0.998;
    const soft = full * 0.03;
    const far = to.length();
    const near = far > full - soft ? full - soft * Math.exp(-(far - full + soft) / soft) : far;
    const reach = Math.max(near, Math.abs(l.lenU - l.lenL) + 0.02);
    const dir = to.normalize();
    const out = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
    const cos = (l.lenU ** 2 + reach ** 2 - l.lenL ** 2) / (2 * l.lenU * reach);
    const bend = Math.acos(THREE.MathUtils.clamp(cos, -1, 1));
    const u = dir.clone().multiplyScalar(Math.cos(bend)).addScaledVector(out, Math.sin(bend));
    const lower = dir.clone().multiplyScalar(reach).addScaledVector(u, -l.lenU).normalize();
    // Both bones turn about the same hinge, so neither can roll over however far the joint bends
    const hinge = dir.clone().cross(out);
    this.setWorld(l.upper, basis(u, hinge.clone().cross(u)).multiply(l.fixU), weight);
    this.setWorld(l.lower, basis(lower, hinge.clone().cross(lower)).multiply(l.fixL), weight);
  }

  leg(side: Side, foot: FootGoal, knee: THREE.Vector3, weight = 1) {
    if (weight <= 0) return;
    const turn = new THREE.Quaternion().setFromAxisAngle(Y, foot.yaw);
    // When the heel rises the foot rolls over its ball, which stays where it is
    const heel = Math.max(0, foot.pitch);
    const tilt = turn.clone().multiply(new THREE.Quaternion().setFromAxisAngle(X, foot.pitch));
    const ball = V(0, 0, this.ball).applyQuaternion(turn);
    const back = V(0, this.ankle, -this.ball).applyQuaternion(tilt);
    const ankle = foot.pitch > 0 ? foot.at.clone().add(ball).add(back) : foot.at.clone().add(V(0, this.ankle, 0));
    this.solve(this.legs[side], ankle, knee, weight);
    const f = this.bones[`Foot_${side}`];
    this.setWorld(f, tilt.multiply(this.restWorld.get(f)!), weight);
    const toe = this.bones[`Toe_${side}`];
    this.setWorld(toe, turn.clone().multiply(new THREE.Quaternion().setFromAxisAngle(X, foot.pitch - Math.min(heel, 0.9))).multiply(this.restWorld.get(toe)!), weight);
  }

  arm(side: Side, goal: HandGoal) {
    if (goal.weight <= 0) return;
    this.solve(this.arms[side], goal.at, goal.elbow, goal.weight);
    const hand = this.bones[`Hand_${side}`];
    const twistBone = this.bones[`ForeTwist_${side}`];
    // A wrist bends about 70 degrees either way; the hand gives way before it goes further
    const forearm = hand.getWorldPosition(V()).sub(this.arms[side].lower.getWorldPosition(V())).normalize();
    const fingers = V(1, 0, 0).applyQuaternion(goal.turn);
    const bend = fingers.angleTo(forearm);
    const eased = bend < 0.8 ? bend : 0.8 + 0.45 * (1 - Math.exp((0.8 - bend) / 0.45));
    const give = new THREE.Quaternion();
    if (bend > 0.8) give.setFromAxisAngle(fingers.clone().cross(forearm).normalize(), bend - eased);
    const wanted = give.multiply(goal.turn).multiply(this.handFix[side]);
    // Turning the palm happens along the forearm; the wrist itself only bends
    twistBone.quaternion.slerp(this.rest.get(twistBone)!, goal.weight);
    twistBone.updateWorldMatrix(false, true);
    const local = twistBone.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(wanted).multiply(this.rest.get(hand)!.clone().invert());
    if (local.w < 0) local.set(-local.x, -local.y, -local.z, -local.w);
    // Counted from the side a palm can really turn to, so a half turn never flips to the other way round
    let angle = 2 * Math.atan2(local.y, local.w);
    if (side === 'R' ? angle > 2.4 : angle < -2.4) angle -= Math.sign(angle) * Math.PI * 2;
    angle = THREE.MathUtils.clamp(angle, -2.1, 2.1);
    twistBone.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(Y, angle * 0.6 * goal.weight));
    twistBone.updateWorldMatrix(false, true);
    this.setWorld(hand, wanted, goal.weight);
  }

  wrist(side: Side) { return this.bones[`Hand_${side}`].getWorldPosition(V()); }

  /** 0 open, 1 a closed fist; the thumb keeps its natural place. */
  fingers(side: Side, curl: number, weight: number) {
    for (const [bone, closed] of this.fist) {
      if (!bone.name.endsWith(side)) continue;
      bone.quaternion.slerp(this.rest.get(bone)!.clone().slerp(closed, curl), weight);
    }
  }

  face(weights: Record<string, number>) {
    for (const m of this.morphs) m.mesh.morphTargetInfluences![m.index] = weights[m.name] ?? 0;
  }
}
export { V as vec, X as AXIS_X, Y as AXIS_Y, Z as AXIS_Z };
