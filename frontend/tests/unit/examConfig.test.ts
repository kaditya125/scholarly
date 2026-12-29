/**
 * The browser's exam rules against the server's, for every exam and every combination of answers.
 * The server validates what the browser offers, so a disagreement would be a form nobody can submit.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as server from '../../../backend-firestore/src/services/exam/onboardingConfig/index';
import {
  activeFields, findExam, searchExams, selectionSummary, settle, settleSubjects, structureProblem, subjectProblem, subjectsFor, targetDraft, targetProblem, targetText,
  type ExamConfig, type ExamSelections,
} from '../../src/lib/examConfig';
import { EXAM_CATALOG, personalizationFrom, resolveExamFromGoal } from '../../src/lib/examPersonalization';
import { profileCompletion } from '../../src/lib/onboardingOptions';

const load = (id: string) => JSON.parse(JSON.stringify(server.publicConfig(server.getExamConfig(id)!))) as ExamConfig;
const catalogue = server.examCatalogue() as any;

function combinations(c: ExamConfig): ExamSelections[] {
  let all: ExamSelections[] = [{}];
  for (const f of c.structure.fields) {
    const options = f.key === 'language2' ? f.options.slice(0, 4) : f.options;
    all = all.flatMap((sel) => (!f.when || Object.entries(f.when).every(([k, v]) => v.includes(sel[k])) ? options.map((o) => ({ ...sel, [f.key]: o.id })) : [sel]));
  }
  return all;
}

for (const { examId } of catalogue.exams) {
  test(`${examId}: the browser shows what the server accepts`, () => {
    const real = server.getExamConfig(examId)!;
    const c = load(examId);
    for (const sel of combinations(c)) {
      assert.deepEqual(settle(c, sel), server.cleanSelections(real, sel));
      assert.deepEqual(activeFields(c, sel).map((f) => f.key), server.activeFields(real, sel).map((f) => f.key));
      assert.deepEqual(subjectsFor(c, sel).map((s) => s.name), server.resolveSubjects(real, sel).map((s) => s.name));
      assert.equal(selectionSummary(c, sel), server.selectionLabels(real, sel).join(' · '));
      const { subjects } = settleSubjects(c, sel, []);
      assert.deepEqual(subjects, server.chosenSubjects(real, sel, []).map((s) => s.name));
      if (!c.maxSubjects && c.subjects.length && examId !== 'OLYMPIADS') assert.equal(subjectProblem(c, subjects), null);
    }
    assert.deepEqual(settle(c, {}), server.withDefaults(real, {}));
  });
}

test('changing the stage keeps the picks that still fit and names the ones that don’t', () => {
  const c = load('SSC_CGL');
  const tier2 = settle(c, { stage: 'tier-2', postGroup: 'accounts' });
  const picked = settleSubjects(c, tier2, []).subjects;
  assert.ok(picked.includes('Finance and Economics'));
  const tier1 = settle(c, { ...tier2, stage: 'tier-1' });
  assert.deepEqual(tier1, { stage: 'tier-1' });
  const after = settleSubjects(c, tier1, ['Quantitative Aptitude', 'Finance and Economics']);
  assert.deepEqual(after, { subjects: ['Quantitative Aptitude'], dropped: ['Finance and Economics'] });
});

test('a missing answer is asked for in the student’s words', () => {
  const c = load('CTET');
  assert.match(structureProblem(c, {})!, /choose one/i);
  assert.match(structureProblem(c, { ...settle(c, { paper: 'paper-1' }), language1: 'hindi', language2: 'hindi' })!, /must be different/);
});

test('CUET needs a choice and allows five', () => {
  const c = load('CUET');
  assert.match(subjectProblem(c, [])!, /at least one/);
  assert.match(subjectProblem(c, subjectsFor(c, {}).slice(0, 6).map((s) => s.name))!, /up to 5/);
});

test('search finds an exam by its name, short name, older name, body or category', () => {
  const ids = (q: string) => searchExams(catalogue, q).map((e) => e.examId);
  assert.deepEqual(ids('cgl'), ['SSC_CGL']);
  assert.ok(ids('neet').includes('NEET_UG'));
  assert.ok(ids('stet').includes('BIHAR_STET'));
  assert.ok(ids('banking').includes('IBPS_PO'));
  assert.deepEqual(ids('zzz'), []);
  assert.equal(ids('  ').length, catalogue.exams.length);
});

test('an older profile finds its exam by the name it stored', () => {
  assert.equal(findExam(catalogue, { goal: 'CTET / STET' })?.examId, 'CTET');
  assert.equal(findExam(catalogue, { targetExam: 'NEET' })?.examId, 'NEET_UG');
  assert.equal(findExam(catalogue, { goal: 'Class 10' })?.examId, 'SCHOOL');
  assert.equal(findExam(catalogue, { goal: 'My own exam' }), null);
});

test('a target is checked against its own exam and survives a round trip', () => {
  const neet = load('NEET_UG');
  assert.equal(targetProblem(neet, { kind: 'score', value: '650' }), null);
  assert.match(targetProblem(neet, { kind: 'score', value: '721' })!, /720/);
  assert.match(targetProblem(neet, { kind: 'rank', value: '1.5' })!, /whole number/);
  assert.match(targetProblem(neet, { kind: 'score', value: '95abc' })!, /digits/);
  assert.equal(targetProblem(neet, { kind: '', value: '' }), null);
  const cbse = load('SCHOOL');
  assert.equal(targetText(cbse, { kind: 'score', value: '95' }), '95%');
  assert.match(targetProblem(cbse, { kind: 'score', value: '101' })!, /100/);
  for (const d of [{ kind: 'score', value: '650' }, { kind: 'rank', value: '500' }, { kind: 'qualify', value: '' }] as const) {
    assert.deepEqual(targetDraft({ target: targetText(neet, d), targetKind: d.kind }), d);
  }
});

test('a profile without a board or a target can still be complete', () => {
  assert.equal(profileCompletion({ goal: 'SSC CGL', subjects: ['English Comprehension'], preparationLevel: 'beginner', dailyStudyHours: 2, learningStyles: ['Step by step'], preferredLanguage: 'English' }), 100);
});

test('Test Center never swaps a student’s exam for another one', () => {
  const same: Record<string, string> = { JEE_MAIN: 'JEE Main', NEET_UG: 'NEET', UPSC_CSE: 'UPSC', BPSC_CCE: 'BPSC', STATE_PSC: 'State PSC', SSC_CGL: 'SSC CGL', SSC_CHSL: 'SSC CHSL', RRB_NTPC: 'Railway NTPC', IBPS_PO: 'Banking PO', BPSC_TRE: 'TRE Bihar', COLLEGE: 'UPSC' };
  for (const e of catalogue.exams) {
    const shown = resolveExamFromGoal(e.goal);
    assert.equal(shown, same[e.examId] ?? e.goal, e.examId);
    if (EXAM_CATALOG[shown]) continue;
    const c = load(e.examId);
    const cards = personalizationFrom(shown, c);
    assert.equal(cards.examId, e.examId);
    assert.ok(cards.subjectOptions.every((s) => c.subjects.some((x) => x.name === s.value)));
  }
});
