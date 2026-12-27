import test from 'node:test';
import assert from 'node:assert/strict';
import { GESTURES, REST, headFor, owlReply, zoneAt, type OwlGesture, type OwlPose } from '../../src/lib/owlMotion';

const names = Object.keys(GESTURES) as OwlGesture[];
const at = (name: OwlGesture, t: number): OwlPose => ({ ...REST, ...GESTURES[name].at(t) });

test('every gesture starts and ends at rest, unless it is held or walks in', () => {
  for (const name of names) {
    const g = GESTURES[name];
    const ends = [name === 'arrive' ? [] : [0], g.hold ? [] : [g.length]].flat();
    for (const t of ends)
      for (const [k, v] of Object.entries(at(name, t))) assert.ok(Math.abs(v) < 0.5, `${name} ${k} is ${v} at ${t}s`);
  }
});

test('joints stay in a range the cut-out parts can cover', () => {
  const most: Partial<Record<keyof OwlPose, number>> = { yaw: 25, pitch: 17, roll: 22, wingR: 62, wrist: 48, wingL: 50, headY: 20, crouch: 30, lift: 64, puff: 1.01, lidU: 1.01, lidL: 1.01 };
  for (const name of names)
    for (let t = 0; t <= GESTURES[name].length + (GESTURES[name].hold ? 6 : 0); t += 1 / 60)
      for (const [k, limit] of Object.entries(most)) {
        const v = at(name, t)[k as keyof OwlPose];
        assert.ok(Math.abs(v) <= limit, `${name} ${k} reaches ${v} at ${t.toFixed(2)}s`);
      }
});

test('nothing cuts a jump short', () => {
  for (const name of names) {
    let jumps = false;
    for (let t = 0; t < GESTURES[name].length; t += 0.02) jumps ||= at(name, t).lift > 0;
    if (jumps) assert.ok(GESTURES[name].locked, name);
  }
});

test('the head turns towards things and stops at its limit', () => {
  assert.ok(headFor(-200, 0).yaw < 0 && headFor(200, 0).yaw > 0);
  assert.ok(headFor(0, 200).pitch > 0 && headFor(0, -200).pitch < 0);
  assert.equal(headFor(-5000, 0).yaw, -23);
  assert.equal(headFor(5000, 0).yaw, 16);
});

test('touches are answered by place, and too many annoy it for a while', () => {
  assert.deepEqual([zoneAt(220, 150), zoneAt(220, 420), zoneAt(480, 330), zoneAt(180, 600)], ['head', 'belly', 'wing', 'feet']);
  const taps = [0, 200, 400, 600, 800, 1000, 1200];
  assert.equal(owlReply('belly', taps.slice(0, 1), 0).gesture, 'laugh');
  assert.equal(owlReply('belly', taps.slice(0, 4), 600).gesture, 'startle');
  assert.equal(owlReply('belly', taps, 1200).gesture, 'grump');
  assert.equal(owlReply('belly', [...taps, 9000], 9000).gesture, 'laugh');
});
