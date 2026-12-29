import type { CompanionBrief, LibraryOverview, Recommendation } from '../api/library';

const some = (n: number, one: string) => `${n.toLocaleString('en-IN')} ${one}${n === 1 ? '' : 's'}`;

/** What the library really holds, in words: "10 books and 24 past papers". */
export function holdings(books: number, papers: number): string {
  return [books && some(books, 'book'), papers && some(papers, 'past paper')].filter(Boolean).join(' and ');
}

/**
 * The headline of the Documents page. It follows the student's own situation, and only says what is
 * known: a day count needs a date from the official notice or from the student.
 */
export function heroCopy(library: LibraryOverview, brief: CompanionBrief | undefined, top: Recommendation | undefined): { title: string; line: string } {
  const { scope, books, papers, degraded } = library;
  if (scope.status === 'UNSET') return { title: 'Everything you need to move ahead', line: 'Choose your exam or class, and this page fills with the books and papers that belong to it.' };
  const name = scope.label ?? 'your subjects';
  const has = holdings(books.length, papers.total);
  const line = has ? `${has} for ${name}.` : degraded.length ? 'Part of your library could not be loaded just now.' : `Books and papers for ${name} are not here yet. Your own notes are, and AI Chat can teach any topic.`;
  const date = brief?.examDate;
  if (top?.kind === 'EXAM_APPROACHING' && date?.daysRemaining != null && (date.status === 'OFFICIAL' || date.status === 'STUDENT') && date.daysRemaining > 0) {
    return { title: `${some(date.daysRemaining, 'day')} to ${name}`, line };
  }
  if (top?.kind === 'WELCOME_BACK') return { title: 'Welcome back. Start small today', line };
  if (top?.kind === 'WEAK_TOPIC' || top?.kind === 'STRETCH') return { title: 'Your next breakthrough starts here', line };
  return { title: 'Everything you need to move ahead', line };
}
