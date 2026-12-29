import { filterPapers, newestFirst, paperSubjectsFor, resolveScope, ruleFor } from '../../src/services/library/libraryScope';

const book = (subject: string, n: number) => ({ subject, className: `Class ${n}` });
/** Every kind of book the live catalogue holds. */
const CATALOGUE = [
  ...['English', 'Hindi', 'Mathematics', 'EVS'].map((s) => book(s, 5)),
  ...[6, 7, 8, 9, 10].flatMap((n) => ['English', 'Hindi', 'Mathematics', 'Science', 'Social Science'].map((s) => book(s, n))),
  book('Sanskrit', 6),
  ...[11, 12].flatMap((n) => ['Physics', 'Chemistry', 'Biology', 'Mathematics', 'History', 'Geography', 'Political Science', 'Economics', 'English', 'Hindi'].map((s) => book(s, n))),
];
const shelf = (profile: Parameters<typeof resolveScope>[0], examId: string | null = null) => {
  const scope = resolveScope(profile, examId);
  return { scope, books: CATALOGUE.filter((b) => ruleFor(b, scope)).map((b) => `${b.subject} ${b.className.slice(6)}`) };
};

describe('a library holds only what fits the student', () => {
  it('NEET: physics, chemistry and biology of class 11 and 12, nothing else', () => {
    const { scope, books } = shelf({ targetExam: 'NEET' }, 'NEET_UG');
    expect(scope.status).toBe('EXAM');
    expect(books.sort()).toEqual(['Biology 11', 'Biology 12', 'Chemistry 11', 'Chemistry 12', 'Physics 11', 'Physics 12']);
  });

  it('SSC CGL: no JEE physics, no NEET biology, no school literature', () => {
    const { books, scope } = shelf({ targetExam: 'SSC CGL' }, 'SSC_CGL');
    expect(books.some((b) => /Physics|Chemistry|Biology|English|Hindi| 11| 12| 5/.test(b))).toBe(false);
    expect(books).toContain('Mathematics 10');
    expect(ruleFor(book('Mathematics', 10), scope)).toMatchObject({ serves: 'Quantitative Aptitude', foundation: true });
  });

  it.each(['SSC_CGL', 'ssc-cgl', 'SSC CHSL', 'RRB NTPC'])('reads "%s" whatever way it is written', (targetExam) => {
    expect(shelf({ targetExam }).books).toContain('Social Science 9');
  });

  it('JEE has mathematics where NEET has biology', () => {
    const { books } = shelf({ targetExam: 'JEE Main' }, 'JEE_MAIN');
    expect(books).toContain('Mathematics 12');
    expect(books).not.toContain('Biology 12');
  });

  it('UPSC and Bihar PSC get the humanities; Bihar TRE is a teaching exam, not BPSC CCE', () => {
    expect(shelf({ targetExam: 'UPSC CSE' }).books).toContain('Political Science 11');
    expect(shelf({ targetExam: 'UPSC CSE' }).books).not.toContain('Physics 11');
    expect(shelf({ targetExam: 'Bihar TRE', subjects: ['Physics'] }).books).toContain('Physics 11');
  });

  it('chosen subjects narrow it further', () => {
    expect(shelf({ targetExam: 'NEET', subjects: ['Biology'] }).books).toEqual(['Biology 11', 'Biology 12']);
    // Reasoning has no textbook, so there is none to show, rather than all of them
    expect(shelf({ targetExam: 'SSC CGL', subjects: ['Reasoning'] }).books).toEqual([]);
  });

  it('a school class gets that class only', () => {
    const { scope, books } = shelf({ goal: 'Class 10' });
    expect(scope.status).toBe('CLASS');
    expect(books.every((b) => b.endsWith(' 10'))).toBe(true);
    expect(shelf({ goal: 'CBSE', classLevel: 'Class 8' }).scope.label).toBe('Class 8');
    expect(shelf({ goal: 'Class 12', stream: 'Commerce' }).books).toEqual(expect.arrayContaining(['Economics 12', 'Mathematics 12']));
    expect(shelf({ goal: 'Class 12', stream: 'Commerce' }).books).not.toContain('Biology 12');
  });

  it('an exam the catalogue does not serve gets no books, and an unknown goal gets nothing at random', () => {
    expect(shelf({ targetExam: 'UGC NET' }, 'UGC_NET').books).toEqual([]);
    expect(shelf({ targetExam: 'UGC NET' }, 'UGC_NET').scope.status).toBe('EXAM');
    expect(shelf(null)).toMatchObject({ scope: { status: 'UNSET' }, books: [] });
    expect(shelf({ goal: 'Other' }).scope.status).toBe('UNSET');
    expect(shelf({ goal: 'College', subjects: ['Economics'] })).toMatchObject({ scope: { status: 'SUBJECTS' } });
  });
});

describe('past papers', () => {
  const p = (over: object) => ({ examId: 'UGC_NET', year: 2018, subject: 'Hindi', language: 'en', availabilityStatus: 'AVAILABLE', ...over });
  const available = ['General Paper on Teaching & Research Aptitude', 'Sociology', 'Computer Science and Applications', 'Hindi'];

  it('keeps the student’s own subject and the paper everybody sits', () => {
    expect(paperSubjectsFor(available, ['Computer Science'])).toEqual([available[0], available[2]]);
    expect(paperSubjectsFor(available, ['Reasoning'])).toBeNull();
    expect(paperSubjectsFor([], ['Physics'])).toBeNull();
  });

  it('filters by subject, year and words, and never shows a missing paper', () => {
    const papers = [p({}), p({ subject: 'Sociology' }), p({ year: 2016 }), p({ availabilityStatus: 'MISSING' }), p({ subject: undefined })];
    expect(filterPapers(papers, {}, ['Hindi'])).toHaveLength(3); // a paper with no subject is for everyone
    expect(filterPapers(papers, { subject: 'Sociology' }, ['Hindi'])).toHaveLength(1);
    expect(filterPapers(papers, { q: 'ugc net 2016' }, null)).toHaveLength(1);
  });

  it('sorts newest first, and shift 2 before shift 10', () => {
    const list = [p({ year: 2019, shift: 'Shift 10' }), p({ year: 2019, shift: 'Shift 2' }), p({ year: 2024 })].sort(newestFirst);
    expect(list.map((x: any) => x.shift ?? x.year)).toEqual([2024, 'Shift 2', 'Shift 10']);
  });
});
