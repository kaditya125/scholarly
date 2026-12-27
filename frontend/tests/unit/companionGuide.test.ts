import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calmMood, momentSpeech, nextSurpriseHint, notificationSpeech, pointTowards, readSurprises, saveSurprises,
  SURPRISES, touchReply, type SurpriseId, type TouchMood,
} from '../../src/lib/companionGuide';

const store = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };

test('touching is fun, then annoying, then ignored, then fun again', () => {
  let mood: TouchMood = calmMood;
  const seen: (string | null)[] = [];
  for (let i = 0; i < 8; i++) {
    const r = touchReply(mood, 'body', 1000 + i * 500);
    mood = r.mood;
    seen.push(r.reply?.clips[0] ?? null);
  }
  assert.deepEqual(seen, ['Laugh', 'Laugh', 'Laugh', 'Shake_No', 'Laugh', 'Angry', null, null]);
  assert.equal(touchReply(mood, 'body', 60000).reply?.clips[0], 'Laugh');
});

test('slow touches never make it angry, and each zone answers differently', () => {
  let mood: TouchMood = calmMood;
  for (let i = 0; i < 12; i++) {
    const r = touchReply(mood, 'head', i * 5000);
    mood = r.mood;
    assert.equal(r.reply?.clips[0], 'Smile');
  }
  assert.equal(touchReply(calmMood, 'feet', 0).reply?.clips[0], 'Trip');
});

test('points in the direction of the thing', () => {
  const me = { left: 300, right: 500, top: 100, bottom: 350 };
  const at = (left: number, top: number) => pointTowards(me, { left, right: left + 60, top, bottom: top + 40 });
  assert.equal(at(20, 400), 'Point_Left');
  assert.equal(at(380, 600), 'Point_Down');
  assert.equal(at(900, 600), 'Point_Down_Right');
  assert.equal(at(1100, 10), 'Point_Right');
});

test('messages are announced plainly and long titles are shortened', () => {
  assert.match(notificationSpeech(1, 'Hi', false).text, /a new message/);
  assert.match(notificationSpeech(4, 'Hi', false).text, /4 unread/);
  assert.equal(notificationSpeech(1, undefined, true).text, 'You just got a new message!');
  assert.ok(notificationSpeech(1, 'x'.repeat(200), true).text.length < 70);
  assert.match(momentSpeech({ kind: 'test', accuracy: 92.4 }).text, /^92%/);
});

test('surprises are kept per student and bad data is ignored', () => {
  saveSurprises('a', ['pat', 'spin']);
  assert.deepEqual(readSurprises('a'), ['pat', 'spin']);
  assert.deepEqual(readSurprises('b'), []);
  store.set('sadhya_companion_surprises_a', '["pat","nope",3,"pat"]');
  assert.deepEqual(readSurprises('a'), ['pat']);
  assert.equal(nextSurpriseHint(['pat']), SURPRISES.tickle);
  assert.match(nextSurpriseHint(Object.keys(SURPRISES) as SurpriseId[]), /every surprise/);
});
