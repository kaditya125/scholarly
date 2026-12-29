/**
 * The exam configuration behind onboarding, Settings and the baseline: every listed exam, every
 * combination of structure answers a student can give.
 */
import {
  activeFields, chosenSubjects, cleanSelections, configForProfile, EXAM_CATEGORIES, EXAM_CONFIGURATIONS, examCatalogue, getExamConfig, matches, matchSubjects,
  missingFields, publicConfig, resolveSubjects, selectionsForProfile, withDefaults, type ExamConfiguration, type ExamSelections,
} from '../../src/services/exam/onboardingConfig';

/** Every goal the previous onboarding could have stored. */
const OLD_GOALS = [
  'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12', 'CBSE', 'ICSE', 'State Board', 'NEET', 'JEE Main', 'JEE Advanced', 'UPSC CSE', 'BPSC',
  'State PSC', 'SSC CGL', 'SSC CHSL', 'IBPS PO', 'SBI PO', 'RBI Grade B', 'RRB NTPC', 'CUET', 'Bihar TRE', 'CTET / STET', 'UGC NET', 'GATE', 'Olympiads', 'Foundation', 'College', 'Other',
];

/** Every complete set of answers. A field with many plain options (a subject list) still gets all of them. */
function combinations(c: ExamConfiguration): ExamSelections[] {
  let all: ExamSelections[] = [{}];
  for (const f of c.structure.fields) {
    // Two 26-language fields would multiply for nothing, so the second is sampled.
    const options = f.key === 'language2' ? f.options.slice(0, 4) : f.options;
    all = all.flatMap((sel) => (matches(f.when, sel) ? options.map((o) => ({ ...sel, [f.key]: o.id })) : [sel]));
  }
  return all;
}
const names = (id: string, sel: ExamSelections = {}) => {
  const c = getExamConfig(id)!;
  return resolveSubjects(c, withDefaults(c, sel)).map((s) => s.name);
};

describe('catalogue', () => {
  it('has unique ids and unambiguous names', () => {
    expect(new Set(EXAM_CONFIGURATIONS.map((c) => c.examId)).size).toBe(EXAM_CONFIGURATIONS.length);
    const owner = new Map<string, string>();
    for (const c of EXAM_CONFIGURATIONS) for (const n of new Set([c.examId, c.goal, c.shortName, c.examName, ...c.aliases].map((x) => x.toLowerCase()))) {
      expect([n, owner.get(n) ?? c.examId]).toEqual([n, c.examId]);
      owner.set(n, c.examId);
    }
  });

  it.each(OLD_GOALS)('still understands the stored goal "%s"', (goal) => expect(getExamConfig(goal)).not.toBeNull());
  it('does not guess at an exam it does not know', () => expect(getExamConfig('Some other exam')).toBeNull());
  it('gives every exam a listed category', () => {
    for (const e of examCatalogue().exams) expect(EXAM_CATEGORIES.map((c) => c.id)).toContain(e.category);
  });
});

describe.each(EXAM_CONFIGURATIONS.map((c) => [c.examId, c] as const))('%s', (_id, c) => {
  const combos = combinations(c);

  it('only refers to answers that exist, from earlier questions', () => {
    const earlier = new Map<string, Set<string>>();
    const check = (when?: Record<string, readonly string[]>) => {
      for (const [k, vs] of Object.entries(when ?? {})) for (const v of vs) expect([k, v, earlier.get(k)?.has(v)]).toEqual([k, v, true]);
    };
    for (const f of c.structure.fields) {
      check(f.when);
      f.options.forEach((o) => check(o.when));
      expect(new Set(f.options.map((o) => o.id)).size).toBe(f.options.length);
      if (f.defaultOption) expect(f.options.map((o) => o.id)).toContain(f.defaultOption);
      earlier.set(f.key, new Set(f.options.map((o) => o.id)));
    }
    c.subjects.forEach((s) => check(s.when));
    c.structure.stages.forEach((s) => { check(s.when); s.components.forEach((x) => check(x.when)); });
  });

  it('asks school questions only of school students', () => {
    const keys = c.structure.fields.map((f) => f.key);
    expect(c.onboarding.showBoardSelection).toBe(c.examId === 'SCHOOL');
    expect(c.onboarding.showStreamSelection).toBe(c.examId === 'SCHOOL');
    expect(keys.includes('board')).toBe(c.onboarding.showBoardSelection);
    expect(keys.includes('stream')).toBe(c.onboarding.showStreamSelection);
    expect(keys.includes('classLevel')).toBe(c.onboarding.showClassSelection);
  });

  it('offers valid subjects for every combination of answers', () => {
    for (const sel of combos) {
      const subjects = resolveSubjects(c, sel);
      expect(missingFields(c, sel)).toEqual([]);
      expect(cleanSelections(c, sel)).toEqual(sel);
      expect(new Set(subjects.map((s) => s.name)).size).toBe(subjects.length);
      if (!c.assessment.enabled) continue;
      expect(subjects.some((s) => s.assessable)).toBe(true);
      if (!c.maxSubjects) expect(c.examId === 'OLYMPIADS' || chosenSubjects(c, sel, []).some((s) => s.assessable)).toBe(true);
    }
  });

  it('marks qualifying parts and never preselects them', () => {
    for (const s of c.subjects) {
      if (s.role === 'qualifying') expect(s.preselect).toBe(false);
      if (!s.notAssessed) expect(s.topics.length).toBeGreaterThan(1);
      expect(new Set(s.topics).size).toBe(s.topics.length);
    }
  });

  it('says where its facts come from, and why when it has no baseline', () => {
    expect(['official', 'secondary', 'broad']).toContain(c.syllabus.status);
    if (c.syllabus.status !== 'official') expect(c.syllabus.note).toBeTruthy();
    if (!c.assessment.enabled) expect(c.assessment.reason).toBeTruthy();
    const open = JSON.stringify(publicConfig(c));
    expect(open).not.toMatch(/"bank"|bankSubjects|"style"/);
  });
});

describe('exam by exam', () => {
  it('SSC CGL follows the tier and post chosen', () => {
    const t1 = ['General Intelligence and Reasoning', 'General Awareness', 'Quantitative Aptitude', 'English Comprehension'];
    expect(names('SSC_CGL', { stage: 'tier-1' })).toEqual(t1);
    expect(names('SSC_CGL', { stage: 'tier-2' })).toEqual([...t1, 'Computer Knowledge']);
    expect(names('SSC_CGL', { stage: 'tier-2', postGroup: 'statistics' })).toContain('Statistics');
    expect(names('SSC_CGL', { stage: 'tier-2', postGroup: 'accounts' })).toContain('Finance and Economics');
    expect(activeFields(getExamConfig('SSC CGL')!, { stage: 'tier-1' }).map((f) => f.key)).toEqual(['stage']);
  });
  it('NEET and JEE keep their own three subjects', () => {
    expect(names('NEET')).toEqual(['Biology', 'Physics', 'Chemistry']);
    expect(names('JEE Main')).toEqual(['Physics', 'Chemistry', 'Mathematics']);
    expect(names('JEE Main', { paper: 'paper-2a' })).toEqual(['Mathematics', 'Aptitude Test', 'Drawing Test']);
  });
  it('UPSC separates CSAT, optional and written papers from GS', () => {
    expect(names('UPSC CSE', { stage: 'prelims' })).toContain('CSAT');
    expect(names('UPSC CSE', { stage: 'prelims' })).not.toContain('Essay');
    const c = getExamConfig('UPSC CSE')!;
    const mains = resolveSubjects(c, { stage: 'mains', optional: 'history' });
    expect(mains.find((s) => s.name === 'CSAT')).toBeUndefined();
    expect(mains.find((s) => s.name === 'Essay')?.assessable).toBe(false);
    expect(activeFields(c, { stage: 'prelims' }).map((f) => f.key)).toEqual(['stage']);
  });
  it('BPSC is its own exam, not a copy of UPSC', () => {
    expect(names('BPSC')).toContain('History of India and Bihar');
    expect(names('BPSC')).not.toContain('CSAT');
  });
  it('CTET, Bihar STET and Bihar TRE are three different exams', () => {
    expect(new Set(['CTET', 'STET', 'Bihar TRE'].map((g) => getExamConfig(g)!.examId)).size).toBe(3);
    const lang = { language1: 'english', language2: 'hindi' };
    expect(names('CTET', { paper: 'paper-1', ...lang })).toEqual(['Child Development and Pedagogy', 'Mathematics (Paper I)', 'Environmental Studies', 'Language I: English', 'Language II: Hindi']);
    expect(names('CTET', { paper: 'paper-2', group: 'social', ...lang })).not.toContain('Science');
    expect(names('Bihar TRE', { level: 'class-11-12', subjectSenior: 'physics' })).toEqual(['Physics', 'General Studies', 'Language']);
    expect(names('Bihar TRE', { level: 'class-1-5' })).toEqual(['General Studies', 'Language']);
  });
  it('Bihar STET follows BSEB’s notice: a subject of its own, then Art of Teaching and Other Skills', () => {
    const c = getExamConfig('Bihar STET')!;
    const cs = resolveSubjects(c, { paper: 'paper-2', subject2: 'computer-science' });
    expect(cs.map((s) => s.name)).toEqual(['Computer Science', 'Art of Teaching', 'Other Skills']);
    expect(cs[0].topics).toEqual(expect.arrayContaining(['Digital Logic', 'Theory of Computation', 'Artificial Intelligence']));
    expect(cs.every((s) => s.assessable)).toBe(true);
    const offered = (key: string) => c.structure.fields.find((f) => f.key === key)!.options.map((o) => o.label);
    expect(offered('subject1')).toHaveLength(16);
    expect(offered('subject2')).toHaveLength(29);
    expect(offered('subject2')).toEqual(expect.arrayContaining(['Commerce', 'Prakrit']));
    // Subjects BSEB doesn't set: a profile saved with one is asked again.
    const old = cleanSelections(c, { paper: 'paper-2', subject2: 'accountancy' });
    expect(old).toEqual({ paper: 'paper-2' });
    expect(missingFields(c, old).length).toBe(1);
    // The questions in these languages can't be checked, though the syllabus is held.
    const urdu = resolveSubjects(c, { paper: 'paper-1', subject1: 'urdu' })[0];
    expect(urdu.assessable).toBe(false);
    expect(urdu.topics.length).toBeGreaterThan(5);
  });
  it('Bihar TRE is one paper, and profiles saved with its old Prelims still work', () => {
    const c = getExamConfig('Bihar TRE')!;
    expect(c.structure.stages.map((s) => s.id)).toEqual(['written']);
    const saved = { level: 'class-11-12', subjectSenior: 'computer-science', stage: 'prelims' };
    const sel = cleanSelections(c, saved);
    expect(sel).toEqual({ level: 'class-11-12', subjectSenior: 'computer-science' });
    expect(missingFields(c, sel)).toEqual([]);
    for (const old of ['General Studies (Prelims)', 'General Studies (Mains)']) expect(matchSubjects(c, sel, [old])).toEqual({ kept: ['General Studies'], dropped: [] });
    expect(resolveSubjects(c, sel)[0].topics).toEqual(expect.arrayContaining(['Programming in C++', 'Operating Systems']));
  });
  it('IBPS PO and SBI PO differ where the exams differ', () => {
    expect(names('IBPS PO', { stage: 'prelims' })).toEqual(['English Language', 'Quantitative Aptitude', 'Reasoning Ability']);
    expect(names('SBI PO', { stage: 'mains' })).toContain('Computer Aptitude');
    expect(names('IBPS PO', { stage: 'mains' })).not.toContain('Computer Aptitude');
  });
});

describe('older profiles', () => {
  it('reads class, board and stream from the old flat fields', () => {
    const c = getExamConfig('Class 12')!;
    expect(selectionsForProfile(c, { goal: 'Class 12', board: 'CBSE', stream: 'PCM (Physics, Chemistry, Maths)' })).toEqual({ classLevel: 'class-12', board: 'cbse', stream: 'pcm' });
    expect(selectionsForProfile(c, { goal: 'ICSE', classLevel: 'Class 9' })).toEqual({ classLevel: 'class-9', board: 'icse-isc' });
  });
  it('maps old generic subject names onto the exam’s own', () => {
    const c = getExamConfig('SSC CGL')!;
    expect(matchSubjects(c, { stage: 'both' }, ['Mathematics', 'Reasoning', 'English', 'General Knowledge', 'Physics'])).toEqual({
      kept: ['General Intelligence and Reasoning', 'General Awareness', 'Quantitative Aptitude', 'English Comprehension'], dropped: ['Physics'],
    });
  });
  it('drops answers that stop applying', () => {
    expect(cleanSelections(getExamConfig('SSC CGL')!, { stage: 'tier-1', postGroup: 'accounts', board: 'cbse' })).toEqual({ stage: 'tier-1' });
  });
  it('finds the exam from any field a profile may have', () => {
    expect(configForProfile({ targetExam: 'NEET UG' })?.examId).toBe('NEET_UG');
    expect(configForProfile({ examId: 'CTET', goal: 'CTET / STET' })?.examId).toBe('CTET');
  });
});
