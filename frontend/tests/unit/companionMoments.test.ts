import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stepHint } from '../../src/lib/companionMoments';

test('step cards are pointed at, then acted out or congratulated', () => {
  assert.deepEqual(stepHint('profile', false, 'Point_Down'), ['Point_Down', 'Nod_Yes']);
  assert.deepEqual(stepHint('chat', false, 'Point_Down_Right'), ['Point_Down_Right', 'Wave_Greeting']);
  assert.deepEqual(stepHint('chat', true, 'Point_Down_Right'), ['Point_Down_Right', 'Thumbs_Up']);
  assert.deepEqual(stepHint('unknown', false, 'Point_Down_Right'), ['Point_Down_Right', 'Smile']);
});
