/**
 * How the baseline chooses its next question. Pure, so it can be tested without a database or a
 * model.
 *
 * A plain staircase per subject: up after a right answer, down after a wrong one, and no move after
 * a right answer the student says was a guess. An IRT model would need calibrated item difficulties,
 * which Sadhya doesn't have, so none is claimed.
 */

export const LEVELS = ['Easy', 'Medium', 'Hard'] as const;
export type Level = (typeof LEVELS)[number];
export type Confidence = 'very_confident' | 'confident' | 'not_sure' | 'guess';

export interface AnsweredItem {
  subjectId: string;
  topic: string;
  difficulty: Level;
  correct: boolean;
  /** "I don't know this yet": evidence of a gap, but never an attempt. */
  dontKnow?: boolean;
  confidence?: Confidence | null;
}

export interface PlannedSubject {
  id: string;
  name: string;
  count: number;
}

/** What the student said about themselves decides only where the first question starts. */
export function startingLevel(selfReported: unknown): Level {
  const s = String(selfReported ?? '').toLowerCase();
  if (s === 'beginner') return 'Easy';
  if (s === 'advanced') return 'Hard';
  return 'Medium';
}

/** Every selected subject gets a share. Fewer subjects means more questions on each. */
export function questionsPerSubject(subjectCount: number): number {
  if (subjectCount <= 0) return 0;
  if (subjectCount === 1) return 12;
  if (subjectCount === 2) return 8;
  return Math.max(3, Math.floor(20 / subjectCount));
}

const shift = (level: Level, by: number): Level => LEVELS[Math.max(0, Math.min(2, LEVELS.indexOf(level) + by))];

export const isGuess = (a: { confidence?: Confidence | null }) => a.confidence === 'guess';

/** The level the subject's answers so far point to. */
export function currentLevel(answers: AnsweredItem[], start: Level): Level {
  return answers.reduce<Level>((_level, a) => {
    if (!a.correct) return shift(a.difficulty, -1);
    return isGuess(a) ? a.difficulty : shift(a.difficulty, 1);
  }, start);
}

export interface NextStep {
  level: Level;
  /** Ask this topic again, because the last answer raised a question about it. */
  followUpTopic: string | null;
  /** After a right answer, an easier question on the same topic would show nothing new. */
  atLevelOnly?: boolean;
}

/**
 * The next question's level, and whether to stay on the last topic. One wrong answer can be a slip
 * and one right answer can be luck, so some topics get a second look: wrong answers first.
 */
export function nextStep(subjectAnswers: AnsweredItem[], start: Level, planned: number): NextStep {
  const level = currentLevel(subjectAnswers, start);
  const last = subjectAnswers[subjectAnswers.length - 1];
  if (!last) return { level, followUpTopic: null };
  const perTopic = new Map<string, number>();
  for (const a of subjectAnswers) perTopic.set(a.topic, (perTopic.get(a.topic) ?? 0) + 1);
  if ((perTopic.get(last.topic) ?? 0) > 1) return { level, followUpTopic: null };
  const used = [...perTopic.values()].reduce((n, c) => n + (c - 1), 0);
  const budget = Math.floor(planned / 3);
  const allowed = last.correct ? budget - 1 : budget;
  return { level, followUpTopic: used < allowed ? last.topic : null, ...(last.correct ? { atLevelOnly: true } : {}) };
}

/** Levels the next question could need, whichever way this one goes. */
export function levelsAhead(asked: Level): Level[] {
  return [...new Set([shift(asked, 1), shift(asked, -1)])];
}

export interface Choosable {
  id: string;
  topic: string;
  difficulty: Level;
}

/**
 * The best available question for a step. Topic follow-ups come first, then the right level, then
 * the topics seen least. Null when nothing within one level is left, so the caller can prepare more.
 */
export function chooseQuestion<T extends Choosable>(pool: T[], servedIds: ReadonlySet<string>, seenTopics: string[], step: NextStep): T | null {
  const open = pool.filter((q) => !servedIds.has(q.id));
  const distance = (q: T) => Math.abs(LEVELS.indexOf(q.difficulty) - LEVELS.indexOf(step.level));
  const near = open.filter((q) => distance(q) <= 1);
  const seen = (t: string) => seenTopics.filter((x) => x === t).length;
  if (step.followUpTopic) {
    const same = near.filter((q) => q.topic === step.followUpTopic && (!step.atLevelOnly || distance(q) === 0)).sort((a, b) => distance(a) - distance(b));
    if (same.length) return same[0];
  }
  return [...near].sort((a, b) => distance(a) - distance(b) || seen(a.topic) - seen(b.topic))[0] ?? null;
}
