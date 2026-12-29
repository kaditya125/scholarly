import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { beforeEach, describe, it } from 'node:test';
import { COMPANIONS as MINDS, SPEAKERS } from '../../../backend-firestore/src/services/companion/pair/companions';
import { decisionLike } from '../fixtures/serverDecision';
import type { CompanionEvent } from '../../src/lib/companion/events';
import { EMOTIONS } from '../../src/lib/companion/emotions';
import { PairEngine, type PairContext } from '../../src/lib/companion/pair/engine';
import { DEFAULT_PREFS } from '../../src/lib/companion/pair/prefs';
import { COMPANION_KEYS, COMPANIONS, OWL_FEELS, OWL_GESTURES, OWLS_PAGES } from '../../src/lib/companion/registry';
import { sharedTalk, thought, verdict } from '../../src/lib/companion/talk';
import { DuoDirector, PRIORITY } from '../../src/lib/landingGuide/director';
import { blinkAt, CHANNELS, GESTURES, REST, settle } from '../../src/lib/owlMotion';

const src = (p: string) => readFileSync(new URL(`../../src/${p}`, import.meta.url), 'utf8');
const box = new Map<string, string>();
// Object.keys(sessionStorage) lists the stored names in a browser
Object.defineProperty(globalThis, 'sessionStorage', {
  configurable: true,
  value: new Proxy({ getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) } as any, {
    ownKeys: () => [...box.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
  }),
});
const ctx = (o: Partial<PairContext> = {}): PairContext => ({ now: 1_000_000, hour: 15, page: 'tests', lang: 'hi', prefs: { ...DEFAULT_PREFS }, typing: false, online: true, signedIn: true, ...o });
beforeEach(() => box.clear());

describe('every companion', () => {
  it('is the same on both sides', () => {
    assert.deepEqual([...COMPANION_KEYS], [...SPEAKERS]);
    for (const k of COMPANION_KEYS) assert.equal(COMPANIONS[k].title, MINDS[k].title);
  });
  for (const k of COMPANION_KEYS) it(`${k} has its pictures`, () => {
    for (const file of [COMPANIONS[k].face, COMPANIONS[k].standing]) assert.ok(existsSync(new URL(`../../public${file}`, import.meta.url)), file);
  });
  it('the owl can do each movement the server may ask of it, and has one for every feeling', () => {
    assert.deepEqual([...OWL_GESTURES].sort(), [...MINDS.owl.gestures].sort());
    for (const g of OWL_GESTURES) assert.ok(GESTURES[g], g);
    assert.deepEqual(Object.keys(OWL_FEELS).sort(), Object.keys(EMOTIONS).sort());
  });
  it('the two students can do theirs', () => {
    const clips = src('components/dashboard/StudentMascotStage.tsx') + src('components/dashboard/StudentMascot3D.tsx');
    for (const g of MINDS.male.gestures) assert.ok(clips.includes(g), g);
  });
  it('the owl introduces the pages it looks after', () => {
    const e = new PairEngine();
    for (const page of OWLS_PAGES) {
      const d = e.introduce(ctx({ page, now: 1e9 * (1 + [...OWLS_PAGES].indexOf(page)) }), false);
      assert.ok('say' in d && d.say.primary === 'owl', page);
    }
  });
});

describe('what is worth a thought', () => {
  it('results, chapters, badges, streaks, long sessions and a finished set-up', () => {
    const cases: [CompanionEvent, string][] = [
      [{ type: 'assessment_completed', accuracy: 40 }, 'test_result'], [{ type: 'assessment_completed', baseline: true }, 'baseline_result'], [{ type: 'chapter_completed', title: 'Ratio' }, 'chapter_completed'],
      [{ type: 'milestone_achieved', title: 'First mock' }, 'milestone'], [{ type: 'study_streak_updated', days: 7 }, 'streak'], [{ type: 'long_study_session', minutes: 50 }, 'long_session'], [{ type: 'setup_finished', check: true }, 'setup_finished'],
    ];
    for (const [e, name] of cases) assert.equal(thought(e)?.event, name);
  });
  it('never a form, so nothing typed on sign-in pages goes to the model', () => {
    for (const e of [{ type: 'password_focused' }, { type: 'field_invalid', field: 'email', problem: 'format' }, { type: 'form_error', kind: 'wrong_credentials' }, { type: 'role_chosen', role: 'student' }] as CompanionEvent[]) assert.equal(thought(e), null);
  });
  it('silence chosen by the model is kept; a missing model is not silence', () => {
    assert.equal(verdict(decisionLike({ source: 'ai', silent: true })), 'quiet');
    assert.equal(verdict(decisionLike({ source: 'rules', silent: true })), 'own_words');
    assert.equal(verdict(decisionLike({ source: 'ai', reactions: [{ who: 'female', emotion: 'proud', gesture: 'Clap' }] })), 'use');
    assert.equal(verdict(decisionLike({ source: 'ai', lines: [{ who: 'owl', text: 'x', emotion: 'curious' }] })), 'use');
  });
});

describe('one shared talk', () => {
  it('goes on from page to page and keeps the last twelve lines', () => {
    for (let i = 0; i < 15; i++) sharedTalk.add('a', [{ who: i % 2 ? 'owl' : 'student', text: `line ${i}` }]);
    assert.equal(sharedTalk.turns('a').length, 12);
    assert.equal(sharedTalk.turns('a').at(-1)!.text, 'line 14');
  });
  it('is per person, and gone for the next one at this computer', () => {
    sharedTalk.add('a', [{ who: 'male', text: 'x' }]);
    sharedTalk.decline('a', 'suggestion_1_1');
    assert.deepEqual([sharedTalk.turns('b'), sharedTalk.turns(undefined)], [[], []]);
    sharedTalk.clearOthers('b');
    assert.deepEqual([sharedTalk.turns('a'), sharedTalk.declined('a')], [[], []]);
  });
  it('remembers what was turned down until it is cleared', () => {
    sharedTalk.decline('a', 'rebalance_plan');
    sharedTalk.decline('a', 'rebalance_plan');
    assert.deepEqual(sharedTalk.declined('a'), ['rebalance_plan']);
    sharedTalk.clear('a');
    assert.deepEqual(sharedTalk.declined('a'), []);
  });
  it('survives broken storage', () => {
    box.set('sadhya_companions_talk_v1_a', '{"turns":1}');
    assert.deepEqual(sharedTalk.turns('a'), []);
  });
  it('is cleared on sign-out and by “forget everything”', () => {
    assert.match(src('lib/AuthContext.tsx'), /sharedTalk\.clearOthers\(undefined\)/);
    assert.match(src('components/companion/pair/PairSettings.tsx'), /sharedTalk\.clear\(uid\)/);
  });
});

describe('taking turns', () => {
  it('three can share a scene, one at a time', () => {
    const heard: (string | null)[] = [];
    let clock = 0;
    const d = new DuoDirector<'male' | 'female' | 'owl'>((b) => heard.push(b?.who ?? null), () => clock);
    d.play({ id: 'x', priority: PRIORITY.explanation, beats: [{ who: 'owl', text: 'a' }, { who: 'female', text: 'b' }] } as any);
    assert.deepEqual(heard, ['owl']);
    d.stop();
    assert.equal(heard.at(-1), null);
  });
});

describe('the body of the owl', () => {
  it('settles on a pose without overshooting wildly, whatever the frame rate', () => {
    for (const dt of [1 / 120, 1 / 60, 0.05]) {
      const pose = { ...REST }, speed = { ...REST };
      for (const k of CHANNELS) speed[k] = 0;
      const target = { ...REST, yaw: 40, lift: 10 };
      for (let t = 0; t < 2; t += dt) {
        settle(pose, speed, target, dt);
        assert.ok(pose.yaw <= 41 && pose.lift <= 11);
      }
      assert.ok(Math.abs(pose.yaw - 40) < 0.5);
    }
  });
  it('blinks fully and opens again', () => {
    assert.deepEqual([blinkAt(-1), blinkAt(0.24)], [0, 0]);
    assert.ok(blinkAt(0.08) > 0.95);
  });
});

describe('companions that stand alone on a page', () => {
  for (const f of ['hooks/useCompanion.ts', 'hooks/companion/useLibraryCompanion.ts']) it(`${f} thinks with the shared mind and keeps its own words ready`, () => {
    const code = src(f);
    for (const must of ['useOwnMind(', 'mind.think(', "'own_words' ? own()", 'mind.hushed()']) assert.ok(code.includes(must), must);
  });
  it('speak as the companion that was chosen, never for another', () => assert.match(src('hooks/companion/useOwnMind.ts'), /cast: \[chosenCompanion\(\)\]/));
  it('visitors send nothing but the question', () => {
    const code = src('components/landing/OwlAsk.tsx');
    assert.match(code, /askAsVisitor/);
    assert.doesNotMatch(code, /companionPairApi\.respond|uid|email/);
  });
});
