import { api } from './client';
import type { BookSummary } from './documents';
import type { PyqSource } from './pyq';

/** One student's own library. The server decides what belongs in it, from the student's saved profile. */
export interface LibraryBook extends BookSummary {
  /** The part of the exam a school book helps with, e.g. "Quantitative Aptitude". */
  serves?: string;
  /** Covers the basics rather than the exam's own syllabus. */
  foundation?: boolean;
}
export interface LibraryScope {
  status: 'EXAM' | 'CLASS' | 'SUBJECTS' | 'UNSET';
  label: string | null;
  examId: string | null;
  targetYear: string | null;
  subjects: string[];
}
export interface Facet<T> { value: T; count: number }
export interface LibraryOverview {
  scope: LibraryScope;
  books: LibraryBook[];
  papers: { total: number; otherSubjects: number; years: Facet<number>[]; subjects: Facet<string>[]; languages: Facet<string>[] };
  degraded: string[];
}
export interface PaperFilter { year?: number; subject?: string; language?: string; q?: string }
export interface PaperPage { examId: string | null; total: number; page: number; pageSize: number; hasMore: boolean; papers: PyqSource[] }
export interface ChapterHit { notebookId: string; sourceId: string; title: string; book: string; subject: string }

/** What the companion suggests; made by fixed rules on the server from measured facts. */
export type CompanionAction =
  | { label: string; kind: 'link'; to: string }
  | {
      label: string; kind: 'test'; count: number; mode: 'exam' | 'study'; examId?: string; topic?: string; subject?: string;
      testMode?: 'SMART_MIXED' | 'PYQ_PRACTICE' | 'WEAK_AREA_DRILL'; isWeakAreaDrill?: boolean;
    };
export interface Recommendation {
  id: string;
  kind: 'CHOOSE_GOAL' | 'EXAM_APPROACHING' | 'SMALLER_STEP' | 'WEAK_TOPIC' | 'WELCOME_BACK' | 'FIRST_EVIDENCE' | 'STRETCH' | 'NEXT_STEP';
  reason: string;
  subject: string | null;
  topic: string | null;
  priority: number;
  confidence: number | null;
  speech: string[];
  actions: CompanionAction[];
  cooldownHours: number;
  expiresAt: number;
}
export interface CompanionBrief {
  generatedAt: number;
  scope: LibraryScope;
  examDate: { status: 'OFFICIAL' | 'TENTATIVE' | 'STUDENT' | 'NONE'; date: string | null; daysRemaining: number | null; stage: string | null; sourceUrl: string | null };
  recommendations: Recommendation[];
  degraded: string[];
}

export const libraryApi = {
  overview: async (): Promise<LibraryOverview> => (await api.get('/documents/library')).data,
  papers: async (filter: PaperFilter, page: number, pageSize: number): Promise<PaperPage> =>
    (await api.get('/documents/library/papers', { params: { ...filter, page, pageSize } })).data,
  chapters: async (q: string): Promise<ChapterHit[]> => (await api.get('/documents/library/chapters', { params: { q } })).data.chapters ?? [],
  brief: async (): Promise<CompanionBrief> => (await api.get('/companion/brief')).data,
};
