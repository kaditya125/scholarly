import { api } from './client';
import { emitCompanion } from '../companion/events';

export type BaselineDifficulty = 'Easy' | 'Medium' | 'Hard';
export type AnswerConfidence = 'very_confident' | 'confident' | 'not_sure' | 'guess';
export type Evidence = 'low' | 'moderate' | 'high';
export type Band = 'foundation' | 'developing' | 'strong';

/** A question as the student sees it. The answer stays on the server until the check is finished. */
export interface BaselineQuestion {
  id: string;
  subjectId: string;
  subject: string;
  topic: string;
  difficulty: BaselineDifficulty;
  question: string;
  options: string[];
  sourceLabel: string;
}

export interface BaselineSubject { id: string; name: string; count: number }
export interface NotCovered { name: string; reason: string }

export type BaselinePlan =
  | { status: 'needs_details' | 'unavailable'; examName: string | null; reason: string }
  | { status: 'completed'; examName: string }
  | {
      status: 'ready' | 'in_progress'; examName: string; examDetail: string; selfReportedLevel: string | null; subjects: BaselineSubject[]; notCovered: NotCovered[];
      totalQuestions: number; answered: number; usesPastPapers: boolean; syllabusNote: string | null;
    };

export interface BaselineTurn {
  status: 'in_progress' | 'finished' | 'completed' | 'preparing';
  question: BaselineQuestion | null;
  answered: number;
  total: number;
  examName?: string;
  subjects?: BaselineSubject[];
}

export interface BaselineAnswer {
  questionId: string;
  userAnswer?: string;
  dontKnow?: boolean;
  confidence?: AnswerConfidence;
  timeTakenSeconds: number;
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
  subjects: Array<{
    subjectId: string; subject: string; asked: number; attempted: number; correct: number; incorrect: number; dontKnow: number;
    accuracyPct: number | null; estimate: number | null; band: Band | null; evidence: Evidence;
  }>;
  topics: Array<{ subjectId: string; subject: string; topic: string; answers: number; correct: number; status: 'strong' | 'developing' | 'weak' | 'one_answer' | 'untested'; lastCorrect?: boolean }>;
  difficulty: Array<{ level: BaselineDifficulty; attempted: number; correct: number }>;
  priorities: Array<{ subject: string; topic: string; kind: 'weak' | 'check'; reason: string }>;
}

export interface BaselineReport {
  status: 'completed';
  /** A result from before December 2026, which stored totals only. */
  legacy?: boolean;
  attemptId?: string;
  examId?: string;
  examName?: string;
  examDetail?: string;
  completedAt?: number;
  analysis: BaselineAnalysis | null;
  notCovered?: NotCovered[];
  review?: Array<BaselineQuestion & { correctAnswer: string; explanation: string; yourAnswer: string | null; dontKnow?: boolean; confidence?: AnswerConfidence | null; correct: boolean }>;
}

export interface StudentDigitalTwinData {
  userId: string;
  updatedAt: number;
  version: number;
  /**
   * Nullable: these are inferred, not measured, and the backend now returns null rather than a
   * fabricated fallback when inference is unavailable or failed. Render absence honestly.
   */
  overallReadinessScore: number | null;
  subjectMastery: Record<string, number>;
  topicMastery: Record<string, number>;
  knowledgeGraph: Record<string, {
    conceptId: string;
    conceptName: string;
    subject: string;
    topic: string;
    dependencyWeight: number;
    masteryScore: number;
    status: 'mastered' | 'learning' | 'weak' | 'untested';
  }>;
  confidenceProfile: {
    confidenceAccuracyGap: number;
    overconfidenceScore: number;
    underconfidenceScore: number;
    guessAccuracy: number;
    confidenceConsistency: number;
  } | null;
  behavioralProfile: {
    avgReadingTimeSeconds: number;
    avgThinkingTimeSeconds: number;
    optionHoverFrequency: number;
    rapidGuessCount: number;
    answerSwitchCount: number;
    fatigueIndex: number;
    revisitCount: number;
    idleDurationSeconds: number;
  } | null;
  learnerPersona: {
    learningStyle: string;
    problemSolvingStyle: string;
    motivationType: string;
    attentionPattern: string;
    revisionPattern: string;
    conceptualStrength: string;
    preferredExplanationStyle: string;
    preferredDifficulty: string;
  } | null;
  predictions: {
    expectedBoardScore: number;
    expectedExamRank?: string;
    targetProbabilityPercentage: number;
    estimatedCompletionWeeks: number;
    recommendedDailyHours: number;
    riskOfMissingTarget: 'Low' | 'Moderate' | 'High';
    potentialBoostIfHoursIncrease: number;
  } | null;
  firstWeekRoadmap: {
    day: number;
    title: string;
    focusSubject: string;
    activities: {
      type: string;
      title: string;
      durationMins: number;
      targetConcept: string;
    }[];
  }[];
  latestAssessmentSummary?: {
    totalQuestions: number;
    correctAnswers: number;
    accuracyPercentage: number;
    avgTimePerQuestionSec: number;
    completedAt: number;
  };
}

/*
 * ── WHY THERE IS NO FALLBACK QUESTION BATCH HERE ─────────────────────────────────────────
 *
 * There used to be one: four hardcoded MCQs — vectors, F = ma, exothermic reactions, quadratic
 * discriminants — returned whenever these calls failed or came back empty. Both question-fetching
 * methods used it, and it did real damage:
 *
 *   · Every student saw the SAME four questions, so it was not a baseline assessment of anything.
 *   · They were JEE physics, chemistry and maths, served regardless of exam. A UPSC, SSC, BPSC or
 *     banking aspirant was calibrated on subjects they do not sit.
 *   · The answers were submitted and graded like any others, so fabricated questions became the
 *     evidence underpinning that student's Digital Twin and their first-week roadmap.
 *   · It hid the outage that caused it. Every one of these calls was 404ing against a path that
 *     did not exist (see below), and because the catch quietly substituted questions, the product
 *     looked like it worked for ten days.
 *
 * This is the same rule already applied to submitAssessment below, for the same reason: a
 * failure must surface as a failure. An error the student can retry is recoverable; a plausible
 * assessment built from invented questions is not, because nothing downstream can tell it apart
 * from a real one.
 *
 * ── THE OUTAGE IT WAS MASKING ───────────────────────────────────────────────────────────
 * These five calls addressed `/assessment/baseline/*`, but the backend mounts the router at
 * `/baseline-assessment/*` (routes/index.ts). Every request fell through to the canonical
 * `/assessment` router, passed its requireAuth, matched nothing and returned 404 — verified in
 * the production access log. Paths corrected 2026-08-28.
 */

/** The server's own words for what went wrong, with its code so the screen can act on it. */
export class BaselineError extends Error {
  constructor(message: string, public readonly code?: string) {
    super(message);
    this.name = 'BaselineError';
  }
}

async function call<T>(request: Promise<{ data: T }>): Promise<T> {
  try {
    return (await request).data;
  } catch (e: any) {
    throw new BaselineError(e?.response?.data?.error || 'We couldn’t reach Sadhya. Check your connection and try again.', e?.response?.data?.code);
  }
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The server says "preparing" when a question needs longer than one request should wait. Then we ask again. */
export async function untilReady(first: Promise<BaselineTurn>, again: () => Promise<BaselineTurn>): Promise<BaselineTurn> {
  let turn = await first;
  for (let asked = 0; turn.status === 'preparing'; asked++) {
    if (asked >= 8) throw new BaselineError('Your questions are taking longer than usual. Your answers are saved. Please try again in a moment.', 'PREPARING');
    turn = await again();
  }
  return turn;
}

const start = (userId: string) => call<BaselineTurn>(api.get(`/baseline-assessment/start/${userId}`));

export const baselineAssessmentApi = {
  plan: (userId: string) => call<BaselinePlan>(api.get(`/baseline-assessment/plan/${userId}`)),

  /** Starts the check, or returns the question the student left. */
  startOrResume: (userId: string) => untilReady(start(userId), () => start(userId)),

  answer: (userId: string, answer: BaselineAnswer) => untilReady(call<BaselineTurn>(api.post(`/baseline-assessment/answer/${userId}`, answer)), () => start(userId)),

  /** Marks the check. Another tab may already be marking it, so that case waits and asks again. */
  async submit(userId: string): Promise<BaselineReport> {
    for (let attempt = 1; ; attempt++) {
      try {
        const report = await call<BaselineReport>(api.post(`/baseline-assessment/submit/${userId}`));
        emitCompanion({ type: 'assessment_completed', baseline: true });
        return report;
      } catch (e) {
        if (!(e instanceof BaselineError) || e.code !== 'PROCESSING' || attempt >= 6) throw e;
        await pause(1500);
      }
    }
  },

  /** The finished result, or null when there isn't one. */
  async report(userId: string): Promise<BaselineReport | null> {
    try {
      return await call<BaselineReport>(api.get(`/baseline-assessment/report/${userId}`));
    } catch (e) {
      if (e instanceof BaselineError && ['NO_RESULT', 'NO_SESSION'].includes(e.code)) return null;
      throw e;
    }
  },

  reset: (userId: string) => call<{ success: boolean }>(api.post(`/baseline-assessment/reset/${userId}`)),

  async getDigitalTwin(userId: string): Promise<StudentDigitalTwinData | null> {
    try {
      const { data } = await api.get(`/baseline-assessment/digital-twin/${userId}`);
      if (data && data.userId) return data as StudentDigitalTwinData;
    } catch (e) {
      console.warn('baselineAssessmentApi.getDigitalTwin fallback', e);
    }
    return null;
  },
};
