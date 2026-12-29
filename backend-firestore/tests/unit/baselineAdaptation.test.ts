jest.mock('../../src/config/firebase', () => ({ db: {} }));
jest.mock('../../src/utils/logger', () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));

import { chooseQuestion, currentLevel, nextStep, questionsPerSubject, startingLevel, type AnsweredItem, type Level } from '../../src/services/assessment/baseline/adaptation';
import { analyseBaseline, bandOf, estimateOf, evidenceFor, topicStatus } from '../../src/services/assessment/baseline/analysis';
import { mergeWeakTopics } from '../../src/services/assessment/baseline/weakTopics';
import { keyIndex, keyLooksReal, toCandidate } from '../../src/services/assessment/baseline/baselineBank';
import { baselineSources } from '../../src/services/assessment/baseline/baselineSources';
import { EXAM_CONFIGURATIONS } from '../../src/services/exam/onboardingConfig';

const a = (difficulty: Level, correct: boolean, topic = 'T1', extra: Partial<AnsweredItem> = {}): AnsweredItem => ({ subjectId: 's', topic, difficulty, correct, ...extra });

describe('choosing the next question', () => {
  it('uses the self-reported level only as the start', () => {
    expect([startingLevel('beginner'), startingLevel('intermediate'), startingLevel('advanced'), startingLevel(undefined)]).toEqual(['Easy', 'Medium', 'Hard', 'Medium']);
    expect(currentLevel([a('Hard', false), a('Medium', false)], 'Hard')).toBe('Easy');
    expect(currentLevel([a('Easy', true), a('Medium', true)], 'Easy')).toBe('Hard');
  });
  it('goes up after a right answer, down after a wrong one, and stays after a lucky guess', () => {
    expect(currentLevel([a('Medium', true)], 'Medium')).toBe('Hard');
    expect(currentLevel([a('Medium', false)], 'Medium')).toBe('Easy');
    expect(currentLevel([a('Medium', false, 'T1', { dontKnow: true })], 'Medium')).toBe('Easy');
    expect(currentLevel([a('Medium', true, 'T1', { confidence: 'guess' })], 'Medium')).toBe('Medium');
  });
  it('looks at a missed topic once more, never a third time', () => {
    expect(nextStep([a('Medium', false)], 'Medium', 5)).toEqual({ level: 'Easy', followUpTopic: 'T1' });
    expect(nextStep([a('Medium', false), a('Easy', false)], 'Medium', 5).followUpTopic).toBeNull();
  });
  it('covers every subject within a sensible length', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map((n) => n * questionsPerSubject(n))).toEqual([12, 16, 18, 20, 20, 18, 21, 24]);
  });
  it('prefers the right level, then an unseen topic, and never repeats', () => {
    const pool = [{ id: '1', topic: 'A', difficulty: 'Medium' as Level }, { id: '2', topic: 'B', difficulty: 'Medium' as Level }, { id: '3', topic: 'C', difficulty: 'Hard' as Level }];
    const step = { level: 'Medium' as Level, followUpTopic: null };
    expect(chooseQuestion(pool, new Set(), ['A'], step)?.id).toBe('2');
    expect(chooseQuestion(pool, new Set(['1', '2']), [], step)?.id).toBe('3');
    expect(chooseQuestion(pool, new Set(['1', '2', '3']), [], step)).toBeNull();
    expect(chooseQuestion(pool.slice(2), new Set(), [], { level: 'Easy', followUpTopic: null })).toBeNull();
  });
});

describe('what the answers are allowed to say', () => {
  it('claims nothing from one answer', () => {
    expect(estimateOf([a('Hard', true)])).toBeNull();
    expect(topicStatus([a('Hard', true)])).toBe('one_answer');
    expect(topicStatus([])).toBe('untested');
  });
  it('needs confident hard answers before it says strong', () => {
    const lucky = [a('Hard', true, 'T1', { confidence: 'guess' }), a('Hard', true, 'T1', { confidence: 'guess' })];
    expect(bandOf(estimateOf(lucky), lucky)).toBe('developing');
    const sure = [a('Hard', true), a('Hard', true)];
    expect(bandOf(estimateOf(sure), sure)).toBe('strong');
    expect(topicStatus(lucky)).toBe('developing');
  });
  it('rates the same accuracy lower on easier questions', () => {
    expect(estimateOf([a('Easy', true), a('Easy', true)])!).toBeLessThan(estimateOf([a('Hard', true), a('Hard', true)])!);
  });
  it('grows confidence with the number of answers', () => expect([2, 4, 8].map(evidenceFor)).toEqual(['low', 'moderate', 'high']));
  it('keeps self-report, assessment, topics and evidence apart', () => {
    const r = analyseBaseline(
      [a('Medium', false, 'T1'), a('Easy', false, 'T1'), a('Easy', true, 'T2'), a('Medium', false, 'T3', { dontKnow: true })],
      [{ id: 's', name: 'Physics', count: 4, topics: ['T1', 'T2', 'T3', 'T4'] }, { id: 'x', name: 'Chemistry', count: 4, topics: ['Z'] }], 'advanced',
    );
    expect(r).toMatchObject({ selfReportedLevel: 'advanced', assessedLevel: 'foundation', evidence: 'moderate', asked: 4, attempted: 3, correct: 1, incorrect: 2, dontKnow: 1, accuracyPct: 33 });
    expect(r.topics.map((t) => t.status)).toEqual(['weak', 'one_answer', 'one_answer', 'untested', 'untested']);
    expect(r.priorities).toEqual([
      { subject: 'Physics', topic: 'T1', kind: 'weak', reason: '0 of 2 right' },
      { subject: 'Physics', topic: 'T3', kind: 'check', reason: 'You said you don’t know this yet' },
    ]);
    expect(r.subjects[1]).toMatchObject({ asked: 0, estimate: null, band: null, accuracyPct: null });
  });
});

describe('joining practice records', () => {
  it('adds to the same exam’s topic and leaves other exams alone', () => {
    const old = [
      { examId: 'SSC_CGL', topicName: 'Algebra', attempts: 1, correct: 1, incorrect: 3, total: 4, accuracy: 25, confidence: 0.5 },
      { examId: 'JEE_MAIN', topicName: 'Algebra', attempts: 1, correct: 0, incorrect: 5, total: 5, accuracy: 0, confidence: 0.6 },
      { topic: 'Unreadable', accuracyPct: 0 },
    ];
    const weak = [{ subjectId: 'q', subject: 'Q', topic: 'Algebra', answers: 2, correct: 0, status: 'weak' as const }];
    const out = mergeWeakTopics({ weakTopics: ['Optics'], strongTopics: ['Series'], weakTopicDetails: old }, 'SSC_CGL', weak, [], '2026-12-29T00:00:00.000Z');
    expect(out.weakTopicDetails).toHaveLength(2);
    expect(out.weakTopicDetails.find((d) => d.examId === 'SSC_CGL')).toMatchObject({ total: 6, correct: 1, incorrect: 5, accuracy: 17, confidence: 0.75, attempts: 2 });
    expect(out.weakTopics).toEqual(['Algebra', 'Optics']);
    expect(out.strongTopics).toEqual(['Series']);
  });
});

describe('past papers', () => {
  const q = { origin: 'authentic_import', corpusBucket: 'OFFICIAL_PYQ', verificationStatus: 'OFFICIAL_CONFIRMED', sourceType: 'TIER_A_OFFICIAL', ingestionState: 'INDEXED', year: 2023, questionText: 'What is 15 percent of 200?', options: ['(1) 20', '(2) 25', '(3) 30', '(4) 35'], correctAnswer: 'C' };
  it('takes a clean question and drops option markers', () => {
    expect(toCandidate(q, 'x', 'ssc-transcribed')).toEqual({ id: 'pyq_x', question: 'What is 15 percent of 200?', options: ['20', '25', '30', '35'], correctIndex: 2, sourceLabel: 'Past paper, transcribed, 2023' });
  });
  it.each([
    ['a template', { origin: 'template' }], ['a figure question', { questionText: 'Study the figure and answer.' }], ['a passage question', { questionText: 'According to the passage, who won?' }],
    ['a missing key', { correctAnswer: '' }], ['repeated options', { options: ['1', '1', '2', '3'] }], ['a quarantined record', { ingestionState: 'QUARANTINED' }],
    ['options stored as pictures', { options: ['img/a.png', 'img/b.png', 'img/c.png', 'img/d.png'] }], ['the Hindi version', { questionText: 'निम्नलिखित संख्याओं का औसत ज्ञात करें।' }], ['a lost ratio', { questionText: 'Rs. 702 was divided among Ram and Naresh in the ratio ∶ ∶ , who gained the most?' }], ['a lost condition', { questionText: 'If , then what is the value of x2 + x - 2?' }], ['a lost number', { questionText: 'If the area of the triangle is cm2 then the third side (in cm) is: 30 11' }],
    ['a lost fraction', { questionText: 'If (4a - 3b) = 1, ab = , what is the value of (64a3 + 27b3)? 2 1' }],
    ['a solution run into the question', { questionText: 'Which signs should be swapped? A is the sister of C → True' }], ['a missing underline', { questionText: 'Substitute the underlined segment.' }],
    ['a table', { questionText: 'Match the lists. | A | B |\n| :--- | :--- |' }],
    ['a dice question whose picture is missing', { questionText: 'Two positions of the same dice are shown.' }], ['an unverified SSC record', { verificationStatus: 'UNVERIFIED' }],
  ])('refuses %s', (_n, change) => expect(toCandidate({ ...q, ...change }, 'x', 'ssc-transcribed')).toBeNull());
  it('takes an SSC paper whose key came from its transcriber', () => {
    expect(toCandidate({ ...q, verificationStatus: 'SECONDARY_CONFIRMED', sourceType: 'TIER_B' }, 'x', 'ssc-transcribed')?.sourceLabel).toBe('Past paper, transcribed, 2023');
  });
  it('leaves letters that are part of the answer', () => {
    const options = ['(A) only', '(B) and (D) only', '(A), (C) and (E) only', '(B), (C) and (E) only'];
    expect(toCandidate({ ...q, questionText: '56. Which of these are **not** correct statements?', options }, 'x', 'ssc-transcribed')).toMatchObject({ options, question: 'Which of these are not correct statements?' });
  });
  it('refuses a withdrawn BPSC question and accepts option E', () => {
    const b = { corpusBucket: 'OFFICIAL_PYQ', verificationStatus: 'OFFICIAL_CONFIRMED', questionText: 'Which river enters Bihar near Chausa?', options: ['a1', 'b1', 'c1', 'd1', 'e1'], correctAnswer: 'E' };
    expect(toCandidate(b, 'x', 'official-key')?.correctIndex).toBe(4);
    expect(toCandidate({ ...b, verificationStatus: 'WITHDRAWN_BY_COMMISSION' }, 'x', 'official-key')).toBeNull();
    expect(keyIndex({ options: ['a', 'b', 'c', 'd'], correctAnswer: 'E' })).toBe(-1);
  });
  it('says where a NEET answer came from', () => {
    expect(toCandidate(q, 'x', 'neet')?.sourceLabel).toBe('Past paper, official key, 2023');
    expect(toCandidate({ ...q, verificationStatus: 'SECONDARY_CONFIRMED' }, 'x', 'neet')?.sourceLabel).toBe('Past paper, key from a coaching site, 2023');
    // NTA accepted two answers: there is no single right option to mark.
    expect(toCandidate({ ...q, correctAnswer: 'B,C' }, 'x', 'neet')).toBeNull();
  });
  it('gives a Bihar TRE subject its own booklets, and other exams one shared set', () => {
    const physics = baselineSources('BPSC_TRE', 'senior-physics');
    expect(physics.sources).toHaveLength(3);
    expect(physics.sources.every((s) => s.includes('c11_12_physics'))).toBe(true);
    expect(baselineSources('BPSC_TRE', 'gs-mains').key).not.toBe(physics.key);
    expect(baselineSources('BPSC_TRE', 'senior-music').sources).toEqual([]);
    expect(baselineSources('CTET', 'science')).toEqual(baselineSources('CTET', 'cdp'));
  });
  it('lists Bihar TRE papers only under subjects the catalog has', () => {
    const ids = EXAM_CONFIGURATIONS.find((c) => c.examId === 'BPSC_TRE')!.subjects.map((x) => x.id);
    const mapped = ids.filter((id) => baselineSources('BPSC_TRE', id).sources.length);
    expect(mapped).toHaveLength(26);
  });
  it('spots a machine-written paper by its key', () => {
    const paper = (key: (i: number) => string) => Array.from({ length: 30 }, (_, i) => ({ options: ['a', 'b', 'c', 'd'], correctAnswer: key(i) }));
    expect(keyLooksReal(paper(() => 'A'))).toBe(false);
    expect(keyLooksReal(paper((i) => 'ABCD'[i % 4]))).toBe(true);
    expect(keyLooksReal(paper((i) => 'ABCD'[i % 4]).slice(0, 10))).toBe(false);
  });
});
