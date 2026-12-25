import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeCurvedSheetVertices,
  TURN_PAGE_W,
  TURN_STRIPS,
} from '../../src/features/student-passport/utils/curvedPageTurn.ts';

test('computeCurvedSheetVertices stays pinned to spine with smooth non-flat curvature mid-turn', () => {
  const start = computeCurvedSheetVertices(0);
  const lifting = computeCurvedSheetVertices(0.18);
  const mid = computeCurvedSheetVertices(0.45);
  const end = computeCurvedSheetVertices(1);

  assert.equal(start.length, TURN_STRIPS + 1);
  // Spine vertex (index 0) never detaches
  for (const state of [start, lifting, mid, end]) {
    assert.equal(state[0].x, 0);
    assert.equal(state[0].z, 0);
    for (const v of state) {
      assert.ok(Number.isFinite(v.x) && Number.isFinite(v.z) && Number.isFinite(v.scale));
    }
  }

  // Flat endpoints on right (+W) and left (-W)
  assert.ok(Math.abs(start[TURN_STRIPS].x - TURN_PAGE_W) < 0.01);
  assert.ok(Math.abs(start[TURN_STRIPS].z) < 0.01);
  assert.ok(Math.abs(end[TURN_STRIPS].x + TURN_PAGE_W) < 0.01);
  assert.ok(Math.abs(end[TURN_STRIPS].z) < 0.01);

  // Stage 1 lifting: outer strips lift higher than inner strips
  assert.ok(lifting[TURN_STRIPS].z > lifting[4].z * 3, 'outer edge should peel ahead of inner spine');

  // Stage 2 bending: tangent angle varies across sheet (never a flat rigid rectangle)
  const thetaSpan = Math.abs(mid[TURN_STRIPS].theta - mid[2].theta);
  assert.ok(thetaSpan > 0.08, `expected noticeable curvature mid-turn, got span ${thetaSpan}`);
});
