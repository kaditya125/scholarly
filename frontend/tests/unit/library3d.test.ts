import assert from 'node:assert/strict';
import test from 'node:test';
import { curriculumBook, examArchive, paperBooklet, personalJournal, subjectVolume } from '../../src/lib/library3d/bookSpec';
import { footAt, sample } from '../../src/lib/library3d/timeline';
import { beatAt, BODY, BOOK_AT, CHAPTERS, FACE, GAZE, HAND_L, HAND_R, HIPS, READING_LOOP, SEAT_TOP, STAND, stateAt, STEP_TOP, STEPS_L, STEPS_R } from '../../src/lib/library3d/libraryStory';

test('a document always gets the same book, and its real title', () => {
  const a = subjectVolume('Physics', 3, 30);
  assert.deepEqual(a, subjectVolume('Physics', 3, 30));
  assert.equal(a.title, 'Physics');
  assert.equal(a.footline, '3 books');
  assert.equal(subjectVolume('Sanskrit', 1, 4).footline, '1 book');
  assert.equal(curriculumBook({ notebookId: 'n', title: 'NCERT', bookName: 'Honeycomb', subject: 'English', className: 'Class 7', chapterCount: 10 }).title, 'Honeycomb');
});

test('each kind of document is its own kind of book', () => {
  assert.equal(personalJournal({ id: 'a', title: 'Notes', files: 0 }).kind, 'journal');
  assert.equal(examArchive('JEE Main', 420).kind, 'archive');
  assert.equal(paperBooklet({ sourceId: 'p', label: 'Shift 1' }).kind, 'booklet');
});

test('thickness follows the contents but stays a book', () => {
  assert.ok(subjectVolume('Hindi', 19, 215).size[2] > subjectVolume('Hindi', 1, 5).size[2]);
  assert.ok(examArchive('X', 100000).size[2] <= 0.36);
  assert.ok(personalJournal({ id: 'a', title: 't', files: 0 }).size[2] >= 0.1);
});

test('motion between keys never overshoots them', () => {
  const keys = [[0, 0], [1, 1], [1.2, 1], [3, 0.2]] as const;
  for (let t = -1; t < 4; t += 0.01) {
    const [v] = sample(keys, t);
    assert.ok(v >= 0 && v <= 1, `${v} at ${t}`);
  }
});

test('every track is in time order and of one width', () => {
  for (const track of [HIPS, BODY, GAZE, FACE, HAND_L, HAND_R, BOOK_AT])
    track.forEach((k, i) => {
      assert.equal(k.length, track[0].length);
      if (i) assert.ok(k[0] > track[i - 1][0]);
    });
});

test('a foot that stands does not slide, and one foot always stands', () => {
  const start = { x: STAND.x, y: 0, z: STAND.z, yaw: 0 };
  for (let t = 0; t < 14; t += 1 / 60) {
    const flying = [STEPS_L, STEPS_R].filter((steps) => steps.some((s) => t > s.from && t < s.to));
    assert.ok(flying.length < 2, `both feet in the air at ${t}`);
    for (const steps of [STEPS_L, STEPS_R]) {
      if (flying.includes(steps)) continue;
      const [a, b] = [footAt(start, steps, t), footAt(start, steps, t)];
      assert.deepEqual(a, b);
      assert.ok([0, STEP_TOP].includes(a.y));
    }
  }
  assert.ok(SEAT_TOP > STEP_TOP);
});

test('the story runs in order and then keeps reading', () => {
  assert.equal(stateAt(0), 'NOTICE_BOOKS');
  assert.equal(stateAt(8), 'CLIMB_BOOK_STACK');
  assert.equal(stateAt(99), 'READING_IDLE');
  assert.ok(CHAPTERS.every(([t], i) => !i || t > CHAPTERS[i - 1][0]));
  const seen = new Set<string>();
  for (let t = 0; t < 200; t += 0.25) {
    const { beat, at, read } = beatAt(t);
    seen.add(beat.state);
    assert.ok(at >= 0 && at < beat.seconds && read >= 0 && read <= 1);
  }
  for (const b of READING_LOOP) assert.ok(seen.has(b.state));
});
