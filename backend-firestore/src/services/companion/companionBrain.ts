import type { ExamDate } from '../exam/examDate';

/**
 * What the companion suggests next, and why.
 *
 * Deterministic on purpose: the same facts always lead to the same advice, every suggestion names the
 * fact that caused it, and no model can invent a score, a date or a book. Pure: no I/O and no clock.
 * The caller only passes what was really measured or found; anything missing is null, and the rule
 * that needs it stays silent.
 */

export type RecommendationKind =
  | 'CHOOSE_GOAL' | 'EXAM_APPROACHING' | 'SMALLER_STEP' | 'WEAK_TOPIC' | 'WELCOME_BACK'
  | 'FIRST_EVIDENCE' | 'STRETCH' | 'NEXT_STEP';

export type CompanionAction =
  | { label: string; kind: 'link'; to: string }
  | {
      label: string; kind: 'test'; count: number; mode: 'exam' | 'study'; examId?: string;
      topic?: string; subject?: string; testMode?: 'SMART_MIXED' | 'PYQ_PRACTICE' | 'WEAK_AREA_DRILL'; isWeakAreaDrill?: boolean;
    };

export interface Recommendation {
  id: string;
  kind: RecommendationKind;
  /** The measured fact behind it, in words a student can check. */
  reason: string;
  trigger: string;
  subject: string | null;
  topic: string | null;
  priority: number;
  /** How well evidenced it is, 0 to 1; null where it is a plain fact, such as a date. */
  confidence: number | null;
  /** Ways to say it; the client picks one it has not used lately. */
  speech: string[];
  actions: CompanionAction[];
  cooldownHours: number;
  expiresAt: number;
}

export interface TopicFact {
  topic: string;
  subject: string | null;
  accuracy: number;
  /** Graded answers behind the accuracy. */
  answered: number;
  confidence: number;
  source: 'practice' | 'baseline';
}

export interface CompanionFacts {
  now: number;
  goalLabel: string | null;
  examId: string | null;
  examDate: ExamDate;
  weak: TopicFact[];
  strong: TopicFact[];
  /** Completed attempts, newest first. */
  attempts: { at: number; accuracy: number }[];
  /** A chapter in this student's own library about the weakest topic, already looked up. */
  chapter: { notebookId: string; sourceId: string; title: string; book: string; subject: string } | null;
  /** Real past questions on the weakest topic; null when not known. */
  pyqOnTopic: number | null;
  papers: number;
}

const HOUR = 3600000;
const DAY = 24 * HOUR;
const LOW_SCORE = 40;
const AWAY_DAYS = 4;
/** Past this an exam is still a long way off, and naming it every day would only be pressure. */
const EXAM_NEAR_DAYS = 45;
const MIN_PYQS = 5;

const pct = (n: number) => `${Math.round(n)}%`;
const query = (o: Record<string, string>) => new URLSearchParams(o).toString();
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

function daysText(days: number) {
  return days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
}

function practice(f: CompanionFacts, t: TopicFact, count = 10): CompanionAction {
  return {
    label: `Practise ${t.topic}`, kind: 'test', count, mode: 'study', topic: t.topic, testMode: 'WEAK_AREA_DRILL', isWeakAreaDrill: true,
    ...(t.subject ? { subject: t.subject } : {}), ...(f.examId ? { examId: f.examId } : {}),
  };
}

/** Some chapters are stored as “Chapter 1 · Part 1”, which tells a student nothing. */
const readChapter = (c: NonNullable<CompanionFacts['chapter']>, topic: string): CompanionAction => ({
  label: /^(chapter|unit|part)\s*\d+/i.test(c.title) ? `Read about ${topic}` : `Read “${c.title}”`, kind: 'link',
  to: `/read?${query({ notebookId: c.notebookId, sourceId: c.sourceId, title: c.title, book: c.book, subject: c.subject })}`,
});

const revise = (t: TopicFact): CompanionAction => ({
  label: 'Revise with AI', kind: 'link',
  to: `/chat?${query({ prompt: `Help me revise ${t.topic}. Start with the core idea, then one solved example.` })}`,
});

const papersLink: CompanionAction = { label: 'Past papers', kind: 'link', to: '/documents?type=papers' };

function weakTopic(f: CompanionFacts): Recommendation | null {
  const t = f.weak[0];
  if (!t) return null;
  const actions: CompanionAction[] = [];
  if (f.chapter) actions.push(readChapter(f.chapter, t.topic));
  actions.push(practice(f, t));
  if (f.examId && f.pyqOnTopic !== null && f.pyqOnTopic >= MIN_PYQS) {
    actions.push({
      label: 'Past questions on it', kind: 'test', count: 10, mode: 'study', topic: t.topic, examId: f.examId, testMode: 'PYQ_PRACTICE',
      ...(t.subject ? { subject: t.subject } : {}),
    });
  }
  if (actions.length < 3) actions.push(revise(t));
  return {
    id: `weak:${t.topic.toLowerCase()}`, kind: 'WEAK_TOPIC', trigger: 'weak_topic_detected',
    reason: t.source === 'baseline'
      ? `${pct(t.accuracy)} on ${t.topic} in your first assessment`
      : `${pct(t.accuracy)} on ${t.topic} across ${plural(t.answered, 'answered question')}`,
    subject: t.subject, topic: t.topic,
    priority: t.confidence >= 0.4 ? 70 : 60, confidence: t.confidence,
    speech: [
      `${t.topic} has been a little tricky lately. Shall we work on it together?`,
      `I think ${t.topic} is worth another look. A short revision, then a few questions.`,
      `Let’s make ${t.topic} easier. I found a good place to start.`,
    ],
    actions, cooldownHours: 12, expiresAt: f.now + DAY,
  };
}

function examNear(f: CompanionFacts): Recommendation | null {
  const { status, daysRemaining: days, stage } = f.examDate;
  if (status === 'NONE' || days === null || days > EXAM_NEAR_DAYS) return null;
  const when = daysText(days);
  const name = f.goalLabel ?? 'exam';
  const speech: Record<'OFFICIAL' | 'TENTATIVE' | 'STUDENT', string[]> = {
    OFFICIAL: [
      `Your ${name}${stage ? ` ${stage}` : ''} is ${when}. Have you tried a past paper this week?`,
      `${name} is ${when}. A good time to go over the important topics.`,
    ],
    TENTATIVE: [`${name} may be ${when}. That date is tentative, so check the official notice. Shall we revise?`],
    STUDENT: [
      `The exam date you set is ${when}. Shall we revise the important topics?`,
      `Your own target date is ${when}. How about a past paper?`,
    ],
  };
  const t = f.weak[0];
  const actions: CompanionAction[] = [];
  if (f.papers > 0) actions.push(papersLink);
  if (t) actions.push({ ...practice(f, t), label: `Practise ${t.topic}` });
  actions.push({ label: 'Today’s plan', kind: 'link', to: '/plan' });
  return {
    id: `exam:${f.examDate.date}`, kind: 'EXAM_APPROACHING', trigger: 'exam_approaching',
    reason: status === 'OFFICIAL' ? `Official date: ${f.examDate.date}` : status === 'TENTATIVE' ? `Tentative date: ${f.examDate.date}` : `The date you set: ${f.examDate.date}`,
    subject: null, topic: t?.topic ?? null,
    priority: days <= 14 ? 95 : 85, confidence: status === 'TENTATIVE' ? 0.5 : null,
    speech: speech[status], actions,
    cooldownHours: days <= 14 ? 24 : 72, expiresAt: f.now + DAY,
  };
}

/** Two hard results in a row: a smaller task helps more than a longer list. */
function smallerStep(f: CompanionFacts): Recommendation | null {
  const [a, b] = f.attempts;
  if (!a || !b || a.accuracy >= LOW_SCORE || b.accuracy >= LOW_SCORE || f.now - b.at > 2 * DAY) return null;
  const t = f.weak[0];
  return {
    id: `small:${a.at}`, kind: 'SMALLER_STEP', trigger: 'student_overwhelmed',
    reason: `Your last two tests were ${pct(a.accuracy)} and ${pct(b.accuracy)}`,
    subject: t?.subject ?? null, topic: t?.topic ?? null, priority: 80, confidence: null,
    speech: [
      'Those last two were tough. Let’s try just five questions on one thing.',
      'Hard tests happen. How about one small step: five questions on a single topic?',
    ],
    actions: [t
      ? { ...practice(f, t, 5), label: 'Just five questions' }
      : { label: 'Just five questions', kind: 'test', count: 5, mode: 'study', ...(f.examId ? { examId: f.examId } : {}) }],
    cooldownHours: 24, expiresAt: f.now + DAY,
  };
}

function welcomeBack(f: CompanionFacts): Recommendation | null {
  const last = f.attempts[0];
  if (!last) return null;
  const days = Math.floor((f.now - last.at) / DAY);
  if (days < AWAY_DAYS) return null;
  const t = f.weak[0];
  return {
    id: `back:${last.at}`, kind: 'WELCOME_BACK', trigger: 'student_returned',
    reason: `Your last practice was ${days} days ago`,
    subject: t?.subject ?? null, topic: t?.topic ?? null, priority: 65, confidence: null,
    speech: [
      'Good to see you! How about a quick ten-minute revision to warm up?',
      'You’re back! Let’s start small: five questions, then see how it feels.',
    ],
    actions: [
      t ? { ...practice(f, t, 5), label: 'Five-question warm-up' } : { label: 'Five-question warm-up', kind: 'test', count: 5, mode: 'study', ...(f.examId ? { examId: f.examId } : {}) },
      { label: 'Today’s plan', kind: 'link', to: '/plan' },
    ],
    cooldownHours: 48, expiresAt: f.now + DAY,
  };
}

function stretch(f: CompanionFacts): Recommendation | null {
  const recent = f.attempts.slice(0, 3);
  const t = f.strong[0];
  if (!t || recent.length < 3 || recent.some((a) => a.accuracy < 75)) return null;
  return {
    id: `stretch:${f.attempts[0].at}`, kind: 'STRETCH', trigger: 'consistent_performance',
    reason: `Your last three tests were all 75% or higher; ${t.topic} is at ${pct(t.accuracy)}`,
    subject: t.subject, topic: t.topic, priority: 55, confidence: t.confidence,
    speech: [
      `That’s solid progress! ${t.topic} looks strong. Ready for real exam questions?`,
      'Three good tests in a row. Shall we try something harder?',
    ],
    actions: f.examId
      ? [{ label: 'Try past-paper questions', kind: 'test', count: 15, mode: 'exam', examId: f.examId, testMode: 'PYQ_PRACTICE', topic: t.topic, ...(t.subject ? { subject: t.subject } : {}) }]
      : [{ label: 'Open Test Center', kind: 'link', to: '/tests' }],
    cooldownHours: 24, expiresAt: f.now + DAY,
  };
}

/** Everything worth suggesting now, most important first. Never empty. */
export function recommend(f: CompanionFacts): Recommendation[] {
  const day = { expiresAt: f.now + DAY, subject: null, topic: null, confidence: null };
  if (!f.goalLabel) {
    return [{
      ...day, id: 'goal', kind: 'CHOOSE_GOAL', trigger: 'goal_missing', reason: 'No exam or class chosen yet',
      priority: 100, cooldownHours: 24,
      speech: ['Tell me which exam you’re preparing for, and I’ll set up your library.'],
      actions: [{ label: 'Choose my exam', kind: 'link', to: '/settings?tab=learning' }],
    }];
  }
  const list = [examNear(f), smallerStep(f), weakTopic(f), welcomeBack(f), stretch(f)].filter((r): r is Recommendation => r !== null);
  if (!f.attempts.length && !f.weak.length && !f.strong.length) {
    list.push({
      ...day, id: 'first', kind: 'FIRST_EVIDENCE', trigger: 'no_evidence', reason: 'No answered questions yet',
      priority: 58, cooldownHours: 24,
      speech: ['I don’t know your strong and weak topics yet. One short test and I can really help.'],
      actions: [{ label: 'Take the first assessment', kind: 'link', to: '/baseline-assessment' }],
    });
  }
  if (!list.length) {
    list.push({
      ...day, id: 'next', kind: 'NEXT_STEP', trigger: 'student_idle', reason: 'Nothing needs urgent attention',
      priority: 30, cooldownHours: 24,
      speech: ['Shall we look at today’s plan?', 'Nothing urgent today. Pick a chapter you enjoy!'],
      actions: [{ label: 'Today’s plan', kind: 'link', to: '/plan' }, ...(f.papers > 0 ? [papersLink] : [])],
    });
  }
  return list.sort((a, b) => b.priority - a.priority);
}
