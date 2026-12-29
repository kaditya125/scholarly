/** The I/O layer: whose data is read, what survives a failure, and that a link stays inside the library. */
let profile: any;
let progress: any;
let hits: any[];
let capturedExam: string[];
const papers = [{ sourceId: 'a', examId: 'SSC_CGL', year: 2024, availabilityStatus: 'AVAILABLE' }, { sourceId: 'b', examId: 'SSC_CGL', year: 2023, availabilityStatus: 'AVAILABLE' }];

jest.mock('../../src/config/firebase', () => ({
  db: { collection: () => ({ where: (_f: string, _o: string, exam: string) => { capturedExam.push(exam); return { select: () => ({ get: async () => ({ docs: papers.map((p) => ({ data: () => p })) }) }) }; } }) },
}));
jest.mock('../../src/utils/logger', () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
jest.mock('../../src/services/userProfile.service', () => ({ userProfileService: { getProfile: jest.fn(async () => profile) } }));
jest.mock('../../src/services/studentGoal.service', () => ({ studentGoalService: { getGoal: async () => null } }));
jest.mock('../../src/services/learningState.service', () => ({ MIN_TOPIC_EVIDENCE: 3, WEAK_ACCURACY: 60, STRONG_ACCURACY: 80, confidenceFromSample: (n: number) => 1 - Math.exp(-n / 12) }));
jest.mock('../../src/services/exam/notificationTimeline.service', () => ({ notificationTimelineService: { getActiveNotification: async () => null } }));
jest.mock('../../src/services/tests/quizAttempts.service', () => ({ quizAttemptsService: { getProgressReport: jest.fn(async () => { if (!progress) throw new Error('down'); return progress; }) } }));
jest.mock('../../src/services/tests/drillTopics.service', () => ({ drillTopicsService: { resolveTopic: async () => ({ pyqCount: 80, subject: 'Quantitative Aptitude' }) } }));
jest.mock('../../src/services/search/search.service', () => ({ searchService: { search: async () => hits } }));
jest.mock('../../src/services/pyq/examIndex', () => ({ detectExamId: async (q: string) => (/cgl/i.test(q) ? 'SSC_CGL' : null) }));
jest.mock('../../src/services/bookLibrary.service', () => ({
  bookLibraryService: { listBooks: async () => [
    { notebookId: 'ncert-c8-mathematics', subject: 'Mathematics', className: 'Class 8' },
    { notebookId: 'ncert-c12-physics', subject: 'Physics', className: 'Class 12' },
  ] },
}));

import { baselineTopics, companionBriefService, topicFacts } from '../../src/services/companion/companionBrief.service';
import { PersonalLibraryService } from '../../src/services/library/personalLibrary.service';

const topic = (over: object = {}) => ({ topic: 'Percentage', attempts: 2, correct: 4, total: 12, accuracy: 33, examId: 'SSC_CGL', ...over });
beforeEach(() => {
  capturedExam = [];
  profile = { targetExam: 'SSC CGL', subjects: [] };
  progress = { topicMastery: [topic()], trend: [{ date: new Date().toISOString(), accuracy: 50 }] };
  hits = [
    { notebookId: 'ncert-c12-physics', sourceId: 'x', title: 'Wrong exam' },
    { notebookId: 'ncert-c8-mathematics', sourceId: 'y', title: 'Comparing Quantities', bookName: '', subtitle: 'Class 8' },
  ];
});

it('links the weak topic to a chapter of the student’s own library, never another exam’s', async () => {
  const brief = await companionBriefService.getBrief('u1');
  const rec = brief.recommendations.find((r) => r.kind === 'WEAK_TOPIC')!;
  expect(rec.subject).toBe('Quantitative Aptitude');
  expect(rec.actions[0]).toMatchObject({ label: 'Read “Comparing Quantities”' });
  expect(JSON.stringify(rec)).not.toContain('Wrong exam');
});

it('with practice results unreadable it says so, and does not call the student new', async () => {
  progress = null;
  const brief = await companionBriefService.getBrief('u1');
  expect(brief.degraded).toContain('progress');
  expect(brief.weak).toEqual([]);
  expect(brief.recommendations.some((r) => r.kind === 'FIRST_EVIDENCE')).toBe(false);
});

it('leaves out thin evidence, results of another exam and names that are not topics', () => {
  const rows = [topic(), topic({ topic: 'Algebra', total: 2 }), topic({ topic: 'Optics', examId: 'NEET_UG' }), topic({ topic: 'SSC CGL Full Mock' })] as any;
  expect(topicFacts({ topicMastery: rows }, [], 'SSC_CGL').map((t) => t.topic)).toEqual(['Percentage']);
  // Two rows of one topic count together, by how many questions each holds
  expect(topicFacts({ topicMastery: [topic({ total: 10, accuracy: 20 }), topic({ total: 30, accuracy: 60 })] as any }, [], null)[0]).toMatchObject({ answered: 40, accuracy: 50 });
  // Practice since then replaces the first assessment
  expect(topicFacts({ topicMastery: [topic({ accuracy: 90 })] as any }, [{ subject: 'Quant', topic: 'percentage', attempted: 5, correct: 1, accuracyPct: 20 }], null)).toHaveLength(1);
});

it('finds chapters by topic only in the student’s own books', async () => {
  const found = await new PersonalLibraryService().chapters('u1', 'quantities');
  expect(found.map((c) => c.title)).toEqual(['Comparing Quantities']);
});

it('asks the registry only for the student’s own exam, and pages the answer', async () => {
  const library = new PersonalLibraryService();
  const page = await library.papersPage('u1', {}, 1, 1);
  expect(page).toMatchObject({ total: 2, hasMore: true, papers: [{ sourceId: 'a' }] });
  expect((await library.papersPage('u1', {}, 2, 1)).hasMore).toBe(false);
  expect(new Set(capturedExam)).toEqual(new Set(['SSC_CGL']));
  const view = await library.overview('u1');
  expect(view.books.map((b) => b.notebookId)).toEqual(['ncert-c8-mathematics']);
  expect(view.scope).not.toHaveProperty('bookRules');
});

describe('the starting check', () => {
  const testedTopics = [{ subject: 'Quantitative Aptitude', topic: 'Averages', answers: 3, correct: 1, status: 'weak' }, { subject: 'English', topic: 'Idioms', answers: 0, correct: 0, status: 'untested' }];
  it('brings the topics it asked about', () => {
    expect(baselineTopics({ examId: 'SSC_CGL', baselineSummary: { examId: 'SSC_CGL', testedTopics } } as any))
      .toEqual([{ subject: 'Quantitative Aptitude', topic: 'Averages', attempted: 3, correct: 1, accuracyPct: 33 }]);
  });
  it('says nothing about an exam the student has left', () => {
    expect(baselineTopics({ examId: 'NEET_UG', baselineSummary: { examId: 'SSC_CGL', testedTopics } } as any)).toEqual([]);
  });
  it('still reads results saved in the older shape', () => {
    const old = { subject: 'Physics', topic: 'Optics', attempted: 3, correct: 0, accuracyPct: 0 };
    expect(baselineTopics({ examId: 'NEET_UG', baselineSummary: { weakTopicDetails: [old] } } as any)).toEqual([old]);
  });
});
