import { CompanionFacts, recommend, TopicFact } from '../../src/services/companion/companionBrain';
import { daysUntil, examDateOf, NO_EXAM_DATE } from '../../src/services/exam/examDate';

const NOW = Date.parse('2026-12-29T10:00:00+05:30');
const DAY = 86400000;
const weak: TopicFact = { topic: 'Percentage', subject: 'Quantitative Aptitude', accuracy: 35, answered: 20, confidence: 0.8, source: 'practice' };
const strong: TopicFact = { ...weak, topic: 'Analogy', subject: 'Reasoning', accuracy: 88 };
const facts = (over: Partial<CompanionFacts> = {}): CompanionFacts => ({
  now: NOW, goalLabel: 'SSC CGL', examId: 'SSC_CGL', examDate: NO_EXAM_DATE, weak: [], strong: [],
  attempts: [{ at: NOW - DAY, accuracy: 65 }], chapter: null, pyqOnTopic: null, papers: 24, ...over,
});
const date = (status: 'OFFICIAL' | 'TENTATIVE' | 'STUDENT', daysRemaining: number) => ({ status, daysRemaining, date: '2027-01-10', stage: 'Tier I', sourceUrl: null });

describe('what the companion suggests', () => {
  it('asks for the goal first, and claims nothing else', () => {
    expect(recommend(facts({ goalLabel: null, weak: [weak] })).map((r) => r.kind)).toEqual(['CHOOSE_GOAL']);
  });

  it('a weak topic comes with its evidence and only destinations that exist', () => {
    const [r] = recommend(facts({ weak: [weak] }));
    expect(r).toMatchObject({ kind: 'WEAK_TOPIC', topic: 'Percentage', reason: '35% on Percentage across 20 answered questions' });
    expect(r.actions.map((a) => a.label)).toEqual([`Practise ${r.topic}`, 'Revise with AI']); // no chapter, no known past questions

    const [full] = recommend(facts({ weak: [weak], pyqOnTopic: 120, chapter: { notebookId: 'ncert-c8-mathematics', sourceId: 's7', title: 'Comparing Quantities', book: 'Class 8', subject: 'Mathematics' } }));
    expect(full.actions[0]).toMatchObject({ kind: 'link', to: expect.stringContaining('/read?notebookId=ncert-c8-mathematics&sourceId=s7') });
    expect(full.actions).toHaveLength(3);
    expect(full.actions[0].label).toBe('Read “Comparing Quantities”');
    const [unnamed] = recommend(facts({ weak: [weak], chapter: { notebookId: 'n', sourceId: 's', title: 'Chapter 1 · Part 1', book: '', subject: '' } }));
    expect(unnamed.actions[0].label).toBe('Read about Percentage');
    expect(recommend(facts({ weak: [weak], pyqOnTopic: 2 }))[0].actions.some((a) => a.label === 'Past questions on it')).toBe(false);
  });

  it('never calls a tentative date certain, and says whose date it is', () => {
    const say = (s: 'OFFICIAL' | 'TENTATIVE' | 'STUDENT') => recommend(facts({ examDate: date(s, 12) }))[0];
    expect(say('OFFICIAL')).toMatchObject({ kind: 'EXAM_APPROACHING', priority: 95 });
    say('TENTATIVE').speech.forEach((t) => expect(t).toMatch(/may be.*tentative/));
    say('STUDENT').speech.forEach((t) => expect(t).toMatch(/you set|your own/i));
    expect(recommend(facts({ examDate: date('OFFICIAL', 120) })).some((r) => r.kind === 'EXAM_APPROACHING')).toBe(false);
  });

  it('two hard tests in a row lead to a smaller task, before the weak topic', () => {
    const list = recommend(facts({ weak: [weak], attempts: [{ at: NOW - 3600000, accuracy: 20 }, { at: NOW - 7200000, accuracy: 30 }] }));
    expect(list[0]).toMatchObject({ kind: 'SMALLER_STEP', actions: [expect.objectContaining({ count: 5, topic: 'Percentage' })] });
    expect(list[1].kind).toBe('WEAK_TOPIC');
  });

  it('good results in a row lead to harder questions, one good result does not', () => {
    const good = [1, 2, 3].map((d) => ({ at: NOW - d * DAY, accuracy: 85 }));
    expect(recommend(facts({ strong: [strong], attempts: good }))[0].kind).toBe('STRETCH');
    expect(recommend(facts({ strong: [strong], attempts: good.slice(0, 1) }))[0].kind).toBe('NEXT_STEP');
  });

  it('welcomes back after a gap, without blame', () => {
    const [r] = recommend(facts({ attempts: [{ at: NOW - 9 * DAY, accuracy: 60 }] }));
    expect(r.kind).toBe('WELCOME_BACK');
    r.speech.forEach((s) => expect(s).not.toMatch(/should have|disappoint|missed|behind|streak/i));
  });

  it('knows nothing about a new student and says so', () => {
    expect(recommend(facts({ attempts: [] }))[0].kind).toBe('FIRST_EVIDENCE');
  });

  it('every suggestion carries a reason, an action, a pause and an end', () => {
    const all = [facts({ weak: [weak], examDate: date('STUDENT', 3) }), facts({ goalLabel: null }), facts(), facts({ attempts: [] })].flatMap(recommend);
    for (const r of all) {
      expect(r.reason).toBeTruthy();
      expect(r.speech.length).toBeGreaterThan(0);
      expect(r.actions.length).toBeGreaterThan(0);
      expect(r.cooldownHours).toBeGreaterThan(0);
      expect(r.expiresAt).toBeGreaterThan(NOW);
    }
  });
});

describe('exam dates', () => {
  const notice = (over: object = {}): any => ({
    cycleId: '2027', sourceUrl: 'https://ssc.gov.in/notices/cgl-2027.pdf', sourceDocumentHash: 'a'.repeat(64),
    importantDates: { examStagesDates: [{ stageId: 't1', stageName: 'Tier I', startDate: '2027-01-10' }, { stageId: 't2', stageName: 'Tier II', startDate: '2027-03-01' }] }, ...over,
  });

  it('is official only with the notice itself on file', () => {
    expect(examDateOf({ notification: notice(), now: NOW })).toMatchObject({ status: 'OFFICIAL', daysRemaining: 12, stage: 'Tier I' });
    expect(examDateOf({ notification: notice({ sourceDocumentHash: '' }), now: NOW })).toMatchObject({ status: 'TENTATIVE', sourceUrl: null });
    expect(examDateOf({ notification: notice({ sourceUrl: 'https://ssc.gov.in' }), now: NOW }).status).toBe('TENTATIVE');
  });

  it('ignores another cycle and dates already past', () => {
    expect(examDateOf({ notification: notice(), targetYear: '2028', now: NOW }).status).toBe('NONE');
    const past = notice({ importantDates: { examStagesDates: [{ stageId: 't1', stageName: 'Tier I', startDate: '2026-09-15' }] } });
    expect(examDateOf({ notification: past, now: NOW }).status).toBe('NONE');
    expect(examDateOf({ notification: past, goalDate: '2027-02-01', now: NOW })).toMatchObject({ status: 'STUDENT', stage: null });
  });

  it('counts calendar days in India', () => {
    expect(daysUntil('2026-12-30', Date.parse('2026-12-29T23:59:00+05:30'))).toBe(1);
    expect(daysUntil('2026-12-29', Date.parse('2026-12-29T00:01:00+05:30'))).toBe(0);
    expect(daysUntil('soon', NOW)).toBeNull();
  });
});
