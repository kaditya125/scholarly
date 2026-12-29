const mockList = jest.fn();
const mockDetect = jest.fn();
jest.mock('../../src/repositories/pyq.repository', () => ({ pyqRepository: { listQuestions: (...a: any[]) => mockList(...a) } }));
jest.mock('../../src/services/pyq/examIndex', () => ({ detectExamId: (...a: any[]) => mockDetect(...a) }));
jest.mock('../../src/services/exam/examMaster.service', () => ({ examMasterService: { getExam: async () => null } }));
jest.mock('../../src/services/tests/quizAttempts.service', () => ({ quizAttemptsService: { listAttempts: async () => [], getAttempt: async () => null } }));

import { ToolRegistry } from '../../src/agents/tools/ToolRegistry';
import { answerNote, clearSourceVerdicts, provenanceRefusal } from '../../src/agents/tools/adapters/pastPapers';
import { registerPyqTools, teachingRequest } from '../../src/agents/tools/adapters/pyq.adapter';
import { toCandidate } from '../../src/services/assessment/baseline/baselineBank';
import { baselineSources } from '../../src/services/assessment/baseline/baselineSources';
import { getExamConfig } from '../../src/services/exam/onboardingConfig';
import { buildRecords, paperOf, sameQuestion, startTime } from '../../scripts/pyq/official/ingest-stet-papers';

const raw = (n: number, extra: any = {}) => ({
  year: 2026, paper: 2, subject: n <= 100 ? 'Computer Science' : n <= 130 ? 'Art of Teaching' : 'Other Skills', booklet: 'Computer Science', date: '09/11/2026', time: '09:00', number: n,
  text: `Which of these describes item number ${n} best?`, options: ['alpha', 'beta', 'gamma', 'delta'].map((o) => `${o} ${n}`), answer: 'ABCD'[n % 4], lang: 'en', file: 'a.pdf', sha256: 'x', page: 1, copies: 1, ...extra,
});
const urls = new Map([['a.pdf', 'https://example.com/a.pdf']]);
const build = (list: any[], check?: any) => buildRecords(list, check ?? Object.fromEntries(list.map((q) => [sameQuestion(q), { first: q.answer }])), urls, 1);
const paper = () => build(Array.from({ length: 150 }, (_, i) => raw(i + 1))).records as any[];
const fake = (n: number) => ({ ...paper()[n], questionId: `old${n}`, sourceId: 'old', shift: undefined, sourceType: 'TIER_A_OFFICIAL', verificationStatus: 'OFFICIAL_CONFIRMED', correctAnswer: 'A' });

describe('Bihar STET past papers', () => {
  beforeEach(() => { clearSourceVerdicts(); mockDetect.mockResolvedValue('BIHAR_STET'); });

  it('reads the three ways the sheets print the time', () => {
    expect(['03:00 PM - 05:30 PM', '9:00 AM - 11:30 AM', '14:00', '09:00', '12:30 PM'].map((t) => startTime(t).code)).toEqual(['1500', '0900', '1400', '0900', '1230']);
    expect(paperOf(raw(1))).toEqual({ sourceId: 'src_stet_2026_p2_computer_science_1109_0900_provisional', paper: 'Paper II: Computer Science', shift: 'Computer Science, 9 Nov, 9:00 AM' });
  });
  it('leaves out a question when neither blind attempt gives the board’s answer, and never changes the key', () => {
    const [a, b, c] = [raw(1), raw(2), raw(3)];
    const { records, left } = build([a, b, c], { [sameQuestion(a)]: { first: 'A', second: 'A' }, [sameQuestion(b)]: { first: 'A', second: b.answer }, [sameQuestion(c)]: { first: 'D' } });
    expect(left).toEqual({ 'answer not reproduced': 1 });
    expect(records.map((q) => q.correctAnswer)).toEqual([b.answer, c.answer]);
  });
  it('drops an option printed twice over, and keeps the syllabus topic as a label', () => {
    const [a, b] = [raw(1, { options: ['3 3', '129', '216', '8'] }), raw(2)];
    const check = Object.fromEntries([a, b].map((q) => [sameQuestion(q), { first: q.answer }]));
    const { records, left } = buildRecords([a, b], check, urls, 1, { [`STET senior-computer-science|${sameQuestion(b)}`]: 'Algorithms' });
    expect(left).toEqual({ 'damaged option': 1 });
    expect(records.map((q) => q.topic)).toEqual(['Algorithms']);
  });
  it('never calls the provisional key official', () => {
    const q = paper()[0];
    expect(provenanceRefusal(q)).toBeNull();
    expect(q.sourceType).not.toBe('TIER_A_OFFICIAL');
    expect(answerNote(q)).toBe('BSEB’s provisional key gives B.');
    expect(toCandidate(q, 'x', 'stet-provisional')?.sourceLabel).toBe('Past paper, BSEB’s provisional key, 2026');
    // The same labels on another exam still aren't enough.
    expect(provenanceRefusal({ ...q, examId: 'SSC_CGL' })).toBe('answers_not_officially_verified');
    expect(toCandidate(fake(1), 'x', 'stet-provisional')).toBeNull();
  });
  it('understands which subject was asked for', () => {
    expect(teachingRequest('Bihar STET paper 2 Computer Science PYQs').subject).toBe('Computer Science');
    expect(teachingRequest('TRE class 9-10 science questions').subject).toBe('Science');
    expect(teachingRequest('STET 2025 SST').subject).toBe('Social Science');
    expect(teachingRequest('Bihar STET mock test').subject).toBeUndefined();
    expect(teachingRequest('TRE Computer Science PYQs').goal.trim()).toBe('pyqs');
  });
  it('gives one whole paper in the exam’s own order and time', async () => {
    const rows = [...paper(), ...Array.from({ length: 60 }, (_, i) => fake(i))];
    mockList.mockImplementation(async (f: any) => rows.filter((q) => Object.entries(f).every(([k, v]) => k === 'limit' || q[k] === v)).slice(0, f.limit));
    const tool = registerPyqTools(new ToolRegistry()).get('find_real_past_paper')!;
    const { data } = (await tool.execute({ query: 'Bihar STET Computer Science mock test' }, { userId: 'u' } as any)) as any;
    tool.outputSchema.parse(data);
    expect(data.sections).toEqual([{ topic: 'Computer Science', count: 100 }, { topic: 'Art of Teaching', count: 30 }, { topic: 'Other Skills', count: 20 }]);
    expect(data.durationMinutes).toBe(150);
    expect(data.sourceNote).toContain('BSEB’s provisional key');
    expect(JSON.stringify(data)).not.toMatch(/official key|Official answer/);
    const none = (await tool.execute({ query: 'Bihar STET paper 1 mock test' }, { userId: 'u' } as any)) as any;
    expect(none.data.questions).toBeUndefined();
  });
  it('names real subjects in the baseline’s paper list', () => {
    const ids = new Set(getExamConfig('Bihar STET')!.subjects.map((s) => s.id));
    for (const id of ['secondary-science', 'senior-computer-science', 'teaching', 'skills']) {
      expect(ids.has(id)).toBe(true);
      expect(baselineSources('BIHAR_STET', id).sources.length).toBeGreaterThan(1);
    }
    expect(baselineSources('BIHAR_STET', 'senior-chemistry').sources).toEqual([]);
  });
});
