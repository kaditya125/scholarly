import test from 'node:test';
import assert from 'node:assert/strict';
import { heroCopy, holdings } from '../../src/lib/companion/heroCopy';

const library = (over: any = {}): any => ({ scope: { status: 'EXAM', label: 'NEET', subjects: [] }, books: Array(12).fill({}), papers: { total: 26 }, degraded: [], ...over });
const rec = (kind: string): any => ({ kind });
const date = (status: string): any => ({ examDate: { status, daysRemaining: 12 } });

test('names the student’s own exam and only counts what is there', () => {
  assert.equal(heroCopy(library(), undefined, undefined).line, '12 books and 26 past papers for NEET.');
  assert.equal(holdings(1, 0), '1 book');
  assert.match(heroCopy(library({ books: [], papers: { total: 0 } }), undefined, undefined).line, /not here yet/);
  assert.match(heroCopy(library({ books: [], papers: { total: 0 }, degraded: ['books'] }), undefined, undefined).line, /could not be loaded/);
  assert.match(heroCopy(library({ scope: { status: 'UNSET', label: null } }), undefined, undefined).line, /Choose your exam/);
});

test('counts down only to a date that is official or the student’s own', () => {
  assert.equal(heroCopy(library(), date('OFFICIAL'), rec('EXAM_APPROACHING')).title, '12 days to NEET');
  assert.equal(heroCopy(library(), date('STUDENT'), rec('EXAM_APPROACHING')).title, '12 days to NEET');
  assert.doesNotMatch(heroCopy(library(), date('TENTATIVE'), rec('EXAM_APPROACHING')).title, /days/);
});
