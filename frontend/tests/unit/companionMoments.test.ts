import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { MOMENT_MAX_AGE_MS, reactionFor, recordCompanionMoment, stepHint, takeCompanionMoment } from '../../src/lib/companionMoments';

const store = new Map<string, string>();
(globalThis as any).sessionStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};
beforeEach(() => store.clear());

test('a result is delivered once, and the newest one wins', () => {
  recordCompanionMoment({ kind: 'baseline' });
  recordCompanionMoment({ kind: 'test', accuracy: 82 });
  assert.deepEqual(takeCompanionMoment(), { kind: 'test', accuracy: 82 });
  assert.equal(takeCompanionMoment(), null);
});

test('stale or malformed results are dropped', () => {
  recordCompanionMoment({ kind: 'baseline' });
  assert.equal(takeCompanionMoment(Date.now() + MOMENT_MAX_AGE_MS + 1000), null);
  recordCompanionMoment({ kind: 'test', accuracy: undefined as unknown as number });
  assert.equal(takeCompanionMoment(), null);
  store.set('sadhya_companion_moment_v1', '{broken');
  assert.equal(takeCompanionMoment(), null);
});

test('reactions follow the score bands', () => {
  const at = (accuracy: number) => reactionFor({ kind: 'test', accuracy });
  assert.deepEqual(at(100), ['Surprised', 'Clap']);
  assert.deepEqual(at(90), ['Surprised', 'Clap']);
  assert.deepEqual(at(89), ['Clap']);
  assert.deepEqual(at(70), ['Clap']);
  assert.deepEqual(at(69), ['Thumbs_Up']);
  assert.deepEqual(at(40), ['Thumbs_Up']);
  assert.deepEqual(at(39), ['Sad', 'Nod_Yes']);
  assert.deepEqual(at(0), ['Sad', 'Nod_Yes']);
});

test('step cards are pointed at, then acted out or congratulated', () => {
  assert.deepEqual(stepHint('profile', false, 'Point_Down'), ['Point_Down', 'Nod_Yes']);
  assert.deepEqual(stepHint('chat', false, 'Point_Down_Right'), ['Point_Down_Right', 'Wave_Greeting']);
  assert.deepEqual(stepHint('chat', true, 'Point_Down_Right'), ['Point_Down_Right', 'Thumbs_Up']);
  assert.deepEqual(stepHint('unknown', false, 'Point_Down_Right'), ['Point_Down_Right', 'Smile']);
});
