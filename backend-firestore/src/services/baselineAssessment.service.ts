import { db } from '../config/firebase';
import { notifyStartingCheck } from './notification/eventNotifications';
import { adaptiveCatService, AdaptiveGenerationError, type AdaptiveQuestion } from './adaptiveCat.service';
import { gradeBaselineSubmission } from './baselineGrading';
import { logger } from '../utils/logger';
import { studentDigitalTwinService } from './studentDigitalTwin.service';
import { userProfileService } from './userProfile.service';
import { mergeWeakTopics } from './assessment/baseline/weakTopics';
import { levelsAhead,
  chooseQuestion, nextStep, questionsPerSubject, startingLevel, LEVELS,
  type AnsweredItem, type Confidence, type Level, type PlannedSubject,
} from './assessment/baseline/adaptation';
import { analyseBaseline, type BaselineAnalysis } from './assessment/baseline/analysis';
import {
  chosenSubjects, configForProfile, getExamConfig, missingFields, selectionLabels, selectionsForProfile, withDefaults,
  type ExamConfiguration, type ExamSelections, type ResolvedSubject,
} from './exam/onboardingConfig';

const ENGINE_VERSION = 2;
const CONFIDENCES: readonly Confidence[] = ['very_confident', 'confident', 'not_sure', 'guess'];

/** A request the student's app got wrong or made too late. Carries its HTTP status. */
export class BaselineRequestError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string) {
    super(message);
    this.name = 'BaselineRequestError';
  }
}

export type PublicQuestion = Pick<AdaptiveQuestion, 'id' | 'subjectId' | 'subject' | 'topic' | 'difficulty' | 'question' | 'options' | 'sourceLabel'>;

/** What the browser gets. Listed field by field, so an answer key can't slip through. */
export function publicQuestion(q: AdaptiveQuestion): PublicQuestion {
  return { id: q.id, subjectId: q.subjectId, subject: q.subject, topic: q.topic, difficulty: q.difficulty, question: q.question, options: q.options, sourceLabel: q.sourceLabel };
}

interface StoredResponse {
  questionId: string;
  userAnswer: string | null;
  dontKnow: boolean;
  confidence: Confidence | null;
  timeTakenSeconds: number;
  answeredAt: number;
}

interface Session {
  engineVersion: number;
  userId: string;
  examId: string;
  examName: string;
  examDetail: string;
  selections: ExamSelections;
  syllabusVersion: string;
  targetYear: string | null;
  language: string;
  selfReportedLevel: string | null;
  startLevel: Level;
  plan: PlannedSubject[];
  notCovered: Array<{ name: string; reason: string }>;
  pools: Record<string, AdaptiveQuestion[]>;
  /** Subjects that ran out of trustworthy questions before their share was asked. */
  closed: Record<string, boolean>;
  questions: AdaptiveQuestion[];
  responses: StoredResponse[];
  currentQuestionId: string | null;
  startedAt: number;
  isSubmitted: boolean;
  submissionState?: string;
  [k: string]: any;
}

type Setup =
  | { status: 'ready'; config: ExamConfiguration; selections: ExamSelections; subjects: ResolvedSubject[]; plan: PlannedSubject[]; notCovered: Session['notCovered'] }
  | { status: 'unavailable' | 'needs_details'; examName: string | null; reason: string };

/** Which subjects a baseline would cover for this profile, or why there can't be one. Pure. */
export function planFor(profile: any): Setup {
  const config = configForProfile(profile);
  if (!config) {
    return { status: 'needs_details', examName: profile?.targetExam || profile?.goal || null, reason: 'Choose your exam first, so the questions match it.' };
  }
  if (!config.assessment.enabled) {
    return { status: 'unavailable', examName: config.shortName, reason: config.assessment.reason ?? 'There is no starting check for this goal yet.' };
  }
  const selections = withDefaults(config, selectionsForProfile(config, profile));
  const missing = missingFields(config, selections);
  if (missing.length) {
    return { status: 'needs_details', examName: config.shortName, reason: `We need one more detail first. ${missing[0].label}` };
  }
  const subjects = chosenSubjects(config, selections, profile?.subjects);
  const assessable = subjects.filter((s) => s.assessable);
  const notCovered = subjects.filter((s) => !s.assessable).map((s) => ({ name: s.name, reason: s.notAssessed ?? 'We don’t have checked topics for this yet.' }));
  if (!assessable.length) {
    return subjects.length
      ? { status: 'unavailable', examName: config.shortName, reason: notCovered[0].reason }
      : { status: 'needs_details', examName: config.shortName, reason: 'Choose at least one subject first.' };
  }
  const count = questionsPerSubject(assessable.length);
  return { status: 'ready', config, selections, subjects: assessable, plan: assessable.map((s) => ({ id: s.id, name: s.name, count })), notCovered };
}

const sessionRef = (userId: string) => db.collection('users').doc(userId).collection('assessments').doc('baselineSession');
const isDone = (s: any) => Boolean(s?.isSubmitted) || s?.submissionState === 'COMPLETED';
/** Subjects a paused test planned that the exam no longer has, as when Bihar TRE lost its Prelims. */
const droppedSubjects = (s: Pick<Session, 'examId' | 'plan'>) => {
  const known = new Set(getExamConfig(s.examId)?.subjects.map((x) => x.id));
  return s.plan.filter((p) => !known.has(p.id));
};
/** An unfinished test to go on with. One with no answers and no subject left starts again. */
const isCurrent = (s: any, examId: string) => s?.engineVersion === ENGINE_VERSION && s.examId === examId && !isDone(s)
  && (s.responses.length > 0 || droppedSubjects(s).length < s.plan.length);

/** The answers so far, marked against the session's own stored keys. */
function answeredItems(session: Pick<Session, 'questions' | 'responses'>): AnsweredItem[] {
  const graded = gradeBaselineSubmission(session.responses as any[], session.questions as any[]).graded;
  return session.responses.flatMap((r, i) => {
    const q = session.questions.find((x) => x.id === r.questionId);
    return q ? [{ subjectId: q.subjectId, topic: q.topic, difficulty: q.difficulty, correct: graded[i].correct, dontKnow: r.dontKnow, confidence: r.confidence }] : [];
  });
}

const total = (s: Session) => s.plan.reduce((n, p) => n + (s.closed?.[p.id] ? s.questions.filter((q) => q.subjectId === p.id).length : p.count), 0);

/** Prepared questions needed before the first is shown. */
const ENOUGH_TO_START = 3;

/** Proxies cut a silent request at 60 seconds, so a longer wait is answered with "preparing" and the app asks again. */
const REPLY_WITHIN_MS = 25_000;

export class BaselineAssessmentService {
  /** Question preparation in flight, so two requests never prepare the same subject twice. */
  private preparing = new Map<string, Promise<AdaptiveQuestion[]>>();
  /** Subjects with questions being written right now, so the same gap isn't filled twice. */
  private filling = new Set<string>();
  /** The next question being worked out, so a repeated request waits for it instead of starting again. */
  private serving = new Map<string, ReturnType<BaselineAssessmentService['serve']>>();

  // ── Before it starts ─────────────────────────────────────────────────────────────────────

  /** What the intro screen shows. Reads only, and prepares nothing. */
  async getPlan(userId: string) {
    const [profile, snap] = await Promise.all([userProfileService.getProfile(userId), sessionRef(userId).get()]);
    const setup = planFor(profile);
    const session = snap.exists ? (snap.data() as Session) : null;
    if (setup.status !== 'ready') return { status: setup.status, examName: setup.examName, reason: setup.reason };
    // A result saved before exams were recorded is taken as this exam's.
    if (isDone(session) && (!session!.examId || session!.examId === setup.config.examId)) return { status: 'completed' as const, examName: setup.config.shortName };
    const started = isCurrent(session, setup.config.examId) ? session! : null;
    return {
      status: started && started.responses.length ? ('in_progress' as const) : ('ready' as const),
      examName: setup.config.shortName,
      examDetail: selectionLabels(setup.config, setup.selections).join(' · '),
      selfReportedLevel: profile?.preparationLevel ?? null,
      subjects: started ? started.plan : setup.plan,
      notCovered: started ? started.notCovered : setup.notCovered,
      totalQuestions: started ? total(started) : setup.plan.reduce((n, p) => n + p.count, 0),
      answered: started ? started.responses.length : 0,
      usesPastPapers: setup.config.assessment.bank !== 'none' && !/hindi|bilingual/i.test(String(profile?.preferredLanguage ?? '')),
      syllabusNote: setup.config.syllabus.note ?? null,
    };
  }

  // ── Asking ───────────────────────────────────────────────────────────────────────────────

  /** Starts a baseline, or resumes at the exact question the student left. */
  async startOrResumeAssessment(userId: string) {
    const profile = await userProfileService.getProfile(userId);
    const setup = planFor(profile);
    if (setup.status !== 'ready') throw new BaselineRequestError(409, setup.status.toUpperCase(), setup.reason);

    const ref = sessionRef(userId);
    const outcome = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const existing = snap.exists ? (snap.data() as Session) : null;
      if (isDone(existing) && (!existing!.examId || existing!.examId === setup.config.examId)) return 'completed' as const;
      if (existing?.submissionState === 'PROCESSING') return 'processing' as const;
      if (isCurrent(existing, setup.config.examId)) return 'resumed' as const;
      // Another exam's result is kept under its own id, never overwritten.
      if (isDone(existing)) tx.set(ref.parent.doc(existing!.attemptId || `baseline_${userId}_${existing!.startedAt}`), existing!);
      const session: Session = {
        engineVersion: ENGINE_VERSION, userId, examId: setup.config.examId, examName: setup.config.shortName,
        examDetail: selectionLabels(setup.config, setup.selections).join(' · '), selections: setup.selections,
        syllabusVersion: setup.config.syllabus.version, targetYear: profile?.targetYear ?? null, language: profile?.preferredLanguage || 'English',
        selfReportedLevel: profile?.preparationLevel ?? null, startLevel: startingLevel(profile?.preparationLevel),
        plan: setup.plan, notCovered: setup.notCovered, pools: {}, closed: {}, questions: [], responses: [], currentQuestionId: null,
        startedAt: Date.now(), isSubmitted: false,
      };
      tx.set(ref, session);
      return 'created' as const;
    });
    if (outcome === 'completed') return { status: 'completed' as const, question: null, answered: 0, total: 0 };
    if (outcome === 'processing') throw new BaselineRequestError(409, 'PROCESSING', 'Your answers are being marked. Please check back in a moment.');
    return this.nextTurn(userId);
  }

  /**
   * Saves one answer and returns the next question. Saving comes first and is final: sending the
   * same answer again changes nothing, and if the next question can't be prepared the answer stays.
   */
  async answerQuestion(userId: string, body: any) {
    const ref = sessionRef(userId);
    const questionId = String(body?.questionId ?? '');
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const s = snap.exists ? (snap.data() as Session) : null;
      if (!s || s.engineVersion !== ENGINE_VERSION) throw new BaselineRequestError(409, 'NO_SESSION', 'This check has expired. Please start it again.');
      if (isDone(s) || s.submissionState === 'PROCESSING') throw new BaselineRequestError(409, 'ALREADY_SUBMITTED', 'You have already finished this check.');
      if (s.responses.some((r) => r.questionId === questionId)) return;
      const q = s.questions.find((x) => x.id === questionId);
      if (!q || s.currentQuestionId !== questionId) throw new BaselineRequestError(409, 'NOT_CURRENT_QUESTION', 'That question is no longer open. Reload to continue.');
      const dontKnow = body?.dontKnow === true;
      const userAnswer = dontKnow ? null : String(body?.userAnswer ?? '');
      if (!dontKnow && !q.options.includes(userAnswer!)) throw new BaselineRequestError(400, 'INVALID_ANSWER', 'Choose one of the options, or say you don’t know it yet.');
      const seconds = Number(body?.timeTakenSeconds);
      const response: StoredResponse = {
        questionId, userAnswer, dontKnow,
        confidence: !dontKnow && CONFIDENCES.includes(body?.confidence) ? body.confidence : null,
        timeTakenSeconds: Number.isFinite(seconds) ? Math.max(0, Math.min(1800, Math.round(seconds))) : 0,
        answeredAt: Date.now(),
      };
      tx.set(ref, { responses: [...s.responses, response], currentQuestionId: null, updatedAt: Date.now() }, { merge: true });
    });
    return this.nextTurn(userId);
  }

  /** The next question, or "preparing" when it needs longer than one request should wait. The work carries on. */
  private async nextTurn(userId: string) {
    const session = (await sessionRef(userId).get()).data() as Session;
    const key = `${userId}:${session.startedAt}`;
    let work = this.serving.get(key);
    if (!work) {
      work = this.serve(userId).finally(() => this.serving.delete(key));
      // The request that started it may have replied already, so a failure must not go unhandled.
      work.catch(() => {});
      this.serving.set(key, work);
    }
    let timer: NodeJS.Timeout | undefined;
    const preparing = new Promise<{ status: 'preparing'; examName: string; question: null; answered: number; total: number; subjects: PlannedSubject[] }>((resolve) => {
      timer = setTimeout(() => resolve({ status: 'preparing', examName: session.examName, question: null, answered: session.responses.length, total: total(session), subjects: session.plan }), REPLY_WITHIN_MS);
    });
    return Promise.race([work, preparing]).finally(() => clearTimeout(timer));
  }

  /** The open question, or the next one the answers so far call for. */
  private async serve(userId: string): Promise<{ status: 'in_progress' | 'finished'; examName: string; question: PublicQuestion | null; answered: number; total: number; subjects: PlannedSubject[] }> {
    const ref = sessionRef(userId);
    // Each pass serves a question or closes a subject, so this ends. Two subjects failing in a row
    // means the question service is down, not that the subjects are hard, so nothing is closed for it.
    const failed: string[] = [];
    for (;;) {
      const session = (await ref.get()).data() as Session;
      const reply = (question: AdaptiveQuestion | null) => ({
        status: question ? ('in_progress' as const) : ('finished' as const), examName: session.examName, question: question && publicQuestion(question),
        answered: session.responses.length, total: total(session), subjects: session.plan,
      });
      const open = session.questions.find((q) => q.id === session.currentQuestionId);
      if (open) return reply(open);

      const gone = droppedSubjects(session).filter((p) => !session.closed?.[p.id]);
      if (gone.length) {
        await ref.set({ closed: Object.fromEntries(gone.map((p) => [p.id, true])) }, { merge: true });
        continue;
      }

      const answers = answeredItems(session);
      const remaining = session.plan.filter((p) => !session.closed?.[p.id] && answers.filter((a) => a.subjectId === p.id).length < p.count);
      if (!remaining.length) {
        if (session.responses.length) return reply(null);
        // Nothing could be prepared at all. Reopen every subject so a retry really tries again.
        await ref.set({ closed: Object.fromEntries(session.plan.map((p) => [p.id, false])) }, { merge: true });
        throw new AdaptiveGenerationError('We could not prepare your questions just now. Please try again in a moment.');
      }

      const subject = remaining[0];
      const mine = answers.filter((a) => a.subjectId === subject.id);
      const step = nextStep(mine, session.startLevel, subject.count);
      let next: AdaptiveQuestion | null = null;
      try {
        const pool = await this.pool(userId, session, subject);
        const served = new Set(session.questions.map((q) => q.id));
        next = chooseQuestion(pool, served, mine.map((a) => a.topic), step) ?? (await this.topUp(userId, session, subject, step.level, mine.map((a) => a.topic)));
      } catch (e: any) {
        if (!(e instanceof AdaptiveGenerationError)) throw e;
      }
      if (!next) {
        logger.warn('[Baseline] no trustworthy question left for a subject', { userId, examId: session.examId, subject: subject.id, answered: mine.length });
        failed.push(subject.id);
        await ref.set({ closed: Object.fromEntries(failed.map((id) => [id, failed.length < 2])) }, { merge: true });
        if (failed.length >= 2) throw new AdaptiveGenerationError('We could not prepare your next question just now. Your answers are saved. Please try again in a moment.');
        continue;
      }

      const chosen = next;
      await db.runTransaction(async (tx) => {
        const now = (await tx.get(ref)).data() as Session;
        // A parallel request may have served one, saved an answer, or restarted for another exam. Then this choice is stale.
        if (now.startedAt !== session.startedAt || now.currentQuestionId || now.responses.length !== session.responses.length || isDone(now)) return;
        tx.set(ref, { questions: [...now.questions, chosen], currentQuestionId: chosen.id, updatedAt: Date.now() }, { merge: true });
      });
      if (mine.length + 1 < subject.count) void this.lookAhead(userId, session, subject, chosen).catch(() => {});
      const after = remaining[1];
      if (after) void this.pool(userId, session, after).catch(() => {});
    }
  }

  private request(session: Session, subject: PlannedSubject) {
    const config = getExamConfig(session.examId)!;
    return { userId: session.userId, config, subject: config.subjects.find((s) => s.id === subject.id)!, examDetail: session.examDetail, language: session.language };
  }

  /** A subject's prepared questions, made on first use and kept in the session. */
  private pool(userId: string, session: Session, subject: PlannedSubject): Promise<AdaptiveQuestion[]> {
    const stored = session.pools?.[subject.id];
    if (stored?.length) return Promise.resolve(stored);
    const key = `${userId}:${session.startedAt}:${subject.id}`;
    const running = this.preparing.get(key);
    if (running) return running;
    const each = Math.min(5, Math.ceil(subject.count / 2));
    const kept: AdaptiveQuestion[] = [];
    const store = async (questions: AdaptiveQuestion[]) => {
      await this.keep(userId, session, subject.id, questions);
      kept.push(...questions);
    };
    // The student gets a question as soon as there are a few to choose from. The rest join the pool behind it.
    const job = new Promise<AdaptiveQuestion[]>((resolve, reject) => {
      adaptiveCatService.prepareQuestions({
        ...this.request(session, subject), want: Object.fromEntries(LEVELS.map((l) => [l, each])), useBank: true,
        onBatch: async (batch) => { await store(batch); if (kept.length >= ENOUGH_TO_START) resolve([...kept]); },
      }).then(async (all) => {
        const rest = all.filter((q) => !kept.includes(q));
        if (rest.length) await store(rest);
        resolve(all);
      }).catch(reject).finally(() => this.filling.delete(key));
    });
    this.preparing.set(key, job);
    this.filling.add(key);
    // Kept a little longer than the write, because a request may still hold a copy of the session from before it.
    const forget = () => this.preparing.delete(key);
    job.then(() => setTimeout(forget, 60_000).unref?.(), forget);
    return job;
  }

  /**
   * While the student reads a question, makes sure a harder and an easier one are ready to follow it.
   * Real papers lean heavily to the middle, so without this a run of right answers never meets a hard one.
   */
  private async lookAhead(userId: string, session: Session, subject: PlannedSubject, open: AdaptiveQuestion): Promise<void> {
    const key = `${userId}:${session.startedAt}:${subject.id}`;
    if (this.filling.has(key)) return;
    this.filling.add(key);
    try {
      const now = (await sessionRef(userId).get()).data() as Session | undefined;
      const served = new Set([...(now?.questions ?? []), open].map((q) => q.id));
      const spare = (now?.pools?.[subject.id] ?? []).filter((q) => !served.has(q.id));
      const lacking = levelsAhead(open.difficulty).filter((l) => !spare.some((q) => q.difficulty === l));
      if (!lacking.length) return;
      const made = await adaptiveCatService.prepareQuestions({
        ...this.request(session, subject), 
        // Many questions written as Hard turn out to need fewer steps when they are checked.
        want: Object.fromEntries(lacking.map((l) => [l, l === 'Hard' ? 6 : 3])), tries: 1,
        avoid: [...(now?.questions ?? []), ...(now?.pools?.[subject.id] ?? []), open].map((q) => q.question),
      });
      await this.keep(userId, session, subject.id, made);
    } finally {
      this.filling.delete(key);
    }
  }

  /**
   * Adds prepared questions to the session they were made for. Preparing takes seconds, so the student
   * may have moved to another exam meanwhile, and one exam's questions must never reach another's.
   */
  private async keep(userId: string, session: Session, subjectId: string, made: AdaptiveQuestion[]) {
    const ref = sessionRef(userId);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const now = snap.exists ? (snap.data() as Session) : null;
      if (!now || now.startedAt !== session.startedAt || now.examId !== session.examId || isDone(now)) return;
      tx.set(ref, { pools: { [subjectId]: [...(now.pools?.[subjectId] ?? []), ...made] } }, { merge: true });
    });
  }

  private async topUp(userId: string, session: Session, subject: PlannedSubject, level: Level, seen: string[]): Promise<AdaptiveQuestion | null> {
    const base = this.request(session, subject);
    const fresh = base.subject.topics.filter((t) => !seen.includes(t));
    const made = await adaptiveCatService.prepareQuestions({
      ...base, want: { [level]: 3 }, topics: fresh.length ? fresh : undefined, avoid: session.questions.map((q) => q.question),
    });
    await this.keep(userId, session, subject.id, made);
    return chooseQuestion(made, new Set(), seen, { level, followUpTopic: null }) ?? made[0] ?? null;
  }

  /** Puts the session aside so the student can start again. A finished one is kept under its own id. */
  async resetAssessment(userId: string): Promise<{ success: boolean }> {
    const ref = sessionRef(userId);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return;
      const s = snap.data() as Session;
      if (s.submissionState === 'PROCESSING') throw new BaselineRequestError(409, 'PROCESSING', 'Your answers are being marked. Please try again in a moment.');
      if (isDone(s)) tx.set(ref.parent.doc(s.attemptId || `baseline_${userId}_${s.startedAt}`), s);
      tx.delete(ref);
    });
    return { success: true };
  }

  // ── Marking ──────────────────────────────────────────────────────────────────────────────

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

  /** Marks the stored answers, saves the result, and passes it on to the rest of Sadhya. */
  async submitAssessment(userId: string) {
    const ref = sessionRef(userId);
    const before = (await ref.get()).data() as Session | undefined;
    if (!before) throw new BaselineRequestError(409, 'NO_SESSION', 'There is nothing to mark yet. Please start the check first.');
    if (!isDone(before)) {
      if (before.engineVersion !== ENGINE_VERSION) throw new BaselineRequestError(409, 'NO_SESSION', 'This check has expired. Please start it again.');
      if (!before.responses.length) throw new BaselineRequestError(400, 'NO_ANSWERS', 'Answer at least one question first.');
    }

    // Ownership comes before any marking, so two racing requests can't both write a result.
    const claim = await this.claimSubmission(userId);
    if (claim.outcome === 'ALREADY_PROCESSING') throw new BaselineRequestError(409, 'PROCESSING', 'Your answers are being marked. Please check back in a moment.');
    if (claim.outcome === 'ALREADY_COMPLETED') return this.getReport(userId);

    // Read again: an answer may have landed between the first read and the claim.
    const session = (await ref.get()).data() as Session;
    const summary = gradeBaselineSubmission(session.responses as any[], session.questions as any[]);
    const config = getExamConfig(session.examId)!;
    const analysis = analyseBaseline(
      answeredItems(session),
      session.plan.map((p) => ({ ...p, topics: config.subjects.find((s) => s.id === p.id)?.topics ?? [] })),
      session.selfReportedLevel,
    );
    const now = Date.now();
    // The result and the per-question evidence are written together, before anything that can fail.
    await ref.set({
      isSubmitted: true, submittedAt: now, submissionState: 'COMPLETED', completedAt: now, attemptId: claim.attemptId,
      // Owed until mastery has read the evidence. It never changes the result itself.
      projectionStatus: 'PENDING', resultApplied: false, analysis,
      notCovered: [
        ...session.notCovered,
        ...analysis.subjects.filter((s) => !s.asked).map((s) => ({ name: s.subject, reason: 'You finished before we reached this subject, or we couldn’t prepare questions we trust.' })),
      ],
      gradedQuestions: summary.graded.map((g) => ({
        questionId: g.questionId, correct: g.correct, skipped: g.skipped, graded: g.graded, reason: g.reason,
        subject: g.subject ?? null, topic: g.topic ?? null, identityStatus: 'UNANCHORED',
      })),
      gradedResult: {
        attemptId: claim.attemptId, totalQuestions: session.questions.length, attempted: summary.attempted, skipped: summary.skipped,
        ungradable: summary.ungradable, correctCount: summary.correctCount, accuracyPct: summary.accuracyPct, gradedAt: now, gradedBy: 'SERVER',
      },
    }, { merge: true });
    void notifyStartingCheck(userId, {
      attemptId: String(claim.attemptId), correct: analysis.correct, asked: analysis.asked,
      weakTopics: analysis.topics.filter((t) => t.status === 'weak').map((t) => t.topic),
    });

    try {
      const { baselineReconciliationService } = await import('./baselineReconciliation.service');
      await baselineReconciliationService.reconcileUser(userId);
    } catch (err: any) {
      logger.error('[Baseline] mastery projection failed; the result is safe and stays PENDING', { userId, attemptId: claim.attemptId, error: err?.message });
    }
    return this.getReport(userId);
  }

  /** The finished result with every question reviewed. Finishes any step an earlier crash left undone. */
  async getReport(userId: string) {
    const session = (await sessionRef(userId).get()).data() as Session | undefined;
    if (!session || !isDone(session)) throw new BaselineRequestError(404, 'NO_RESULT', 'There is no finished check yet.');
    // Finished before this version: the old numbers can't be turned into this analysis, so say so.
    if (!session.analysis) return { status: 'completed' as const, legacy: true as const, examName: session.examName ?? null, completedAt: session.completedAt ?? session.submittedAt ?? null };
    if (!session.resultApplied) await this.applyResult(userId, session);
    return {
      status: 'completed' as const, legacy: false as const, attemptId: session.attemptId, examId: session.examId, examName: session.examName, examDetail: session.examDetail,
      syllabusVersion: session.syllabusVersion, completedAt: session.completedAt, analysis: session.analysis as BaselineAnalysis, notCovered: session.notCovered,
      review: session.responses.flatMap((r) => {
        const q = session.questions.find((x) => x.id === r.questionId);
        return q ? [{ ...publicQuestion(q), correctAnswer: q.correctAnswer, explanation: q.explanation, yourAnswer: r.userAnswer, dontKnow: r.dontKnow, confidence: r.confidence, correct: r.userAnswer === q.correctAnswer }] : [];
      }),
    };
  }

  /**
   * Hands the result to the profile, stats and digital twin, which the tutor, practice, planner,
   * dashboard and passport read. Safe to repeat: each write replaces its own part, and stats
   * remember which attempt they already counted.
   */
  private async applyResult(userId: string, session: Session): Promise<void> {
    const a = session.analysis as BaselineAnalysis;
    const attemptId = String(session.attemptId);
    const completedAt = Number(session.completedAt);
    const weak = a.topics.filter((t) => t.status === 'weak');
    const strong = a.topics.filter((t) => t.status === 'strong');
    const profile: any = (await userProfileService.getProfile(userId)) ?? {};

    const baselineSummary = {
      attemptId, examId: session.examId, examName: session.examName, examDetail: session.examDetail, syllabusVersion: session.syllabusVersion, targetYear: session.targetYear,
      totalQuestions: a.asked, attempted: a.attempted, skipped: a.dontKnow, correctCount: a.correct, accuracyPct: a.accuracyPct,
      selfReportedLevel: a.selfReportedLevel, assessedLevel: a.assessedLevel, estimate: a.estimate, evidence: a.evidence,
      subjectBreakdown: a.subjects.map((s) => ({ subject: s.subject, total: s.asked, attempted: s.attempted, correct: s.correct, accuracyPct: s.accuracyPct, estimate: s.estimate, band: s.band, evidence: s.evidence })),
      testedTopics: a.topics.filter((t) => t.answers > 0).map((t) => ({ subject: t.subject, topic: t.topic, answers: t.answers, correct: t.correct, status: t.status })),
      strongTopics: strong.map((t) => t.topic), weakTopics: weak.map((t) => t.topic), priorities: a.priorities, completedAt,
    };
    await db.collection('users').doc(userId).collection('profile').doc('onboarding').set(
      {
        // preparationLevel stays what the student said. The measured level lives in baselineSummary.
        weakAreas: [...new Set([...weak.map((t) => t.topic), ...(Array.isArray(profile.weakAreas) ? profile.weakAreas : [])])].slice(0, 12),
        baselineCompleted: true, baselineCompletedAt: completedAt, baselineSummary, updatedAt: new Date().toISOString(),
      },
      { mergeFields: ['weakAreas', 'baselineCompleted', 'baselineCompletedAt', 'baselineSummary', 'updatedAt'] },
    );

    const statsRef = db.collection('user_stats').doc(userId);
    await db.runTransaction(async (tx) => {
      const stats: any = (await tx.get(statsRef)).data() ?? {};
      if (stats.baselineAttemptId === attemptId) return;
      tx.set(statsRef, {
        baselineAttemptId: attemptId, baselineCompleted: true, baselineCompletedAt: completedAt, baselineAccuracyPct: a.accuracyPct, baselineAssessedLevel: a.assessedLevel,
        ...mergeWeakTopics(stats, session.examId, weak, strong, new Date(completedAt).toISOString()),
        updatedAt: completedAt,
      }, { merge: true });
    });

    await studentDigitalTwinService.saveMeasuredTwin(userId, profile, { ...session, analysis: a, completedAt });
    await sessionRef(userId).set({ resultApplied: true }, { merge: true });
  }
}

export const baselineAssessmentService = new BaselineAssessmentService();
