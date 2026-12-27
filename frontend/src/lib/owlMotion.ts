/** How the landing page owl moves and what it says. Pure logic only, so it can be unit-tested. */

/** Pixels of the 582 x 640 owl picture, and degrees. Everything is 0 at rest. */
export interface OwlPose {
  yaw: number; // + looks to the viewer's right
  pitch: number; // + looks down
  roll: number; // + tilts to the viewer's right
  headX: number;
  headY: number;
  lean: number;
  crouch: number;
  lift: number;
  shiftX: number;
  puff: number; // 0..1 fluffed-up feathers
  wingR: number; // + raises the open wing
  wrist: number;
  wingL: number; // + opens the folded wing
  tail: number;
  lidU: number; // 0..1 closed
  lidL: number;
  pupil: number; // + wider
}

export const REST: OwlPose = {
  yaw: 0, pitch: 0, roll: 0, headX: 0, headY: 0, lean: 0, crouch: 0, lift: 0, shiftX: 0,
  puff: 0, wingR: 0, wrist: 0, wingL: 0, tail: 0, lidU: 0, lidL: 0, pupil: 0,
};
export const CHANNELS = Object.keys(REST) as (keyof OwlPose)[];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const ease = (u: number) => {
  const c = clamp(u, 0, 1);
  return c * c * c * (c * (c * 6 - 15) + 10);
};
const up = (t: number, a: number, b: number) => ease((t - a) / (b - a));
/** 0 → 1 → 0 between a and b, easing over `r` seconds at each end. */
const win = (t: number, a: number, b: number, r = 0.2) => up(t, a, a + r) * (1 - up(t, b - r, b));

/** One jump: bend the legs, fly a true arc with wings beating, land soft. */
function hop(t: number, at: number, height: number, air = 0.34): Partial<OwlPose> {
  const u = clamp((t - at) / air, 0, 1);
  const flying = win(t, at - 0.06, at + air + 0.05, 0.1);
  return {
    crouch: 20 * win(t, at - 0.2, at + 0.04, 0.1) + 24 * win(t, at + air - 0.03, at + air + 0.3, 0.1),
    lift: height * 4 * u * (1 - u),
    wingR: 26 * flying,
    wrist: -18 * flying,
    wingL: 20 * flying,
    tail: -10 * flying,
  };
}

function add(...parts: Partial<OwlPose>[]): Partial<OwlPose> {
  const sum: Partial<OwlPose> = {};
  for (const p of parts) for (const k of CHANNELS) if (p[k]) sum[k] = (sum[k] ?? 0) + p[k]!;
  return sum;
}

export type OwlGesture =
  | 'arrive' | 'wave' | 'present' | 'tilt' | 'ruffle' | 'stretch' | 'startle'
  | 'laugh' | 'petted' | 'toes' | 'highFive' | 'grump' | 'doze';

interface GestureSpec {
  /** Seconds; a held gesture stays until something else takes over. */
  length: number;
  hold?: boolean;
  /** Feet are off the ground, so nothing may cut it short. */
  locked?: boolean;
  /** Turns the head itself, so the gaze must not fight it. */
  ownsHead?: boolean;
  at: (t: number) => Partial<OwlPose>;
}

const ruffle = (t: number, a: number): Partial<OwlPose> => {
  const w = win(t, a, a + 1.15, 0.3);
  return {
    puff: w, yaw: 8 * w * Math.sin(t * 30), roll: 5 * w * Math.sin(t * 30 + 1), lidU: 0.85 * w, lidL: 0.4 * w,
    wingL: 7 * w * (1 + Math.sin(t * 34)) * 0.5, tail: 7 * w * Math.sin(t * 26), crouch: 5 * w,
  };
};

export const GESTURES: Record<OwlGesture, GestureSpec> = {
  arrive: {
    length: 1.87,
    locked: true,
    ownsHead: true,
    at: (t) =>
      add(hop(t, 0.25, 40), hop(t, 0.97, 34), {
        shiftX: -230 + 120 * up(t, 0.25, 0.59) + 110 * up(t, 0.97, 1.31),
        pitch: 5 * win(t, 1.22, 1.72),
        lean: 4 * win(t, 0.2, 1.42, 0.3),
      }),
  },
  wave: {
    length: 2.7,
    at: (t) => {
      const w = win(t, 0.12, 2.6, 0.42);
      const beat = win(t, 0.5, 2.3, 0.3);
      return {
        crouch: 6 * win(t, 0, 0.4, 0.18),
        wingR: 40 * w + 13 * beat * Math.sin(t * 10.5),
        wrist: 6 * w + 17 * beat * Math.sin(t * 10.5 - 1),
        roll: -9 * w, lean: -2.5 * w, lidL: 0.6 * w, wingL: 3 * w, tail: 5 * beat * Math.sin(t * 5),
      };
    },
  },
  present: {
    length: 1.2,
    hold: true,
    at: (t) => {
      const w = up(t, 0, 0.45);
      return {
        wingR: 7 * w + 4 * w * Math.sin(t * 3.1), wrist: 6 * w * Math.sin(t * 3.1 - 0.8),
        lean: 3 * w, headX: 7 * w, lidL: 0.32 * w, pupil: 0.14 * w,
        pitch: 9 * win(t, 0.5, 0.95) + 7 * win(t, 0.95, 1.4),
      };
    },
  },
  tilt: {
    length: 2.1,
    at: (t) => ({
      roll: 19 * win(t, 0, 1.15, 0.24) - 15 * win(t, 1.05, 2.1, 0.24),
      headX: 5 * win(t, 0, 1.15, 0.24) - 5 * win(t, 1.05, 2.1, 0.24),
      pupil: 0.16 * win(t, 0, 2.1),
    }),
  },
  ruffle: { length: 1.25, at: (t) => ruffle(t, 0) },
  stretch: {
    length: 2.3,
    at: (t) => {
      const w = win(t, 0, 2.2, 0.6);
      return { wingL: 30 * w, wingR: -14 * w, wrist: -10 * w, lean: 4 * w, crouch: 7 * w, lidU: 0.7 * w, lidL: 0.4 * w, tail: 12 * w, headY: -5 * w };
    },
  },
  startle: {
    length: 2.3,
    locked: true,
    ownsHead: true,
    at: (t) => {
      const flap = win(t, 0.16, 0.95, 0.14);
      return add(hop(t, 0.2, 62, 0.46), ruffle(t, 1.05), {
        headY: -9 * win(t, 0, 0.9), pupil: -0.22 * win(t, 0, 1), wingL: 22 * flap,
        wingR: 26 * flap * Math.sin(t * 24), wrist: 16 * flap * Math.sin(t * 24 - 1), pitch: -5 * win(t, 0, 0.8),
      });
    },
  },
  laugh: {
    length: 1.9,
    at: (t) => {
      const w = win(t, 0, 1.85, 0.3);
      const b = Math.abs(Math.sin(t * 9));
      return { crouch: 9 * w * b, lidU: 0.12 * w, lidL: 0.95 * w, lean: -4 * w, pitch: -6 * w, roll: 5 * w * Math.sin(t * 4.5), wingL: 9 * w * b, wingR: 9 * w * b, tail: 6 * w * Math.sin(t * 9) };
    },
  },
  petted: {
    length: 2,
    at: (t) => {
      const w = win(t, 0, 1.95, 0.4);
      return { lidU: 0.9 * w, lidL: 0.3 * w, roll: 11 * w + 3 * w * Math.sin(t * 5), headY: 7 * w, puff: 0.55 * w, tail: 5 * w * Math.sin(t * 4) };
    },
  },
  toes: {
    length: 1.7,
    locked: true,
    ownsHead: true,
    at: (t) => add(hop(t, 0.24, 30, 0.28), hop(t, 0.94, 18, 0.24), { pitch: 15 * win(t, 0, 1.6, 0.25), headX: 6 * win(t, 0, 1.6, 0.25), pupil: -0.12 * win(t, 0, 1) }),
  },
  highFive: {
    length: 1.7,
    at: (t) => {
      const w = win(t, 0, 1.6, 0.26);
      const slap = win(t, 0.48, 0.78, 0.14);
      return { crouch: 7 * win(t, 0, 0.3, 0.12), wingR: 44 * w - 20 * slap, wrist: 8 * w + 20 * slap, lean: 4 * slap, headX: 4 * w, lidL: 0.65 * w, wingL: 6 * w };
    },
  },
  grump: {
    length: 3.2,
    ownsHead: true,
    at: (t) => {
      const w = win(t, 0, 3.1, 0.35);
      return { yaw: -23 * w, pitch: -3 * w, lidU: 0.5 * w, lidL: 0.2 * w, puff: 0.7 * w, wingR: -16 * w, wrist: -10 * w, lean: -2 * w };
    },
  },
  doze: {
    length: 1.5,
    hold: true,
    ownsHead: true,
    at: (t) => {
      const w = up(t, 0, 1.5);
      const nod = up(t, 3, 5.4) * (1 - up(t, 5.4, 5.75)); // chin sinks, then a small start
      return { lidU: w, lidL: 0.35 * w, headY: 11 * w + 8 * nod, pitch: 7 * w + 7 * nod, roll: 4 * w, puff: 0.5 * w, wingR: -20 * w, wrist: -12 * w, crouch: 7 * w };
    },
  },
};

/** Where the head turns to face a point `dx`, `dy` screen pixels away from it. */
export function headFor(dx: number, dy: number): { yaw: number; pitch: number } {
  // The picture already faces a little right, so there is more room to turn left.
  return { yaw: clamp((dx / 380) * 20 - 2, -23, 16), pitch: clamp((dy / 300) * 13, -11, 13) };
}

export type OwlZone = 'head' | 'belly' | 'wing' | 'feet';

export function zoneAt(x: number, y: number): OwlZone {
  if (y > 555) return 'feet';
  if (x > 385) return 'wing';
  return y < 280 ? 'head' : 'belly';
}

const REPLIES: Record<OwlZone, { gesture: OwlGesture; text: string }> = {
  head: { gesture: 'petted', text: 'Ooh, right there' },
  belly: { gesture: 'laugh', text: 'Hoo hoo, that tickles!' },
  wing: { gesture: 'highFive', text: 'High five!' },
  feet: { gesture: 'toes', text: 'Mind my toes!' },
};

/** `taps` holds the times (ms) of recent taps, this one included. */
export function owlReply(zone: OwlZone, taps: number[], now: number): { gesture: OwlGesture; text: string } {
  const recent = taps.filter((at) => now - at < 5000).length;
  if (recent >= 7) return { gesture: 'grump', text: 'Hmph. I am reading.' };
  if (recent === 4) return { gesture: 'startle', text: 'Whoa! Easy there!' };
  return REPLIES[zone];
}
