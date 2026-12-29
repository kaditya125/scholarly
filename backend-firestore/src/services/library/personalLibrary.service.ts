import { db } from '../../config/firebase';
import { bookLibraryService, BookSummary } from '../bookLibrary.service';
import { detectExamId } from '../pyq/examIndex';
import { userProfileService } from '../userProfile.service';
import { searchService } from '../search/search.service';
import { logger } from '../../utils/logger';
import {
  filterPapers, LibraryScope, newestFirst, PaperFilter, PaperLike, paperSubjectsFor, resolveScope, ruleFor, ScopeProfile,
} from './libraryScope';

/** What a paper's card shows. The registry's audit fields are most of each record and stay here. */
const PAPER_FIELDS = [
  'sourceId', 'examId', 'examName', 'year', 'session', 'paper', 'shift', 'subject', 'language', 'authority',
  'documentType', 'availabilityStatus',
] as const;
export type LibraryPaper = PaperLike & { sourceId: string };

export interface LibraryBook extends BookSummary {
  serves?: string;
  foundation?: boolean;
}

const PAPERS_TTL_MS = 30 * 60 * 1000;
const MAX_PAGE = 48;

const facet = <K extends string | number>(papers: LibraryPaper[], of: (p: LibraryPaper) => K | undefined) => {
  const count = new Map<K, number>();
  for (const p of papers) {
    const k = of(p);
    if (k) count.set(k, (count.get(k) ?? 0) + 1);
  }
  return [...count].map(([value, n]) => ({ value, count: n }));
};

export class PersonalLibraryService {
  // In this process rather than Redis: the shared tier is at its quota, and this is a small list
  private papers = new Map<string, { list: Promise<LibraryPaper[]>; until: number }>();

  /** The exam is always read from the student's own profile, never taken from the request. */
  async scopeOf(userId: string, known?: ScopeProfile | null): Promise<LibraryScope> {
    const profile = known !== undefined ? known : ((await userProfileService.getProfile(userId)) as ScopeProfile | null);
    const goal = String(profile?.targetExam || profile?.goal || '').trim();
    let examId = goal ? await detectExamId(goal).catch(() => null) : null;
    if (!examId && /\bstet\b/i.test(goal)) examId = await detectExamId('STET').catch(() => null);
    // A bare "GATE" names no paper; only computer science papers are held, so only that choice resolves
    if (!examId && /^gate$/i.test(goal) && profile?.subjects?.some((s) => /computer/i.test(s))) {
      examId = await detectExamId('GATE CS').catch(() => null);
    }
    return resolveScope(profile, examId);
  }

  private examPapers(examId: string): Promise<LibraryPaper[]> {
    const hit = this.papers.get(examId);
    if (hit && hit.until > Date.now()) return hit.list;
    const list = db.collection('pyq_source_registry').where('examId', '==', examId).select(...PAPER_FIELDS).get()
      .then((snap) => snap.docs.map((d) => d.data() as LibraryPaper).filter((p) => p.availabilityStatus !== 'MISSING').sort(newestFirst));
    this.papers.set(examId, { list, until: Date.now() + PAPERS_TTL_MS });
    // A failed read must not be remembered as "no papers"
    list.catch(() => this.papers.delete(examId));
    return list;
  }

  async books(scope: LibraryScope): Promise<LibraryBook[]> {
    if (!scope.bookRules.length) return [];
    const all = await bookLibraryService.listBooks();
    return all.flatMap((b) => {
      const rule = ruleFor(b, scope);
      return rule ? [{ ...b, ...(rule.serves ? { serves: rule.serves } : {}), ...(rule.foundation ? { foundation: true } : {}) }] : [];
    });
  }

  private async relevantPapers(scope: LibraryScope) {
    const all = scope.examId ? await this.examPapers(scope.examId) : [];
    const available = facet(all, (p) => p.subject).map((f) => f.value);
    return { all, own: paperSubjectsFor(available, scope.subjects) };
  }

  async paperCount(scope: LibraryScope): Promise<number> {
    const { all, own } = await this.relevantPapers(scope);
    return filterPapers(all, {}, own).length;
  }

  /** Books, and what the papers can be filtered by. The papers themselves are paged. */
  async overview(userId: string) {
    const scope = await this.scopeOf(userId);
    const degraded: string[] = [];
    const [books, papers] = await Promise.all([
      this.books(scope).catch((e) => { logger.warn('[PersonalLibrary] books unavailable', { error: e?.message }); degraded.push('books'); return [] as LibraryBook[]; }),
      this.relevantPapers(scope).catch((e) => { logger.warn('[PersonalLibrary] papers unavailable', { error: e?.message }); degraded.push('papers'); return { all: [] as LibraryPaper[], own: null }; }),
    ]);
    const mine = filterPapers(papers.all, {}, papers.own);
    const { bookRules, ...publicScope } = scope;
    return {
      scope: publicScope,
      books,
      papers: {
        total: mine.length,
        /** Other subjects of the same exam, which the student can still choose to see. */
        otherSubjects: papers.own ? papers.all.length - mine.length : 0,
        years: facet(mine, (p) => p.year).sort((a, b) => b.value - a.value),
        subjects: facet(papers.all, (p) => p.subject).sort((a, b) => a.value.localeCompare(b.value)),
        languages: facet(mine, (p) => p.language),
      },
      degraded,
    };
  }

  /** Chapters on a topic, from this student's own books only. */
  async chapters(userId: string, query: string, limit = 12) {
    const inLibrary = new Set((await this.books(await this.scopeOf(userId))).map((b) => b.notebookId));
    if (!inLibrary.size) return [];
    // Asks for more than it shows, because hits from other exams' books are dropped
    const hits = await searchService.search(userId, query, { types: ['chapter'], limit: 60 });
    return hits
      .filter((h) => h.notebookId && h.sourceId && inLibrary.has(h.notebookId))
      .slice(0, limit)
      .map((h) => ({ notebookId: h.notebookId!, sourceId: h.sourceId!, title: h.title, book: h.bookName || h.subtitle || '', subject: h.subject || '' }));
  }

  async papersPage(userId: string, filter: PaperFilter, page: number, pageSize: number) {
    const scope = await this.scopeOf(userId);
    const { all, own } = await this.relevantPapers(scope);
    const found = filterPapers(all, filter, own);
    const size = Math.min(Math.max(pageSize, 1), MAX_PAGE);
    const at = Math.max(page, 1);
    return {
      examId: scope.examId,
      total: found.length,
      page: at,
      pageSize: size,
      hasMore: at * size < found.length,
      papers: found.slice((at - 1) * size, at * size),
    };
  }
}

export const personalLibraryService = new PersonalLibraryService();
