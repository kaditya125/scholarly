import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, it } from 'node:test';
import { pageKnowledge, PAGE_KEYS } from '../../../backend-firestore/src/services/companion/pair/pages';
import type { CompanionEvent } from '../../src/lib/companion/events';
import { markPageSeen, pageSeen, PairEngine, type Outcome, type PairContext } from '../../src/lib/companion/pair/engine';
import { errorKind, fieldOf, problemOf, watchForms } from '../../src/lib/companion/pair/forms';
import { addressOf, hasOwnCompanion, isSilent, OPEN_TO_VISITORS, PAGE_GUIDES, pageOf, WITHOUT_PAIR, type PageKey } from '../../src/lib/companion/pair/pages';
import { DEFAULT_PREFS, inQuietHours, langOf } from '../../src/lib/companion/pair/prefs';
import { replyTo, unreachable } from '../../src/lib/companion/pair/script';

const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } });

const APP = readFileSync(new URL('../../src/App.tsx', import.meta.url), 'utf8');
const MIN = 60_000;
let engine: PairEngine;
const ctx = (o: Partial<PairContext> = {}): PairContext => ({ now: 1_000_000, hour: 15, page: 'tests', lang: 'hi', prefs: { ...DEFAULT_PREFS }, typing: false, online: true, signedIn: true, ...o });
const see = (e: CompanionEvent, c: PairContext) => engine.decide(engine.observe(e, c), c);
const said = (o: Outcome) => { assert.ok('say' in o, `expected words, got silence: ${JSON.stringify(o)}`); return o.say; };
const quiet = (o: Outcome) => { assert.ok('silent' in o, 'expected silence'); return o.silent; };
beforeEach(() => { engine = new PairEngine(); store.clear(); });

describe('pages', () => {
  it('has the same keys as the server', () => {
    assert.deepEqual(Object.keys(PAGE_GUIDES).sort(), [...PAGE_KEYS].sort());
    for (const k of PAGE_KEYS) assert.ok(pageKnowledge(k));
  });
  it('knows every route of the app', () => {
    const routes = [...APP.matchAll(/path="(\/[^"]*)"/g)].map((m) => m[1].replace(/:\w+/g, 'x1').replace(/\/\*$/, ''));
    assert.ok(routes.length > 60, `only ${routes.length} routes found`);
    const unknown = routes.filter((r) => pageOf(r) === 'other');
    assert.deepEqual(unknown, []);
  });
  it('leads to addresses that exist', () => {
    for (const k of ['dashboard', 'chat', 'tests', 'documents', 'plan', 'planner', 'report', 'analytics', 'coverage', 'notebooks', 'flashcards', 'baseline', 'notifications', 'settings', 'support', 'doubts', 'groups', 'community', 'my_classes', 'podcasts', 'leaderboard', 'passport', 'explore', 'profile', 'refer', 'teach', 'terms', 'privacy', 'refunds']) {
      const to = addressOf(k)!;
      assert.ok(APP.includes(`path="${to}"`), `${k} → ${to} is not a route`);
      assert.equal(pageOf(to), k);
    }
    assert.equal(addressOf('https://evil.example'), null);
  });
  it('stays away from the landing page and admin, and from graded work', () => {
    for (const p of ['/', '/admin', '/admin/users', '/blog/x']) assert.equal(pageOf(p), null, p);
    assert.ok(!WITHOUT_PAIR.test('/passport'));
    for (const p of ['/test', '/quiz/attempts/abc']) assert.ok(isSilent(pageOf(p)!), p);
  });
  it('shows visitors only sign-up, sign-in and the policies', () => {
    for (const p of ['/signup', '/signin', '/verify-email', '/terms', '/privacy']) assert.ok(OPEN_TO_VISITORS.has(pageOf(p)!), p);
    for (const p of ['/dashboard', '/chat', '/settings']) assert.ok(!OPEN_TO_VISITORS.has(pageOf(p)!), p);
  });
  it('explains assessment controls without a word about answers', () => {
    const t = Object.values(PAGE_GUIDES.baseline_question.he).join(' ');
    assert.match(t, /Save and continue/);
    assert.doesNotMatch(t, /sahi jawab|correct|hint|camera|monitor/i);
  });
  it('terms and privacy never push', () => {
    for (const k of ['terms', 'privacy', 'consent'] as const) for (const l of ['hi', 'en'] as const) {
      const t = `${PAGE_GUIDES[k].he[l]} ${PAGE_GUIDES[k].she?.[l] ?? ''}`;
      assert.doesNotMatch(t, /accept|agree kar|just tick|bas haan/i);
    }
  });
});

describe('the journey of a new student', () => {
  it('signup: explains the page once, then answers each choice', () => {
    const c = ctx({ page: 'signup', signedIn: false });
    const intro = said(engine.introduce(c, false));
    assert.deepEqual([intro.primary, intro.secondary], ['male', 'female']);
    assert.equal(quiet(engine.introduce(c, true)), 'nothing_to_say');
    const student = said(see({ type: 'role_chosen', role: 'student' }, c));
    const teacher = said(see({ type: 'role_chosen', role: 'teacher' }, c));
    assert.deepEqual([student.primary, teacher.primary], ['female', 'male']);
    assert.notEqual(student.lines[0].text, teacher.lines[0].text);
  });
  it('a wrong email is corrected by him and praised by her once', () => {
    const c = ctx({ page: 'signup', signedIn: false });
    const wrong = said(see({ type: 'field_invalid', field: 'email', problem: 'format' }, c));
    assert.equal(wrong.primary, 'male');
    assert.match(wrong.lines[0].text, /@/);
    const right = said(see({ type: 'field_fixed', field: 'email' }, { ...c, now: c.now + 3000 }));
    assert.equal(right.primary, 'female');
    assert.equal(quiet(see({ type: 'field_fixed', field: 'email' }, { ...c, now: c.now + 4000 })), 'repeat');
  });
  it('says something useful for every kind of form error, without celebrating it', () => {
    for (const kind of ['email_taken', 'wrong_credentials', 'bad_email', 'weak_password', 'name_missing', 'network', 'too_many', 'popup', 'role_conflict', 'link_expired', 'not_verified', 'choice_missing', 'other'] as const) for (const lang of ['hi', 'en'] as const) {
      const r = replyTo({ type: 'form_error', kind }, lang)!;
      assert.ok(r.lines[0].text.length > 10);
      for (const l of r.lines) assert.ok(!['celebrating', 'excited', 'sad', 'angry'].includes(l.emotion as string), kind);
    }
  });
  it('account created, verified and set-up finished are said even while the page changes', () => {
    const c = ctx({ page: 'signup' });
    for (const e of [{ type: 'account_created' }, { type: 'email_verified' }, { type: 'setup_finished', check: true }] as CompanionEvent[]) {
      const d = said(see(e, c));
      assert.ok(d.travels && d.emotion === 'celebrating', e.type);
    }
  });
  it('mentions the starting check only for exams that have one', () => {
    assert.equal(replyTo({ type: 'setup_finished', check: false }, 'hi')!.lines.length, 1);
    assert.match(replyTo({ type: 'setup_finished', check: true }, 'hi')!.lines[1].text, /check/);
  });
  it('names the chosen exam and explains the next step in one go', () => {
    const d = said(see({ type: 'exam_chosen', exam: 'SSC CGL', step: 'subjects' }, ctx({ page: 'onboarding' })));
    assert.match(d.lines[0].text, /SSC CGL/);
    assert.equal(d.lines.length, 2);
  });
  it('changing a step is explained; coming back to it at once is not', () => {
    const c = ctx({ page: 'onboarding' });
    said(see({ type: 'setup_step', step: 'subjects' }, c));
    said(see({ type: 'setup_step', step: 'level' }, c));
    assert.equal(quiet(see({ type: 'setup_step', step: 'level' }, { ...c, now: c.now + 500 })), 'repeat');
    assert.equal(quiet(see({ type: 'setup_step', step: 'unknown' }, c)), 'nothing_to_say');
  });
});

describe('assessment', () => {
  it('never speaks during questions, whatever happens', () => {
    for (const page of ['test', 'baseline_question'] as PageKey[]) {
      const c = ctx({ page });
      for (const e of [{ type: 'assessment_completed', accuracy: 90 }, { type: 'long_study_session', minutes: 50 }, { type: 'notifications_arrived', count: 3 }, { type: 'form_error', kind: 'network' }] as CompanionEvent[]) assert.equal(quiet(see(e, c)), 'assessment');
      assert.equal(quiet(engine.introduce(c, false)), page === 'test' ? 'nothing_to_say' : 'assessment');
      assert.equal(engine.mayAdvise(c), false);
    }
  });
  it('baseline result: asks the server, and has honest words ready if it is away', () => {
    const out = see({ type: 'assessment_completed', baseline: true }, ctx({ page: 'baseline_report' }));
    assert.equal(said(out).lines.length, 2);
    assert.deepEqual('think' in out && out.think, { event: 'baseline_result', data: {} });
  });
  it('a low result is not celebrated, and the number is the real one', () => {
    const low = said(see({ type: 'assessment_completed', accuracy: 42.4 }, ctx({ page: 'report' })));
    assert.match(low.lines[0].text, /42%/);
    assert.notEqual(low.emotion, 'celebrating');
    const high = said(see({ type: 'assessment_completed', accuracy: 88 }, ctx({ page: 'report' })));
    assert.equal(high.emotion, 'celebrating');
  });
  it('without a connection the fixed words are used and nothing is requested', () => {
    assert.ok(!('think' in see({ type: 'assessment_completed', accuracy: 50 }, ctx({ page: 'report', online: false }))));
  });
});

describe('restraint', () => {
  it('leaves pages with their own companion to that one', () => {
    for (const page of ['dashboard', 'documents'] as PageKey[]) {
      assert.ok(hasOwnCompanion(page));
      assert.equal(quiet(see({ type: 'chapter_completed', title: 'x' } as CompanionEvent, ctx({ page }))), 'own_companion');
    }
  });
  it('two unasked remarks are at least a minute apart, five when quiet is chosen', () => {
    said(engine.introduce(ctx(), false));
    const note: CompanionEvent = { type: 'notifications_arrived', count: 1 };
    assert.equal(quiet(see(note, ctx({ now: 1_000_000 + 30_000 }))), 'too_soon');
    assert.equal(quiet(see(note, ctx({ now: 1_000_000 + 2 * MIN, prefs: { ...DEFAULT_PREFS, frequency: 'quiet' } }))), 'too_soon');
    const d = said(see(note, ctx({ now: 1_000_000 + 2 * MIN })));
    assert.deepEqual(d.action?.run, { kind: 'page', page: 'notifications' });
  });
  it('waits while the student types, at night, on mute, when hidden and in focus', () => {
    const e: CompanionEvent = { type: 'notifications_arrived', count: 1 };
    assert.equal(quiet(see(e, ctx({ typing: true }))), 'typing');
    assert.equal(quiet(see(e, ctx({ hour: 23 }))), 'quiet_hours');
    assert.equal(quiet(see(e, ctx({ prefs: { ...DEFAULT_PREFS, muted: true } }))), 'muted');
    assert.equal(quiet(see(e, ctx({ prefs: { ...DEFAULT_PREFS, hidden: true } }))), 'hidden');
    engine.focus(1_000_000);
    assert.equal(quiet(see(e, ctx())), 'focus');
    assert.ok(!engine.focusing(1_000_000 + 46 * MIN));
  });
  it('still reports a form problem at night: it is about what they just did', () => {
    said(see({ type: 'form_error', kind: 'wrong_credentials' }, ctx({ page: 'signin', hour: 2, signedIn: false })));
  });
  it('drops a subject the student called not relevant', () => {
    engine.notRelevant('notifications_arrived', 1_000_000);
    assert.equal(quiet(see({ type: 'notifications_arrived', count: 1 }, ctx({ now: 1_000_000 + 60 * MIN }))), 'not_relevant');
  });
  it('gives advice at most once in the gap, and only to somebody signed in and online', () => {
    assert.ok(!engine.mayAdvise(ctx({ online: false })));
    assert.ok(!engine.mayAdvise(ctx({ signedIn: false })));
    assert.ok(engine.mayAdvise(ctx()));
    assert.ok(!engine.mayAdvise(ctx({ now: 1_000_000 + 1000 })));
  });
  it('one line only when short answers are chosen', () => {
    const d = said(see({ type: 'setup_finished', check: true }, ctx({ prefs: { ...DEFAULT_PREFS, style: 'short' } })));
    assert.equal(d.lines.length, 1);
    assert.equal(d.secondary, null);
  });
  it('remembers per person which pages were introduced', () => {
    markPageSeen('a', 'tests');
    assert.ok(pageSeen('a', 'tests') && !pageSeen('b', 'tests') && !pageSeen(undefined, 'tests'));
  });
});

describe('words', () => {
  const events: CompanionEvent[] = [
    { type: 'role_chosen', role: 'student' }, { type: 'password_focused' }, { type: 'account_created' }, { type: 'setup_finished', check: true }, { type: 'assessment_completed', baseline: true },
    { type: 'assessment_completed', accuracy: 40 }, { type: 'assessment_completed', accuracy: 90 }, { type: 'long_study_session', minutes: 50 }, { type: 'notifications_arrived', count: 2 }, { type: 'plan_task_done' }, { type: 'study_streak_updated', days: 7 },
  ];
  it('differ between the languages and never repeat each other', () => {
    for (const e of events) {
      const [hi, en] = [replyTo(e, 'hi')!, replyTo(e, 'en')!];
      assert.notDeepEqual(hi.lines, en.lines, e.type);
      assert.equal(new Set(hi.lines.map((l) => l.text)).size, hi.lines.length);
    }
  });
  it('are short, use no dashes, and claim no feelings', () => {
    const all = [...events.flatMap((e) => [...replyTo(e, 'hi')!.lines, ...replyTo(e, 'en')!.lines].map((l) => l.text)), ...Object.values(PAGE_GUIDES).flatMap((g: any) => [g.he.hi, g.he.en, g.she?.hi ?? '', g.she?.en ?? '']), ...unreachable('hi', '').map((l) => l.text)];
    for (const t of all) {
      assert.ok(t.length <= 170, t);
      assert.doesNotMatch(t, /—|I feel|I love|mujhe dukh|main insaan/i);
    }
  });
  it('a streak is mentioned on round days only', () => {
    assert.equal(replyTo({ type: 'study_streak_updated', days: 8 }, 'hi'), null);
  });
});

describe('forms', () => {
  const v = (o: object) => ({ valueMissing: false, tooShort: false, typeMismatch: false, patternMismatch: false, badInput: false, ...o }) as ValidityState;
  it('reads the kind of field and problem, and never the value', () => {
    const el = { type: 'password', autocomplete: 'new-password', name: '', validity: v({ tooShort: true }), get value(): string { throw new Error('the value was read'); } };
    assert.equal(fieldOf(el as any), 'password');
    assert.equal(problemOf(el as any), 'short');
    assert.doesNotMatch(readFileSync(new URL('../../src/lib/companion/pair/forms.ts', import.meta.url), 'utf8'), /\.value\b/);
  });
  it('turns the messages of the pages into kinds, with nothing personal in them', () => {
    const cases: [string, string][] = [
      ['An account already exists with this email. Try signing in instead.', 'email_taken'], ['Incorrect email or password.', 'wrong_credentials'], ['Password must be at least 6 characters.', 'weak_password'],
      ['Please enter your full name.', 'name_missing'], ['Too many attempts. Please wait a moment and try again.', 'too_many'], ["Your email hasn't been verified yet. Please check your inbox", 'not_verified'],
      ['Pick at least one subject so we can set up your teaching workspace.', 'choice_missing'], ['We could not save your profile. Please check your connection and try again.', 'network'], ['pat@example.com broke', 'other'],
    ];
    for (const [m, k] of cases) assert.equal(errorKind(m), k, m);
  });
  it('is wired so that leaving an empty field is not an error', () => {
    const handlers: Record<string, (e: any) => void> = {};
    const doc = { addEventListener: (n: string, f: any) => { handlers[n] = f; }, removeEventListener: (n: string) => { delete handlers[n]; } };
    class Input { type = 'email'; autocomplete = 'email'; name = ''; validity = v({ valueMissing: true }); closest() { return null; } }
    (globalThis as any).HTMLInputElement = Input;
    const got: CompanionEvent[] = [];
    const stop = watchForms(doc as any, (e) => got.push(e));
    const el = new Input();
    handlers.focusout({ target: el });
    assert.deepEqual(got, []);
    el.validity = v({ typeMismatch: true });
    handlers.focusout({ target: el });
    handlers.invalid({ target: el });
    el.validity = v({});
    handlers.input({ target: el });
    assert.deepEqual(got.map((e) => e.type), ['field_invalid', 'field_fixed']);
    stop();
    assert.deepEqual(handlers, {});
  });
});

describe('preferences', () => {
  it('language: own choice, then profile, then Hinglish', () => {
    assert.equal(langOf({}, 'English'), 'en');
    assert.equal(langOf({}, 'Hinglish'), 'hi');
    assert.equal(langOf({}, null), 'hi');
    assert.equal(langOf({ lang: 'hi' }, 'English'), 'hi');
  });
  it('quiet hours may cross midnight', () => {
    const q = { from: 23, to: 6 };
    assert.deepEqual([22, 23, 0, 5, 6].map((h) => inQuietHours(q, h)), [false, true, true, true, false]);
    assert.equal(inQuietHours(null, 2), false);
  });
});
