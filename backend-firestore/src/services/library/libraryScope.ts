/**
 * What belongs in one student's library.
 *
 * Pure rules, no I/O: the student's own profile in, and out comes which curriculum books and which
 * past papers are relevant. Everything the Documents page shows goes through here on the server, so
 * a document outside the scope is never sent, rather than sent and hidden.
 *
 * The only books Sadhya holds are NCERT textbooks (Class 5-12). No exam-specific book exists in the
 * catalogue, so each exam maps to the NCERT classes and subjects its syllabus really builds on, and
 * books used that way are marked `foundation`: the page can say what they are instead of passing a
 * school book off as an exam book. An exam nothing in the catalogue serves (UGC NET, GATE) gets no
 * books, which is the honest answer.
 */

export type ScopeStatus = 'EXAM' | 'CLASS' | 'SUBJECTS' | 'UNSET';

export interface ScopeProfile {
  goal?: string;
  targetExam?: string;
  targetYear?: string;
  classLevel?: string;
  stream?: string;
  subjects?: string[];
}

export interface BookRule {
  /** Subject as the catalogue names it ("Social Science"). */
  book: string;
  from: number;
  to: number;
  /** The exam's own name for what this book helps with ("General Awareness"). */
  serves?: string;
  /** A school textbook used to build the basics, not the exam's own syllabus book. */
  foundation?: boolean;
}

export interface LibraryScope {
  status: ScopeStatus;
  /** How the student named it: "SSC CGL", "Class 10". */
  label: string | null;
  examId: string | null;
  targetYear: string | null;
  subjects: string[];
  bookRules: BookRule[];
}

const rules = (books: string[], from: number, to: number, extra: Partial<BookRule> = {}): BookRule[] =>
  books.map((book) => ({ book, from, to, ...extra }));

const HUMANITIES = ['History', 'Geography', 'Political Science', 'Economics'];
const ALL_BOOKS = [
  'Physics', 'Chemistry', 'Biology', 'Science', 'Mathematics', ...HUMANITIES, 'Social Science',
  'English', 'Hindi', 'Sanskrit', 'EVS',
];

/** First match wins, so a specific exam must come before its family. */
const EXAM_BOOKS: [RegExp, BookRule[]][] = [
  [/\bneet\b/, rules(['Physics', 'Chemistry', 'Biology'], 11, 12)],
  [/\bjee\b/, rules(['Physics', 'Chemistry', 'Mathematics'], 11, 12)],
  // Teaching exams are set on the school books themselves
  [/\b(tre|stet|ctet|tet)\b/, rules(['Mathematics', 'Science', 'Social Science', 'English', 'Hindi', 'Sanskrit', 'Physics', 'Chemistry', 'Biology', ...HUMANITIES], 6, 12)],
  [/\b(upsc|bpsc|psc)\b/, [
    ...rules(HUMANITIES, 11, 12, { serves: 'General Studies' }),
    ...rules(['Social Science', 'Science'], 6, 10, { serves: 'General Studies', foundation: true }),
  ]],
  [/\b(ssc|rrb|ntpc|railways?)\b/, [
    ...rules(['Mathematics'], 8, 10, { serves: 'Quantitative Aptitude', foundation: true }),
    ...rules(['Science', 'Social Science'], 8, 10, { serves: 'General Awareness', foundation: true }),
  ]],
  [/\brbi\b/, [
    ...rules(['Economics'], 11, 12, { serves: 'Economic and Social Issues', foundation: true }),
    ...rules(['Mathematics'], 8, 10, { serves: 'Quantitative Aptitude', foundation: true }),
  ]],
  [/\b(ibps|sbi|bank(ing)?)\b/, rules(['Mathematics'], 8, 10, { serves: 'Quantitative Aptitude', foundation: true })],
  [/\bcuet\b/, rules(ALL_BOOKS, 12, 12)],
  // Set on subjects no book in the catalogue covers
  [/\b(ugc|gate|isro|drdo|nielit|nic)\b/, []],
];

/** Which catalogue subjects a subject from the student's profile stands for. */
const SUBJECT_BOOKS: [RegExp, string[]][] = [
  [/quant|math|arith|^data (analysis|interpretation)/i, ['Mathematics']],
  [/^physics/i, ['Physics', 'Science']],
  [/^chemistry/i, ['Chemistry', 'Science']],
  [/^biology|botany|zoology/i, ['Biology', 'Science']],
  [/^(general )?science/i, ['Science', 'Physics', 'Chemistry', 'Biology']],
  [/^social (science|studies)/i, ['Social Science', ...HUMANITIES]],
  [/^history/i, ['History', 'Social Science']],
  [/^geography/i, ['Geography', 'Social Science']],
  [/polit|civics|polity/i, ['Political Science', 'Social Science']],
  [/^econom/i, ['Economics', 'Social Science']],
  [/general (knowledge|awareness|studies)|^gk$/i, ['Science', 'Social Science']],
  // Bihar STET's twenty questions on general knowledge, environment, arithmetic and reasoning
  [/^other skills$/i, ['Mathematics', 'Science', 'Social Science']],
  [/^(language i{1,2}: )?english/i, ['English']],
  [/^(language i{1,2}: )?hindi/i, ['Hindi']],
  [/^sanskrit/i, ['Sanskrit']],
  [/environment|^evs/i, ['EVS']],
];

export function booksForSubject(subject: string): string[] {
  const hit = SUBJECT_BOOKS.find(([re]) => re.test(subject.trim()));
  return hit ? hit[1] : [];
}

const STREAM_SUBJECTS: [RegExp, string[]][] = [
  [/^PCB/i, ['Physics', 'Chemistry', 'Biology', 'English']],
  [/^PCM/i, ['Physics', 'Chemistry', 'Mathematics', 'English']],
  [/^Science/i, ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'English']],
  [/^Commerce/i, ['Economics', 'Mathematics', 'English']],
  [/^Arts/i, ['History', 'Geography', 'Political Science', 'Economics', 'English', 'Hindi']],
];

const classOf = (s?: string) => {
  const m = s?.match(/\bclass\s*(\d{1,2})\b/i);
  return m ? Number(m[1]) : null;
};

/** Keeps only the rules one of the student's subjects needs. No subjects chosen means no narrowing. */
function narrow(list: BookRule[], subjects: string[]): BookRule[] {
  if (!subjects.length) return list;
  const wanted = new Set(subjects.flatMap(booksForSubject));
  return list.filter((r) => wanted.has(r.book));
}

/** `examId` is the canonical id the exam index resolved for the goal, or null when it knows none. */
export function resolveScope(profile: ScopeProfile | null, examId: string | null): LibraryScope {
  const goal = String(profile?.targetExam || profile?.goal || '').trim();
  const subjects = (profile?.subjects ?? []).map((s) => s.trim()).filter(Boolean);
  const base = { examId: null as string | null, targetYear: profile?.targetYear || null, subjects };

  const schoolClass = classOf(goal) ?? (/^(cbse|icse|state board)$/i.test(goal) || !goal ? classOf(profile?.classLevel) : null);
  if (schoolClass) {
    const chosen = subjects.length ? subjects : STREAM_SUBJECTS.find(([re]) => re.test(profile?.stream ?? ''))?.[1] ?? [];
    return { ...base, status: 'CLASS', label: `Class ${schoolClass}`, bookRules: narrow(rules(ALL_BOOKS, schoolClass, schoolClass), chosen) };
  }

  // Letters and digits split, so "SSC_CGL" and "ssc-cgl" read like "SSC CGL"
  const words = ` ${goal.toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
  const known = EXAM_BOOKS.find(([re]) => re.test(words));
  if (goal && (known || examId)) {
    const stream = /\bcuet\b/.test(words) && !subjects.length ? STREAM_SUBJECTS.find(([re]) => re.test(profile?.stream ?? ''))?.[1] ?? [] : [];
    return { ...base, status: 'EXAM', label: goal, examId, bookRules: narrow(known?.[1] ?? [], subjects.length ? subjects : stream) };
  }

  // "College", "Olympiads", "Other": no syllabus to go by, but the chosen subjects still say something
  if (subjects.length) {
    return { ...base, status: 'SUBJECTS', label: goal || null, bookRules: narrow(rules(ALL_BOOKS, 5, 12), subjects) };
  }
  return { ...base, status: 'UNSET', label: goal || null, bookRules: [] };
}

export interface CatalogueBook { subject: string; className?: string }

/** The rule that lets a book in, or null when it does not belong in this library. */
export function ruleFor(book: CatalogueBook, scope: LibraryScope): BookRule | null {
  const n = Number(book.className?.replace(/\D/g, '') || 0);
  return scope.bookRules.find((r) => r.book === book.subject && n >= r.from && n <= r.to) ?? null;
}

/* ── Past papers ────────────────────────────────────────────────────────────── */

export interface PaperLike {
  examId: string; year: number; session?: string; shift?: string; paper?: string;
  subject?: string; language?: string; documentType?: string; availabilityStatus?: string;
  sourceName?: string; authority?: string; examName?: string;
}

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter((w) => w.length > 2 && w !== 'and');
const COMMON_PAPER = /general (paper|studies)|teaching (&|and) research|aptitude/i;

/**
 * UGC NET alone has 902 papers in 27 subjects, and a student sits one of them. When the chosen
 * subjects name some of an exam's paper subjects, only those are relevant, plus papers everybody
 * sits. Null means the exam's papers are not split by subject, or the student's choice names none.
 */
export function paperSubjectsFor(available: string[], chosen: string[]): string[] | null {
  const own = available.filter((a) => chosen.some((c) => {
    const [x, y] = [words(a), words(c)];
    return y.length > 0 && y.every((w) => x.includes(w));
  }));
  if (!own.length) return null;
  return available.filter((a) => own.includes(a) || COMMON_PAPER.test(a));
}

export interface PaperFilter { year?: number; subject?: string; language?: string; q?: string }

export function filterPapers<T extends PaperLike>(papers: T[], filter: PaperFilter, relevantSubjects: string[] | null): T[] {
  const terms = (filter.q ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  return papers.filter((p) => {
    if (p.availabilityStatus === 'MISSING') return false;
    if (filter.year && p.year !== filter.year) return false;
    if (filter.language && p.language !== filter.language) return false;
    if (filter.subject) {
      if (p.subject !== filter.subject) return false;
    } else if (relevantSubjects && p.subject && !relevantSubjects.includes(p.subject)) return false;
    if (!terms.length) return true;
    const text = [p.examId.replace(/_/g, ' '), p.examName, p.year, p.session, p.shift, p.paper, p.subject].filter(Boolean).join(' ').toLowerCase();
    return terms.every((t) => text.includes(t));
  });
}

const paperKey = (p: PaperLike) => [p.subject, p.session, p.shift, p.paper].filter(Boolean).join(' ');
export const newestFirst = (a: PaperLike, b: PaperLike) =>
  (b.year || 0) - (a.year || 0) || paperKey(a).localeCompare(paperKey(b), undefined, { numeric: true });
