import { confidenceFromSample, MIN_TOPIC_EVIDENCE, STRONG_ACCURACY, WEAK_ACCURACY } from '../learningState.service';
import { studentGoalService } from '../studentGoal.service';
import { userProfileService } from '../userProfile.service';
import { notificationTimelineService } from '../exam/notificationTimeline.service';
import { ExamDate, examDateOf, NO_EXAM_DATE } from '../exam/examDate';
import { quizAttemptsService } from '../tests/quizAttempts.service';
import type { ProgressReport } from '../../types/quizAttempt.types';
import { drillTopicsService } from '../tests/drillTopics.service';
import { searchService } from '../search/search.service';
import { personalLibraryService } from '../library/personalLibrary.service';
import type { LibraryScope } from '../library/libraryScope';
import { logger } from '../../utils/logger';
import { CompanionFacts, recommend, TopicFact } from './companionBrain';

/** Looking something up may only ever delay the companion a little; without it that button is left out. */
const LOOKUP_MS = 2500;
const soon = <T>(work: Promise<T>): Promise<T | null> => {
  let timer: NodeJS.Timeout;
  return Promise.race([
    work.catch(() => null),
    new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), LOOKUP_MS); }),
  ]).finally(() => clearTimeout(timer));
};

type Profile = Awaited<ReturnType<typeof userProfileService.getProfile>>;

/** The starting check's topics, unless it was taken for an exam the student has since left. */
export function baselineTopics(profile: Profile) {
  const b = profile?.baselineSummary;
  if (!b || (b.examId && b.examId !== profile?.examId)) return [];
  if (!b.testedTopics) return b.weakTopicDetails ?? [];
  return b.testedTopics.filter((t) => t.answers > 0).map((t) => ({
    subject: t.subject, topic: t.topic, attempted: t.answers, correct: t.correct, accuracyPct: Math.round((t.correct / t.answers) * 100),
  }));
}

export async function examDateFor(userId: string, profile: Profile, scope?: LibraryScope): Promise<ExamDate> {
  if (!profile) return NO_EXAM_DATE;
  const { examId, targetYear } = scope ?? (await personalLibraryService.scopeOf(userId, profile));
  const [notification, goal] = await Promise.all([
    examId ? notificationTimelineService.getActiveNotification(examId).catch(() => null) : null,
    studentGoalService.getGoal(userId),
  ]);
  return examDateOf({ notification, targetYear, goalDate: goal?.status === 'ACTIVE' ? goal.targetDate : null, now: Date.now() });
}

/** Names that label a whole test, not something one can study. */
const NOT_A_TOPIC = /^(general|mixed|practice|other|unknown|misc\w*|weak areas?.*|.*\b(mock|full test|practice (exam|set|test))\b.*)$/i;

/**
 * Topics with their real evidence. Practice counts first; the first assessment only fills in topics
 * the student has not practised since. Another exam's results, from before a change of goal, are left out.
 */
export function topicFacts(
  progress: Pick<ProgressReport, 'topicMastery'> | null,
  baseline: { subject: string; topic: string; attempted: number; correct: number; accuracyPct: number }[],
  examId: string | null,
): TopicFact[] {
  const usable = (t: string) => t.trim().length > 2 && !NOT_A_TOPIC.test(t.trim());
  const facts = new Map<string, TopicFact>();
  for (const t of progress?.topicMastery ?? []) {
    if (examId && t.examId && t.examId !== examId) continue;
    if (t.total < MIN_TOPIC_EVIDENCE || !usable(t.topic)) continue;
    const key = t.topic.toLowerCase();
    const same = facts.get(key);
    // The same topic can come back as several rows, one per syllabus node
    const answered = t.total + (same?.answered ?? 0);
    const accuracy = (t.accuracy * t.total + (same ? same.accuracy * same.answered : 0)) / answered;
    facts.set(key, { topic: t.topic, subject: null, accuracy, answered, confidence: confidenceFromSample(answered), source: 'practice' });
  }
  for (const b of baseline) {
    if (b.attempted < MIN_TOPIC_EVIDENCE || !usable(b.topic) || facts.has(b.topic.toLowerCase())) continue;
    facts.set(b.topic.toLowerCase(), {
      topic: b.topic, subject: b.subject || null, accuracy: b.accuracyPct, answered: b.attempted,
      confidence: confidenceFromSample(b.attempted), source: 'baseline',
    });
  }
  return [...facts.values()];
}

export class CompanionBriefService {
  async getBrief(userId: string) {
    const now = Date.now();
    const degraded: string[] = [];
    const [profile, progress] = await Promise.all([
      userProfileService.getProfile(userId),
      quizAttemptsService.getProgressReport(userId).catch((e: any) => {
        logger.warn('[CompanionBrief] progress unavailable', { error: e?.message });
        degraded.push('progress');
        return null;
      }),
    ]);
    const scope = await personalLibraryService.scopeOf(userId, profile);

    const [examDate, papers, books] = await Promise.all([
      examDateFor(userId, profile, scope).catch(() => { degraded.push('examDate'); return NO_EXAM_DATE; }),
      personalLibraryService.paperCount(scope).catch(() => { degraded.push('papers'); return 0; }),
      personalLibraryService.books(scope).catch(() => { degraded.push('books'); return []; }),
    ]);

    const topics = topicFacts(progress, baselineTopics(profile), scope.examId);
    // Well-evidenced first, then the lowest score: one bad answer in three is not the biggest problem
    const weak = topics.filter((t) => t.accuracy < WEAK_ACCURACY)
      .sort((a, b) => Number(b.confidence >= 0.4) - Number(a.confidence >= 0.4) || a.accuracy - b.accuracy);
    const strong = topics.filter((t) => t.accuracy >= STRONG_ACCURACY).sort((a, b) => b.answered - a.answered);

    let chapter: CompanionFacts['chapter'] = null;
    let pyqOnTopic: number | null = null;
    if (weak[0]) {
      const inLibrary = new Set(books.map((b) => b.notebookId));
      const [hits, indexed] = await Promise.all([
        inLibrary.size ? soon(searchService.search(userId, weak[0].topic, { types: ['chapter'], limit: 20 })) : null,
        scope.examId ? soon(drillTopicsService.resolveTopic(scope.examId, weak[0].topic, weak[0].subject ?? undefined)) : null,
      ]);
      // Only from this student's own library, so it can never point at another exam's book
      const hit = hits?.find((h) => h.notebookId && h.sourceId && inLibrary.has(h.notebookId));
      if (hit) chapter = { notebookId: hit.notebookId!, sourceId: hit.sourceId!, title: hit.title, book: hit.bookName || hit.subtitle || '', subject: hit.subject || '' };
      if (indexed) {
        pyqOnTopic = indexed.pyqCount;
        weak[0].subject ??= indexed.subject;
      }
    }

    const attempts = (progress?.trend ?? [])
      .map((t) => ({ at: Date.parse(t.date), accuracy: t.accuracy }))
      .filter((t) => Number.isFinite(t.at))
      .sort((a, b) => b.at - a.at);

    const facts: CompanionFacts = {
      now, goalLabel: scope.label, examId: scope.examId, examDate, weak, strong, attempts, chapter, pyqOnTopic, papers,
    };
    const { bookRules, ...publicScope } = scope;
    return {
      generatedAt: now,
      scope: publicScope,
      examDate,
      level: profile?.preparationLevel ?? null,
      weak: weak.slice(0, 5),
      strong: strong.slice(0, 5),
      testsTaken: progress?.totalTests ?? 0,
      /** Newest first. */
      attempts: attempts.slice(0, 5),
      // With a source down we would not know what we are missing, so only plain facts are said
      recommendations: recommend(facts).filter((r) => !(degraded.includes('progress') && r.kind === 'FIRST_EVIDENCE')),
      degraded,
    };
  }
}

export const companionBriefService = new CompanionBriefService();
