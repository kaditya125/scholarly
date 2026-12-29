/**
 * What a finished baseline says about a student, worked out only from graded answers.
 *
 * Four things stay separate because they mean different things: the level the student reported, the
 * level the answers point to, what is known about each topic, and how much evidence there is.
 * About 20 questions can't measure a syllabus, so every claim carries its evidence and a thin one
 * is left out.
 */
import { isGuess, LEVELS, type AnsweredItem, type Level, type PlannedSubject } from './adaptation';

export type Band = 'foundation' | 'developing' | 'strong';
export type Evidence = 'low' | 'moderate' | 'high';
export type TopicStatus = 'strong' | 'developing' | 'weak' | 'one_answer' | 'untested';

export interface SubjectResult {
  subjectId: string;
  subject: string;
  asked: number;
  attempted: number;
  correct: number;
  incorrect: number;
  dontKnow: number;
  accuracyPct: number | null;
  /** 0–100, weighted by difficulty. Null when there are fewer than two answers. */
  estimate: number | null;
  band: Band | null;
  evidence: Evidence;
}

export interface TopicResult {
  subjectId: string;
  subject: string;
  topic: string;
  answers: number;
  correct: number;
  status: TopicStatus;
  /** Only for status 'one_answer': whether that answer was right. */
  lastCorrect?: boolean;
}

export interface Priority {
  subject: string;
  topic: string;
  /** weak: at least two answers show it · check: one answer missed, so worth a second look */
  kind: 'weak' | 'check';
  reason: string;
}

export interface BaselineAnalysis {
  selfReportedLevel: string | null;
  assessedLevel: Band | null;
  estimate: number | null;
  evidence: Evidence;
  asked: number;
  attempted: number;
  correct: number;
  incorrect: number;
  dontKnow: number;
  guesses: number;
  accuracyPct: number | null;
  subjects: SubjectResult[];
  topics: TopicResult[];
  difficulty: Array<{ level: Level; attempted: number; correct: number }>;
  priorities: Priority[];
}

/** What one answer suggests about ability, by difficulty: [wrong, right]. */
const SCORE: Record<Level, readonly [number, number]> = { Easy: [0, 40], Medium: [25, 70], Hard: [50, 100] };
/** A right answer the student calls a guess is half as informative. */
const weightOf = (a: AnsweredItem) => (a.correct && isGuess(a) ? 0.5 : 1);

export const evidenceFor = (answers: number): Evidence => (answers >= 8 ? 'high' : answers >= 4 ? 'moderate' : 'low');

export function estimateOf(answers: AnsweredItem[]): number | null {
  if (answers.length < 2) return null;
  let total = 0;
  let weight = 0;
  for (const a of answers) {
    // Not knowing a hard question says little, so it scores the same as a wrong answer there.
    total += SCORE[a.difficulty][a.correct ? 1 : 0] * weightOf(a);
    weight += weightOf(a);
  }
  return Math.round(total / weight);
}

/** "Strong" needs hard questions answered with some confidence, not just a good average. */
export function bandOf(estimate: number | null, answers: AnsweredItem[]): Band | null {
  if (estimate == null) return null;
  if (estimate < 40) return 'foundation';
  const hard = answers.filter((a) => a.difficulty === 'Hard' && a.correct && !isGuess(a)).length;
  return estimate >= 70 && hard >= 2 ? 'strong' : 'developing';
}

export function topicStatus(answers: AnsweredItem[]): TopicStatus {
  if (!answers.length) return 'untested';
  if (answers.length === 1) return 'one_answer';
  const right = answers.filter((a) => a.correct);
  const share = right.length / answers.length;
  if (share < 0.5) return 'weak';
  if (share === 1 && right.every((a) => !isGuess(a)) && right.some((a) => a.difficulty !== 'Easy')) return 'strong';
  return 'developing';
}

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : null);

export function analyseBaseline(
  answers: AnsweredItem[],
  plan: Array<PlannedSubject & { topics: string[] }>,
  selfReportedLevel: string | null,
): BaselineAnalysis {
  const subjects: SubjectResult[] = [];
  const topics: TopicResult[] = [];
  for (const s of plan) {
    const mine = answers.filter((a) => a.subjectId === s.id);
    const attempted = mine.filter((a) => !a.dontKnow);
    const correct = attempted.filter((a) => a.correct).length;
    const estimate = estimateOf(mine);
    subjects.push({
      subjectId: s.id, subject: s.name, asked: mine.length, attempted: attempted.length, correct, incorrect: attempted.length - correct,
      dontKnow: mine.length - attempted.length, accuracyPct: pct(correct, attempted.length), estimate, band: bandOf(estimate, mine), evidence: evidenceFor(mine.length),
    });
    for (const topic of new Set([...s.topics, ...mine.map((a) => a.topic)])) {
      const on = mine.filter((a) => a.topic === topic);
      const status = topicStatus(on);
      topics.push({
        subjectId: s.id, subject: s.name, topic, answers: on.length, correct: on.filter((a) => a.correct).length, status,
        ...(status === 'one_answer' ? { lastCorrect: on[0].correct } : {}),
      });
    }
  }

  const attempted = answers.filter((a) => !a.dontKnow);
  const correct = attempted.filter((a) => a.correct).length;
  const estimate = estimateOf(answers);

  const weak = topics.filter((t) => t.status === 'weak')
    .map((t): Priority => ({ subject: t.subject, topic: t.topic, kind: 'weak', reason: `${t.correct} of ${t.answers} right` }));
  const check = topics.filter((t) => t.status === 'one_answer' && !t.lastCorrect).map((t): Priority => {
    const a = answers.find((x) => x.subjectId === t.subjectId && x.topic === t.topic)!;
    return { subject: t.subject, topic: t.topic, kind: 'check', reason: a.dontKnow ? 'You said you don’t know this yet' : `Missed one ${a.difficulty.toLowerCase()} question` };
  });
  // Missing an easy question matters more than missing a hard one.
  const rank = (p: Priority) => LEVELS.indexOf(answers.find((x) => x.topic === p.topic && !x.correct)?.difficulty ?? 'Hard');
  check.sort((a, b) => rank(a) - rank(b));

  return {
    selfReportedLevel, assessedLevel: bandOf(estimate, answers), estimate, evidence: evidenceFor(answers.length),
    asked: answers.length, attempted: attempted.length, correct, incorrect: attempted.length - correct, dontKnow: answers.length - attempted.length,
    guesses: answers.filter((a) => !a.dontKnow && isGuess(a)).length, accuracyPct: pct(correct, attempted.length),
    subjects, topics,
    difficulty: LEVELS.map((level) => {
      const at = attempted.filter((a) => a.difficulty === level);
      return { level, attempted: at.length, correct: at.filter((a) => a.correct).length };
    }),
    priorities: [...weak, ...check].slice(0, 8),
  };
}
