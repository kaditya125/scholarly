import test from 'node:test';
import assert from 'node:assert/strict';
import { GESTURES, REST, headFor, idleGesture, owlReply, type OwlGesture, type OwlPose } from '../../src/lib/owlMotion';

const names = Object.keys(GESTURES) as OwlGesture[];
const at = (name: OwlGesture, t: number): OwlPose => ({ ...REST, ...GESTURES[name].at(t) });

test('every gesture starts and ends at rest, unless it is held or flies in', () => {
  for (const name of names) {
    const g = GESTURES[name];
    const ends = [name === 'arrive' ? [] : [0], g.hold ? [] : [g.length]].flat();
    for (const t of ends)
      for (const [k, v] of Object.entries(at(name, t))) assert.ok(Math.abs(v) < 0.5, `${name} ${k} is ${v} at ${t}s`);
  }
});

// Wings may add up past 1: the model stops them at fully spread
test('joints stay in a range the feathers can cover', () => {
  const most: Partial<Record<keyof OwlPose, number>> = {
    yaw: 80, pitch: 28, roll: 30, neck: 3.5, lean: 20, crouch: 6, lift: 31, puff: 1.01, openL: 1.8, openR: 1.8, raiseL: 108, raiseR: 108,
    wristL: 45, wristR: 45, lidU: 1.01, lidL: 1.01, wink: 1.01, beak: 1.1, brow: 1.01, browTilt: 1.01, cheek: 1.01, tuft: 1.3, pupil: 0.5,
  };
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
  assert.equal(headFor(-5000, 0).yaw, -62);
  assert.equal(headFor(5000, 0).yaw, 52);
});

test('touches are answered by place, and too many annoy it for a while', () => {
  assert.equal(owlReply('head', [0], 0).gesture, 'petted');
  const taps = [0, 200, 400, 600, 800, 1000, 1200];
  assert.equal(owlReply('belly', taps.slice(0, 1), 0).gesture, 'laugh');
  assert.equal(owlReply('belly', taps.slice(0, 4), 600).gesture, 'startle');
  assert.equal(owlReply('belly', taps, 1200).gesture, 'grump');
  assert.equal(owlReply('belly', [...taps, 12000], 12000).gesture, 'laugh');
});

test('left alone it picks only things that fit standing still', () => {
  const picked = new Set(Array.from({ length: 101 }, (_, i) => idleGesture(i / 100)));
  assert.ok(picked.size >= 6);
  for (const g of picked) assert.ok(!GESTURES[g].locked && !GESTURES[g].hold, g);
});
