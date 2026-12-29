/**
 * How baseline questions are made and checked, at runtime.
 *
 * A question reaches a student only when a second pass, which never sees the key, solves it and
 * gets the same answer. A failure is an error the student can retry, never a substitute question.
 *
 * Rewritten with the service (December 2026). It used to generate four unchecked questions a batch;
 * the rules this file guarded still hold and are kept: the model's own text is served, provenance is
 * stamped, malformed output is dropped rather than repaired, and running out throws a 503.
 */
type Call = { prompt: string; opts: any };
const mockCalls: Call[] = [];
let mockWrite: () => string = () => '[]';
let mockCheck: (prompt: string) => string = () => '[]';

jest.mock('../../src/services/ai/gemini.provider', () => ({
  GeminiProvider: class {
    async generateResponse(history: any[], _system: string, opts: any) {
      const prompt = history[0].content;
      mockCalls.push({ prompt, opts });
      return { reply: opts.operation === 'baseline_answer_check' ? mockCheck(prompt) : mockWrite() };
    }
  },
}));
const mockBank = jest.fn(async (): Promise<any[]> => []);
jest.mock('../../src/services/assessment/baseline/baselineBank', () => ({ bankCandidates: (...a: any[]) => (mockBank as any)(...a) }));
jest.mock('../../src/utils/logger', () => ({ logger: { info: () => {}, warn: () => {}, error: () => {}, debug: () => {} } }));

import { adaptiveCatService, AdaptiveGenerationError } from '../../src/services/adaptiveCat.service';
import { getExamConfig } from '../../src/services/exam/onboardingConfig';

const config = getExamConfig('SSC CGL')!;
const subject = config.subjects.find((s) => s.id === 'quant')!;
const request = { userId: 'u1', config, subject, want: { Medium: 2 } };
const question = (n: number, extra: object = {}) => ({ topic: 'Percentages', question: `Written question ${n}?`, options: ['Alpha', 'Beta', 'Gamma', 'Delta'], correctAnswer: 'Gamma', explanation: 'Because.', ...extra });
/** A checker that finds the right answer wherever it stands, changed by whatever a test asks for. */
const verdict = (v: object) => (prompt: string) =>
  JSON.stringify(prompt.split(/^(?=Question \d+:)/m).slice(1).map((block, i) => ({ n: i + 1, answer: Number(block.match(/^(\d)\) (?:Gamma|3)$/m)?.[1] ?? 3), clear: true, topic: 2, steps: 2, why: 'Worked out.', ...v })));

beforeEach(() => {
  mockCalls.length = 0;
  mockBank.mockClear();
  mockBank.mockResolvedValue([]);
  mockWrite = () => JSON.stringify([question(1), question(2)]);
  mockCheck = verdict({});
});

describe('a question that passes', () => {
  it('is the model text, with its topic from the syllabus and its provenance stamped', async () => {
    const out = await adaptiveCatService.prepareQuestions(request);
    expect(out.map((q) => q.question)).toEqual(['Written question 1?', 'Written question 2?']);
    for (const q of out) {
      expect(q).toMatchObject({ topic: subject.topics[1], subjectId: 'quant', difficulty: 'Medium', correctAnswer: 'Gamma', source: 'ai_written', generatedBy: 'gemini', keyCheck: 'blind_solve_agreed', identityStatus: 'UNANCHORED' });
      expect(q.id).toMatch(/^cat_ai_/);
    }
  });
  it('was solved without the key being shown', async () => {
    await adaptiveCatService.prepareQuestions(request);
    const check = mockCalls.find((c) => c.opts.operation === 'baseline_answer_check')!;
    expect(check.prompt).not.toMatch(/correctAnswer|the key is|Because\./i);
    expect(check.opts.thinkingBudget).toBeGreaterThan(0);
  });
});

describe('a question that fails is dropped', () => {
  it.each([
    ['the second answer disagrees', { answer: 5 }], ['no option is right, or several are', { answer: 0 }], ['it is unclear', { clear: false }],
    ['it is off the syllabus', { topic: 0 }], ['its steps are not counted', { steps: 'many' }],
  ])('when %s', async (_n, v) => {
    mockCheck = verdict(v);
    await expect(adaptiveCatService.prepareQuestions(request)).rejects.toThrow(AdaptiveGenerationError);
  });
  it.each([
    ['too few options', { options: ['a', 'b', 'c'], correctAnswer: 'a' }], ['an answer that is not an option', { correctAnswer: 'Epsilon' }],
    ['repeated options', { options: ['Gamma', 'gamma ', 'Beta', 'Delta'] }], ['the prompt’s own placeholders', { options: ['Option A', 'Option B', 'Option C', 'Option D'], correctAnswer: 'Option A' }],
    ['words turned into codes', { question: "If 'CRICKET' is written as '3923514', how is 'BAT' written?" }],
    ['an all-of-the-above option', { options: ['Alpha', 'Beta', 'Gamma', 'All of the above'] }],
  ])('with %s', async (_n, bad) => {
    mockWrite = () => JSON.stringify([question(1, bad)]);
    await expect(adaptiveCatService.prepareQuestions(request)).rejects.toThrow(AdaptiveGenerationError);
  });
  it('and a repeat of something already asked is dropped too', async () => {
    const out = await adaptiveCatService.prepareQuestions({ ...request, avoid: ['written  question 1?'] });
    expect(out.map((q) => q.question)).toEqual(['Written question 2?']);
  });
});

describe('when nothing can be prepared', () => {
  it('tries twice, then says so with a 503', async () => {
    mockWrite = () => { throw new Error('simulated outage'); };
    await expect(adaptiveCatService.prepareQuestions(request)).rejects.toMatchObject({ status: 503, code: 'QUESTION_GENERATION_FAILED', message: expect.stringMatching(/try again/i) });
    expect(mockCalls).toHaveLength(2);
  });
  it('waits and asks again when the AI service is busy', async () => {
    const real = global.setTimeout;
    const waits: number[] = [];
    const spy = jest.spyOn(global, 'setTimeout').mockImplementation(((fn: any, ms: number) => { waits.push(ms); return real(fn, 0); }) as any);
    let n = 0;
    mockWrite = () => { if (n++ === 0) throw new Error('{"error":{"code":429,"status":"RESOURCE_EXHAUSTED"}}'); return JSON.stringify([question(1), question(2)]); };
    try { expect(await adaptiveCatService.prepareQuestions(request)).toHaveLength(2); } finally { spy.mockRestore(); }
    expect(waits.some((w) => w >= 1500 && w < 2600)).toBe(true);
  });
  it('gives up on a call that never answers', async () => {
    jest.useFakeTimers();
    try {
      const { GeminiProvider } = require('../../src/services/ai/gemini.provider');
      const spy = jest.spyOn(GeminiProvider.prototype, 'generateResponse').mockImplementation(() => new Promise(() => {}));
      const run = expect(adaptiveCatService.prepareQuestions(request)).rejects.toThrow(AdaptiveGenerationError);
      await jest.advanceTimersByTimeAsync(100_000);
      await run;
      spy.mockRestore();
    } finally { jest.useRealTimers(); }
  });
  it('recovers when the second try works', async () => {
    let n = 0;
    mockWrite = () => (n++ === 0 ? 'not json' : JSON.stringify([question(1), question(2)]));
    expect(await adaptiveCatService.prepareQuestions(request)).toHaveLength(2);
  });
});

describe('past papers', () => {
  const past = { id: 'pyq_1', question: 'From a real paper?', options: ['1', '2', '3', '4'], correctIndex: 2, sourceLabel: 'Past paper, transcribed, 2023' };
  it('come first, and go through the same check', async () => {
    mockBank.mockResolvedValue([past, { ...past, id: 'pyq_2', question: 'Another real one?' }]);
    const out = await adaptiveCatService.prepareQuestions({ ...request, useBank: true });
    expect(out.map((q) => [q.id, q.source, q.generatedBy])).toEqual([['pyq_1', 'past_paper', undefined], ['pyq_2', 'past_paper', undefined]]);
    expect(mockCalls.every((c) => c.opts.operation === 'baseline_answer_check')).toBe(true);
  });
  it('from before a syllabus change are checked against what was dropped', async () => {
    const jee = getExamConfig('JEE_MAIN')!;
    mockBank.mockResolvedValue([past]);
    const batches: number[] = [];
    await adaptiveCatService.prepareQuestions({ ...request, config: jee, subject: jee.subjects[0], useBank: true, onBatch: async (b) => { batches.push(b.length); } });
    expect(mockCalls[0].prompt).toMatch(/No longer in this syllabus: Communication systems/);
    expect(batches).toEqual([1, 2]);
  });
  it('are left out when their stored key looks wrong', async () => {
    mockBank.mockResolvedValue([{ ...past, correctIndex: 0 }]);
    const out = await adaptiveCatService.prepareQuestions({ ...request, useBank: true });
    expect(out.every((q) => q.source === 'ai_written')).toBe(true);
  });
  it('are skipped for a student who asked for Hindi, because they are in English', async () => {
    await adaptiveCatService.prepareQuestions({ ...request, useBank: true, language: 'Hindi' });
    expect(mockBank).not.toHaveBeenCalled();
    expect(mockCalls[0].prompt).toMatch(/Devanagari/);
  });
  it('still test English in English', async () => {
    await adaptiveCatService.prepareQuestions({ ...request, subject: config.subjects.find((s) => s.id === 'english')!, language: 'Hindi' });
    expect(mockCalls[0].prompt).toMatch(/Write in clear English/);
  });
});

describe('reading what the model sends back', () => {
  const { parseArray, mixOptions, sameQuestion, levelFromSteps } = require('../../src/services/adaptiveCat.service');

  it.each([
    ['one backslash', '[{"q":"$2 \\times \\frac{1}{2} \\neq \\rho \\beta$"}]', '$2 \\times \\frac{1}{2} \\neq \\rho \\beta$'],
    ['two backslashes', '[{"q":"$\\\\times \\\\nu$"}]', '$\\times \\nu$'],
    ['line breaks and quotes', '[{"q":"One\\nTwo \\"three\\" \\sqrt{2}"}]', 'One\nTwo "three" \\sqrt{2}'],
  ])('keeps formulas written with %s', (_n, reply, want) => expect(parseArray(reply)[0].q).toBe(want));

  it('keeps the whole objects when a reply is cut short', () => {
    expect(parseArray('[{"n":1,"why":"set {a} [b]"},{"n":2},{"n":3,"why":"cut of')).toEqual([{ n: 1, why: 'set {a} [b]' }, { n: 2 }]);
    expect(() => parseArray('sorry')).toThrow();
  });

  it('sets the level from the number of steps', () => {
    expect([1, 2, 4, 5, 9].map(levelFromSteps)).toEqual(['Easy', 'Medium', 'Medium', 'Hard', 'Hard']);
    expect([0, -1, 2.5, '3', undefined].map(levelFromSteps)).toEqual([null, null, null, null, null]);
  });
  it('knows a reworded repeat from a new question', () => {
    expect(sameQuestion('if $a:b = 3:4$ and $b:c = 8:9$, what is $a:b:c$?', 'if $a:b = 3:4$ and $b:c = 8:9$, then what is $a:b:c$?')).toBe(true);
    expect(sameQuestion('if $a:b = 3:4$ and $b:c = 8:9$, what is $a:b:c$?', 'if $a:b = 2:5$ and $b:c = 8:9$, what is $a:b:c$?')).toBe(false);
    expect(sameQuestion('select the most appropriate synonym of the given word. lull', 'select the most appropriate synonym of the given word. candid')).toBe(false);
  });
  it('mixes the options, so the right answer is not always first', () => {
    const d = { options: ['right', 'w1', 'w2', 'w3'], correctIndex: 0, explanation: 'because' };
    const places = new Set(Array.from({ length: 200 }, () => { const m = mixOptions(d); expect(m.options[m.correctIndex]).toBe('right'); return m.correctIndex; }));
    expect(places.size).toBe(4);
  });

  it.each([
    [['(A) The manager', '(B) his team', '(C) are here', '(D) today']], [['1 only', '2 only', 'Both 1 and 2', 'Neither 1 nor 2']], [['is', 'are', 'was', 'No improvement required']],
  ])('leaves options that depend on their order alone', (options) => {
    for (let i = 0; i < 20; i++) expect(mixOptions({ options, correctIndex: 2, explanation: '' }).options).toEqual(options);
  });
});
