import type { CompanionEvent, CompanionEventType } from './events';
import type { Emotion } from './emotions';
import type { SpeechTone } from '../companionGuide';

/**
 * Decides whether and how to react to something that happened. The order when several things compete is
 * fixed: an assessment is never interrupted; then the exam, an achievement, advice, an ordinary
 * reaction, and only then idling. Pure, apart from remembering what was said, so every rule is tested.
 */
export const PRIORITY = { exam: 50, achievement: 40, advice: 30, reaction: 20, idle: 10 } as const;

export interface Reaction {
  emotion: Emotion;
  /** Shown after the first, e.g. sorry and then encouraging. */
  then?: Emotion;
  text: string | null;
  tone: SpeechTone;
  priority: number;
}

interface Rule {
  priority: number;
  cooldownMs: number;
  react: (e: any) => { emotion: Emotion; then?: Emotion; tone?: SpeechTone; lines: string[] } | null;
}

const MIN = 60000;
const HOUR = 60 * MIN;
const quote = (s: string, max = 44) => `“${s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s}”`;
const STREAK_DAYS = [3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 365];

function scored(accuracy: number) {
  const score = `${Math.round(accuracy)}%`;
  if (accuracy >= 90) return { emotion: 'surprised' as const, then: 'celebrating' as const, tone: 'surprised' as const, lines: [`${score}?! That is excellent work.`, `${score}! You clearly know this one.`] };
  if (accuracy >= 70) return { emotion: 'proud' as const, tone: 'happy' as const, lines: [`${score}! Well done, that was a strong test.`, `${score}. Your work is showing.`] };
  if (accuracy >= 40) return { emotion: 'encouraging' as const, lines: [`${score}. Good effort! Let’s fix the ones you missed.`, `${score}. A fair base. The missed ones show what to revise.`] };
  return { emotion: 'sad' as const, then: 'encouraging' as const, lines: [`${score}. A tough one. A shorter set on one topic is a good next step.`, `${score}. Hard tests happen. Let’s take it one topic at a time.`] };
}

/** Events without a rule are for the pair (lib/companion/pair), who are there on every page. */
const RULES: Partial<Record<CompanionEventType, Rule>> = {
  exam_approaching: {
    priority: PRIORITY.exam, cooldownMs: 20 * HOUR,
    react: (e) => ({ emotion: 'focused', tone: 'alert', lines: [e.text] }),
  },
  assessment_completed: {
    priority: PRIORITY.achievement, cooldownMs: 0,
    react: (e) => e.baseline
      ? { emotion: 'celebrating', tone: 'happy', lines: ['Assessment done! Now I can suggest the right topics.'] }
      : typeof e.accuracy === 'number' ? scored(e.accuracy) : null,
  },
  chapter_completed: {
    priority: PRIORITY.achievement, cooldownMs: 2 * MIN,
    react: (e) => ({ emotion: 'proud', then: 'encouraging', tone: 'happy', lines: [
      `You reached the end of ${quote(e.title)}! A few questions now will help it stick.`,
      `${quote(e.title)} is read. Shall we check what stayed?`,
    ] }),
  },
  milestone_achieved: {
    priority: PRIORITY.achievement, cooldownMs: MIN,
    react: (e) => ({ emotion: 'celebrating', tone: 'happy', lines: [`${e.title}! That one is yours.`] }),
  },
  study_streak_updated: {
    priority: PRIORITY.achievement, cooldownMs: 20 * HOUR,
    react: (e) => STREAK_DAYS.includes(e.days)
      ? { emotion: 'proud', tone: 'happy', lines: [`${e.days} days in a row! Steady work pays off.`, `Day ${e.days} of studying. Nicely kept up!`] }
      : null,
  },
  long_study_session: {
    priority: PRIORITY.advice, cooldownMs: 25 * MIN,
    react: (e) => ({ emotion: 'encouraging', lines: [
      `You’ve been studying for ${e.minutes} minutes. Good going! Rest your eyes for a moment?`,
      `${e.minutes} minutes of work. A short break helps you remember more.`,
    ] }),
  },
  weak_topic_detected: {
    priority: PRIORITY.advice, cooldownMs: 6 * HOUR,
    react: (e) => ({ emotion: 'encouraging', lines: [`${e.topic} needs a little attention. We can start small.`] }),
  },
  student_returned: {
    priority: PRIORITY.reaction, cooldownMs: 10 * MIN,
    react: () => ({ emotion: 'happy', tone: 'happy', lines: ['Welcome back! Ready to continue?', 'There you are. Shall we pick up where we stopped?'] }),
  },
  book_opened: { priority: PRIORITY.reaction, cooldownMs: 3 * MIN, react: (e) => ({ emotion: 'curious', lines: [`${quote(e.title)}. Good choice!`, 'Ooh, which chapter first?'] }) },
  chapter_started: { priority: PRIORITY.reaction, cooldownMs: 10 * MIN, react: (e) => ({ emotion: 'focused', lines: [`${quote(e.title)}. Let’s read.`] }) },
  practice_started: { priority: PRIORITY.reaction, cooldownMs: 10 * MIN, react: () => ({ emotion: 'focused', lines: ['Take your time and read each question twice.'] }) },
  pyq_opened: { priority: PRIORITY.reaction, cooldownMs: 3 * MIN, react: () => ({ emotion: 'focused', lines: ['A real paper! Try each question before you open its answer.', 'Past papers show how the exam thinks.'] }) },
  answer_correct: { priority: PRIORITY.reaction, cooldownMs: 0, react: () => ({ emotion: 'excited', tone: 'happy', lines: ['Yes!', 'Correct!', 'That’s it!', 'Spot on.'] }) },
  answer_incorrect: { priority: PRIORITY.reaction, cooldownMs: 0, react: () => ({ emotion: 'encouraging', lines: ['Not this time. Have a look at the answer.', 'Close. Now you’ll remember it.', 'Good try. Next one!'] }) },
  mascot_poked: { priority: PRIORITY.reaction, cooldownMs: 0, react: () => null }, // answered by the poke rules
  dashboard_opened: { priority: PRIORITY.idle, cooldownMs: 0, react: () => null }, // the entrance is the greeting
  documents_opened: { priority: PRIORITY.idle, cooldownMs: 0, react: () => null },
};

/** Picks a line that was not the last one used from the same set. */
export function vary(lines: string[], last: string | undefined, random = Math.random): string {
  const fresh = lines.length > 1 ? lines.filter((l) => l !== last) : lines;
  return fresh[Math.floor(random() * fresh.length)];
}

export class CompanionBrain {
  private reactedAt = new Map<CompanionEventType, number>();
  private lastLine = new Map<string, string>();

  constructor(private random: () => number = Math.random) {}

  react(event: CompanionEvent, ctx: { now: number; inAssessment: boolean }): Reaction | null {
    if (ctx.inAssessment) return null;
    const rule = RULES[event.type];
    if (!rule) return null;
    if (ctx.now - (this.reactedAt.get(event.type) ?? -Infinity) < rule.cooldownMs) return null;
    const r = rule.react(event);
    if (!r) return null;
    this.reactedAt.set(event.type, ctx.now);
    return { emotion: r.emotion, then: r.then, tone: r.tone ?? 'friendly', priority: rule.priority, text: this.say(event.type, r.lines) };
  }

  say(key: string, lines: string[]): string {
    const line = vary(lines, this.lastLine.get(key), this.random);
    this.lastLine.set(key, line);
    return line;
  }
}
/** One for the whole app: changing pages must not reset what was already said. */
export const companionBrain = new CompanionBrain();

/** Timed or graded work, where nothing may move or speak. */
export const isAssessmentPath = (path: string) => /^\/(test|quiz|baseline-assessment|assessment)(\/|$)/.test(path) && !/\/report$/.test(path);

/* ── Advice already given ───────────────────────────────────────────────────── */

const saidKey = (uid: string) => `sadhya_companion_said_v1_${uid}`;
const readSaid = (uid: string): Record<string, number> => {
  try {
    const v = JSON.parse(localStorage.getItem(saidKey(uid)) ?? '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
};

/** The most important advice that is still valid and has not been given lately. */
export function adviceToGive<T extends { id: string; cooldownHours: number; expiresAt: number }>(uid: string, list: T[], now = Date.now()): T | null {
  const said = readSaid(uid);
  return list.find((r) => now < r.expiresAt && now - (said[r.id] ?? 0) >= r.cooldownHours * HOUR) ?? null;
}
export function markAdviceGiven(uid: string, id: string, now = Date.now()): void {
  const kept = Object.entries(readSaid(uid)).filter(([, at]) => now - at < 14 * 24 * HOUR);
  try {
    localStorage.setItem(saidKey(uid), JSON.stringify({ ...Object.fromEntries(kept), [id]: now }));
  } catch {
    // storage unavailable: it may be said again
  }
}
