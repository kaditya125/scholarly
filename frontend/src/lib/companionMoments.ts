import type { MascotActionName } from '../components/dashboard/StudentMascotStage';

/**
 * Results happen on other pages (/test, /quiz/attempts, chat, baseline) while the companion lives on
 * the dashboard. The latest result is left here and the dashboard plays the reaction once.
 */
export type CompanionMoment = { kind: 'test'; accuracy: number } | { kind: 'baseline' };

const MOMENT_KEY = 'sadhya_companion_moment_v1';
/** Older than this, a reaction would look unrelated to what the student just did. */
export const MOMENT_MAX_AGE_MS = 30 * 60 * 1000;

export function recordCompanionMoment(moment: CompanionMoment): void {
  try {
    sessionStorage.setItem(MOMENT_KEY, JSON.stringify({ ...moment, at: Date.now() }));
  } catch {
    // storage unavailable: the student simply gets no reaction
  }
}

/** Reads and clears the pending moment, so a reaction never replays. */
export function takeCompanionMoment(now = Date.now()): CompanionMoment | null {
  try {
    const raw = sessionStorage.getItem(MOMENT_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(MOMENT_KEY);
    const m = JSON.parse(raw);
    if (typeof m?.at !== 'number' || now - m.at > MOMENT_MAX_AGE_MS) return null;
    if (m.kind === 'baseline') return { kind: 'baseline' };
    if (m.kind === 'test' && Number.isFinite(m.accuracy)) return { kind: 'test', accuracy: m.accuracy };
    return null;
  } catch {
    return null;
  }
}

/** Sent by the layout when the student opens the navigation on the left. */
export const NAV_OPENED_EVENT = 'sadhya:nav-opened';

const STEP_GESTURE: Record<string, MascotActionName> = {
  profile: 'Nod_Yes',
  notebook: 'Explain',
  assessment: 'Thinking',
  chat: 'Wave_Greeting',
  explore: 'Look_Around',
};

/** Points at a getting-started card, then acts out the step; a finished step earns a thumbs-up. */
export function stepHint(stepId: string, done: boolean, isBeside: boolean): MascotActionName[] {
  return [isBeside ? 'Point_Down_Right' : 'Point_Down', done ? 'Thumbs_Up' : STEP_GESTURE[stepId] ?? 'Smile'];
}

/** A low score gets sympathy followed by an encouraging nod, never disapproval. */
export function reactionFor(moment: CompanionMoment): MascotActionName[] {
  if (moment.kind === 'baseline') return ['Celebrate'];
  if (moment.accuracy >= 90) return ['Surprised', 'Clap'];
  if (moment.accuracy >= 70) return ['Clap'];
  if (moment.accuracy >= 40) return ['Thumbs_Up'];
  return ['Sad', 'Nod_Yes'];
}
