/**
 * What a document looks like as a physical book. Everything is derived from the document's real title,
 * category and counts, so the same document always gets the same book.
 */
export type BookKind = 'textbook' | 'journal' | 'archive' | 'booklet';

export type Motif =
  | 'orbits' | 'lattice' | 'helix' | 'circles' | 'flask' | 'globe' | 'columns'
  | 'scales' | 'curve' | 'letter-a' | 'letter-hi' | 'leaf' | 'rays' | 'none';

export interface BookSpec {
  /** Stable identity: same key, same picture. */
  key: string;
  kind: BookKind;
  title: string;
  /** Small line above or below the title: class, authority, "19 books". */
  overline?: string;
  footline?: string;
  /** Cover cloth or leather, and the ink or foil printed on it. */
  color: string;
  foil: string;
  motif: Motif;
  /** Width, height and thickness; a tall textbook is 1.4 high. */
  size: [number, number, number];
  /** The document's real cover, printed on the front when it is known. */
  coverUrl?: string | null;
}

export const GOLD = '#d9b36a';
export const SILVER = '#cfd6df';
const CREAM = '#f1e7cf';

const SUBJECTS: Record<string, { color: string; foil: string; motif: Motif }> = {
  Physics: { color: '#1f3358', foil: SILVER, motif: 'orbits' },
  Chemistry: { color: '#1d5357', foil: GOLD, motif: 'lattice' },
  Biology: { color: '#2f5137', foil: GOLD, motif: 'helix' },
  Science: { color: '#27566b', foil: CREAM, motif: 'flask' },
  Mathematics: { color: '#2d2f52', foil: GOLD, motif: 'circles' },
  'Social Science': { color: '#8a4b2e', foil: CREAM, motif: 'globe' },
  History: { color: '#6b2b2b', foil: GOLD, motif: 'columns' },
  Geography: { color: '#3b5f56', foil: CREAM, motif: 'globe' },
  'Political Science': { color: '#4b3550', foil: GOLD, motif: 'scales' },
  Economics: { color: '#7a5a1e', foil: CREAM, motif: 'curve' },
  English: { color: '#7c3140', foil: CREAM, motif: 'letter-a' },
  Hindi: { color: '#a4512a', foil: CREAM, motif: 'letter-hi' },
  EVS: { color: '#5c7434', foil: CREAM, motif: 'leaf' },
};
/** Quiet bookbinding colours for everything without a subject of its own. */
const CLOTHS = ['#2f3e52', '#5a2f35', '#34513f', '#6a4c2a', '#443a5c', '#1f4a55', '#574a3a', '#3b3f46'];
const LEATHERS = ['#74283a', '#27397a', '#27583f', '#7a4120', '#54306a', '#1d5863'];

export const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h ^ (h >>> 13)) >>> 0;
};
const pick = <T,>(list: T[], seed: string) => list[hash(seed) % list.length];
/** More pages make a thicker book, but never a brick or a leaflet. */
const thickness = (count: number, perUnit: number, min: number, max: number) =>
  Math.min(max, min + Math.sqrt(Math.max(count, 0)) * perUnit);

/** Books of one subject come from the same dye lot, never from exactly the same hide. */
export function dye(hex: string, seed: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const a = (((hash(seed) % 5) - 2) * 8 * Math.PI) / 180; // -16 to +16 degrees round the colour wheel
  const [c, s] = [Math.cos(a), Math.sin(a) / Math.sqrt(3)];
  const third = (1 - c) / 3;
  const mix = (x: number, y: number, z: number) => Math.round(Math.min(255, Math.max(0, x * (c + third) + y * (third - s) + z * (third + s))));
  return `#${[mix(r, g, b), mix(g, b, r), mix(b, r, g)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

const subjectLook = (subject: string) => SUBJECTS[subject] ?? { color: pick(CLOTHS, subject), foil: GOLD, motif: 'rays' as Motif };

export function subjectVolume(subject: string, books: number, chapters: number): BookSpec {
  return {
    key: `subject:${subject}:${books}:${chapters}`,
    kind: 'textbook',
    title: subject,
    footline: `${books} ${books === 1 ? 'book' : 'books'}`,
    ...subjectLook(subject),
    size: [1, 1.36, thickness(chapters, 0.0125, 0.17, 0.34)],
  };
}

export function curriculumBook(b: { notebookId: string; title: string; bookName?: string; subject: string; className?: string; chapterCount: number }, coverUrl?: string | null): BookSpec {
  return {
    key: `book:${b.notebookId}:${coverUrl ? coverUrl.length : 0}`,
    kind: 'textbook',
    title: b.bookName || b.title,
    overline: b.className,
    footline: b.subject,
    ...subjectLook(b.subject),
    color: dye(subjectLook(b.subject).color, b.notebookId),
    size: [1, 1.34, thickness(b.chapterCount, 0.03, 0.08, 0.22)],
    coverUrl,
  };
}

export function personalJournal(n: { id: string; title: string; files: number }): BookSpec {
  const color = pick(LEATHERS, n.id);
  return {
    key: `journal:${n.id}:${n.title}:${n.files}`,
    kind: 'journal',
    title: n.title,
    color,
    foil: hash(n.id) % 3 === 0 ? SILVER : GOLD,
    motif: 'none',
    size: [0.98, 1.3, thickness(n.files, 0.03, 0.15, 0.26)],
  };
}

export function examArchive(exam: string, papers: number, years?: string | null): BookSpec {
  return {
    key: `exam:${exam}:${papers}:${years ?? ''}`,
    kind: 'archive',
    title: exam,
    overline: 'Question papers',
    footline: years ?? undefined,
    color: pick(LEATHERS, exam),
    foil: CREAM,
    motif: 'none',
    size: [1.02, 1.36, thickness(papers, 0.011, 0.17, 0.36)],
  };
}

export function paperBooklet(p: { sourceId: string; label: string; overline?: string; year?: number; examName?: string }): BookSpec {
  return {
    key: `paper:${p.sourceId}:${p.label}:${p.overline ?? ''}`,
    kind: 'booklet',
    title: p.label,
    overline: p.overline,
    footline: p.year ? String(p.year) : undefined,
    color: '#f7f2e7',
    foil: dye(LEATHERS[(hash(p.examName ?? p.label) + (p.year ?? 0)) % LEATHERS.length], p.sourceId),
    motif: 'none',
    size: [1, 1.38, 0.035],
  };
}
