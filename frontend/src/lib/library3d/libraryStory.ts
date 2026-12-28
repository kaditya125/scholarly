import type { Key, Step } from './timeline';

/**
 * The whole story in one place: where the books lie and what the companion does with them. Distances are
 * in the male companion's own units (he stands 1.5 high); the set is scaled for the female one.
 * x runs to the right of the screen, z towards the reader. Seconds count from the end of the walk in.
 */
export type StoryState =
  | 'PAGE_ENTER' | 'WALK_IN_FROM_RIGHT' | 'NOTICE_BOOKS' | 'CURIOUS_REACTION' | 'APPROACH_BOOK_PILE'
  | 'CLIMB_BOOK_STACK' | 'ADJUST_SITTING_POSITION' | 'PICK_UP_BOOK' | 'OPEN_BOOK' | 'READING_IDLE'
  | 'HAPPY_REACTION' | 'SURPRISED_REACTION' | 'THOUGHTFUL_REACTION' | 'PAGE_TURN' | 'LOOK_AT_USER'
  | 'SMALL_LAUGH' | 'RETURN_TO_READING';

/** Where the walk ends. */
export const STAND = { x: 0.68, z: 0.25 };
/** Top of the two large books that make the step, and top of the seat. */
export const STEP_TOP = 0.27;
export const SEAT_TOP = 0.57;
export const SIT = { x: -0.32, y: 0.655, z: -0.13, yaw: -0.3 };

export const CHAPTERS: [number, StoryState][] = [
  [0, 'NOTICE_BOOKS'],
  [1.6, 'APPROACH_BOOK_PILE'],
  [2.9, 'CURIOUS_REACTION'],
  [6.4, 'CLIMB_BOOK_STACK'],
  [13.2, 'ADJUST_SITTING_POSITION'],
  [15, 'PICK_UP_BOOK'],
  [18.2, 'OPEN_BOOK'],
  [20, 'READING_IDLE'],
];
export const STORY_END = 20;
export const stateAt = (t: number) => CHAPTERS.reduce((s, [from, name]) => (t >= from ? name : s), 'NOTICE_BOOKS' as StoryState);

const Q = -Math.PI / 2;

/** Right foot is towards the back of the stage while facing the pile. */
export const STEPS_R: Step[] = [
  { from: 1.65, to: 2.1, x: 0.5, y: 0, z: 0.16, yaw: Q * 0.75 },
  { from: 2.55, to: 2.95, x: 0.42, y: 0, z: 0.16, yaw: Q },
  { from: 7.2, to: 8.0, x: 0.12, y: STEP_TOP, z: 0.2, yaw: Q, high: 0.09 },
  { from: 10.35, to: 10.95, x: -0.4, y: STEP_TOP, z: 0.24, yaw: Q * 0.45, high: 0.05 },
  { from: 11.65, to: 12.0, x: -0.43, y: STEP_TOP, z: 0.27, yaw: -0.42, high: 0.035 },
];
export const STEPS_L: Step[] = [
  { from: 2.1, to: 2.55, x: 0.45, y: 0, z: 0.38, yaw: Q * 0.95 },
  { from: 8.75, to: 9.6, x: 0.0, y: STEP_TOP, z: 0.36, yaw: Q, high: 0.08 },
  { from: 11.0, to: 11.6, x: -0.2, y: STEP_TOP, z: 0.29, yaw: -0.16, high: 0.05 },
];

/** Hips: x, height, z. */
export const HIPS: Key[] = [
  [0, 0.68, 0.655, 0.24],
  [0.9, 0.69, 0.655, 0.235],
  [1.6, 0.67, 0.65, 0.255],
  [2.1, 0.58, 0.64, 0.27],
  [2.6, 0.48, 0.64, 0.25],
  [3.0, 0.45, 0.645, 0.26],
  [3.7, 0.4, 0.61, 0.25],
  [4.9, 0.4, 0.615, 0.25],
  [5.3, 0.45, 0.62, 0.26],
  [5.5, 0.455, 0.6, 0.26],
  [5.72, 0.455, 0.672, 0.26],
  [5.95, 0.455, 0.615, 0.26],
  [6.4, 0.45, 0.645, 0.27],
  [7.1, 0.44, 0.6, 0.33],
  [7.9, 0.38, 0.625, 0.33],
  [8.4, 0.24, 0.62, 0.27],
  [8.75, 0.18, 0.69, 0.23],
  [9.3, 0.13, 0.85, 0.22],
  [9.75, 0.07, 0.905, 0.27],
  [10.3, 0.03, 0.9, 0.33],
  [10.95, -0.14, 0.895, 0.3],
  [11.3, -0.33, 0.895, 0.23],
  [11.65, -0.27, 0.9, 0.25],
  [12.05, -0.32, 0.89, 0.23],
  [12.5, -0.32, 0.8, 0.12],
  [13.1, SIT.x, SIT.y - 0.008, SIT.z + 0.03],
  [13.35, SIT.x, SIT.y, SIT.z + 0.03],
  [13.75, SIT.x + 0.018, SIT.y + 0.018, SIT.z + 0.01],
  [14.1, SIT.x - 0.012, SIT.y + 0.012, SIT.z - 0.005],
  [14.5, SIT.x, SIT.y, SIT.z],
];

/** Body: yaw, leaning forward, leaning to its own right, twist of the shoulders to its own right. */
export const BODY: Key[] = [
  [0, 0, 0, 0, 0],
  [0.8, -0.06, 0, 0.02, 0.12],
  [1.6, -0.25, 0.03, 0, 0.25],
  [2.2, -0.95, 0.06, 0, 0.12],
  [2.9, Q * 0.94, 0.05, 0, 0],
  [3.7, Q * 0.98, 0.5, 0.05, 0.12],
  [4.9, Q * 0.98, 0.48, 0.08, 0.18],
  [5.4, Q * 0.92, 0.04, 0, -0.05],
  [5.72, Q * 0.88, -0.07, 0, -0.1],
  [6.3, Q * 0.94, 0.06, 0, 0],
  [7.1, Q, 0.34, 0.03, 0.1],
  [7.9, Q, 0.4, -0.02, 0.1],
  [8.6, Q, 0.62, 0.05, 0.1],
  [9.2, Q, 0.4, 0.08, 0.08],
  [9.8, Q, 0.12, -0.05, 0],
  [10.2, Q, 0.04, 0.05, 0],
  [10.9, Q * 0.72, 0.06, -0.03, -0.1],
  [11.5, -0.55, 0.05, 0.02, -0.12],
  [12.05, SIT.yaw, 0.12, 0, 0],
  [12.6, SIT.yaw, 0.62, 0, 0.05],
  [13.1, SIT.yaw, 0.4, 0, 0],
  [13.5, SIT.yaw, 0.06, 0.02, 0],
  [13.75, SIT.yaw, 0.08, 0.1, 0.03],
  [14.1, SIT.yaw, 0.05, -0.07, -0.03],
  [14.6, SIT.yaw, 0.07, 0, 0],
  [15.3, SIT.yaw, 0.08, 0.06, 0.2],
  [16.05, SIT.yaw, 0.16, 0.36, 0.32],
  [16.5, SIT.yaw, 0.15, 0.36, 0.3],
  [17.3, SIT.yaw, 0.08, 0.05, 0.06],
  [18, SIT.yaw, 0.1, 0, 0],
  [STORY_END, SIT.yaw, 0.12, 0, 0],
];

/** What the eyes rest on. The last point is the open book. */
export const GAZE: Key[] = [
  [0, 0.7, 1.2, 4],
  [0.35, 0.5, 1.1, 3],
  [0.75, -0.4, 0.55, 0.3],
  [1.6, -0.3, 0.5, 0.2],
  [2.4, -0.25, 0.55, 0.1],
  [3.1, -0.35, 0.6, 0.1],
  [4, -0.05, 0.57, 0.05],
  [4.8, -0.2, 0.57, 0],
  [5.25, -0.2, 0.7, 0.2],
  [5.6, 0.1, 1.1, 2.6],
  [6.2, 0.05, 1.05, 2.2],
  [6.75, 0, 0.4, 0.1],
  [7.6, 0.08, 0.27, 0.2],
  [8.6, -0.1, 0.45, 0.15],
  [9.6, -0.3, 0.35, 0.3],
  [10.3, -0.6, 0.5, 0.5],
  [11.1, -0.35, 0.9, 1.6],
  [11.8, -0.1, 0.5, 0.35],
  [12.3, -0.05, 0.4, 0.2],
  [13.1, -0.35, 0.4, 0.9],
  [13.9, -0.4, 0.95, 2.4],
  [14.7, -0.35, 1.05, 3],
  [15.2, -0.8, 0.66, 0.15],
  [16.4, -0.78, 0.68, 0.12],
  [17.2, -0.5, 0.8, 0.2],
  [18, -0.4, 0.84, 0.18],
];

/** Hand keys: weight, wrist x y z, then the way the fingers point and the way the palm faces. */
type HandKey = Key;
export const HAND_R: HandKey[] = [
  // Strokes the top book, then plants the hand on the seat to climb
  [3.0, 0, 0.2, 0.75, 0.12, -1, -0.1, 0, 0, -1, 0],
  [3.75, 1, 0.09, 0.66, 0.04, -1, -0.28, 0.05, 0, -1, 0.05],
  [4.05, 1, 0.04, 0.632, 0.02, -1, -0.14, 0.05, 0.1, -1, 0],
  [4.5, 1, 0.045, 0.632, 0.09, -1, -0.14, 0.3, 0.1, -1, 0],
  [4.9, 1, 0.05, 0.635, 0.02, -1, -0.14, -0.05, 0.1, -1, 0],
  [5.3, 1, 0.25, 0.9, 0.2, -0.3, 0.8, 0.3, 0, 0, 1],
  [5.7, 1, 0.24, 1.02, 0.22, -0.35, 1, 0.12, 0.1, 0.1, 1],
  [6.1, 1, 0.25, 0.98, 0.21, -0.35, 1, 0.12, 0.1, 0.1, 1],
  [6.7, 1, 0.13, 0.74, 0.08, -1, -0.2, 0, 0, -1, 0],
  [7.1, 1, 0.045, 0.632, 0.03, -1, -0.08, -0.1, 0, -1, 0],
  [9.0, 1, 0.045, 0.632, 0.03, -1, -0.08, -0.1, 0, -1, 0],
  [9.5, 0.6, -0.12, 0.85, 0.08, -1, 0, -0.2, 0, -1, 0],
  [9.95, 0, -0.15, 1.05, 0.02, -0.8, -0.2, -0.4, 0, -1, 0],
  [11.9, 0, -0.6, 0.9, 0.1, -0.3, -0.9, -0.1, 0, 0, -1],
  [12.55, 1, -0.575, 0.66, -0.04, -0.35, -0.5, -0.5, 0, -1, 0],
  [12.85, 1, -0.575, 0.633, -0.06, -0.5, -0.14, -0.7, 0, -1, 0],
  [13.4, 1, -0.575, 0.633, -0.06, -0.5, -0.14, -0.7, 0, -1, 0],
  // Thigh
  [14.4, 1, -0.44, 0.785, 0.04, 0.05, -0.1, 1, 0, -1, 0],
  [15.2, 1, -0.44, 0.785, 0.04, 0.05, -0.1, 1, 0, -1, 0],
];
export const HAND_L: HandKey[] = [
  [5.15, 0, 0.3, 0.8, 0.4, -0.3, 0.8, -0.3, 0, 0, -1],
  [5.7, 1, 0.25, 1.0, 0.31, -0.3, 1, -0.12, 0.1, 0.1, -1],
  [6.1, 1, 0.26, 0.96, 0.32, -0.3, 1, -0.12, 0.1, 0.1, -1],
  [6.7, 0, 0.35, 0.7, 0.42, -0.4, -0.6, 0, 0, 0, -1],
  [8.2, 0, 0.1, 0.8, 0.42, -0.4, -0.6, 0, 0.4, -0.4, -1],
  // Pushes on its own knee while standing up
  [8.6, 0.85, 0.12, 0.66, 0.33, -0.8, -0.5, -0.2, -0.2, -1, -0.2],
  [9.0, 0.85, 0.1, 0.7, 0.34, -0.8, -0.5, -0.2, -0.2, -1, -0.2],
  [9.7, 0.7, 0.05, 1.05, 0.62, 0, -0.1, 1, 0, -1, 0],
  [10.25, 0.6, 0.03, 1.0, 0.64, 0, -0.2, 1, 0, -1, 0],
  [10.9, 0, 0, 0.8, 0.5, 0, -0.8, 0.4, 0, -1, 0],
  [11.9, 0, 0, 0.9, 0.2, 0.3, -0.9, -0.1, 0, 0, -1],
  [12.55, 1, -0.06, 0.66, -0.0, 0.4, -0.5, -0.4, 0, -1, 0],
  [12.85, 1, -0.055, 0.633, -0.02, 0.6, -0.14, -0.55, 0, -1, 0],
  [13.55, 1, -0.055, 0.633, -0.02, 0.6, -0.14, -0.55, 0, -1, 0],
  [14.5, 1, -0.24, 0.785, 0.09, -0.15, -0.1, 1, 0, -1, 0],
  [17.0, 1, -0.24, 0.785, 0.09, -0.15, -0.1, 1, 0, -1, 0],
];
/** How closed the fingers are. */
export const CURL_R: Key[] = [[0, 0.2], [3.4, 0.12], [4, 0.06], [5, 0.1], [5.6, 0.72], [6.2, 0.6], [6.9, 0.1], [9.2, 0.1], [9.9, 0.2], [12.3, 0.1], [14.4, 0.22], [15.5, 0.05], [16.15, 0.05], [16.45, 0.34], [18, 0.3]];
export const CURL_L: Key[] = [[0, 0.2], [5.2, 0.15], [5.7, 0.72], [6.2, 0.6], [7, 0.2], [8.6, 0.15], [9.6, 0.1], [11, 0.2], [12.4, 0.1], [14.5, 0.22], [17.2, 0.1], [17.8, 0.3]];

/** From the hand being free to it holding the book. */
export const HOLD_R: Key[] = [[15.25, 0], [16.2, 1]];
export const HOLD_L: Key[] = [[17.05, 0], [17.85, 1]];

/** The book to be read: position of its spine, then how far it has come from the shelf to the lap. */
export const SHELF = { x: -0.815, y: 0.638, z: -0.06, along: -1.25 };
export const LAP = { x: -0.375, y: 0.89, z: 0.19, tilt: 0.6 };
export const BOOK_AT: Key[] = [
  [16.45, SHELF.x, SHELF.y, SHELF.z],
  [16.95, SHELF.x + 0.06, SHELF.y + 0.16, SHELF.z + 0.1],
  [17.5, -0.45, 0.9, 0.21],
  [18.1, LAP.x, LAP.y, LAP.z],
];
export const BOOK_TURN: Key[] = [[16.55, 0], [17.9, 1]];
export const BOOK_OPEN: Key[] = [[18.2, 0], [18.7, 0.18], [19.5, 1]];

/** Face: smile, broad smile, open jaw, rounded lips, raised brows, knitted brows. */
export const FACE: Key[] = [
  [0, 0.15, 0, 0, 0, 0, 0],
  [0.75, 0.1, 0, 0, 0, 0.1, 0],
  [1.1, 0.1, 0, 0.12, 0.35, 0.9, 0],
  [1.7, 0.55, 0, 0.05, 0, 0.5, 0],
  [3, 0.35, 0, 0, 0, 0.35, 0],
  [4.2, 0.45, 0, 0, 0.12, 0.6, 0],
  [5.1, 0.5, 0, 0, 0, 0.5, 0],
  [5.6, 0.2, 0.85, 0.35, 0, 0.9, 0],
  [6.2, 0.45, 0.4, 0.1, 0, 0.4, 0],
  [7.1, 0.12, 0, 0, 0, 0.1, 0.25],
  [8.7, 0, 0, 0.05, 0.15, 0, 0.5],
  [9.4, 0.05, 0, 0.08, 0.3, 0.3, 0.2],
  [10.1, 0.2, 0, 0.1, 0.25, 0.7, 0],
  [11, 0.65, 0.2, 0, 0, 0.3, 0],
  [12.5, 0.2, 0, 0, 0.1, 0.1, 0.15],
  [13.4, 0.5, 0, 0.12, 0.1, 0.4, 0],
  [14.3, 0.4, 0.55, 0.15, 0, 0.4, 0],
  [15.2, 0.5, 0, 0, 0, 0.5, 0],
  [16.3, 0.35, 0, 0, 0, 0.3, 0.05],
  [18.4, 0.45, 0, 0, 0, 0.5, 0],
  [19.4, 0.3, 0.2, 0.08, 0, 0.6, 0],
  [STORY_END, 0.22, 0, 0, 0, 0.05, 0],
];

/** What happens while reading, over and over: something small every few seconds, never the same twice in a row. */
export interface Beat { state: StoryState; seconds: number }
export const READING_LOOP: Beat[] = [
  { state: 'READING_IDLE', seconds: 4.5 },
  { state: 'HAPPY_REACTION', seconds: 2.8 },
  { state: 'RETURN_TO_READING', seconds: 2.6 },
  { state: 'PAGE_TURN', seconds: 2.4 },
  { state: 'READING_IDLE', seconds: 4 },
  { state: 'SURPRISED_REACTION', seconds: 2.8 },
  { state: 'RETURN_TO_READING', seconds: 3 },
  { state: 'THOUGHTFUL_REACTION', seconds: 4.4 },
  { state: 'PAGE_TURN', seconds: 2.4 },
  { state: 'READING_IDLE', seconds: 4.2 },
  { state: 'LOOK_AT_USER', seconds: 3.6 },
  { state: 'RETURN_TO_READING', seconds: 4 },
  { state: 'SMALL_LAUGH', seconds: 3 },
  { state: 'RETURN_TO_READING', seconds: 3 },
  { state: 'PAGE_TURN', seconds: 2.4 },
];
const LOOP_SECONDS = READING_LOOP.reduce((s, b) => s + b.seconds, 0);
/** How much of the two open pages has been read since the last page was turned. The loop ends with a turn. */
function read(index: number, at: number) {
  if (READING_LOOP[index].state === 'PAGE_TURN') return 1 - at / READING_LOOP[index].seconds;
  let done = at;
  let whole = READING_LOOP[index].seconds;
  for (let i = index - 1; i >= 0 && READING_LOOP[i].state !== 'PAGE_TURN'; i--) { done += READING_LOOP[i].seconds; whole += READING_LOOP[i].seconds; }
  for (let i = index + 1; READING_LOOP[i].state !== 'PAGE_TURN'; i++) whole += READING_LOOP[i].seconds;
  return done / whole;
}
export function beatAt(seconds: number) {
  let t = seconds % LOOP_SECONDS;
  for (let i = 0; i < READING_LOOP.length; i++) {
    const beat = READING_LOOP[i];
    if (t < beat.seconds) return { beat, at: t, read: read(i, t) };
    t -= beat.seconds;
  }
  return { beat: READING_LOOP[0], at: 0, read: 0 };
}
