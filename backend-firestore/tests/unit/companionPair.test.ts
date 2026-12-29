/** The two companions: who speaks, what they may claim, what they may do, and what happens without a model. */
let brief: any;
let profile: any;
let timetable: any;
const docs = new Map<string, any>();
const logged: any[] = [];

const merge = (a: any, b: any): any => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = v && typeof v === 'object' && !Array.isArray(v) ? merge(a?.[k] ?? {}, v) : v;
  return out;
};
const ref = (id: string) => ({
  get: async () => ({ data: () => docs.get(id) }),
  set: async (v: any, o?: any) => void docs.set(id, o?.merge ? merge(docs.get(id) ?? {}, v) : v),
  delete: async () => void docs.delete(id),
});
jest.mock('../../src/config/firebase', () => ({
  db: {
    collection: (name: string) => ({ doc: (id: string) => ref(`${name}/${id}`) }),
    runTransaction: async (fn: any) => fn({ get: (r: any) => r.get(), set: (r: any, v: any, o: any) => r.set(v, o) }),
  },
}));
jest.mock('../../src/utils/logger', () => {
  const keep = (...a: any[]) => void logged.push(a);
  return { logger: { info: keep, warn: keep, error: keep, debug: keep } };
});
jest.mock('../../src/core/companion/ProactiveCompanion', () => ({ proactiveCompanion: {} }));
jest.mock('../../src/services/ai/gemini.provider', () => ({ GeminiProvider: class { generateResponse = jest.fn(); } }));
jest.mock('../../src/services/companion/companionBrief.service', () => ({ companionBriefService: { getBrief: jest.fn(async () => { if (!brief) throw new Error('down'); return brief; }) } }));
jest.mock('../../src/services/userProfile.service', () => ({ userProfileService: { getProfile: jest.fn(async () => profile) } }));
jest.mock('../../src/repositories/planner.repository', () => ({ PlannerRepository: class { getTimetableByUserId = async () => timetable; } }));

import { PairBudget, pairBudget } from '../../src/services/companion/pair/budget';
import { respondSchema, preferencesSchema, type RespondRequest } from '../../src/services/companion/pair/contract';
import { COMPANIONS, gestureOf, mayOffer, SPEAKERS } from '../../src/services/companion/pair/companions';
import { SYSTEM } from '../../src/services/companion/pair/prompt';
import { visitorBudget } from '../../src/services/companion/pair/budget';
import { CompanionController } from '../../src/controllers/companion.controller';
import { offeredActions } from '../../src/services/companion/pair/actions';
import { loadFacts } from '../../src/services/companion/pair/facts';
import { honest, repeats, roman, shorten, unsafeReason } from '../../src/services/companion/pair/guard';
import { MAX_NOTES, PairMemoryService } from '../../src/services/companion/pair/pairMemory.service';
import { PAGE_KEYS, pageKnowledge } from '../../src/services/companion/pair/pages';
import { PairService } from '../../src/services/companion/pair/pair.service';
import { redact } from '../../src/services/companion/pair/sanitize';
import router from '../../src/routes/companion.routes';

const DAY = 86_400_000;
let n = 0;
/** A new student each time, so nothing is answered from the cache of facts. */
const uid = () => `student-${++n}`;
const ask = (text: string, over: Partial<RespondRequest> = {}): RespondRequest => respondSchema.parse({ trigger: { type: 'question', text }, page: 'dashboard', ...over });
const happened = (event: string, data = {}, over = {}): RespondRequest => respondSchema.parse({ trigger: { type: 'event', event, data }, page: 'report', ...over });
const answer = (over: object = {}) => ({ interpretation: 'x', intent: 'study_advice', speaker: 'male', emotion: 'focused', gesture: 'Explain', text: 'Percentage se shuru kijiye.', partner: null, action: null, ...over });

let asked: { prompt: string; system: string; opts: any }[] = [];
const serviceSaying = (reply: unknown | (() => Promise<string>)) => new PairService({
  generateResponse: async (history: any, system: any, opts: any) => {
    asked.push({ prompt: history[0].content, system, opts });
    return { reply: typeof reply === 'function' ? await (reply as any)() : typeof reply === 'string' ? reply : JSON.stringify(reply) } as any;
  },
});

beforeEach(() => {
  asked = [];
  logged.length = 0;
  docs.clear();
  delete process.env.ENABLE_COMPANION_AI;
  profile = { targetExam: 'SSC CGL', subjects: ['Reasoning'], preparationLevel: 'beginner', preferredLanguage: 'Hinglish' };
  timetable = null;
  brief = {
    scope: { label: 'SSC CGL', targetYear: '2027' }, examDate: { status: 'NONE', date: null, daysRemaining: null },
    weak: [{ topic: 'Percentage', accuracy: 33.3, answered: 12 }], strong: [{ topic: 'Coding-Decoding', accuracy: 85, answered: 20 }],
    testsTaken: 4, attempts: [{ at: Date.now() - 2 * DAY, accuracy: 58 }, { at: Date.now() - 5 * DAY, accuracy: 51 }],
    recommendations: [{ kind: 'WEAK_TOPIC', reason: 'Percentage is at 33%', actions: [{ label: 'Practise Percentage', kind: 'test', count: 10, mode: 'study', topic: 'Percentage' }] }],
    degraded: [],
  };
});

describe('what a browser may send', () => {
  const ok = { trigger: { type: 'question', text: 'hi' }, page: 'dashboard' };
  it('refuses unknown pages, unknown fields and form values', () => {
    expect(respondSchema.safeParse(ok).success).toBe(true);
    for (const bad of [{ ...ok, page: '/read?token=abc' }, { ...ok, password: 'x' }, { ...ok, userId: 'someone' }, { ...ok, trigger: { type: 'event', event: 'mouse_moved' } }, { ...ok, trigger: { type: 'event', event: 'returned', data: { email: 'a@b.co' } } }, { ...ok, trigger: { type: 'question', text: 'x'.repeat(501) } }]) {
      expect(respondSchema.safeParse(bad).success).toBe(false);
    }
  });
  it('knows a real, described page behind every key and suggests only existing ones', () => {
    for (const key of PAGE_KEYS) for (const next of pageKnowledge(key).next) expect(PAGE_KEYS).toContain(next);
  });
});

describe('private things never reach the model', () => {
  it.each([
    ['mera password hai Secret@123 login nahi ho raha', 'Secret@123'], ['otp 482913 kyun nahi chal raha', '482913'], ['call me on 98765 43210', '43210'], ['mail aditya@example.com', 'aditya@example.com'],
    ['card 4111 1111 1111 1111', '4111'], ['key AIzaSyA1234567890abcdefghijk', 'AIza'], ['see https://x.co/reset?oob=1', 'x.co'],
  ])('%s', async (text, secret) => {
    expect(redact(text)).not.toContain(secret);
    await serviceSaying(answer()).respond(uid(), ask(text));
    expect(asked[0].prompt).not.toContain(secret);
    expect(JSON.stringify(logged)).not.toContain(secret);
  });
  it('leaves study questions alone', () => {
    for (const q of ['password change kaise karun', '2 3 5 7 11 13 17 19 23 29 ka agla number', '15% of 2400 kitna hota hai', 'secret sharing ka formula']) expect(redact(q)).toBe(q);
  });
  it('redacts earlier turns too, and logs no words of the conversation', async () => {
    await serviceSaying(answer()).respond(uid(), ask('theek hai', { recent: [{ who: 'student', text: 'mera otp 991122' }] }));
    expect(asked[0].prompt).not.toContain('991122');
    expect(JSON.stringify(logged)).not.toContain('Percentage se');
  });
});

describe('a normal answer', () => {
  it('gives the model the measured facts and returns a checked decision', async () => {
    const d = await serviceSaying(answer({ text: 'Percentage mein aap 33% par hain, 12 sawaalon mein. 10 sawaal aur lagate hain.', action: 'suggestion_1_1', partner: { text: 'Main timer pakadti hoon!', emotion: 'excited' } })).respond(uid(), ask('aaj kya padhun'));
    expect(asked[0].prompt).toContain('Percentage: 33% right over all 12 answers so far');
    expect(asked[0].opts).toMatchObject({ responseJson: true, operation: 'companion_pair' });
    expect(d).toMatchObject({ source: 'ai', silent: false, primary: 'male', secondary: 'female', intent: 'study_advice', action: { level: 'prepare', requiresConfirmation: false, run: { kind: 'test', test: { topic: 'Percentage', count: 10 } } } });
    expect(d.lines.map((l) => l.who)).toEqual(['male', 'female']);
  });
  it('keeps a good answer when only the acting is unknown', async () => {
    expect(await serviceSaying(answer({ emotion: 'in_love', gesture: 'Dance' })).respond(uid(), ask('kya karun'))).toMatchObject({ source: 'ai', lines: [{ emotion: 'listening' }] });
  });
  it('refuses an answer written in Devanagari', async () => {
    expect((await serviceSaying(answer({ text: 'आपका सबसे कमज़ोर टॉपिक Percentage है।' })).respond(uid(), ask('kya karun'))).fallback).toBe('invalid');
  });
  it('drops a second line that only repeats the first', async () => {
    const d = await serviceSaying(answer({ text: 'Percentage se shuru karte hain aaj.', partner: { text: 'Haan, Percentage se shuru karte hain!', emotion: 'happy' } })).respond(uid(), ask('kya karun'));
    expect(d.secondary).toBeNull();
  });
  it('may stay silent about an event, but always answers a question', async () => {
    const quiet = { ...answer(), silent: true };
    expect((await serviceSaying(quiet).respond(uid(), happened('returned'))).silent).toBe(true);
    expect((await serviceSaying(quiet).respond(uid(), ask('hello'))).silent).toBe(false);
  });
  it('explains a subject with numbers of its own and offers the tutor', async () => {
    const d = await serviceSaying(answer({ intent: 'explain_concept', text: 'Percentage matlab sau mein se kitna. 60 mein se 45 yaani 75%.', action: 'ask_tutor' })).respond(uid(), ask('percentage samjhao'));
    expect(d).toMatchObject({ source: 'ai', action: { run: { kind: 'tutor', prompt: 'percentage samjhao' } } });
  });
});

describe('claims that are not true are never shown', () => {
  it.each([
    ['a made-up score', 'Aapka score 82% hai, badhiya!', 'unknown_number'],
    ['a made-up streak', 'You are on a 9 day streak.', 'unknown_number'],
    ['being human', 'Main bhi insaan hoon, samajhta hoon.', 'claims_human'],
    ['watching', 'I am watching your screen.', 'claims_monitoring'],
    ['a promise', 'Your selection is guaranteed.', 'promises_result'],
    ['a label', 'Aap thode aalsi ho gaye hain.', 'judges_person'],
  ])('%s', async (_name, text, why) => {
    const d = await serviceSaying(answer({ text })).respond(uid(), ask('mera progress kaisa hai'));
    expect(d).toMatchObject({ source: 'rules', fallback: 'unsafe' });
    expect(JSON.stringify(logged)).toContain(why);
    expect(d.lines[0].text).toContain('58%'); // the real last result
  });
  it('checks the second companion as well', async () => {
    const d = await serviceSaying(answer({ partner: { text: 'You did 40 tests this week!', emotion: 'happy' } })).respond(uid(), ask('hi'));
    expect(d.fallback).toBe('unsafe');
  });
  it('does not judge a student with nothing measured', async () => {
    Object.assign(brief, { weak: [], strong: [], attempts: [], testsTaken: 0, recommendations: [] });
    const say = (text: string) => serviceSaying(answer({ text })).respond(uid(), ask('mera progress'));
    expect((await say('Aap Algebra mein kamzor hain.')).fallback).toBe('unsafe');
    expect((await say('Abhi aapka score dikhane ke liye test nahi hain.')).source).toBe('ai');
  });
  it('says so when results cannot be read, instead of calling the student new', async () => {
    brief = null;
    const d = await serviceSaying('not json').respond(uid(), ask('mera progress kaisa hai', { lang: 'en' }));
    expect(d.lines[0].text).toContain('aren’t loading');
  });
  it('allows saying they are not human', () => {
    expect(unsafeReason({ intent: 'small_talk', text: 'Main insaan nahi hoon, ek animated AI saathi hoon.', partner: null }, { numbers: new Set(), measured: false })).toBeNull();
  });
});

describe('actions', () => {
  it('ignores an action that was not offered and a topic nobody mentioned', async () => {
    for (const over of [{ action: 'delete_account' }, { action: 'open_/admin' }, { action: 'practise_topic', topic: 'Astrophysics' }]) {
      expect((await serviceSaying(answer(over)).respond(uid(), ask('kya karun'))).action).toBeNull();
    }
    const d = await serviceSaying(answer({ action: 'practise_topic', topic: 'Percentage' })).respond(uid(), ask('Percentage ka practice karna hai'));
    expect(d.action).toMatchObject({ level: 'prepare', run: { test: { topic: 'Percentage' } } });
  });
  it('asks before anything that changes the student’s data', async () => {
    timetable = { schedule: { '2020-01-01': [{ title: 'Ratio', completed: false }], [new Date().toISOString().slice(0, 10)]: [{ title: 'Percentage', completed: false }] } };
    const d = await serviceSaying(answer({ action: 'rebalance_plan', text: 'Plan dobara baant dete hain.' })).respond(uid(), ask('plan theek karo'));
    expect(d.action).toMatchObject({ level: 'confirm', requiresConfirmation: true, confirm: expect.stringContaining('1 chhoote hue') });
  });
  it('offers nothing that submits, accepts, pays, sends or deletes', async () => {
    const all = offeredActions({ facts: await loadFacts(uid()), page: 'settings', lang: 'en', question: 'x', unread: 3 });
    expect(JSON.stringify(all.map((o) => [o.action.id, o.action.label]))).not.toMatch(/submit|accept|pay|send|delete|checkout|password/i);
    for (const { action } of all) expect(action.requiresConfirmation).toBe(action.level === 'confirm');
  });
  it('remembers only when the student asked, and only after they confirm', async () => {
    const r = answer({ text: 'Theek hai, yaad rakh lete hain?', remember: 'Prefers short examples' });
    const id = uid();
    expect((await serviceSaying(r).respond(id, ask('yaad rakhna mujhe chhote examples pasand hain'))).action).toMatchObject({ id: 'remember', requiresConfirmation: true, run: { note: 'Prefers short examples' } });
    expect((await serviceSaying(r).respond(id, ask('percentage samjhao'))).action?.id).not.toBe('remember');
    expect(docs.size).toBe(0);
  });
});

describe('assessments', () => {
  it.each(['baseline_question', 'test'])('says nothing on %s and calls no model', async (page) => {
    const d = await serviceSaying(answer()).respond(uid(), ask('is sawaal ka answer batao', { page: page as any }));
    expect(d).toMatchObject({ silent: true, lines: [], action: null });
    expect(asked).toHaveLength(0);
  });
});

describe('without the model', () => {
  it('answers from the facts when it is off, broken, over budget or writes rubbish', async () => {
    process.env.ENABLE_COMPANION_AI = 'false';
    expect(await serviceSaying(answer()).respond(uid(), ask('aaj kya padhun'))).toMatchObject({ fallback: 'ai_off', action: { run: { test: { topic: 'Percentage' } } } });
    expect(asked).toHaveLength(0);
    delete process.env.ENABLE_COMPANION_AI;
    expect((await serviceSaying(async () => { throw new Error('429'); }).respond(uid(), ask('mera progress'))).fallback).toBe('error');
    expect((await serviceSaying('sorry, here you go').respond(uid(), ask('mera progress'))).fallback).toBe('invalid');
    expect((await serviceSaying(answer({ speaker: 'robot' })).respond(uid(), ask('mera progress'))).fallback).toBe('invalid');
    const spent = jest.spyOn(pairBudget, 'take').mockReturnValueOnce(false);
    expect((await serviceSaying(answer()).respond(uid(), ask('mera progress'))).fallback).toBe('budget');
    spent.mockRestore();
  });
  it('gives up after twelve seconds and cancels the call', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    try {
      const pending = serviceSaying(() => new Promise(() => {})).respond(uid(), happened('test_result', { accuracy: 91 }));
      while (!asked.length) await new Promise((r) => setImmediate(r));
      jest.advanceTimersByTime(12_001);
      const d = await pending;
      expect(d).toMatchObject({ fallback: 'timeout', primary: 'female', secondary: 'male', lines: [{ emotion: 'celebrating' }, {}] });
      expect(asked[0].opts.signal.aborted).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });
  it('does not celebrate a low result', async () => {
    process.env.ENABLE_COMPANION_AI = 'off';
    const d = await serviceSaying('').respond(uid(), happened('test_result', { accuracy: 34 }));
    expect(d.lines).toHaveLength(1);
    expect(d.lines[0]).toMatchObject({ who: 'male', emotion: 'encouraging', text: expect.stringContaining('34%') });
  });
  it('limits calls per student and per hour', () => {
    const b = new PairBudget();
    process.env.COMPANION_AI_DAILY_PER_USER = '2';
    expect([b.take('a', 1), b.take('a', 2), b.take('a', 3), b.take('b', 4), b.take('a', 1 + DAY)]).toEqual([true, true, false, true, true]);
    delete process.env.COMPANION_AI_DAILY_PER_USER;
  });
});

describe('memory', () => {
  const memory = new PairMemoryService();
  it('keeps, lists, deletes one and deletes all', async () => {
    const a = await memory.remember('m1', 'Likes real-life examples');
    await memory.remember('m1', 'Studies at night');
    expect((await memory.get('m1')).notes.map((x) => x.text)).toEqual(['Studies at night', 'Likes real-life examples']);
    await memory.forget('m1', a!.id);
    expect((await memory.get('m1')).notes).toHaveLength(1);
    await memory.forgetAll('m1');
    expect(await memory.get('m1')).toEqual({ preferences: {}, notes: [], feedback: {} });
  });
  it('refuses secrets and health, contact or family details', async () => {
    for (const t of ['my password is hunter22', 'has a medical illness', 'call 9876543210', 'mail me a@b.co']) expect(await memory.remember('m2', t)).toBeNull();
    expect(docs.size).toBe(0);
  });
  it('is bounded and expires', async () => {
    for (let i = 0; i < MAX_NOTES + 5; i++) await memory.remember('m3', `Note number ${i}`);
    expect((await memory.get('m3')).notes).toHaveLength(MAX_NOTES);
    expect((await memory.get('m3', Date.now() + 181 * DAY)).notes).toHaveLength(0);
  });
  it('adapts to feedback', async () => {
    await memory.setPreferences('m4', { muted: true });
    await memory.feedback('m4', 'too_long');
    await memory.feedback('m4', 'too_frequent');
    expect(await memory.get('m4')).toMatchObject({ preferences: { muted: true, style: 'short', frequency: 'quiet' }, feedback: { too_long: 1, too_frequent: 1 } });
    expect(preferencesSchema.safeParse({ role: 'admin' }).success).toBe(false);
  });
});

describe('routes', () => {
  it('every route that reads or writes about a student needs a signed-in one', () => {
    const routes = (router as any).stack.filter((l: any) => l.route);
    expect(routes.length).toBeGreaterThanOrEqual(8);
    for (const { route } of routes) expect(route.stack[0].name === 'requireAuth' || ['/evaluate', '/visitor'].includes(route.path)).toBe(true);
  });
});

it('small helpers', () => {
  expect(repeats('Percentage se shuru karte hain', 'Timer main pakadti hoon')).toBe(false);
  expect(shorten('Ek baat. Doosri baat. Teesri lambi baat yahan.', 24)).toBe('Ek baat. Doosri baat.');
});

it('writes stray Devanagari letters in Roman, so Hinglish stays readable', () => {
  expect(roman('sabse kamज़ोर topic')).toBe('sabse kamzor topic');
  expect(roman('Yeh काम aaj, नमक kal।')).toBe('Yeh kam aaj, namak kal.');
  expect(roman('No change, 33%.')).toBe('No change, 33%.');
});

it('does not call low results good, and leaves the facts beside it alone', () => {
  const t = 'Aapka progress achha chal raha hai. Last accuracy 58% thi.';
  expect(honest(t, 'low')).toBe('Last accuracy 58% thi.');
  expect(honest(t, 'good')).toBe(t);
  expect(honest('Accuracy 58% thi, ise achha banane ke liye ek set lagaiye.', 'low')).toContain('banane');
  expect(honest('Your progress is not good yet.', 'low')).toContain('not good');
});

describe('every companion is somebody', () => {
  it.each(SPEAKERS)('%s has a character, a purpose, a body and limits of its own', (id) => {
    const me = COMPANIONS[id];
    for (const other of SPEAKERS.filter((o) => o !== id)) {
      expect(me.persona).not.toBe(COMPANIONS[other].persona);
      expect(me.suits).not.toBe(COMPANIONS[other].suits);
      expect([...me.may].sort()).not.toEqual([...COMPANIONS[other].may].sort());
    }
    expect(SYSTEM).toContain(me.persona);
    expect(me.gestures.length).toBeGreaterThan(5);
  });
  it.each(SPEAKERS)('%s answers in person, with its own movement', async (speaker) => {
    const gesture = COMPANIONS[speaker].gestures[0];
    const d = await serviceSaying(answer({ speaker, gesture })).respond(uid(), ask('kya karun'));
    expect(d).toMatchObject({ source: 'ai', primary: speaker, lines: [{ who: speaker, gesture }] });
  });
  it('never gets a movement its body does not have', async () => {
    expect(gestureOf('owl', 'Thumbs_Up')).toBeUndefined();
    expect(gestureOf('male', 'hoot')).toBeUndefined();
    const d = await serviceSaying(answer({ speaker: 'owl', gesture: 'Clap' })).respond(uid(), ask('kya karun'));
    expect(d.lines[0].gesture).toBeUndefined();
  });
  it('offers only what it may', async () => {
    expect(mayOffer('owl', 'rebalance_plan') || mayOffer('female', 'rebalance_plan') || mayOffer('male', 'take_break') || mayOffer('owl', 'read_notifications')).toBe(false);
    expect((await serviceSaying(answer({ speaker: 'owl', action: 'take_break' })).respond(uid(), ask('thak gaya'))).action).toBeNull();
    expect((await serviceSaying(answer({ speaker: 'female', action: 'take_break' })).respond(uid(), ask('thak gaya'))).action).toMatchObject({ id: 'take_break' });
  });
});

describe('who speaks', () => {
  it('only those who are on the page, and the model is told who that is', async () => {
    const d = await serviceSaying(answer({ speaker: 'male', partner: { who: 'owl', text: 'Kitaab mein likha hai!', emotion: 'curious' } })).respond(uid(), ask('kya karun', { cast: ['female'] }));
    expect(asked[0].prompt).toContain('"CAST":["female"]');
    expect(d).toMatchObject({ primary: 'female', secondary: null });
    expect(d.lines).toHaveLength(1);
  });
  it('the one the student turned to is passed on, and speaks the fixed words too', async () => {
    await serviceSaying(answer()).respond(uid(), ask('yeh kya hai', { to: 'owl' }));
    expect(asked[0].prompt).toContain('"ADDRESSED_TO":"owl"');
    process.env.ENABLE_COMPANION_AI = 'false';
    expect((await serviceSaying('').respond(uid(), ask('mera progress', { cast: ['owl'] }))).lines[0].who).toBe('owl');
  });
  it('a second one may react without a word', async () => {
    const d = await serviceSaying(answer({ partner: { who: 'owl', text: '', emotion: 'happy', gesture: 'hoot' } })).respond(uid(), ask('kya karun'));
    expect(d.lines).toHaveLength(1);
    expect(d.reactions).toEqual([{ who: 'owl', emotion: 'happy', gesture: 'hoot' }]);
  });
});

describe('things that happen', () => {
  it('may be met with silence, or with only a gesture', async () => {
    expect(await serviceSaying(answer({ silent: true })).respond(uid(), happened('streak', { days: 7 }))).toMatchObject({ source: 'ai', silent: true });
    expect(await serviceSaying(answer({ speaker: 'female', text: '', gesture: 'Clap', emotion: 'proud' })).respond(uid(), happened('milestone', { title: 'First mock' })))
      .toMatchObject({ silent: false, lines: [], action: null, reactions: [{ who: 'female', gesture: 'Clap', emotion: 'proud' }] });
    // A question is not answered with a shrug
    expect((await serviceSaying(answer({ text: '' })).respond(uid(), ask('mera progress'))).lines.length).toBeGreaterThan(0);
  });
  it('are left to the browser’s own words when the model is away', async () => {
    const d = await serviceSaying(async () => { throw new Error('x'); }).respond(uid(), happened('chapter_completed', { title: 'Ratio' }));
    expect(d).toMatchObject({ source: 'rules', fallback: 'error', silent: true });
  });
  it('titles are cleaned like anything else that was typed', async () => {
    await serviceSaying(answer()).respond(uid(), happened('chapter_completed', { title: 'Notes of a@b.co' }));
    expect(asked[0].prompt).not.toContain('a@b.co');
  });
  it('cannot use up the allowance for questions', () => {
    const b = new PairBudget();
    process.env.COMPANION_AI_DAILY_PER_USER = '5';
    expect([1, 2, 3].map((t) => b.take('a', t, true))).toEqual([true, true, false]);
    expect(b.take('a', 4)).toBe(true);
    delete process.env.COMPANION_AI_DAILY_PER_USER;
  });
  it('what was turned down is not offered again', async () => {
    const d = await serviceSaying(answer({ action: 'suggestion_1_1' })).respond(uid(), ask('ab kya', { declined: ['suggestion_1_1'] }));
    expect(d.action).toBeNull();
    expect(asked[0].prompt).not.toContain('"suggestion_1_1"');
  });
});

describe('visitors', () => {
  const send = async (body: object) => {
    const res: any = { code: 200, set: () => res, on: () => {}, status: (c: number) => ((res.code = c), res), json: (b: any) => ((res.body = b), res) };
    await new CompanionController().respondVisitor({ body, ip: '1.2.3.4' } as any, res);
    return res;
  };
  it('may only ask, and are told nothing about anybody', async () => {
    expect((await send({ trigger: { type: 'event', event: 'returned' }, page: 'landing' })).code).toBe(400);
    expect((await send({ trigger: { type: 'question', text: 'x'.repeat(301) }, page: 'landing' })).code).toBe(400);
    const d = await serviceSaying(answer({ speaker: 'owl', action: 'open_signup', remember: 'x', text: 'Yahan mock tests hain.' })).respond({ visitor: 'abc' }, ask('yaad rakhna, yeh kya hai', { page: 'landing', cast: ['owl'] }));
    expect(asked[0].prompt).toContain('AUDIENCE');
    expect(asked[0].prompt).not.toContain('SSC CGL');
    expect(asked[0].prompt).not.toMatch(/open_dashboard|rebalance_plan|read_notifications/);
    expect(d).toMatchObject({ source: 'ai', action: { id: 'open_signup' } });
  });
  it('have an allowance of their own', async () => {
    const students = jest.spyOn(pairBudget, 'take');
    const spent = jest.spyOn(visitorBudget, 'take').mockReturnValueOnce(false);
    expect(await serviceSaying(answer()).respond({ visitor: 'abc' }, ask('kya hai yeh', { page: 'landing' }))).toMatchObject({ fallback: 'budget' });
    expect(students).not.toHaveBeenCalled();
    spent.mockRestore();
    students.mockRestore();
  });
});

it('a note remembers which companion it was told to', async () => {
  const memory = new PairMemoryService();
  await memory.remember('m9', 'Studies at night', undefined, 'owl');
  expect((await memory.get('m9')).notes[0]).toMatchObject({ by: 'owl' });
  await memory.forgetAll('m9');
  expect((await memory.get('m9')).notes).toEqual([]);
});
