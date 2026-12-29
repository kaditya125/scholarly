/**
 * Onboarding to report, end to end, for the seven exams the spec names. The database and the
 * question writer are stand-ins; the profile rules, adaptation, marking, analysis and saving are real.
 */
const mockStore = new Map<string, any>();
const mockClone = (v: any) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const mockMerge = (into: any, from: any): any => {
  const out = { ...into };
  for (const [k, v] of Object.entries(from)) out[k] = v && typeof v === 'object' && !Array.isArray(v) ? mockMerge(out[k] ?? {}, v) : v;
  return out;
};
const mockDoc = (path: string): any => ({
  path,
  get parent() { return mockCol(path.split('/').slice(0, -1).join('/')); },
  collection: (c: string) => mockCol(`${path}/${c}`),
  get: async () => ({ exists: mockStore.has(path), data: () => mockClone(mockStore.get(path)) }),
  set: async (value: any, opts?: any) => {
    const v = mockClone(value);
    if (opts?.mergeFields) mockStore.set(path, { ...mockStore.get(path), ...Object.fromEntries(opts.mergeFields.map((f: string) => [f, v[f]])) });
    else mockStore.set(path, opts?.merge ? mockMerge(mockStore.get(path) ?? {}, v) : v);
  },
  delete: async () => void mockStore.delete(path),
});
const mockCol = (path: string): any => ({ doc: (id: string) => mockDoc(`${path}/${id}`) });
let mockQueue: Promise<any> = Promise.resolve();
jest.mock('../../src/config/firebase', () => ({
  db: {
    collection: (c: string) => mockCol(c),
    // One at a time, which is what Firestore's transactions come to for a single document.
    runTransaction: (fn: any) => {
      const run = mockQueue.then(() => fn({ get: (r: any) => r.get(), set: (r: any, v: any, o: any) => void r.set(v, o), delete: (r: any) => void r.delete() }));
      mockQueue = run.catch(() => {});
      return run;
    },
  },
}));
jest.mock('../../src/utils/logger', () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
jest.mock('../../src/services/ai/gemini.provider', () => ({ GeminiProvider: class {} }));
jest.mock('../../src/services/baselineReconciliation.service', () => ({ baselineReconciliationService: { reconcileUser: async () => ({ projected: false }) } }));

let mockFail: (subjectId: string) => boolean = () => false;
const mockPrepare = jest.fn(async (req: any): Promise<any[]> => {
  const { AdaptiveGenerationError } = jest.requireActual('../../src/services/adaptiveCat.service');
  if (mockFail(req.subject.id)) throw new AdaptiveGenerationError('We could not prepare your questions just now. Please try again in a moment.');
  const topics = req.topics ?? req.subject.topics;
  return Object.entries(req.want as Record<string, number>).flatMap(([difficulty, n]) => Array.from({ length: n }, (_, i) => ({
    id: `${req.subject.id}-${difficulty}-${mockPrepare.mock.calls.length}-${i}`, subjectId: req.subject.id, subject: req.subject.name, topic: topics[i % topics.length], difficulty, type: 'MCQ',
    question: `${req.config.examId} ${req.subject.id} ${difficulty} ${i}?`, options: ['right', 'w1', 'w2', 'w3'], correctAnswer: 'right', explanation: 'SECRET-WHY',
    identityStatus: 'UNANCHORED', source: 'ai_written', sourceLabel: 'Written by AI, answer checked twice', keyCheck: 'blind_solve_agreed',
  })));
});
jest.mock('../../src/services/adaptiveCat.service', () => ({ ...jest.requireActual('../../src/services/adaptiveCat.service'), adaptiveCatService: { prepareQuestions: (r: any) => mockPrepare(r) } }));

import { baselineAssessmentService as baseline } from '../../src/services/baselineAssessment.service';
import { userProfileService as profiles } from '../../src/services/userProfile.service';
import { getExamConfig, resolveSubjects } from '../../src/services/exam/onboardingConfig';

const PROFILE = 'users/u/profile/onboarding';
const SESSION = 'users/u/assessments/baselineSession';
// Every reading is later than the last, as it is for real students, so no two sessions share a start time.
let clock = Date.now();
beforeAll(() => void jest.spyOn(Date, 'now').mockImplementation(() => (clock += 1)));
beforeEach(() => {
  mockStore.clear();
  mockPrepare.mockClear();
  mockFail = () => false;
});

const onboard = (examId: string, examSelections: Record<string, string> = {}, extra: object = {}) =>
  profiles.updateProfile('u', { examId, examSelections, preparationLevel: 'intermediate', ...extra } as any, true);

/** Answers until the end. `rule` decides what the student does with each question. */
async function sit(rule: (q: any, n: number) => object) {
  let state: any = await baseline.startOrResumeAssessment('u');
  const asked: any[] = [];
  while (state.question) {
    asked.push(state.question);
    expect(JSON.stringify(state)).not.toMatch(/correctAnswer|SECRET-WHY/);
    state = await baseline.answerQuestion('u', { questionId: state.question.id, timeTakenSeconds: 20, ...rule(state.question, asked.length) });
  }
  expect(state.status).toBe('finished');
  return asked;
}
const right = () => ({ userAnswer: 'right', confidence: 'confident' });
const wrong = () => ({ userAnswer: 'w1', confidence: 'not_sure' });

describe.each([
  ['SSC CGL', 'SSC_CGL', { stage: 'tier-2', postGroup: 'all-posts' }],
  ['JEE Main', 'JEE_MAIN', { paper: 'paper-1' }],
  ['NEET UG', 'NEET_UG', {}],
  ['UPSC CSE', 'UPSC_CSE', { stage: 'prelims' }],
  ['BPSC', 'BPSC_CCE', { stage: 'prelims' }],
  ['CTET', 'CTET', { paper: 'paper-2', group: 'maths-science', language1: 'english', language2: 'hindi' }],
  ['IBPS PO', 'IBPS_PO', { stage: 'both' }],
])('%s, from onboarding to report', (_name, examId, selections) => {
  it('asks only its own subjects, covers all of them, and reaches the rest of Sadhya', async () => {
    const saved: any = await onboard(examId, selections as any, { subjects: undefined });
    const config = getExamConfig(examId)!;
    const own = resolveSubjects(config, selections as any);
    expect(saved).toMatchObject({ examId, isComplete: true, board: '', stream: '' });
    expect(saved.subjects).toEqual(own.filter((s) => s.preselect).map((s) => s.name));

    const plan: any = await baseline.getPlan('u');
    expect(plan.status).toBe('ready');
    const asked = await sit((q, n) => (n % 2 ? right() : wrong()));
    expect(asked).toHaveLength(plan.totalQuestions);
    expect(new Set(asked.map((q) => q.subject))).toEqual(new Set(plan.subjects.map((s: any) => s.name)));
    for (const q of asked) expect(own.find((s) => s.id === q.subjectId)!.topics).toContain(q.topic);
    expect(new Set(asked.map((q) => q.id)).size).toBe(asked.length);

    const report: any = await baseline.submitAssessment('u');
    expect(report.analysis).toMatchObject({ selfReportedLevel: 'intermediate', asked: asked.length });
    expect(report.review).toHaveLength(asked.length);
    expect(report.review[0]).toMatchObject({ correctAnswer: 'right', explanation: 'SECRET-WHY' });

    const p = mockStore.get(PROFILE);
    expect(p).toMatchObject({ preparationLevel: 'intermediate', baselineCompleted: true, baselineSummary: { examId, totalQuestions: asked.length } });
    for (const d of mockStore.get('user_stats/u').weakTopicDetails) expect(d).toMatchObject({ examId, topicName: expect.any(String), accuracy: expect.any(Number), confidence: expect.any(Number) });
    expect(mockStore.get('users/u/profile/studentDigitalTwin')).toMatchObject({ overallReadinessScore: null, predictions: null, learnerPersona: null });
    expect((await baseline.startOrResumeAssessment('u')).status).toBe('completed');
  });
});

describe('adapting', () => {
  it('gets harder for right answers and easier for wrong ones', async () => {
    await onboard('NEET_UG', {}, { subjects: ['Physics'] });
    const strong = await sit(right);
    expect(strong[0].difficulty).toBe('Medium');
    expect(strong[1].difficulty).toBe('Hard');
    // Hard questions run out before twelve, and the nearest level fills in. Easy never does.
    expect(strong.some((q) => q.difficulty === 'Easy')).toBe(false);
    expect(((await baseline.submitAssessment('u')) as any).analysis.assessedLevel).toBe('strong');
    await baseline.resetAssessment('u');
    const weak = await sit(wrong);
    expect(weak.filter((q) => q.difficulty === 'Easy').length).toBeGreaterThan(weak.length / 2);
    expect(((await baseline.submitAssessment('u')) as any).analysis.assessedLevel).toBe('foundation');
  });
  it('asks only the subjects the student kept', async () => {
    await onboard('NEET_UG', {}, { subjects: ['Physics', 'Chemistry'] });
    expect(new Set((await sit(right)).map((q) => q.subject))).toEqual(new Set(['Physics', 'Chemistry']));
  });
});

describe('interruptions', () => {
  it('resumes at the same question with every answer kept', async () => {
    await onboard('SSC_CGL', { stage: 'tier-1' });
    const first: any = await baseline.startOrResumeAssessment('u');
    const second: any = await baseline.answerQuestion('u', { questionId: first.question.id, ...right() });
    const resumed: any = await baseline.startOrResumeAssessment('u');
    expect(resumed.question.id).toBe(second.question.id);
    expect(resumed.answered).toBe(1);
    expect(mockStore.get(SESSION).responses[0]).toMatchObject({ userAnswer: 'right' });
  });
  it('goes on when the exam has since dropped a subject', async () => {
    const tre = { level: 'class-11-12', subjectSenior: 'computer-science' };
    await onboard('BPSC_TRE', tre);
    const first: any = await baseline.startOrResumeAssessment('u');
    const old = { id: 'gs-prelims', name: 'General Studies (Prelims)', count: 5 };
    // Answered one, then the Prelims was dropped: the rest of the test is still asked, and that subject isn't.
    await baseline.answerQuestion('u', { questionId: first.question.id, ...right() });
    const session = mockStore.get(SESSION);
    mockStore.set(SESSION, { ...session, plan: [old, ...session.plan], currentQuestionId: null });
    const asked = await sit(right);
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.map((q) => q.subjectId)).not.toContain('gs-prelims');
    // Nothing answered and nothing left to ask: it starts again on the new pattern.
    mockStore.set(SESSION, { ...session, plan: [old], responses: [], questions: [], currentQuestionId: null });
    expect((await baseline.startOrResumeAssessment('u') as any).question.subjectId).not.toBe('gs-prelims');
  });
  it('counts a repeated answer once, and the first one stands', async () => {
    await onboard('NEET_UG');
    const { question }: any = await baseline.startOrResumeAssessment('u');
    await Promise.all([baseline.answerQuestion('u', { questionId: question.id, ...right() }), baseline.answerQuestion('u', { questionId: question.id, ...wrong() })]);
    const s = mockStore.get(SESSION);
    expect(s.responses).toHaveLength(1);
    expect(s.responses[0].userAnswer).toBe('right');
    expect(s.questions).toHaveLength(2);
  });
  it('refuses an answer that is not an option, or not to the open question', async () => {
    await onboard('NEET_UG');
    const { question }: any = await baseline.startOrResumeAssessment('u');
    await expect(baseline.answerQuestion('u', { questionId: question.id, userAnswer: 'nonsense' })).rejects.toMatchObject({ status: 400 });
    await expect(baseline.answerQuestion('u', { questionId: 'other', userAnswer: 'right' })).rejects.toMatchObject({ status: 409 });
  });
  it('replaces an unfinished check from the older version', async () => {
    await onboard('NEET_UG');
    mockStore.set(SESSION, { startedAt: 1, questions: [{ id: 'old' }], responses: [], isSubmitted: false });
    expect(((await baseline.startOrResumeAssessment('u')) as any).question.id).not.toBe('old');
  });
});

describe('switching exam while questions are being prepared', () => {
  it('never lets the old exam’s questions into the new check', async () => {
    await onboard('SSC_CGL', { stage: 'tier-1' });
    let release = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    const real = mockPrepare.getMockImplementation()!;
    mockPrepare.mockImplementationOnce(async (req: any) => { await gate; return real(req); });
    const slow = baseline.startOrResumeAssessment('u').catch((e) => e);
    await new Promise((r) => setTimeout(r, 20));
    await onboard('IBPS_PO', { stage: 'prelims' });
    await baseline.startOrResumeAssessment('u');
    release();
    await slow;
    await new Promise((r) => setTimeout(r, 20));
    const s = mockStore.get(SESSION);
    expect(s.examId).toBe('IBPS_PO');
    for (const q of [...s.questions, ...Object.values(s.pools).flat() as any[]]) expect(q.question).toMatch(/^IBPS_PO /);
  });
});

describe('when questions cannot be prepared', () => {
  it('skips one subject and says so in the report', async () => {
    mockFail = (id) => id === 'physics';
    await onboard('NEET_UG');
    const asked = await sit(right);
    expect(new Set(asked.map((q) => q.subject))).toEqual(new Set(['Biology', 'Chemistry']));
    const report: any = await baseline.submitAssessment('u');
    expect(report.notCovered.map((n: any) => n.name)).toEqual(['Physics']);
    expect(report.analysis.subjects.find((s: any) => s.subject === 'Physics')).toMatchObject({ asked: 0, estimate: null });
  });
  it('reports an outage as an outage, and works on the next try', async () => {
    mockFail = () => true;
    await onboard('NEET_UG');
    await expect(baseline.startOrResumeAssessment('u')).rejects.toMatchObject({ status: 503 });
    mockFail = () => false;
    expect(((await baseline.startOrResumeAssessment('u')) as any).question.subject).toBe('Biology');
  });
  it('keeps the answers when only the next question fails', async () => {
    mockFail = (id) => id !== 'biology';
    await onboard('NEET_UG');
    await expect(sit(right)).rejects.toMatchObject({ status: 503, message: expect.stringMatching(/answers are saved/) });
    mockFail = () => false;
    const state: any = await baseline.startOrResumeAssessment('u');
    expect(state.answered).toBe(6);
    expect(state.question.subject).toBe('Physics');
  });
});

describe('finishing', () => {
  it('needs an answer first, and marks only once', async () => {
    await onboard('NEET_UG');
    await expect(baseline.submitAssessment('u')).rejects.toMatchObject({ status: 409 });
    const { question }: any = await baseline.startOrResumeAssessment('u');
    await expect(baseline.submitAssessment('u')).rejects.toMatchObject({ status: 400 });
    await baseline.answerQuestion('u', { questionId: question.id, ...wrong() });
    const one: any = await baseline.submitAssessment('u');
    expect(one.analysis).toMatchObject({ asked: 1, assessedLevel: null, evidence: 'low' });
    const stats = JSON.stringify(mockStore.get('user_stats/u'));
    const two: any = await baseline.submitAssessment('u');
    expect(two.attemptId).toBe(one.attemptId);
    expect(JSON.stringify(mockStore.get('user_stats/u'))).toBe(stats);
    await expect(baseline.answerQuestion('u', { questionId: question.id, ...right() })).rejects.toMatchObject({ status: 409 });
  });
  it('finishes the hand-over later if it was cut short', async () => {
    await onboard('NEET_UG', {}, { subjects: ['Physics'] });
    await sit(wrong);
    await baseline.submitAssessment('u');
    const s = mockStore.get(SESSION);
    s.resultApplied = false;
    mockStore.delete('user_stats/u');
    delete mockStore.get(PROFILE).baselineSummary;
    await baseline.getReport('u');
    expect(mockStore.get(PROFILE).baselineSummary.examId).toBe('NEET_UG');
    expect(mockStore.get('user_stats/u').baselineCompleted).toBe(true);
  });
  it('treats "I don’t know" as a gap, not an attempt', async () => {
    await onboard('NEET_UG', {}, { subjects: ['Physics'] });
    await sit(() => ({ dontKnow: true }));
    const r: any = await baseline.submitAssessment('u');
    expect(r.analysis).toMatchObject({ attempted: 0, accuracyPct: null, dontKnow: 12, assessedLevel: 'foundation' });
  });
  it('keeps the old exam’s result when the student moves to another exam', async () => {
    await onboard('NEET_UG', {}, { subjects: ['Physics'] });
    await sit(right);
    const { attemptId }: any = await baseline.submitAssessment('u');
    await onboard('CTET', { paper: 'paper-1', language1: 'english', language2: 'hindi' });
    expect(((await baseline.getPlan('u')) as any).status).toBe('ready');
    expect(((await baseline.startOrResumeAssessment('u')) as any).examName).toBe('CTET');
    expect(mockStore.get(`users/u/assessments/${attemptId}`).examId).toBe('NEET_UG');
  });
});

describe('profiles', () => {
  it('clears a school board when the student chooses a recruitment exam', async () => {
    mockStore.set(PROFILE, { goal: 'Class 12', targetExam: 'Class 12', board: 'CBSE', stream: 'PCM', subjects: ['Physics', 'English'], target: '95%' });
    const p: any = await profiles.updateProfile('u', { examId: 'SSC_CGL', examSelections: { stage: 'tier-1' } } as any);
    expect(p).toMatchObject({ goal: 'SSC CGL', targetExam: 'SSC CGL', board: '', stream: '', classLevel: '', target: '', examDetail: 'Tier I', subjects: ['English Comprehension'] });
  });
  it('keeps "Class 10" as the goal of a school student', async () => {
    expect(await onboard('SCHOOL', { classLevel: 'class-10', board: 'cbse' })).toMatchObject({ goal: 'Class 10', targetExam: 'Class 10', board: 'CBSE', classLevel: 'Class 10', subjects: ['Mathematics', 'Science', 'Social Science', 'English'] });
    expect(await profiles.updateProfile('u', { goal: 'Class 9' } as any)).toMatchObject({ goal: 'Class 9', classLevel: 'Class 9', board: 'CBSE' });
  });
  it('asks for a missing answer, and refuses another exam’s subject', async () => {
    await expect(onboard('CTET')).rejects.toMatchObject({ statusCode: 400, field: 'examSelections.paper' });
    await expect(onboard('CTET', { paper: 'paper-1', language1: 'hindi', language2: 'hindi' })).rejects.toMatchObject({ field: 'examSelections.language2' });
    await expect(onboard('NEET_UG', {}, { subjects: ['Reasoning'] })).rejects.toMatchObject({ field: 'subjects' });
    await expect(onboard('CUET')).rejects.toMatchObject({ field: 'subjects' });
    await expect(onboard('CUET', {}, { subjects: ['English', 'Physics', 'Chemistry', 'History', 'Geography / Geology', 'Sociology'] })).rejects.toMatchObject({ field: 'subjects' });
  });
  it('leaves an exam it does not know exactly as it was', async () => {
    expect(await profiles.updateProfile('u', { goal: 'My own exam', targetExam: 'My own exam', subjects: ['Anything'] } as any, true)).toMatchObject({ goal: 'My own exam', subjects: ['Anything'], isComplete: true });
    expect(((await baseline.getPlan('u')) as any).status).toBe('needs_details');
  });
  it('gives an older CTET / STET profile a way forward instead of generic questions', async () => {
    mockStore.set(PROFILE, { goal: 'CTET / STET', targetExam: 'CTET / STET', isComplete: true });
    expect(await baseline.getPlan('u')).toMatchObject({ status: 'needs_details', examName: 'CTET' });
  });
  it('is honest that a college course has no starting check', async () => {
    await onboard('COLLEGE');
    expect(await baseline.getPlan('u')).toMatchObject({ status: 'unavailable', reason: expect.stringMatching(/syllabus/) });
  });
});

describe('the target', () => {
  const goalDoc = () => mockStore.get('users/u/profile/goal');
  it('is one target at a time', async () => {
    const { studentGoalService } = require('../../src/services/studentGoal.service');
    await studentGoalService.setGoal('u', { targetScore: 600, targetScoreUnit: 'MARKS', targetDate: '2027-05-02' });
    await studentGoalService.setGoal('u', { targetRank: 500 });
    expect(goalDoc()).toMatchObject({ targetRank: 500, targetDate: '2027-05-02', status: 'ACTIVE' });
    expect(goalDoc().targetScore).toBeUndefined();
  });
  it('is closed when the exam changes, and a new one is active again', async () => {
    const { studentGoalService } = require('../../src/services/studentGoal.service');
    await onboard('NEET_UG');
    await studentGoalService.setGoal('u', { targetScore: 650, targetScoreUnit: 'MARKS' });
    await onboard('SSC_CGL', { stage: 'tier-1' });
    expect(goalDoc().status).toBe('ABANDONED');
    await studentGoalService.setGoal('u', { targetRank: 100 });
    expect(goalDoc().status).toBe('ACTIVE');
  });
});

it('keeps climbing for a student who gets everything right, even when past papers held no hard questions', async () => {
  await onboard('SSC_CGL', { stage: 'tier-1' }, { subjects: ['Quantitative Aptitude'] });
  const normal = mockPrepare.getMockImplementation()!;
  mockPrepare.mockImplementationOnce(async (req: any) => (await normal(req)).filter((q) => q.difficulty !== 'Hard'));
  let n = 0;
  let state: any = await baseline.startOrResumeAssessment('u');
  const levels: string[] = [];
  while (state.question && n++ < 6) {
    levels.push(state.question.difficulty);
    await new Promise((r) => setTimeout(r, 20));
    state = await baseline.answerQuestion('u', { questionId: state.question.id, timeTakenSeconds: 20, ...right() });
  }
  expect(levels.slice(0, 2)).toEqual(['Medium', 'Hard']);
  expect(levels.slice(1).filter((l) => l === 'Hard').length).toBeGreaterThanOrEqual(4);
  expect(levels).not.toContain('Easy');
});

it('says "preparing" rather than hold a request open, and the next request gets the question', async () => {
  await onboard('SSC_CGL', { stage: 'tier-1' }, { subjects: ['Quantitative Aptitude'] });
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  const normal = mockPrepare.getMockImplementation()!;
  mockPrepare.mockImplementationOnce(async (req: any) => { await gate; return normal(req); });
  const real = global.setTimeout;
  const quick = jest.spyOn(global, 'setTimeout').mockImplementation(((fn: any, ms: number, ...a: any[]) => real(fn, ms === 25_000 ? 5 : ms, ...a)) as any);
  try {
    expect(await baseline.startOrResumeAssessment('u')).toMatchObject({ status: 'preparing', question: null, answered: 0, total: 12 });
    expect(await baseline.startOrResumeAssessment('u')).toMatchObject({ status: 'preparing' });
  } finally { quick.mockRestore(); }
  const waiting = baseline.startOrResumeAssessment('u');
  release();
  expect((await waiting as any).question).toBeTruthy();
  expect(mockPrepare.mock.calls.filter(([r]) => !r.avoid)).toHaveLength(1);
});
