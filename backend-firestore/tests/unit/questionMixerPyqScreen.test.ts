/**
 * The Test Center's QuestionMixer serves a corpus question as a real past-year question
 * (CANONICAL_PYQ, which students see as AUTHENTIC_PYQ) only when it passes the shared past-paper
 * screen, the one Agent Mode's PYQ practice uses (src/agents/tools/adapters/pastPapers.ts).
 *
 * Labels alone are not enough. Measured 26 Sep 2026: 2,815 JEE Main records labelled authentic,
 * tier-A and officially confirmed answer (A) to 2,239 of their 2,241 lettered questions, and SSC
 * CGL's "authentic" import is a community transcription whose answers were never checked against an
 * SSC-published key. A refused question is neither served nor copied as a PYQ_PATTERN exemplar.
 */
const mockBank: any[] = [];
const mockDetect = jest.fn();
const mockListQuestions = jest.fn();
const mockGenerate = jest.fn();
const mockDrill = { resolveTopic: jest.fn(), resolveSubject: jest.fn(), isSubjectName: jest.fn(), referenceQuestions: jest.fn() };

/** Just enough of a Firestore query for the mixer's `where(examId ==).where(field in).limit().get()`. */
const mockQuery = (filters: Array<[string, string, any]> = [], n = Infinity): any => ({
  where: (field: string, op: string, value: any) => mockQuery([...filters, [field, op, value]], n),
  limit: (k: number) => mockQuery(filters, k),
  get: async () => ({
    docs: mockBank
      .filter((q) => filters.every(([f, op, v]) => (op === 'in' ? v.includes(q[f]) : q[f] === v)))
      .slice(0, n)
      .map((q) => ({ id: q.questionId, data: () => q })),
  }),
});

jest.mock('../../src/config/firebase', () => ({ db: { collection: () => mockQuery() } }));
jest.mock('../../src/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() } }));
jest.mock('../../src/services/pyq/examIndex', () => ({ detectExamId: (...a: any[]) => mockDetect(...a) }));
jest.mock('../../src/repositories/pyq.repository', () => ({ pyqRepository: { listQuestions: (...a: any[]) => mockListQuestions(...a) } }));
jest.mock('../../src/services/exam/examMaster.service', () => ({ examMasterService: { getCurrentSyllabus: async () => null } }));
jest.mock('../../src/services/pyq/pyqAnalytics.service', () => ({ pyqAnalyticsService: { getExamPatternProfile: async () => null } }));
jest.mock('../../src/services/rag/referenceBooks.service', () => ({ referenceBooksService: { retrieveReferenceContext: async () => [] } }));
jest.mock('../../src/services/ai/gemini.provider', () => ({
  GeminiProvider: jest.fn().mockImplementation(() => ({ generateResponse: (...a: any[]) => mockGenerate(...a) })),
}));
jest.mock('../../src/services/tests/drillTopics.service', () => ({
  ...jest.requireActual('../../src/services/tests/drillTopics.service'),
  drillTopicsService: mockDrill,
}));

import { questionMixerService } from '../../src/services/tests/questionMixer.service';
import { clearSourceVerdicts } from '../../src/agents/tools/adapters/pastPapers';
import { QuestionMixRequest } from '../../src/types/questionMixer.types';

const LETTERS = ['A', 'B', 'C', 'D'];
const WORDS = 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau upsilon phi chi psi omega'.split(' ');
/** Distinct text per question, so the mixer's own near-duplicate check never merges two of them. */
const stem = (tag: string, i: number) => `${tag} ${i}: ${WORDS[i % 24]} ${WORDS[(i * 5 + 3) % 24]} ${WORDS[(i * 7 + 11) % 24]} ${WORDS[(i * 11 + 17) % 24]}?`;

/** A question as the bank stores the real JEE Main import (the `_official` sources). */
const real = (i: number, over: Record<string, any> = {}) => ({
  questionId: `pyq:jee_main:2023:24_january_shift_1:q${i}`,
  sourceId: 'src_jee_main_2023_24_january_shift_1_official',
  examId: 'JEE_MAIN',
  year: 2023,
  shift: '24 January Shift 1',
  subject: 'Physics',
  chapter: 'Thermodynamics',
  topic: 'first-law-of-thermodynamics',
  origin: 'authentic_import',
  corpusBucket: 'OFFICIAL_PYQ',
  ingestionState: 'INDEXED',
  verificationStatus: 'OFFICIAL_CONFIRMED',
  sourceType: 'TIER_A_OFFICIAL',
  correctAnswerSource: 'NTA Final Answer Key 2023',
  questionText: stem('Real JEE question', i),
  options: ['one', 'two', 'three', 'four'],
  correctAnswer: LETTERS[i % 4],
  solution: `Worked solution ${i}.`,
  ...over,
});

/** The machine-written `_nta` set: the same labels on another source, and every answer (A). */
const machineWritten = (i: number, over: Record<string, any> = {}) =>
  real(i, {
    questionId: `pyq:jee_main:2023:session_1:24_jan_shift_1:q${i}`,
    sourceId: 'src_jee_main_2023_jan_24janshift1_nta',
    shift: '24 Jan Shift 1',
    solutionSource: 'NTA & Multi-Source Editorial Solutions',
    questionText: stem('The formula for quantity', i),
    correctAnswer: 'A',
    ...over,
  });

/** SSC CGL's import: real questions, but a community transcription with unchecked answers. */
const sscTranscribed = (i: number) => ({
  questionId: `pyq:ssc_cgl:2023:17_july_shift_1:q${i}`,
  sourceId: 'src_ssc_cgl_2023_community_transcription',
  examId: 'SSC_CGL',
  year: 2023,
  shift: '17 July Shift 1',
  subject: 'Quantitative Aptitude',
  chapter: 'Percentage',
  topic: 'Percentage',
  origin: 'authentic_import',
  corpusBucket: 'OFFICIAL_PYQ',
  ingestionState: 'INDEXED',
  verificationStatus: 'SECONDARY_CONFIRMED',
  sourceType: 'TIER_B_REPUTABLE_PLATFORM',
  correctAnswerSource: 'Community transcription; not verified against an SSC-published key',
  questionText: stem('SSC transcribed question', i),
  options: ['10%', '12%', '15%', '20%'],
  correctAnswer: LETTERS[i % 4],
});

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, k) => from + k);
const realIds = (from: number, to: number) => range(from, to).map((i) => real(i).questionId).sort();

/** A topic the exam's corpus tags (drillTopicsService found its stored spellings). */
const topicScope = (subject: string, topic: string, rawTopics: string[]) => {
  mockDrill.isSubjectName.mockResolvedValue(false);
  mockDrill.resolveTopic.mockResolvedValue({ subject, topic, key: topic.toLowerCase(), pyqCount: 0, referenceCount: 0, rawTopics, rawSubjects: [subject] });
  mockDrill.resolveSubject.mockResolvedValue({ display: subject, rawSubjects: [subject] });
  mockDrill.referenceQuestions.mockResolvedValue([]);
};

const build = (request: Partial<QuestionMixRequest> & Pick<QuestionMixRequest, 'examQuery' | 'mode'>) =>
  questionMixerService.buildTest({ userId: 'student-1', ...request });

const prompts = () => mockGenerate.mock.calls.map((c) => String(c[0][0].content)).join('\n\n');

let written = 0;
beforeEach(() => {
  jest.clearAllMocks();
  clearSourceVerdicts();
  mockBank.length = 0;
  // The model writes as many new questions as it is asked for.
  mockGenerate.mockImplementation(async (messages: any[]) => {
    const n = Number(/Create exactly (\d+)/.exec(String(messages[0].content))?.[1] ?? 0);
    return {
      reply: JSON.stringify(
        range(1, n).map(() => {
          written += 1;
          return { text: stem('Generated question', written), options: ['p', 'q', 'r', 's'], correctAnswerIndex: written % 4, explanation: 'Because.' };
        }),
      ),
    };
  });
});

describe('QuestionMixer — what it serves as a real past-year question', () => {
  it('refuses a machine-written source that carries official labels, and serves the real paper as it is', async () => {
    mockDetect.mockResolvedValue('JEE_MAIN');
    topicScope('Physics', 'Thermodynamics', ['first-law-of-thermodynamics']);
    mockBank.push(...range(1, 14).map((i) => real(i)), ...range(1, 16).map((i) => machineWritten(i)));

    const { questions, trace } = await build({
      examQuery: 'JEE Main', mode: 'PYQ_PRACTICE', questionCount: 20,
      studentWeakAreas: [{ topic: 'Thermodynamics', subject: 'Physics' }],
    });

    const canonical = questions.filter((q) => q.sourceType === 'CANONICAL_PYQ');
    expect(canonical.map((q) => q.sourcePyqId).sort()).toEqual(realIds(1, 14));
    expect(trace.pyqExcluded).toEqual({ implausible_answer_key: 16 });
    // Both sources held enough questions here to judge; no sitting had to be looked up.
    expect(mockListQuestions).not.toHaveBeenCalled();
    // The shortfall is written fresh and labelled so, never filled with the refused questions.
    expect(trace.bySource).toEqual({ CANONICAL_PYQ: 14, PYQ_PATTERN: 0, REFERENCE_BOOK: 0, GENERATED: 6 });

    // What passes is served unchanged, with the official answer and where it came from.
    expect(canonical.find((q) => q.sourcePyqId === real(3).questionId)).toMatchObject({
      id: `pyq_${real(3).questionId}`,
      text: real(3).questionText,
      options: ['one', 'two', 'three', 'four'],
      correctAnswerIndex: 3,
      explanation: 'Worked solution 3.',
      topic: 'first-law-of-thermodynamics',
      subject: 'Physics',
      examId: 'JEE_MAIN',
      sourceYear: 2023,
      sourceShift: '24 January Shift 1',
    });
    for (const q of canonical) expect(q.correctAnswerIndex).toBe(LETTERS.indexOf(mockBank.find((r) => r.questionId === q.sourcePyqId).correctAnswer));
  });

  it('refuses a TIER_B transcription whose answers were never checked against an official key', async () => {
    mockDetect.mockResolvedValue('SSC_CGL');
    topicScope('Quantitative Aptitude', 'Percentage', ['Percentage']);
    mockBank.push(...range(1, 20).map(sscTranscribed));

    const { questions, trace } = await build({
      examQuery: 'SSC CGL', mode: 'WEAK_AREA_DRILL', questionCount: 10,
      studentWeakAreas: [{ topic: 'Percentage', subject: 'Quantitative Aptitude' }],
    });

    expect(questions.some((q) => q.sourceType === 'CANONICAL_PYQ' || q.sourcePyqId)).toBe(false);
    expect(trace.pyqExcluded).toEqual({ answers_not_officially_verified: 20 });
    // With no real exemplar there is no pattern to follow either, so nothing claims one.
    expect(trace.bySource).toEqual({ CANONICAL_PYQ: 0, PYQ_PATTERN: 0, REFERENCE_BOOK: 0, GENERATED: 10 });
    expect(prompts()).not.toContain('SSC transcribed question');
    // Refused on its labels, before any sitting lookup is spent on it.
    expect(mockListQuestions).not.toHaveBeenCalled();
  });

  it('judges a source it holds only a few questions of by looking up the whole sitting', async () => {
    mockDetect.mockResolvedValue('JEE_MAIN');
    topicScope('Physics', 'Thermodynamics', ['first-law-of-thermodynamics']);
    // A topic query brings back a couple of questions per sitting: too few to judge a source by.
    mockBank.push(real(1), real(2), machineWritten(1), machineWritten(2));
    const sittings = [...range(1, 14).map((i) => real(i)), ...range(1, 16).map((i) => machineWritten(i))];
    mockListQuestions.mockImplementation(async (f: any) => sittings.filter((q) => q.examId === f.examId && q.year === f.year && q.shift === f.shift));

    const { questions, trace } = await build({
      examQuery: 'JEE Main', mode: 'PYQ_PRACTICE', questionCount: 4,
      studentWeakAreas: [{ topic: 'Thermodynamics', subject: 'Physics' }],
    });

    expect(mockListQuestions).toHaveBeenCalledTimes(2);
    expect(mockListQuestions).toHaveBeenCalledWith({ examId: 'JEE_MAIN', year: 2023, shift: '24 January Shift 1', limit: 300 });
    expect(mockListQuestions).toHaveBeenCalledWith({ examId: 'JEE_MAIN', year: 2023, shift: '24 Jan Shift 1', limit: 300 });
    expect(questions.filter((q) => q.sourceType === 'CANONICAL_PYQ').map((q) => q.sourcePyqId).sort()).toEqual(realIds(1, 2));
    expect(trace.pyqExcluded).toEqual({ implausible_answer_key: 2 });
  });

  it('never copies a refused question as a PYQ_PATTERN exemplar', async () => {
    mockDetect.mockResolvedValue('JEE_MAIN');
    topicScope('Physics', 'Thermodynamics', ['first-law-of-thermodynamics']);
    mockBank.push(...range(1, 14).map((i) => real(i)), ...range(1, 16).map((i) => machineWritten(i)));

    const { questions } = await build({
      examQuery: 'JEE Main', mode: 'WEAK_AREA_DRILL', questionCount: 10,
      studentWeakAreas: [{ topic: 'Thermodynamics', subject: 'Physics' }],
    });

    const pattern = questions.filter((q) => q.sourceType === 'PYQ_PATTERN');
    expect(pattern).toHaveLength(2);
    const real14 = new Set(realIds(1, 14));
    for (const q of pattern) {
      expect(q.groundingQuestionIds!.length).toBeGreaterThan(0);
      expect(q.groundingQuestionIds!.every((id) => real14.has(id))).toBe(true);
    }
    const patternPrompt = mockGenerate.mock.calls.map((c) => String(c[0][0].content)).find((p) => p.includes('Historical reference questions'));
    expect(patternPrompt).toContain('Real JEE question');
    expect(prompts()).not.toContain('The formula for quantity');
  });

  it('counts everything else it refused, by why', async () => {
    mockDetect.mockResolvedValue('JEE_MAIN');
    topicScope('Physics', 'Thermodynamics', ['first-law-of-thermodynamics']);
    mockBank.push(
      ...range(1, 14).map((i) => real(i)),
      real(15, { questionId: 'template-copy', origin: 'template', corpusBucket: 'PRACTICE_MOCK' }),
      real(16, { questionText: 'In the circuit shown in the figure, find the current through the resistor.' }),
      real(17, { options: [], correctAnswer: '2' }), // numerical answer: not four-option multiple choice
      real(18, { correctAnswer: 'A,C' }), // no single official answer
      real(19, { questionText: real(1).questionText }), // the same question under another id
      real(20, { questionText: 'Find the value of ? ​ 35 27 ​ 55' }), // its formula was lost in extraction
    );

    const { trace } = await build({
      examQuery: 'JEE Main', mode: 'PYQ_PRACTICE', questionCount: 20,
      studentWeakAreas: [{ topic: 'Thermodynamics', subject: 'Physics' }],
    });

    expect(trace.bySource.CANONICAL_PYQ).toBe(14);
    expect(trace.pyqExcluded).toEqual({
      template: 1,
      needs_figure: 1,
      not_multiple_choice: 1,
      no_answer_key: 1,
      duplicate: 1,
      unrenderable: 1,
    });
  });
});
