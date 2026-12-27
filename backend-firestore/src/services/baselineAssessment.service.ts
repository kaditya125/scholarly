import { db } from '../config/firebase';
import { adaptiveCatService, AdaptiveQuestion } from './adaptiveCat.service';
import { gradeBaselineSubmission } from './baselineGrading';
import { logger } from '../utils/logger';
import { studentDigitalTwinService } from './studentDigitalTwin.service';
import { StudentDigitalTwin } from '../types/studentDigitalTwin.types';

export type PublicAdaptiveQuestion = Omit<AdaptiveQuestion, 'correctAnswer' | 'explanation'>;

function stripAnswerKeys(questions: AdaptiveQuestion[]): PublicAdaptiveQuestion[] {
  return (questions || []).map(({ correctAnswer: _c, explanation: _e, ...safe }) => safe);
}

export function computePreparationLevel(accuracyPct: number | null): 'Foundation' | 'Intermediate' | 'Advanced Mastery' | null {
  if (typeof accuracyPct !== 'number' || !Number.isFinite(accuracyPct)) return null;
  if (accuracyPct >= 75) return 'Advanced Mastery';
  if (accuracyPct >= 45) return 'Intermediate';
  return 'Foundation';
}

export class BaselineAssessmentService {
  /**
   * Starts or resumes a baseline assessment for a student.
   * Never overwrites a completed/submitted session and never exposes answer keys before submission.
   */
  async startOrResumeAssessment(userId: string): Promise<{
    sessionState: any;
    currentBatch: PublicAdaptiveQuestion[];
    isComplete: boolean;
    alreadySubmitted?: boolean;
  }> {
    const docRef = db.collection('users').doc(userId).collection('assessments').doc('baselineSession');
    const docSnap = await docRef.get();

    if (docSnap.exists) {
      const data = docSnap.data();
      if (data && (data.isSubmitted || data.submissionState === 'COMPLETED')) {
        return {
          sessionState: {
            ...data,
            questions: stripAnswerKeys(data.questions || []),
            currentBatch: [],
          },
          currentBatch: [],
          isComplete: true,
          alreadySubmitted: true,
        };
      }
      if (data && !data.isSubmitted && data.questions && data.questions.length > 0) {
        return {
          sessionState: {
            ...data,
            questions: stripAnswerKeys(data.questions || []),
            currentBatch: stripAnswerKeys(data.currentBatch || data.questions || []),
          },
          currentBatch: stripAnswerKeys(data.currentBatch || data.questions || []),
          isComplete: !!data.isComplete,
          alreadySubmitted: false,
        };
      }
    }

    // Generate initial batch (Batch #0)
    const { questions, isComplete } = await adaptiveCatService.generateAdaptiveBatch(userId, 0, []);

    const sessionState = {
      userId,
      batchIndex: 0,
      startedAt: Date.now(),
      responses: [],
      questions,
      currentBatch: questions,
      isComplete: false,
      isSubmitted: false,
    };

    await docRef.set(sessionState);
    return {
      sessionState: {
        ...sessionState,
        questions: stripAnswerKeys(questions),
        currentBatch: stripAnswerKeys(questions),
      },
      currentBatch: stripAnswerKeys(questions),
      isComplete,
      alreadySubmitted: false,
    };
  }

  /**
   * Resets an active baseline assessment session.
   */
  async resetAssessment(userId: string): Promise<{ success: boolean }> {
    const docRef = db.collection('users').doc(userId).collection('assessments').doc('baselineSession');
    await docRef.delete().catch(() => {});
    return { success: true };
  }

  /**
   * Evaluates responses from current batch SERVER-SIDE and fetches next dynamic CAT batch.
   * Client-supplied `isCorrect` is ignored. Answer keys are stripped from the response.
   */
  async getNextBatch(
    userId: string,
    batchIndex: number,
    responses: any[]
  ): Promise<{ questions: PublicAdaptiveQuestion[]; isComplete: boolean }> {
    const docRef = db.collection('users').doc(userId).collection('assessments').doc('baselineSession');
    const docSnap = await docRef.get();
    const docData = docSnap.exists ? docSnap.data() : null;
    if (docData && (docData.isSubmitted || docData.submissionState === 'COMPLETED')) {
      return { questions: [], isComplete: true };
    }

    const existingQuestions: AdaptiveQuestion[] = docData?.questions || [];
    const byId = new Map(existingQuestions.map((q) => [q.id, q]));

    // Server-authoritative adaptivity: recompute correctness against persisted questions.
    const verifiedResponses = (Array.isArray(responses) ? responses : []).map((r: any) => {
      const q = byId.get(r?.questionId);
      const selected = typeof r?.selectedOption === 'string' ? r.selectedOption.trim() : '';
      const serverCorrect = q ? Boolean(selected && selected === q.correctAnswer) : false;
      return {
        questionId: r?.questionId,
        selectedOption: r?.selectedOption ?? null,
        skipped: Boolean(r?.skipped || !selected),
        timeTakenSeconds: typeof r?.timeTakenSeconds === 'number' ? r.timeTakenSeconds : 0,
        confidence: r?.confidence ?? null,
        isCorrect: serverCorrect,
      };
    });

    // Save server-verified responses
    await docRef.set({ responses: verifiedResponses, batchIndex }, { merge: true });

    // Fetch next adaptive question batch
    const { questions, isComplete } = await adaptiveCatService.generateAdaptiveBatch(
      userId,
      batchIndex + 1,
      verifiedResponses
    );

    const updatedQuestions = [...existingQuestions, ...questions];

    await docRef.set(
      {
        batchIndex: batchIndex + 1,
        questions: updatedQuestions,
        currentBatch: questions,
        isComplete,
        updatedAt: Date.now(),
      },
      { merge: true }
    );

    return { questions: stripAnswerKeys(questions), isComplete };
  }


  /**
   * ── Baseline submission state machine ──────────────────────────────────────────────────────
   *
   *   NOT_SUBMITTED → PROCESSING → COMPLETED
   *                        └──────→ FAILED → (retryable)
   *
   * Enforces the invariant: ONE logical baseline submission produces at most one attempt and one
   * durable graded result, even when requests race or a process dies mid-flight.
   *
   * The claim is a Firestore transaction, deliberately NOT get()-then-set(): that pattern is what
   * silently dropped mastery evidence earlier in this project, and two simultaneous submissions
   * would both read NOT_SUBMITTED and both proceed to grade.
   *
   * RECOVERY RULE (the subtle part): a stale PROCESSING claim is never reclaimed merely because a
   * timer expired. A crashed worker may already have written a durable graded result, so we check
   * for that output FIRST and reconcile to COMPLETED if it exists. Only a stale claim with NO
   * durable result may be reclaimed — otherwise recovery would produce the duplicate the state
   * machine exists to prevent.
   */
  private async claimSubmission(userId: string): Promise<{
    outcome: 'CLAIMED' | 'ALREADY_PROCESSING' | 'ALREADY_COMPLETED';
    attemptId: string | null;
    existingResult?: any;
  }> {
    const docRef = db.collection('users').doc(userId).collection('assessments').doc('baselineSession');
    const STALE_MS = 5 * 60 * 1000;

    return db.runTransaction(async (tx) => {
      const snap = await tx.get(docRef);
      const data: any = snap.exists ? snap.data() : null;
      const now = Date.now();

      // Durable output is the authority, ahead of any state flag: if a graded result exists the
      // submission is done regardless of what the flag says (e.g. a crash before COMPLETED).
      if (data?.gradedResult) {
        if (data.submissionState !== 'COMPLETED') {
          tx.set(docRef, { submissionState: 'COMPLETED', completedAt: data.completedAt || now }, { merge: true });
        }
        return { outcome: 'ALREADY_COMPLETED' as const, attemptId: data.attemptId || null, existingResult: data.gradedResult };
      }

      if (data?.submissionState === 'PROCESSING') {
        const startedAt = data.processingStartedAt || 0;
        const stale = now - startedAt > STALE_MS;
        if (!stale) {
          return { outcome: 'ALREADY_PROCESSING' as const, attemptId: data.attemptId || null };
        }
        // Stale AND no durable result (checked above) — safe to reclaim, keeping the SAME
        // attemptId so a retry cannot mint a second identity for one logical submission.
        tx.set(docRef, { submissionState: 'PROCESSING', processingStartedAt: now }, { merge: true });
        return { outcome: 'CLAIMED' as const, attemptId: data.attemptId || this.attemptIdFor(userId, data) };
      }

      // NOT_SUBMITTED / FAILED / absent → claim it.
      const attemptId = data?.attemptId || this.attemptIdFor(userId, data);
      tx.set(docRef, {
        submissionState: 'PROCESSING',
        processingStartedAt: now,
        attemptId,
      }, { merge: true });
      return { outcome: 'CLAIMED' as const, attemptId };
    });
  }

  /**
   * Stable attempt identity for one logical submission. Derived from the session's own startedAt
   * so a retry reuses it, while a genuinely new session yields a new id. Persisted at claim time,
   * so every later read returns the same value.
   */
  private attemptIdFor(userId: string, sessionData: any): string {
    return `baseline_${userId}_${sessionData?.startedAt || 'nosession'}`;
  }

  /**
   * Finalizes assessment submission, generates Student Digital Twin, and returns diagnostic report.
   */
  async submitAssessment(
    userId: string,
    payload: {
      responses: any[];
      behavioralSignals?: any;
      confidenceSummary?: any;
    }
  ): Promise<{ digitalTwin: StudentDigitalTwin }> {
    const responses = payload.responses || [];
    const docRef = db.collection('users').doc(userId).collection('assessments').doc('baselineSession');

    // Atomically establish ownership BEFORE any grading or LLM work. A loser must not grade,
    // must not write, and must never overwrite the winner's measured result — otherwise a client
    // could race a second submission and replace the student's real outcome.
    const claim = await this.claimSubmission(userId);
    if (claim.outcome === 'ALREADY_PROCESSING') {
      throw new Error('Baseline submission already in progress');
    }
    if (claim.outcome === 'ALREADY_COMPLETED') {
      const existingTwin = await studentDigitalTwinService.getDigitalTwin(userId);
      if (existingTwin) return { digitalTwin: existingTwin };
      throw new Error('Baseline already submitted');
    }

    // ── SERVER-AUTHORITATIVE GRADING ────────────────────────────────────────────────────────
    // Correctness was previously taken from the client: the browser computed `isCorrect` and the
    // server counted `responses.filter(r => r.isCorrect)`. That is an assertion, not a
    // measurement, and it must never reach the evidence pipeline. The authoritative answer key is
    // the question set THIS user's session already persisted when the batch was served, scoped to
    // that session so a client cannot submit an arbitrary questionId whose answer it knows.
    const sessionSnap = await docRef.get();
    const sessionQuestions: any[] = (sessionSnap.data() as any)?.questions || [];

    const summary = gradeBaselineSubmission(responses as any[], sessionQuestions);

    // Denominator is the assessment that actually existed. The previous `responses.length || 20`
    // invented 20 questions for an empty submission, producing a real-looking score for a student
    // who answered nothing.
    const totalQuestions = summary.totalQuestions;
    const correctCount = summary.correctCount;
    const accuracyPct = summary.accuracyPct; // null when nothing was gradeable — never faked

    const totalTimeSec = responses.reduce((sum: number, r: any) => sum + (r.timeTakenSeconds || 0), 0);
    const avgTimePerQSec = summary.attempted > 0 ? Math.round(totalTimeSec / summary.attempted) : null;

    logger.info('[Baseline] submission graded server-side', {
      userId,
      totalQuestions,
      attempted: summary.attempted,
      skipped: summary.skipped,
      ungradable: summary.ungradable,
      correctCount,
      accuracyPct,
    });

    // Grading result is persisted BEFORE the twin is generated. The twin is an LLM artifact and
    // must never gate measured evidence: if that call fails, the student's demonstrated result
    // still has to survive.
    await docRef.set(
      {
        isSubmitted: true,
        submittedAt: Date.now(),
        // COMPLETED is written together with the durable result AND the per-question evidence:
        // the state must never claim completion while either is absent, because mastery is
        // reconstructed from them and a COMPLETED submission with no evidence would be
        // permanently unreconcilable.
        submissionState: 'COMPLETED',
        completedAt: Date.now(),
        attemptId: claim.attemptId,
        // PENDING until the mastery projection actually succeeds. This is operational projection
        // state ONLY — it never overrides or modifies the authoritative graded result, and
        // COMPLETED + PENDING is a valid, correct state meaning "safely graded, projection owed".
        projectionStatus: 'PENDING',
        /**
         * Per-question server-derived verdicts — the durable evidence mastery is rebuilt from.
         * Previously computed and then discarded, which left baseline unreconcilable at topic
         * level. Deliberately minimal: identity and verdict, not question content.
         *
         * `topic` is descriptive metadata for display/grouping and must NEVER be resolved to a
         * canonical syllabus node. identityStatus stays UNANCHORED because production has no
         * syllabus graph — see #91/#92.
         */
        gradedQuestions: summary.graded.map((g: any) => ({
          questionId: g.questionId,
          correct: g.correct,
          skipped: g.skipped,
          graded: g.graded,
          reason: g.reason,
          subject: g.subject ?? null,
          topic: g.topic ?? null,
          identityStatus: 'UNANCHORED',
        })),
        gradedResult: {
          attemptId: claim.attemptId,
          totalQuestions,
          attempted: summary.attempted,
          skipped: summary.skipped,
          ungradable: summary.ungradable,
          correctCount,
          accuracyPct,
          gradedAt: Date.now(),
          gradedBy: 'SERVER',
        },
      },
      { merge: true }
    );

    // ── Inline projection attempt (happy path) ──────────────────────────────────────────────
    // Deliberately AFTER the durable write above and OUTSIDE any transaction: evidence is already
    // authoritative, so this is pure acceleration. Delegates to the SAME reconcileUser path used
    // for recovery, so there is exactly one projection implementation rather than two that could
    // drift. A failure here is expected and safe — projectionStatus simply stays PENDING and a
    // later reconciliation picks it up. It must never surface as a grading failure.
    try {
      const { baselineReconciliationService } = await import('./baselineReconciliation.service');
      const projection = await baselineReconciliationService.reconcileUser(userId);
      if (!projection.projected) {
        logger.warn('[Baseline] inline projection did not complete; left PENDING for reconciliation', {
          userId, attemptId: claim.attemptId, reason: projection.reason,
        });
      }
    } catch (err: any) {
      logger.error('[Baseline] inline projection threw; evidence intact, left PENDING', {
        userId, attemptId: claim.attemptId, error: err?.message,
      });
    }

    const submissionSummary = {
      totalQuestions,
      correctCount,
      accuracyPct,
      totalTimeSec,
      avgTimePerQSec,
      attempted: summary.attempted,
      skipped: summary.skipped,
      behavioralSignals: payload.behavioralSignals || {},
      confidenceSummary: payload.confidenceSummary || {},
      // Server-graded verdicts, not the client's claims.
      responses: summary.graded,
      /**
       * Whether this evidence can support EXAM-SPECIFIC claims.
       *
       * Read from the QUESTIONS the student was actually served, not from the graded rows: the
       * graded rows describe verdicts and carry no identity, so testing them would return false
       * for the right outcome by accident rather than by measurement.
       *
       * Today this is always false — the baseline is served by the legacy demo bank and every
       * question it emits is stamped UNANCHORED at source. It is computed rather than hardcoded so
       * that it becomes true on its own the moment this flow is routed through the canonical
       * contract, instead of needing someone to remember to flip it.
       */
      evidenceIsCanonical: sessionQuestions.length > 0
        && sessionQuestions.every((q: any) => q?.identityStatus === 'CANONICAL'),
    };

    // Compute deterministic subject-wise breakdown, weak/strong topics, and preparation level
    // strictly from server-graded verdicts (independent of LLM digital twin generation).
    const subjectAgg = new Map<string, { subject: string; total: number; attempted: number; correct: number }>();
    const topicAgg = new Map<string, { subject: string; topic: string; attempted: number; correct: number }>();
    for (const g of summary.graded as any[]) {
      const subj = String(g.subject || 'General').trim();
      const top = String(g.topic || subj).trim();
      const sEntry = subjectAgg.get(subj) || { subject: subj, total: 0, attempted: 0, correct: 0 };
      sEntry.total += 1;
      if (g.graded && !g.skipped) {
        sEntry.attempted += 1;
        if (g.correct) sEntry.correct += 1;
      }
      subjectAgg.set(subj, sEntry);

      if (g.graded && !g.skipped) {
        const tKey = `${subj}::${top}`;
        const tEntry = topicAgg.get(tKey) || { subject: subj, topic: top, attempted: 0, correct: 0 };
        tEntry.attempted += 1;
        if (g.correct) tEntry.correct += 1;
        topicAgg.set(tKey, tEntry);
      }
    }

    const subjectBreakdown = Array.from(subjectAgg.values()).map((s) => ({
      subject: s.subject,
      total: s.total,
      attempted: s.attempted,
      correct: s.correct,
      accuracyPct: s.attempted > 0 ? Math.round((s.correct / s.attempted) * 100) : null,
    }));

    const topicRows = Array.from(topicAgg.values()).map((t) => ({
      subject: t.subject,
      topic: t.topic,
      attempted: t.attempted,
      correct: t.correct,
      accuracyPct: t.attempted > 0 ? Math.round((t.correct / t.attempted) * 100) : 0,
    }));

    const weakTopicDetails = topicRows
      .filter((t) => t.accuracyPct < 60)
      .sort((a, b) => a.accuracyPct - b.accuracyPct)
      .slice(0, 8);
    const strongTopics = topicRows
      .filter((t) => t.accuracyPct >= 75)
      .map((t) => t.topic)
      .slice(0, 8);
    const weakTopics = weakTopicDetails.map((t) => t.topic);
    const preparationLevel = computePreparationLevel(accuracyPct);
    const completedAt = Date.now();

    // Persist baseline summary into canonical student profile + user_stats so Dashboard,
    // OnboardingChecklist, Focus Areas, Chat, Planner, and Passport all stay synchronized.
    const profileRef = db.collection('users').doc(userId).collection('profile').doc('onboarding');
    const existingProfileSnap = await profileRef.get().catch(() => null);
    const existingWeakAreas: string[] = Array.isArray(existingProfileSnap?.data()?.weakAreas)
      ? existingProfileSnap!.data()!.weakAreas
      : [];
    const mergedWeakAreas = Array.from(new Set([...weakTopics, ...existingWeakAreas])).slice(0, 12);

    await Promise.all([
      profileRef.set(
        {
          isComplete: true,
          ...(preparationLevel ? { preparationLevel } : {}),
          weakAreas: mergedWeakAreas,
          baselineCompleted: true,
          baselineCompletedAt: completedAt,
          baselineSummary: {
            attemptId: claim.attemptId,
            totalQuestions,
            attempted: summary.attempted,
            skipped: summary.skipped,
            ungradable: summary.ungradable,
            correctCount,
            accuracyPct,
            preparationLevel,
            subjectBreakdown,
            strongTopics,
            weakTopics,
            weakTopicDetails,
            completedAt,
          },
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      ),
      db.collection('user_stats').doc(userId).set(
        {
          baselineCompleted: true,
          baselineCompletedAt: completedAt,
          baselineAccuracyPct: accuracyPct,
          baselinePreparationLevel: preparationLevel,
          weakTopics,
          weakTopicDetails,
          strongTopics,
          updatedAt: completedAt,
        },
        { merge: true }
      ),
    ]);

    // Personalization artifact, downstream of the measured result and non-blocking.
    let digitalTwin: StudentDigitalTwin;
    try {
      digitalTwin = await studentDigitalTwinService.generateInitialDigitalTwin(userId, submissionSummary);
    } catch (err: any) {
      logger.error('[Baseline] digital twin generation failed; graded evidence retained', {
        userId, error: err?.message,
      });
      throw err;
    }

    await docRef.set(
      {
        readinessScore: digitalTwin.overallReadinessScore,
        preparationLevel,
        subjectBreakdown,
        strongTopics,
        weakTopics,
      },
      { merge: true }
    );

    return {
      digitalTwin,
      baselineSummary: {
        totalQuestions,
        attempted: summary.attempted,
        skipped: summary.skipped,
        correctCount,
        accuracyPct,
        preparationLevel,
        subjectBreakdown,
        strongTopics,
        weakTopics,
        weakTopicDetails,
        completedAt,
      },
      gradedQuestions: summary.graded,
    } as { digitalTwin: StudentDigitalTwin; baselineSummary: any; gradedQuestions: any[] };
  }
}

export const baselineAssessmentService = new BaselineAssessmentService();
