/** How the landing page owl moves, feels and talks. Pure logic only, so it can be unit-tested. */

/** Degrees; distances are in hundredths of the model (the owl is about 80 tall). 0 everywhere is a calm, standing owl. */
export interface OwlPose {
  turn: number; // whole body, + to the viewer's right
  yaw: number; // head, + to the viewer's right
  pitch: number; // + looks down
  roll: number; // + tilts to the viewer's right
  neck: number; // + stretches tall
  lean: number; // + bows forward
  sway: number; // + leans to the viewer's right
  crouch: number;
  lift: number;
  shiftX: number;
  stepL: number; // foot off the floor
  stepR: number;
  puff: number; // 0..1 feathers fluffed up
  // L is the owl's own left wing, on the viewer's right
  openL: number; // 0 folded .. 1 spread
  openR: number;
  raiseL: number; // + lifts a spread wing; 45 is level
  raiseR: number;
  wristL: number;
  wristR: number;
  tail: number; // + lifts
  tailYaw: number;
  // Face
  lidU: number; // 0..1 closed
  lidL: number;
  wink: number; // closes one eye only
  brow: number; // + up
  browTilt: number; // + worried, - cross
  cheek: number; // 0..1 smile
  tuft: number; // + ear tufts up, - flat back
  beak: number; // 0..1 open
  pupil: number; // + wider
}

export const REST: OwlPose = {
  turn: 0, yaw: 0, pitch: 0, roll: 0, neck: 0, lean: 0, sway: 0, crouch: 0, lift: 0, shiftX: 0, stepL: 0, stepR: 0, puff: 0,
  openL: 0, openR: 0, raiseL: 0, raiseR: 0, wristL: 0, wristR: 0, tail: 0, tailYaw: 0,
  lidU: 0, lidL: 0, wink: 0, brow: 0, browTilt: 0, cheek: 0, tuft: 0, beak: 0, pupil: 0,
};
export const CHANNELS = Object.keys(REST) as (keyof OwlPose)[];

type Part = Partial<OwlPose>;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const ease = (u: number) => {
  const c = clamp(u, 0, 1);
  return c * c * c * (c * (c * 6 - 15) + 10);
};
const up = (t: number, a: number, b: number) => ease((t - a) / (b - a));
/** 0 → 1 → 0 between a and b, easing over `r` seconds at each end. */
const win = (t: number, a: number, b: number, r = 0.2) => up(t, a, a + r) * (1 - up(t, b - r, b));
const wave = (t: number, hz: number, lag = 0) => Math.sin(t * hz * Math.PI * 2 - lag);

export function add(...parts: Part[]): Part {
  const sum: Part = {};
  for (const p of parts) for (const k of CHANNELS) if (p[k]) sum[k] = (sum[k] ?? 0) + p[k]!;
  return sum;
}

/** Both wings spread and beating; the tips follow the shoulders. */
const flap = (t: number, w: number, hz: number, level = 40, size = 32): Part => {
  const beat = wave(t, hz);
  const lag = wave(t, hz, 1.1);
  return { openL: w, openR: w, raiseL: w * (level + size * beat), raiseR: w * (level + size * beat), wristL: w * 26 * lag, wristR: w * 26 * lag };
};

/** One jump: bend the legs, fly a true arc, land soft. */
const hop = (t: number, at: number, height: number, air = 0.34): Part => {
  const u = clamp((t - at) / air, 0, 1);
  const flying = win(t, at - 0.08, at + air + 0.08, 0.14);
  return {
    crouch: 3.4 * win(t, at - 0.22, at + 0.04, 0.11) + 3.6 * win(t, at + air - 0.03, at + air + 0.3, 0.1),
    lift: height * 4 * u * (1 - u), openL: 1.1 * flying, openR: 1.1 * flying, raiseL: 34 * flying, raiseR: 34 * flying, tail: 12 * flying,
  };
};

const ruffle = (t: number, a: number): Part => {
  const w = win(t, a, a + 1.2, 0.3);
  return {
    puff: w, yaw: 13 * w * wave(t, 5), roll: 9 * w * wave(t, 5, 1), lidU: 0.85 * w, lidL: 0.4 * w, openL: 0.16 * w, openR: 0.16 * w,
    tailYaw: 16 * w * wave(t, 5.5), crouch: 1.2 * w, tuft: -0.6 * w,
  };
};

/** Opens and closes the beak like syllables. */
const talk = (t: number, a: number, b: number, size = 0.7) => size * win(t, a, b, 0.1) * Math.abs(wave(t, 2.6));

export type OwlGesture =
  | 'arrive' | 'wave' | 'present' | 'tilt' | 'swivel' | 'ruffle' | 'stretch' | 'hoot' | 'wink'
  | 'startle' | 'laugh' | 'petted' | 'toes' | 'highFive' | 'grump' | 'sad' | 'celebrate' | 'doze';

interface GestureSpec {
  /** Seconds; a held gesture stays until something else takes over. */
  length: number;
  hold?: boolean;
  /** Feet leave the ground, so nothing may cut it short. */
  locked?: boolean;
  /** Turns the head itself, so the gaze must not fight it. */
  ownsHead?: boolean;
  at: (t: number) => Part;
}

export const GESTURES: Record<OwlGesture, GestureSpec> = {
  /** Glides in from the left on beating wings, lands and folds up. */
  arrive: {
    length: 2.3,
    locked: true,
    ownsHead: true,
    at: (t) => {
      const w = 1 - up(t, 1.25, 1.8);
      const down = up(t, 0, 1.25);
      return add(flap(t, w, 3.4, 42, 30), {
        shiftX: -62 * (1 - down), lift: 30 * (1 - down) * (1 - 0.25 * Math.sin(down * Math.PI)), turn: 34 * (1 - up(t, 0.7, 1.7)),
        lean: 16 * win(t, -1, 0.95, 0.4) - 12 * win(t, 0.75, 1.4, 0.25), stepL: 2 * win(t, -1, 1.2, 0.3), stepR: 2 * win(t, -1, 1.3, 0.3),
        crouch: 4.5 * win(t, 1.18, 1.75, 0.17), tail: 20 * win(t, 0.6, 1.5, 0.3), brow: 0.4 * win(t, 0, 1.4), puff: 0.35 * win(t, 1.6, 2.25),
      });
    },
  },
  wave: {
    length: 2.8,
    at: (t) => {
      const w = win(t, 0.1, 2.7, 0.45);
      const beat = win(t, 0.5, 2.3, 0.3);
      return {
        openR: w, raiseR: 92 * w + 13 * beat * wave(t, 1.9), wristR: 30 * beat * wave(t, 1.9, 1), roll: 9 * w, sway: 3 * w,
        cheek: 0.9 * w, lidL: 0.42 * w, brow: 0.5 * w, tuft: 0.6 * w, beak: talk(t, 0.45, 1.5, 0.6), tailYaw: 7 * beat * wave(t, 1.2),
      };
    },
  },
  present: {
    length: 1.2,
    hold: true,
    at: (t) => {
      const w = up(t, 0, 0.5);
      return {
        openL: w, raiseL: w * (40 + 5 * wave(t, 0.5)), wristL: w * 9 * wave(t, 0.5, 0.8), lean: 4 * w, sway: 2.5 * w, turn: 7 * w,
        cheek: 0.7 * w, lidL: 0.25 * w, brow: 0.55 * w, pupil: 0.16 * w, tuft: 0.7 * w,
        pitch: 11 * win(t, 0.5, 0.9) + 8 * win(t, 0.95, 1.35), beak: talk(t, 0.5, 1.4, 0.55),
      };
    },
  },
  tilt: {
    length: 2.4,
    at: (t) => {
      const a = win(t, 0, 1.3, 0.26);
      const b = win(t, 1.2, 2.4, 0.26);
      return { roll: 27 * a - 24 * b, neck: 1.6 * (a + b), pupil: 0.2 * win(t, 0, 2.4), brow: 0.6 * a + 0.4 * b, tuft: 0.6 * win(t, 0, 2.4) };
    },
  },
  /** The owl party trick: feet still, head almost all the way round, then a snap back. */
  swivel: {
    length: 3.1,
    ownsHead: true,
    at: (t) => ({
      yaw: -72 * win(t, 0, 1.5, 0.42) + 78 * win(t, 1.3, 3, 0.5), roll: -5 * win(t, 0, 1.4) + 5 * win(t, 1.5, 2.9), lidU: 0.35 * win(t, 1.3, 1.7, 0.15), brow: 0.3,
    }),
  },
  ruffle: { length: 1.3, at: (t) => ruffle(t, 0) },
  stretch: {
    length: 2.9,
    at: (t) => {
      const w = win(t, 0, 2.7, 0.7);
      return { openL: w, openR: w, raiseL: 58 * w, raiseR: 58 * w, wristL: 10 * w, wristR: 10 * w, neck: 2.4 * w, lean: -5 * w, pitch: -9 * w, lidU: 0.8 * w, lidL: 0.4 * w, beak: 0.85 * win(t, 0.6, 1.9, 0.4), tail: 16 * w, tuft: -0.8 * w };
    },
  },
  hoot: {
    length: 2,
    at: (t) => {
      const a = win(t, 0.15, 0.62, 0.16);
      const b = win(t, 0.72, 1.6, 0.2);
      return { puff: 0.4 * (a + b), neck: 1.2 * (a + b), beak: 0.6 * a + 0.75 * b, lean: 5 * (a + b), lidU: 0.3 * b, crouch: 1.2 * (a + b), tuft: 0.5 * (a + b) };
    },
  },
  wink: {
    length: 1.6,
    at: (t) => {
      const w = win(t, 0, 1.5, 0.3);
      return { wink: win(t, 0.35, 0.85, 0.12), cheek: 0.9 * w, roll: -8 * w, brow: 0.5 * w, tuft: 0.5 * w, lidL: 0.25 * w };
    },
  },
  startle: {
    length: 2.6,
    locked: true,
    ownsHead: true,
    at: (t) => {
      const shock = win(t, 0, 1.1, 0.12);
      return add(hop(t, 0.2, 13, 0.5), flap(t, win(t, 0.18, 1, 0.16) * 0.6, 5, 40, 34), ruffle(t, 1.3), {
        neck: 3 * shock, pupil: -0.42 * shock, brow: shock, tuft: 1.2 * shock, beak: 0.9 * win(t, 0.08, 0.9, 0.12), lean: -7 * shock,
      });
    },
  },
  laugh: {
    length: 2.1,
    at: (t) => {
      const w = win(t, 0, 2, 0.3);
      const b = Math.abs(wave(t, 1.9));
      return {
        crouch: 2.2 * w * b, lidU: 0.3 * w, lidL: 0.95 * w, cheek: w, brow: 0.6 * w, lean: -6 * w + 4 * w * b, pitch: -8 * w, roll: 7 * w * wave(t, 0.95),
        openL: 0.28 * w, openR: 0.28 * w, raiseL: 14 * w * b, raiseR: 14 * w * b, beak: 0.35 * w + 0.6 * w * b, tuft: 0.4 * w, puff: 0.3 * w,
      };
    },
  },
  petted: {
    length: 2.3,
    at: (t) => {
      const w = win(t, 0, 2.2, 0.4);
      return { lidU: 0.92 * w, lidL: 0.5 * w, cheek: w, roll: 13 * w + 4 * w * wave(t, 0.8), neck: -1.4 * w, puff: 0.6 * w, tuft: -0.9 * w, brow: 0.3 * w, tailYaw: 8 * w * wave(t, 1), sway: 2.5 * w * wave(t, 0.8) };
    },
  },
  toes: {
    length: 1.9,
    locked: true,
    ownsHead: true,
    at: (t) => add(hop(t, 0.26, 7, 0.3), hop(t, 1.02, 4.5, 0.26), {
      pitch: 26 * win(t, 0, 1.8, 0.25), lean: 6 * win(t, 0, 1.8, 0.25), pupil: -0.2 * win(t, 0, 1), brow: 0.8 * win(t, 0, 1.2), beak: 0.6 * win(t, 0.1, 0.7), stepL: 1.2 * win(t, 0.9, 1.4),
    }),
  },
  highFive: {
    length: 1.8,
    at: (t) => {
      const w = win(t, 0, 1.7, 0.28);
      const slap = win(t, 0.52, 0.8, 0.13);
      return { openL: w, raiseL: 88 * w - 18 * slap, wristL: 14 * w + 26 * slap, lean: 5 * slap, sway: 4 * w, cheek: w, lidL: 0.5 * w, brow: 0.6 * w, tuft: 0.7 * w, beak: 0.7 * win(t, 0.4, 1.1), crouch: 1.6 * win(t, 0, 0.3, 0.12) };
    },
  },
  grump: {
    length: 3.4,
    ownsHead: true,
    at: (t) => {
      const w = win(t, 0, 3.3, 0.35);
      return { yaw: -44 * w, turn: -10 * w, pitch: -5 * w, lidU: 0.46 * w, brow: -0.9 * w, browTilt: -1 * w, puff: 0.75 * w, tuft: -1 * w, neck: -1.2 * w, tail: 8 * w * Math.abs(wave(t, 1)), stepR: 1.6 * win(t, 0.9, 1.15, 0.1) + 1.6 * win(t, 1.35, 1.6, 0.1) };
    },
  },
  sad: {
    length: 3,
    at: (t) => {
      const w = win(t, 0, 2.9, 0.6);
      return { pitch: 17 * w, neck: -2 * w, lean: 6 * w, lidU: 0.42 * w, browTilt: w, brow: 0.35 * w, tuft: -1 * w, openL: 0.1 * w, openR: 0.1 * w, pupil: 0.25 * w, crouch: 1.6 * w, tail: -5 * w };
    },
  },
  celebrate: {
    length: 3,
    locked: true,
    at: (t) => add(hop(t, 0.3, 11, 0.4), hop(t, 1.15, 14, 0.44), flap(t, win(t, 0.1, 2.5, 0.25) * 0.55, 3.2, 62, 30), {
      turn: 16 * wave(t, 0.7) * win(t, 0, 2.8, 0.4), cheek: win(t, 0, 2.8), lidL: 0.7 * win(t, 0, 2.8), brow: 0.8 * win(t, 0, 2.4), tuft: win(t, 0, 2.6), beak: 0.8 * win(t, 0.2, 2.2),
    }),
  },
  doze: {
    length: 1.6,
    hold: true,
    ownsHead: true,
    at: (t) => {
      const w = up(t, 0, 1.6);
      const nod = up(t, 3, 5.4) * (1 - up(t, 5.4, 5.75)); // chin sinks, then a small start
      return { lidU: w, lidL: 0.35 * w, neck: -2.2 * w, pitch: 12 * w + 13 * nod, roll: 6 * w, puff: 0.6 * w, crouch: 2.4 * w, tuft: -0.7 * w, beak: 0.12 * w };
    },
  },
};

/** Where the head turns to face a point `dx`, `dy` screen pixels away from it. */
export function headFor(dx: number, dy: number): { yaw: number; pitch: number } {
  return { yaw: clamp((Math.atan2(dx, 330) * 180) / Math.PI, -62, 52), pitch: clamp((Math.atan2(dy, 520) * 180) / Math.PI, -20, 26) };
}

export type OwlZone = 'head' | 'belly' | 'wing' | 'feet';

const REPLIES: Record<OwlZone, { gesture: OwlGesture; text: string }> = {
  head: { gesture: 'petted', text: 'Ooh, right there' },
  belly: { gesture: 'laugh', text: 'Hoo hoo, that tickles!' },
  wing: { gesture: 'highFive', text: 'High five!' },
  feet: { gesture: 'toes', text: 'Mind my toes!' },
};

/** Long enough to go on teasing it after it has calmed down from a fright. */
export const TAP_MEMORY_MS = 9000;

/** `taps` holds the times (ms) of recent taps, this one included. */
export function owlReply(zone: OwlZone, taps: number[], now: number): { gesture: OwlGesture; text: string } {
  const within = (ms: number) => taps.filter((at) => now - at < ms).length;
  if (within(TAP_MEMORY_MS) >= 7) return { gesture: 'grump', text: 'Hmph. I am reading.' };
  if (within(3000) === 4) return { gesture: 'startle', text: 'Whoa! Easy there!' };
  return REPLIES[zone];
}

/** What it does by itself, by likelihood. */
const IDLE: [OwlGesture, number][] = [['tilt', 5], ['swivel', 3], ['ruffle', 3], ['stretch', 2], ['hoot', 3], ['wink', 2], ['wave', 2]];
export function idleGesture(r: number): OwlGesture {
  let left = r * IDLE.reduce((n, [, w]) => n + w, 0);
  for (const [g, w] of IDLE) if ((left -= w) < 0) return g;
  return 'tilt';
}

/** How quickly each part answers, in 1/s: heads snap round, a body has weight. */
const SPEED: Partial<Record<keyof OwlPose, number>> = {
  yaw: 13, pitch: 13, roll: 14, turn: 9, lift: 60, shiftX: 40, crouch: 30, lean: 11, sway: 11, puff: 13, openL: 13, openR: 13, raiseL: 24, raiseR: 24,
  wristL: 24, wristR: 24, stepL: 24, stepR: 24, lidU: 45, lidL: 22, wink: 45, beak: 40, pupil: 10,
};
/** Moves `pose` towards `target` on critically damped springs, so any change of mind stays smooth. */
export function settle(pose: OwlPose, speed: OwlPose, target: OwlPose, dt: number): void {
  for (const k of CHANNELS) {
    const w = SPEED[k] ?? 16;
    const gap = pose[k] - target[k];
    const push = (speed[k] + w * gap) * dt;
    const fade = Math.exp(-w * dt);
    speed[k] = (speed[k] - w * push) * fade;
    pose[k] = target[k] + (gap + push) * fade;
  }
}
/** 0..1 closed at `t` seconds into a blink; it is over after 0.24 s. */
export const blinkAt = (t: number) => (t < 0 ? 0 : t < 0.07 ? t / 0.07 : Math.max(0, 1 - (t - 0.1) / 0.13));
/** The eyes get there first, the head follows: how far they lead, in degrees. */
export const eyesLead = (d: number, most: number) => Math.max(-most, Math.min(most, d * 0.4));
