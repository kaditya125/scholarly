/** The Documents library picks books by subject name, so every subject onboarding saves must mean something to it. */
import { examCatalogue, getExamConfig, missingFields, resolveSubjects, withDefaults } from '../../src/services/exam/onboardingConfig';
import { resolveScope } from '../../src/services/library/libraryScope';

const everySelection = (examId: string): Record<string, string>[] => {
  const c = getExamConfig(examId)!;
  const first = c.structure.fields[0];
  return (first ? first.options : [null]).map((o) => {
    let sel: Record<string, string> = withDefaults(c, o ? { [first.key]: o.id } : {});
    for (let gaps = missingFields(c, sel); gaps.length; gaps = missingFields(c, sel)) {
      sel = withDefaults(c, { ...sel, [gaps[0].key]: gaps[0].options[gaps[0].key === 'language2' ? 1 : 0].id });
    }
    return sel;
  });
};

const examIds: string[] = examCatalogue().exams.map((e) => e.examId);
it.each(examIds)('%s: finishing onboarding never empties the library', (examId: string) => {
  const c = getExamConfig(examId)!;
  for (const selections of everySelection(examId)) {
    const subjects = resolveSubjects(c, selections).map((s: any) => s.name);
    const books = (chosen: string[]) => resolveScope({ goal: c.goal, targetExam: c.goal, subjects: chosen }, null).bookRules.length;
    if (subjects.length && books([]) > 0) expect([selections, subjects, books(subjects) > 0]).toEqual([selections, subjects, true]);
  }
});

it('CTET’s two languages each bring their own books', () => {
  const books = resolveScope({ goal: 'CTET', subjects: ['Language I: English', 'Language II: Hindi'] }, null).bookRules.map((r) => r.book);
  expect(books).toEqual(['English', 'Hindi']);
});
