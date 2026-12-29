import type { MascotActionName } from '../../components/dashboard/StudentMascotStage';

/**
 * What the companion can show. One table drives both of them: the walking companion plays the clips and
 * keeps the face afterwards, the reading one takes the face and the small body language. Expressions
 * only; the companion never says it has feelings of its own.
 */
export type Emotion =
  | 'happy' | 'excited' | 'encouraging' | 'thinking' | 'curious' | 'surprised' | 'confused' | 'sad'
  | 'disappointed' | 'angry' | 'sleepy' | 'focused' | 'celebrating' | 'proud' | 'listening';

/** Shape keys of both models, 0 to 1. `lids` closes both eyes part of the way. */
export interface Face {
  Smile?: number; Smile_Broad?: number; Frown?: number; Mouth_O?: number; Jaw_Open?: number;
  Brow_Up?: number; Brow_Furrow?: number; Brow_Sad?: number; lids?: number;
}
export interface EmotionLook {
  face: Face;
  clips: MascotActionName[];
  /** Where the eyes go while reading: at the student, on the book, or up in thought. */
  gaze: 'student' | 'book' | 'up' | 'down';
  /** Head to its left (+) or right, and leaning towards (+) or away from the student. */
  tilt: number;
  lean: number;
  /** A quick shake of the head or a bounce, in strength. */
  shake?: number;
  bounce?: number;
  seconds: number;
}

export const EMOTIONS: Record<Emotion, EmotionLook> = {
  happy: { face: { Smile: 0.6, Smile_Broad: 0.45, Brow_Up: 0.35 }, clips: ['Smile'], gaze: 'student', tilt: 0.1, lean: 0.02, seconds: 3 },
  excited: { face: { Smile_Broad: 0.95, Jaw_Open: 0.3, Brow_Up: 0.85 }, clips: ['Laugh'], gaze: 'student', tilt: 0.06, lean: 0.07, bounce: 0.7, seconds: 3 },
  encouraging: { face: { Smile: 0.7, Smile_Broad: 0.2, Brow_Up: 0.45 }, clips: ['Thumbs_Up'], gaze: 'student', tilt: 0.13, lean: 0.05, seconds: 3.4 },
  thinking: { face: { Brow_Furrow: 0.4, Brow_Up: 0.2, Mouth_O: 0.12 }, clips: ['Thinking'], gaze: 'up', tilt: -0.14, lean: -0.03, seconds: 3.6 },
  curious: { face: { Smile: 0.25, Brow_Up: 0.75, Mouth_O: 0.15 }, clips: ['Look_Around'], gaze: 'student', tilt: 0.2, lean: 0.08, seconds: 3.2 },
  surprised: { face: { Brow_Up: 1, Mouth_O: 0.95, Jaw_Open: 0.45 }, clips: ['Surprised'], gaze: 'student', tilt: 0, lean: -0.12, seconds: 2.2 },
  confused: { face: { Brow_Furrow: 0.45, Brow_Up: 0.35, Mouth_O: 0.25, Frown: 0.2 }, clips: ['Confused_Shrug'], gaze: 'student', tilt: -0.24, lean: -0.02, seconds: 2.8 },
  sad: { face: { Brow_Sad: 0.8, Frown: 0.55, lids: 0.15 }, clips: ['Sad'], gaze: 'down', tilt: -0.08, lean: 0.06, seconds: 3 },
  disappointed: { face: { Brow_Sad: 0.55, Frown: 0.35, lids: 0.25 }, clips: ['Shake_No'], gaze: 'down', tilt: -0.12, lean: 0.03, shake: 0.4, seconds: 2.8 },
  // Comic, with puffed-up brows and a head shake; it never points at the student's work
  angry: { face: { Brow_Furrow: 1, Frown: 0.85, Jaw_Open: 0.12 }, clips: ['Angry'], gaze: 'student', tilt: 0, lean: 0.1, shake: 1, seconds: 3.4 },
  sleepy: { face: { lids: 0.72, Brow_Sad: 0.2, Mouth_O: 0.1 }, clips: ['Blink'], gaze: 'down', tilt: 0.2, lean: 0.12, seconds: 6 },
  focused: { face: { Brow_Furrow: 0.28, Smile: 0.12 }, clips: ['Nod_Yes'], gaze: 'book', tilt: 0, lean: 0.06, seconds: 5 },
  celebrating: { face: { Smile_Broad: 1, Jaw_Open: 0.4, Brow_Up: 0.8 }, clips: ['Celebrate'], gaze: 'student', tilt: 0.05, lean: 0.04, bounce: 1, seconds: 3.6 },
  proud: { face: { Smile: 0.85, Smile_Broad: 0.35, Brow_Up: 0.3, lids: 0.12 }, clips: ['Clap'], gaze: 'student', tilt: 0.12, lean: -0.05, seconds: 3.4 },
  listening: { face: { Smile: 0.35, Brow_Up: 0.4 }, clips: ['Nod_Yes'], gaze: 'student', tilt: 0.17, lean: 0.07, seconds: 4 },
};
