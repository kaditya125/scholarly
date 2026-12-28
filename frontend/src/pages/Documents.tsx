import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Search, Loader2, X, FolderOpen, Library, FileText, ScrollText, Layers, Inbox,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { useBookLibrary } from '../hooks/ai/useDocuments';
import { useNotebooks } from '../hooks/ai/useNotebook';
import { usePyqSources } from '../hooks/ai/usePyqSources';
import { documentTypeLabel, paperLabel, PyqSource } from '../lib/api/pyq';
import { LibraryBook } from '../components/documents/LibraryBook';
import { LibraryCompanion } from '../components/documents/LibraryCompanion';
import { DocumentTypeRail } from '../components/documents/DocumentTypeRail';
import { PremiumBookCard } from '../components/documents/PremiumBookCard';
import { SubjectBooksView } from '../components/documents/SubjectBooksView';
import { BookDetailView } from '../components/documents/BookDetailView';
import { PyqExamView } from '../components/documents/PyqExamView';
import { PyqPaperView } from '../components/documents/PyqPaperView';
import { BookSummary } from '../lib/api/documents';
import { examArchive, paperBooklet, personalJournal, subjectVolume } from '../lib/library3d/bookSpec';

const classNum = (c?: string) => (c ? parseInt(c.replace(/\D/g, ''), 10) || 0 : 0);
const EASE = [0.16, 1, 0.3, 1] as const;

// Defined out here on purpose: inside the page they would be new components on every render, and each
// keystroke in the search box would throw away and rebuild every book.
const Section = ({ title, count, children }: { title: string; count: number; children: React.ReactNode }) => (
  <section className="mb-11">
    <div className="mb-3 flex items-baseline gap-2.5">
      <h2 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white">{title}</h2>
      <span className="text-[12px] tabular-nums text-slate-500 dark:text-slate-400">{count}</span>
    </div>
    {children}
  </section>
);

const Shelf = ({ children }: { children: React.ReactNode }) => (
  <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">{children}</div>
);

const Empty = ({ line }: { line: string }) => (
  <div className="rounded-2xl border border-dashed border-slate-200 px-5 py-8 text-center dark:border-white/10">
    <Inbox className="mx-auto mb-2 h-5 w-5 text-slate-400 dark:text-slate-500" />
    <p className="text-[12.5px] text-slate-500 dark:text-slate-400">{line}</p>
  </div>
);

const NotebookBook: React.FC<{ notebook: any; index: number; onOpen: (id: string) => void }> = ({ notebook: n, index, onOpen }) => {
  const files = n.stats?.documentCount ?? 0;
  return (
    <LibraryBook
      index={index}
      spec={personalJournal({ id: n.id, title: n.title, files })}
      title={n.title}
      subtitle={`${files} file${files === 1 ? '' : 's'}`}
      facts={[
        n.stats?.flashcardsCount ? `${n.stats.flashcardsCount} flashcards` : null,
        n.stats?.quizCount ? `${n.stats.quizCount} quizzes` : null,
        n.isPinned ? 'Pinned' : null,
      ]}
      onClick={() => onOpen(n.id)}
    />
  );
};

type TypeId = 'all' | 'curriculum' | 'mine' | 'papers';

/**
 * Documents.
 *
 * This page used to be the curriculum library and nothing else: subject collections rendered as
 * gradient book covers. Two problems with that as the app's document surface.
 *
 * It only ever showed one kind of document. A user's own uploads live in notebooks and
 * previous-year papers live in the PYQ registry — both already in the backend, neither reachable
 * from here, so "Documents" was a misnomer for a slice of what the product holds.
 *
 * It then became a grid of identical flat tiles, which said nothing about what each one was. Now every
 * document is a physical book, and the kind of book says what it is: cloth-bound volumes for subjects,
 * leather journals for a student's own notebooks, half-bound archives for exams, stapled booklets for
 * single papers. Titles, counts and colours come from the document itself (lib/library3d/bookSpec).
 *
 * Structure is a type rail over a shared search and grid, so the three sources read as one
 * library rather than three pages stitched together. Curriculum keeps its existing drill-down
 * (subject -> books -> chapters) because that hierarchy is real and works.
 */
export default function Documents() {
  const navigate = useNavigate();
  const { books, isLoading: booksLoading } = useBookLibrary();
  const { notebooks, isLoading: notebooksLoading } = useNotebooks();
  const { sources: papers, isLoading: papersLoading } = usePyqSources();

  const [search, setSearch] = useState('');
  const [type, setType] = useState<TypeId>('all');
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [selectedBook, setSelectedBook] = useState<BookSummary | null>(null);
  const [selectedExam, setSelectedExam] = useState<string | null>(null);
  const [selectedPaper, setSelectedPaper] = useState<PyqSource | null>(null);

  // An opened book starts at its top, and going back returns to the shelf it was taken from
  const place = selectedPaper ? `paper:${selectedPaper.sourceId}` : selectedBook ? `book:${selectedBook.notebookId}`
    : selectedExam ? `exam:${selectedExam}` : selectedSubject ? `subject:${selectedSubject}` : 'shelves';
  const scrolled = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const scroller = document.querySelector('main');
    if (!scroller) return;
    scroller.scrollTop = place === 'shelves' || scrolled.current.has(place) ? scrolled.current.get(place) ?? scroller.scrollTop : 0;
    const remember = () => scrolled.current.set(place, scroller.scrollTop);
    scroller.addEventListener('scroll', remember, { passive: true });
    return () => scroller.removeEventListener('scroll', remember);
  }, [place]);

  const q = search.trim().toLowerCase();

  // ── Curriculum, grouped into subject collections ────────────────────────────────────────────
  const collections = useMemo(() => {
    const map = new Map<string, BookSummary[]>();
    for (const b of books) {
      if (!map.has(b.subject)) map.set(b.subject, []);
      map.get(b.subject)!.push(b);
    }
    return Array.from(map.entries())
      .map(([subject, list]) => ({
        subject,
        books: list,
        chapters: list.reduce((n, b) => n + (b.chapterCount || 0), 0),
      }))
      .sort((a, b) => b.books.length - a.books.length || a.subject.localeCompare(b.subject));
  }, [books]);

  // ── Personal notebooks. Archived ones are deliberately excluded: they are still reachable
  //    from the notebook page, but a library view should show what is in use. ─────────────────
  const myNotebooks = useMemo(
    () => (notebooks || []).filter((n: any) => !n.isArchived),
    [notebooks],
  );

  // ── Papers, newest first, only those actually retrievable ───────────────────────────────────
  const availablePapers = useMemo(
    () =>
      (papers || [])
        .filter((p) => p.availabilityStatus !== 'MISSING')
        .sort((a, b) => (b.year || 0) - (a.year || 0) || (a.examName || '').localeCompare(b.examName || '')),
    [papers],
  );

  // ── Papers grouped by exam ──────────────────────────────────────────────────────────────────
  // 173 papers in one flat grid put the exam name first on every tile and pushed year, session and
  // shift past the truncation point, so forty-odd JEE Main papers rendered as forty identical
  // tiles. Exams are the level a student actually browses at.
  const examGroups = useMemo(() => {
    const map = new Map<string, PyqSource[]>();
    for (const p of availablePapers) {
      const key = p.examName || p.examId || 'Other';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(p);
    }
    return Array.from(map.entries())
      .map(([examName, list]) => {
        const years = list.map((p) => p.year).filter(Boolean) as number[];
        return {
          examName,
          papers: list,
          span: years.length ? { from: Math.min(...years), to: Math.max(...years) } : null,
        };
      })
      .sort((a, b) => b.papers.length - a.papers.length || a.examName.localeCompare(b.examName));
  }, [availablePapers]);

  // ── Search runs across every type, so a query is never silently scoped to the open tab ───────
  const matched = useMemo(() => {
    if (!q) return null;
    return {
      books: books
        .filter((b) =>
          [b.title, b.subject, b.bookName, b.className].some((f) => (f || '').toLowerCase().includes(q)),
        )
        .sort((a, b) => a.subject.localeCompare(b.subject) || classNum(a.className) - classNum(b.className)),
      notebooks: myNotebooks.filter((n: any) => (n.title || '').toLowerCase().includes(q)),
      papers: availablePapers.filter((p) =>
        [p.examName, p.examId, p.subject, p.session, String(p.year)].some((f) =>
          (f || '').toLowerCase().includes(q),
        ),
      ),
    };
  }, [q, books, myNotebooks, availablePapers]);

  const totalChapters = useMemo(
    () => books.reduce((acc, b) => acc + (b.chapterCount || 0), 0),
    [books],
  );
  const myFileCount = useMemo(
    () => myNotebooks.reduce((n: number, nb: any) => n + (nb.stats?.documentCount || 0), 0),
    [myNotebooks],
  );

  // The companion's pile wears the student's own library: subjects first, then notebooks and exams
  const pile = useMemo(
    () =>
      [
        ...collections.map((c) => subjectVolume(c.subject, c.books.length, c.chapters)),
        ...myNotebooks.map((n: any) => personalJournal({ id: n.id, title: n.title, files: n.stats?.documentCount ?? 0 })),
        ...examGroups.map((g) => examArchive(g.examName, g.papers.length)),
      ].slice(0, 8),
    [collections, myNotebooks, examGroups],
  );
  const openNotebook = (id: string) => navigate(`/notebooks?id=${id}`);

  const isLoading = booksLoading || notebooksLoading || papersLoading;

  const types = [
    { id: 'all', label: 'All', icon: Layers, count: books.length + myNotebooks.length + availablePapers.length },
    { id: 'curriculum', label: 'Curriculum', icon: Library, count: books.length },
    { id: 'mine', label: 'My documents', icon: FileText, count: myFileCount },
    { id: 'papers', label: 'Question papers', icon: ScrollText, count: availablePapers.length },
  ];

  // ── Drill-downs keep their existing views ───────────────────────────────────────────────────
  if (selectedBook) {
    return (
      <div className="w-full h-full max-w-5xl mx-auto pb-12 pt-4 px-4 sm:px-6">
        <BookDetailView notebookId={selectedBook.notebookId} onBack={() => setSelectedBook(null)} />
      </div>
    );
  }

  if (selectedPaper) {
    return (
      <div className="w-full max-w-4xl mx-auto pb-12 pt-4 px-4 sm:px-6">
        <PyqPaperView paper={selectedPaper} onBack={() => setSelectedPaper(null)} />
      </div>
    );
  }

  if (selectedExam) {
    return (
      <div className="w-full max-w-7xl mx-auto pb-12 pt-4 px-4 sm:px-6">
        <PyqExamView
          examName={selectedExam}
          papers={availablePapers.filter((p) => (p.examName || p.examId) === selectedExam)}
          onBack={() => setSelectedExam(null)}
          onOpenPaper={setSelectedPaper}
        />
      </div>
    );
  }

  if (selectedSubject) {
    return (
      <div className="w-full max-w-7xl mx-auto pb-12 pt-4 px-4 sm:px-6">
        <SubjectBooksView
          subject={selectedSubject}
          books={books.filter((b) => b.subject === selectedSubject)}
          onBack={() => setSelectedSubject(null)}
          onOpenBook={setSelectedBook}
        />
      </div>
    );
  }

  const showCurriculum = type === 'all' || type === 'curriculum';
  const showMine = type === 'all' || type === 'mine';
  const showPapers = type === 'all' || type === 'papers';

  return (
    <div className="w-full min-h-full pb-14 bg-slate-50 dark:bg-[#131315] text-slate-900 dark:text-slate-100 font-sans transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-7">
        {/* ── Header: the title, tabs and search, with the companion reading beside them ──────── */}
        <div className="mb-8 flex flex-col gap-x-8 lg:min-h-[316px] lg:flex-row lg:items-center">
          <div className="min-w-0 flex-1">
            <div className="mb-1.5 flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#8ba32b]/20 bg-[#8ba32b]/10 text-[#8ba32b] dark:border-[#c8e558]/20 dark:bg-[#c8e558]/10 dark:text-[#c8e558]">
                <FolderOpen className="h-5 w-5" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-[28px]">Documents</h1>
            </div>
            <p className="max-w-xl text-[13px] text-slate-500 dark:text-slate-400">
              Curriculum textbooks, your own uploads and previous-year papers — read, search and
              start a tutor session from any of them.
            </p>
            <p className="mb-5 mt-2 text-[13px] text-slate-500 dark:text-slate-400">
              <span className="font-semibold tabular-nums text-slate-900 dark:text-white">{totalChapters}</span> chapters
              <span className="mx-2 opacity-50">·</span>
              <span className="font-semibold tabular-nums text-slate-900 dark:text-white">{availablePapers.length}</span> papers
            </p>
            <div className="flex max-w-[38rem] flex-col gap-3">
            <DocumentTypeRail types={types} active={type} onChange={(id) => setType(id as TypeId)} />

            <div className="relative">
              <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search books, uploads and papers…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-11 pr-10 py-2.5 bg-white dark:bg-[#1a1a1e] border border-slate-200/90 dark:border-white/[0.08] rounded-2xl text-[13.5px] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#8ba32b]/20 dark:focus:ring-[#c8e558]/20 focus:border-[#8ba32b] dark:focus:border-[#c8e558] transition-all"
              />
              {search && (
                <button
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            </div>
          </div>
          {!isLoading && (
            <LibraryCompanion
              books={pile}
              className="order-first -mt-3 mb-2 h-[210px] w-full sm:h-[260px] lg:order-none lg:-mr-6 lg:mb-0 lg:mt-0 lg:h-[316px] lg:w-[46%] lg:max-w-[560px]"
            />
          )}
        </div>

        {/* ── Content ───────────────────────────────────────────────────────────────────── */}
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-24 gap-3">
            <Loader2 className="w-7 h-7 animate-spin text-[#8ba32b] dark:text-[#c8e558]" />
            <span className="text-[13px] text-slate-400">Loading your library…</span>
          </div>
        ) : matched ? (
          // ── Search: results across every type, each labelled so the source is obvious ──
          <AnimatePresence mode="wait">
            <motion.div key="search" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25, ease: EASE }}>
              {matched.books.length === 0 && matched.notebooks.length === 0 && matched.papers.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-center">
                  <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-white/5 flex items-center justify-center mb-4">
                    <Search className="w-6 h-6 text-slate-400" />
                  </div>
                  <h3 className="text-[15px] font-semibold text-slate-800 dark:text-slate-200">
                    Nothing matches “{search.trim()}”
                  </h3>
                  <p className="text-slate-500 dark:text-slate-400 text-[13px] mt-1">
                    Try a subject, class, exam or file name.
                  </p>
                </div>
              ) : (
                <>
                  {matched.books.length > 0 && (
                    <Section title="Curriculum" count={matched.books.length}>
                      <Shelf>
                        {matched.books.map((b, i) => (
                          <PremiumBookCard key={b.notebookId} book={b} onOpen={setSelectedBook} index={i} />
                        ))}
                      </Shelf>
                    </Section>
                  )}
                  {matched.notebooks.length > 0 && (
                    <Section title="My documents" count={matched.notebooks.length}>
                      <Shelf>
                        {matched.notebooks.map((n: any, i: number) => (
                          <NotebookBook key={n.id} notebook={n} index={i} onOpen={openNotebook} />
                        ))}
                      </Shelf>
                    </Section>
                  )}
                  {matched.papers.length > 0 && (
                    <Section title="Question papers" count={matched.papers.length}>
                      <Shelf>
                        {matched.papers.slice(0, 48).map((p, i) => (
                          <LibraryBook
                            key={p.sourceId}
                            index={i}
                            spec={paperBooklet({ sourceId: p.sourceId, label: paperLabel(p), overline: documentTypeLabel(p.documentType), examName: p.examName })}
                            title={paperLabel(p)}
                            subtitle={p.authority}
                            facts={[documentTypeLabel(p.documentType), p.language]}
                            status={
                              p.availabilityStatus === 'AVAILABLE'
                                ? { label: 'Available', tone: 'ready' }
                                : { label: 'Partial', tone: 'pending' }
                            }
                            onClick={() => setSelectedPaper(p)}
                          />
                        ))}
                      </Shelf>
                    </Section>
                  )}
                </>
              )}
            </motion.div>
          </AnimatePresence>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div key={type} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25, ease: EASE }}>
              {showCurriculum && (
                <Section title="Curriculum collections" count={collections.length}>
                  {collections.length === 0 ? (
                    <Empty line="No curriculum books indexed yet." />
                  ) : (
                    <Shelf>
                      {collections.map(({ subject, books: list, chapters }, i) => (
                        <LibraryBook
                          key={subject}
                          index={i}
                          spec={subjectVolume(subject, list.length, chapters)}
                          title={subject}
                          subtitle={`${list.length} book${list.length === 1 ? '' : 's'}`}
                          facts={[`${chapters} chapters`]}
                          onClick={() => setSelectedSubject(subject)}
                        />
                      ))}
                    </Shelf>
                  )}
                </Section>
              )}

              {showMine && (
                <Section title="My documents" count={myNotebooks.length}>
                  {myNotebooks.length === 0 ? (
                    <Empty line="Nothing uploaded yet — add a PDF or notes from any notebook." />
                  ) : (
                    <Shelf>
                      {myNotebooks.map((n: any, i: number) => (
                        <NotebookBook key={n.id} notebook={n} index={i} onOpen={openNotebook} />
                      ))}
                    </Shelf>
                  )}
                </Section>
              )}

              {showPapers && (
                <Section title="Question papers" count={examGroups.length}>
                  {examGroups.length === 0 ? (
                    <Empty line="No previous-year papers available yet." />
                  ) : (
                    <Shelf>
                      {examGroups.map(({ examName, papers: list, span }, i) => {
                        const years = span ? (span.from === span.to ? `${span.from}` : `${span.from}–${span.to}`) : null;
                        return (
                          <LibraryBook
                            key={examName}
                            index={i}
                            spec={examArchive(examName, list.length, years)}
                            title={examName}
                            subtitle={`${list.length} paper${list.length === 1 ? '' : 's'}`}
                            facts={[years, list[0]?.authority]}
                            onClick={() => setSelectedExam(examName)}
                          />
                        );
                      })}
                    </Shelf>
                  )}
                </Section>
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </div>
    </div>
  );
}
