import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { emitCompanion, KEPT_MAX_AGE_MS, onCompanionEvent, Rank, takeKeptEvent } from '../../src/lib/companion/events';
import { adviceToGive, CompanionBrain, isAssessmentPath, markAdviceGiven, PRIORITY } from '../../src/lib/companion/brain';
import { ANGRY_MS, calmMood, poke, POKE_LINES } from '../../src/lib/companion/poke';
import { EMOTIONS } from '../../src/lib/companion/emotions';
import { StudySession, TICK_MS } from '../../src/lib/companion/studySession';
import { isRead, readerLink, readRecents, saveRecent } from '../../src/lib/companion/recents';
import { ACTIVITIES, roundsFor, suggestActivities, usableTerms, type ActivityId } from '../../src/lib/companion/activities';

const storage = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const [local, session] = [storage(), storage()];
Object.assign(globalThis, { localStorage: local, sessionStorage: session });
beforeEach(() => { local.m.clear(); session.m.clear(); });
const quiet = { now: 0, inAssessment: false };

test('a result with nobody there is kept once, the more important one wins, and it goes stale', () => {
  emitCompanion({ type: 'assessment_completed', accuracy: 80 }, 1000);
  emitCompanion({ type: 'chapter_completed', title: 'Optics' }, 1100);
  assert.deepEqual(takeKeptEvent(2000), { type: 'assessment_completed', accuracy: 80 });
  assert.equal(takeKeptEvent(2000), null);
  emitCompanion({ type: 'chapter_completed', title: 'Optics' }, 1000);
  assert.equal(takeKeptEvent(1001 + KEPT_MAX_AGE_MS), null);
  emitCompanion({ type: 'book_opened', title: 'x' }, 1000);
  assert.equal(takeKeptEvent(1001), null);
  session.m.set('sadhya_companion_event_v1', '{broken');
  assert.equal(takeKeptEvent(1), null);
});

test('only one companion answers, the one on the page first', () => {
  const heard: string[] = [];
  const offs = [onCompanionEvent(() => { heard.push('note'); return true; }, Rank.Note), onCompanionEvent(() => { heard.push('stage'); return true; })];
  emitCompanion({ type: 'long_study_session', minutes: 50 });
  assert.deepEqual(heard, ['stage']);
  offs[1]();
  emitCompanion({ type: 'long_study_session', minutes: 50 });
  assert.deepEqual(heard, ['stage', 'note']);
  offs[0]();
});

test('never reacts during an assessment, and knows which pages those are', () => {
  const brain = new CompanionBrain();
  assert.equal(brain.react({ type: 'exam_approaching', text: 'x', days: 3 }, { now: 0, inAssessment: true }), null);
  for (const p of ['/test', '/quiz/attempts/a1', '/baseline-assessment', '/assessment']) assert.ok(isAssessmentPath(p), p);
  for (const p of ['/tests', '/baseline-assessment/report', '/assessment/report', '/documents', '/read']) assert.ok(!isAssessmentPath(p), p);
});

test('the exam comes before an achievement, advice and ordinary reactions', () => {
  assert.ok(PRIORITY.exam > PRIORITY.achievement && PRIORITY.achievement > PRIORITY.advice && PRIORITY.advice > PRIORITY.reaction && PRIORITY.reaction > PRIORITY.idle);
});

test('events have cooldowns and lines do not repeat back to back', () => {
  const brain = new CompanionBrain(() => 0);
  assert.ok(brain.react({ type: 'book_opened', title: 'Physics' }, quiet));
  assert.equal(brain.react({ type: 'book_opened', title: 'Physics' }, { ...quiet, now: 1000 }), null);
  const said = [1, 2, 3, 4].map((n) => brain.react({ type: 'answer_correct' }, { ...quiet, now: n })!.text);
  for (let i = 1; i < said.length; i++) assert.notEqual(said[i], said[i - 1]);
});

test('scores lead to fitting faces, and a low one is never scolded', () => {
  const at = (accuracy: number) => new CompanionBrain().react({ type: 'assessment_completed', accuracy }, quiet)!;
  assert.equal(at(95).then, 'celebrating');
  assert.equal(at(75).emotion, 'proud');
  assert.equal(at(50).emotion, 'encouraging');
  assert.deepEqual([at(20).emotion, at(20).then], ['sad', 'encouraging']);
  assert.equal(new CompanionBrain().react({ type: 'assessment_completed' }, quiet), null);
});

test('only real streak milestones are celebrated', () => {
  const days = (n: number) => new CompanionBrain().react({ type: 'study_streak_updated', days: n }, quiet);
  assert.equal(days(1), null);
  assert.match(days(7)!.text!, /7/);
});

test('advice rests after being given and expires', () => {
  const list = [{ id: 'a', cooldownHours: 24, expiresAt: 1e13 }, { id: 'b', cooldownHours: 1, expiresAt: 1e13 }];
  assert.equal(adviceToGive('u', list, 1e12)!.id, 'a');
  markAdviceGiven('u', 'a', 1e12);
  assert.equal(adviceToGive('u', list, 1e12 + 1)!.id, 'b');
  assert.equal(adviceToGive('u', list, 1e12 + 25 * 3600e3)!.id, 'a');
  assert.equal(adviceToGive('other', list, 2e13), null);
});

test('poking: surprised, confused, put out, angry, ignored, then calm again', () => {
  let mood = calmMood;
  const seen = Array.from({ length: 8 }, (_, i) => {
    const r = poke(mood, 1000 + i * 500);
    mood = r.mood;
    return r.stage;
  });
  assert.deepEqual(seen, ['surprised', 'confused', 'irritated', 'irritated', 'irritated', 'angry', null, null]);
  assert.equal(poke(mood, 1000 + 5 * 500 + ANGRY_MS).stage, 'surprised');
  assert.equal(poke(calmMood, 0, true).stage, 'woken');
});

test('fifteen emotions, each with a face of its own', () => {
  const faces = Object.values(EMOTIONS).map((e) => JSON.stringify(e.face));
  assert.equal(faces.length, 15);
  assert.equal(new Set(faces).size, 15);
  Object.values(EMOTIONS).forEach((e) => Object.values(e.face).forEach((v) => assert.ok(v! >= 0 && v! <= 1)));
});

test('never claims feelings of its own, and never blames', () => {
  const brain = new CompanionBrain();
  const lines = [...Object.values(POKE_LINES).flat()];
  for (const accuracy of [10, 50, 75, 95]) for (let i = 0; i < 6; i++) lines.push(brain.react({ type: 'assessment_completed', accuracy }, quiet)!.text!);
  for (const l of lines) assert.doesNotMatch(l, /\bI (feel|love|missed you|am sad|am lonely)\b|disappointed in|you should have/i);
});

test('a break is suggested after 50 minutes of real study, once, and not during a test', () => {
  const run = (minutes: number, over: object = {}) => {
    const s = new StudySession();
    const told: number[] = [];
    for (let t = 1; t <= (minutes * 60000) / TICK_MS; t++) {
      const now = t * TICK_MS;
      const r = s.tick(now, { path: '/read', visible: true, lastInput: now, inAssessment: false, ...over });
      if (r) told.push(r);
    }
    return told;
  };
  assert.deepEqual(run(70), [50]);
  assert.deepEqual(run(110), [50, 100]);
  assert.deepEqual(run(70, { visible: false }), []);
  assert.deepEqual(run(70, { path: '/settings' }), []);
  assert.deepEqual(run(70, { lastInput: 0 }), []);
  assert.deepEqual(run(70, { path: '/test', inAssessment: true }), []);
});

test('continue learning keeps the newest place in each chapter, per student', () => {
  const c = (sourceId: string, page: number) => ({ notebookId: 'n', sourceId, title: 'T', book: 'B', subject: 'S', page, pages: 20, at: page });
  saveRecent('u', c('a', 1)); saveRecent('u', c('b', 2)); saveRecent('u', c('a', 9));
  assert.deepEqual(readRecents('u').map((r) => [r.sourceId, r.page]), [['a', 9], ['b', 2]]);
  assert.deepEqual(readRecents('v'), []);
  assert.match(readerLink(c('a', 9)), /page=9/);
  assert.equal(isRead(new Set([1, 10]), 10), false);
  assert.equal(isRead(new Set([1, 2, 3, 4, 5, 6, 10]), 10), true);
});

test('every game round has one right answer among different options', () => {
  const terms = Array.from({ length: 6 }, (_, i) => ({ term: `Term${i}`, definition: `A meaning that is long enough, number ${i}.` }));
  for (let n = 0; n < 300; n++) {
    for (const id of ['math', 'brain', 'memory', 'word', 'guess'] as ActivityId[]) {
      const rounds = roundsFor(id, Math.random, terms);
      assert.equal(rounds.length, 4, id);
      for (const r of rounds) {
        assert.equal(r.options.length, 4, `${id}: ${r.options}`);
        assert.equal(new Set(r.options).size, 4);
        assert.ok(r.explain.includes(r.options[r.answer]) || id === 'brain');
        const m = id === 'math' && r.prompt.match(/^(\d+) × (\d+)/);
        if (m) assert.equal(Number(r.options[r.answer]), Number(m[1]) * Number(m[2]));
      }
    }
  }
  assert.deepEqual(roundsFor('guess', Math.random, terms.slice(0, 3)), []);
  assert.equal(usableTerms([{ term: 'Force', definition: 'A force is a push or pull on an object.' }]).length, 0);
});

test('activities fit the moment and what the student has', () => {
  const ctx = { minutesStudied: 0, overwhelmed: false, examId: 'SSC_CGL', hasBooks: true };
  assert.equal(suggestActivities(ctx)[0], 'quiz');
  assert.equal(suggestActivities({ ...ctx, minutesStudied: 60 })[0], 'relax');
  assert.equal(suggestActivities({ ...ctx, overwhelmed: true })[0], 'relax');
  assert.ok(!suggestActivities({ ...ctx, examId: null, hasBooks: false }).some((a) => a === 'quiz' || a === 'guess'));
  assert.equal(suggestActivities(ctx).length, Object.keys(ACTIVITIES).length);
});
