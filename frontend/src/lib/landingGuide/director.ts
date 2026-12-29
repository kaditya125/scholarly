import type { MascotActionName } from '../../components/dashboard/StudentMascotStage';
import type { SpeechTone } from '../companionGuide';

/** Decides which of the two companions says what, and when. No DOM and no 3D, so every rule is unit-tested. */

export type Speaker = 'male' | 'female';

/** One line and what both of them do during it. */
export interface Beat<W extends string = Speaker> {
  who: W;
  /** Without a text it is a beat of acting only. */
  text?: string;
  tone?: SpeechTone;
  /** Gestures. Whoever has none listens. */
  acts?: Partial<Record<Speaker, MascotActionName[]>>;
  /** Where they look: at each other (the default), at the student, or at the thing they talk about. */
  look?: 'each' | 'student' | 'target';
  /** `data-duo` key of the thing they talk about; it is outlined and pointed at. */
  target?: string;
  /** Whoever is nearer to the target walks over to it first. */
  walk?: boolean;
  /** Time on screen. By default long enough to read the text. */
  ms?: number;
  /** For the page, e.g. to fill in the chat of the hero. */
  cue?: string;
  /** Stays on this beat for as long as the student is reading the target. */
  holdable?: boolean;
}

/** What wins when several things happen at once. */
export const PRIORITY = { warning: 70, asked: 60, explain: 50, feedback: 40, section: 30, play: 20, idle: 10 } as const;

export interface Scene<W extends string = Speaker> {
  id: string;
  priority: number;
  beats: Beat<W>[];
  /** The control it is about: news about a control replaces what was being said about that same control. */
  about?: string;
  /** Not again within this time. Infinity: once per visit. */
  cooldownMs?: number;
  loop?: boolean;
  /** Carries on after an interruption. */
  resumes?: boolean;
}

/** A line stays at least this long before something more important may cut in. */
export const MIN_LINE_MS = 1300;
const HOLD_CHECK_MS = 300;

export const readingMs = (text = '') => Math.min(6500, Math.max(2400, 1100 + text.length * 48));

export class DuoDirector<W extends string = Speaker> {
  private stack: { scene: Scene<W>; at: number }[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private shownAt = -Infinity;
  private last = new Map<string, number>();
  private paused = false;
  private waiting: Scene<W> | null = null;
  /** The student has moved off what is being said, so whatever they do next matters more. */
  private left = false;
  /** The student is reading; see Beat.holdable. */
  holding = false;

  constructor(
    private onBeat: (beat: Beat<W> | null, scene: Scene<W> | null) => void,
    private now: () => number = () => Date.now(),
  ) {}

  get current(): Scene<W> | null {
    return this.stack[this.stack.length - 1]?.scene ?? null;
  }

  /** False when it is not the time for it: something more important is on, or it was said just now. */
  play(scene: Scene<W>): boolean {
    const top = this.current;
    const lastAt = this.last.get(scene.id);
    if (lastAt !== undefined && this.now() - lastAt < (scene.cooldownMs ?? 0)) return false;
    if (top?.id === scene.id || this.waiting?.id === scene.id) return false;
    const sameThing = top?.about !== undefined && top.about === scene.about;
    // The pointer still resting on what was just clicked asks nothing new
    if (sameThing && top.priority === PRIORITY.feedback && scene.priority === PRIORITY.explain) return false;
    if (top && scene.priority < top.priority && !sameThing && !this.left) return false;
    // Something more important is already next in line
    if (this.waiting && scene.priority < this.waiting.priority) return false;
    if (this.paused) return false;
    clearTimeout(this.timer);
    // Let a running explanation finish at least a readable part of its line
    const shown = this.now() - this.shownAt;
    if (top && !sameThing && (scene.priority > top.priority || this.left) && shown < MIN_LINE_MS) {
      this.waiting = scene;
      this.timer = setTimeout(() => this.begin(scene), MIN_LINE_MS - shown);
    } else this.begin(scene);
    return true;
  }

  private begin(scene: Scene<W>) {
    this.waiting = null;
    this.left = false;
    while (this.stack.length && !this.current!.resumes) this.stack.pop();
    this.last.set(scene.id, this.now());
    this.stack.push({ scene, at: 0 });
    this.show();
  }

  /** The student moved on: drops what is waiting or being said about this control. */
  leave(about: string) {
    if (this.waiting?.about === about) {
      this.waiting = null;
      clearTimeout(this.timer);
      this.timer = setTimeout(this.next, MIN_LINE_MS);
      return;
    }
    if (this.current?.about !== about) return;
    clearTimeout(this.timer);
    this.left = true;
    // A moment longer, so a line does not vanish from under someone still reading it
    this.timer = setTimeout(() => this.finish(), MIN_LINE_MS);
  }

  private show() {
    const top = this.stack[this.stack.length - 1];
    if (!top) {
      this.onBeat(null, null);
      return;
    }
    const beat = top.scene.beats[top.at];
    this.shownAt = this.now();
    this.onBeat(beat, top.scene);
    clearTimeout(this.timer);
    this.timer = setTimeout(this.next, beat.ms ?? readingMs(beat.text));
  }

  private next = () => {
    const top = this.stack[this.stack.length - 1];
    if (!top) return;
    if (this.holding && top.scene.beats[top.at].holdable) {
      this.timer = setTimeout(this.next, HOLD_CHECK_MS);
      return;
    }
    top.at += 1;
    if (top.at < top.scene.beats.length) this.show();
    else if (top.scene.loop) {
      top.at = 0;
      this.show();
    } else this.finish();
  };

  private finish() {
    this.left = false;
    this.stack.pop();
    const below = this.stack[this.stack.length - 1];
    if (below) {
      // On to the line after the one that was interrupted
      below.at += 1;
      if (below.at >= below.scene.beats.length) {
        if (below.scene.loop) below.at = 0;
        else return this.finish();
      }
    }
    this.show();
  }

  /** Out of view: says nothing until `resume`, then goes on with the same line. */
  pause() {
    this.paused = true;
    this.waiting = null;
    clearTimeout(this.timer);
  }

  resume() {
    if (!this.paused) return;
    this.paused = false;
    if (this.stack.length) this.show();
  }

  /** Forgets everything that was going on, but not what has been said already. */
  stop() {
    clearTimeout(this.timer);
    this.waiting = null;
    this.left = false;
    this.stack = [];
    this.onBeat(null, null);
  }
}

/**
 * Where the pair stands while talking about something. Only one of them walks, the one nearer to it,
 * never past the partner, never out of the strip, and never further than `max`.
 */
export function walkPlan(
  homes: Record<Speaker, number>, targetX: number,
  room: { min: number; max: number; gap: number; reach: number },
): { who: Speaker; to: number } | null {
  const who: Speaker = targetX < (homes.male + homes.female) / 2 ? 'male' : 'female';
  const from = homes[who];
  const step = Math.max(-room.reach, Math.min(room.reach, targetX - from));
  let to = Math.max(room.min, Math.min(room.max, from + step));
  // He always stands to the left of her
  to = who === 'male' ? Math.min(to, homes.female - room.gap) : Math.max(to, homes.male + room.gap);
  return Math.abs(to - from) < 40 ? null : { who, to };
}
