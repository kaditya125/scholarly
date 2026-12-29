import React, { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Coffee, Search, X } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../lib/AuthContext';
import { useNotebooks } from '../hooks/ai/useNotebook';
import { useCompanionBrief, useLibraryChapters, usePersonalLibrary } from '../hooks/ai/usePersonalLibrary';
import { openActivities, useCompanionAction } from '../hooks/companion/useCompanionAction';
import { useLibraryCompanion } from '../hooks/companion/useLibraryCompanion';
import type { PyqSource } from '../lib/api/pyq';
import type { LibraryBook, PaperFilter } from '../lib/api/library';
import { emitCompanion } from '../lib/companion/events';
import { heroCopy } from '../lib/companion/heroCopy';
import { readerLink, readRecents } from '../lib/companion/recents';
import { CARD_GRID, LeatherCard } from '../components/documents/LeatherCard';
import { LibraryCompanion } from '../components/documents/LibraryCompanion';
import { DocumentTypeRail } from '../components/documents/DocumentTypeRail';
import { CardSkeletons, PaperShelf, Problem } from '../components/documents/PaperShelf';
import { PremiumBookCard } from '../components/documents/PremiumBookCard';
import { SubjectBooksView } from '../components/documents/SubjectBooksView';
import { BookDetailView } from '../components/documents/BookDetailView';
import { PyqPaperView } from '../components/documents/PyqPaperView';
import { examArchive, personalJournal, subjectVolume } from '../lib/library3d/bookSpec';

const classNum = (c?: string) => (c ? parseInt(c.replace(/\D/g, ''), 10) || 0 : 0);
const RECENT_YEARS = 5;
const LINK = 'cursor-pointer rounded text-[13px] font-medium text-[#5f7a18] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8ba32b] dark:text-[#c8e558] dark:focus-visible:ring-[#c8e558]';
const PRIMARY = 'inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl bg-slate-900 px-5 text-[14px] font-semibold text-white transition-colors hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8ba32b] focus-visible:ring-offset-2 dark:bg-[#c8e558] dark:text-slate-950 dark:hover:bg-[#d5ee70] dark:focus-visible:ring-offset-[#131315]';
const SECONDARY = 'inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 px-4 text-[14px] font-medium transition-colors hover:border-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8ba32b] dark:border-white/15 dark:hover:border-white/40';

// Defined out here on purpose: inside the page they would be new components on every render, and each
// keystroke in the search box would throw away and rebuild every book.
const Section = ({ title, count, aside, children }: { title: string; count?: number; aside?: React.ReactNode; children: React.ReactNode }) => (
  <section className="mb-11">
    <div className="mb-3 flex items-baseline gap-2.5">
      <h2 className="text-[17px] font-semibold tracking-tight text-slate-900 dark:text-white">{title}</h2>
      {count !== undefined && <span className="text-[13px] tabular-nums text-slate-500 dark:text-slate-400">{count}</span>}
      {aside && <span className="ml-auto">{aside}</span>}
    </div>
    {children}
  </section>
);

const Shelf = ({ children }: { children: React.ReactNode }) => (
  <div className={CARD_GRID}>{children}</div>
);

const Rows = ({ children }: { children: React.ReactNode }) => (
  <ul className="divide-y divide-slate-200 border-y border-slate-200 dark:divide-white/10 dark:border-white/10">{children}</ul>
);
const Row: React.FC<{ title: string; line: string; children: React.ReactNode }> = ({ title, line, children }) => (
  <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-5">
    <div className="min-w-0 flex-1">
      <p className="truncate text-[14.5px] font-medium">{title}</p>
      <p className="text-[13px] text-slate-600 dark:text-slate-400">{line}</p>
    </div>
    <div className="flex shrink-0 flex-wrap gap-x-5 gap-y-1">{children}</div>
  </li>
);

const NotebookBook: React.FC<{ notebook: any; index: number; onOpen: (id: string) => void }> = ({ notebook: n, index, onOpen }) => {
  const files = n.stats?.documentCount ?? 0;
  return (
    <LeatherCard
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
const TYPES: TypeId[] = ['all', 'curriculum', 'mine', 'papers'];

/**
 * Documents: one student's own library.
 *
 * What is shown is decided by the server from the student's profile (exam, class, subjects), so this page
 * never holds another exam's books or papers, not even to filter them out. Sections appear only when
 * there is something in them. The name of the page is in the top bar; the header here speaks to the
 * student instead of repeating it.
 */
export default function Documents() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const uid = useAuth().user?.uid;
  const library = usePersonalLibrary();
  const brief = useCompanionBrief();
  const { notebooks, isLoading: notebooksLoading } = useNotebooks();
  const runAction = useCompanionAction();

  const [search, setSearch] = useState('');
  const asked = params.get('type') as TypeId | null;
  const type: TypeId = asked && TYPES.includes(asked) ? asked : 'all';
  const setType = (id: TypeId) => setParams(id === 'all' ? {} : { type: id }, { replace: true });
  const [paperFilter, setPaperFilter] = useState<PaperFilter>({});
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [selectedBook, setSelectedBook] = useState<string | null>(null);
  const [selectedPaper, setSelectedPaper] = useState<PyqSource | null>(null);

  // An opened book starts at its top, and going back returns to the shelf it was taken from
  const place = selectedPaper ? `paper:${selectedPaper.sourceId}` : selectedBook ? `book:${selectedBook}`
    : selectedSubject ? `subject:${selectedSubject}` : 'shelves';
  const scrolled = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const scroller = document.querySelector('main');
    if (!scroller) return;
    scroller.scrollTop = place === 'shelves' || scrolled.current.has(place) ? scrolled.current.get(place) ?? scroller.scrollTop : 0;
    const remember = () => scrolled.current.set(place, scroller.scrollTop);
    scroller.addEventListener('scroll', remember, { passive: true });
    return () => scroller.removeEventListener('scroll', remember);
  }, [place]);

  const books = library.data?.books ?? NONE;
  const papers = library.data?.papers;
  const scope = library.data?.scope;

  // Another exam has other papers: filters of the last one would only hide them
  const scopeKey = scope ? `${scope.examId}|${scope.label}|${scope.subjects.join()}` : '';
  useEffect(() => setPaperFilter({}), [scopeKey]);

  const collections = useMemo(() => {
    const map = new Map<string, LibraryBook[]>();
    for (const b of books) map.set(b.subject, [...(map.get(b.subject) ?? []), b]);
    return [...map].map(([subject, list]) => ({
      subject,
      books: list,
      chapters: list.reduce((n, b) => n + (b.chapterCount || 0), 0),
      serves: list.find((b) => b.serves)?.serves,
    })).sort((a, b) => b.books.length - a.books.length || a.subject.localeCompare(b.subject));
  }, [books]);

  // Archived notebooks stay reachable from their own page; a library shows what is in use
  const myNotebooks = useMemo(() => (notebooks || []).filter((n: any) => !n.isArchived), [notebooks]);
  const recents = useMemo(() => {
    const held = new Map(books.map((b) => [b.notebookId, b]));
    return uid ? readRecents(uid).filter((r) => held.has(r.notebookId)).slice(0, 3).map((r) => ({ ...r, book: r.book || held.get(r.notebookId)!.title })) : [];
    // Read again on the way back from a book
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, books, place]);

  const advice = brief.data?.recommendations ?? NONE;
  const top = advice[0];
  const companion = useLibraryCompanion(uid, advice);
  const onBubble = () => {
    const did = companion.line?.action?.id;
    const first = companion.spoken.current?.actions[0];
    companion.hush();
    if (did === 'break') openActivities();
    else if (did === 'advice' && first) runAction(first);
    else if (did === 'offer') companion.runOffer();
  };

  // The companion's pile wears the student's own library: subjects first, then notebooks and papers
  const pile = useMemo(() => [
    ...collections.map((c) => subjectVolume(c.subject, c.books.length, c.chapters)),
    ...myNotebooks.map((n: any) => personalJournal({ id: n.id, title: n.title, files: n.stats?.documentCount ?? 0 })),
    ...(papers?.total && scope?.label ? [examArchive(scope.label, papers.total)] : []),
  ].slice(0, 10), [collections, myNotebooks, papers, scope]);

  // ── Search: this student's books, chapters, papers and notes, nothing from another exam ──────
  const words = useDeferredValue(search.trim());
  const [settledWords, setSettledWords] = useState('');
  useEffect(() => {
    const t = window.setTimeout(() => setSettledWords(words), 250);
    return () => window.clearTimeout(t);
  }, [words]);
  const chapters = useLibraryChapters(settledWords);
  const matched = useMemo(() => {
    const q = words.toLowerCase();
    if (!q) return null;
    return {
      books: books
        .filter((b) => [b.title, b.subject, b.bookName, b.className, b.serves].some((f) => (f || '').toLowerCase().includes(q)))
        .sort((a, b) => a.subject.localeCompare(b.subject) || classNum(a.className) - classNum(b.className)),
      notebooks: myNotebooks.filter((n: any) => (n.title || '').toLowerCase().includes(q)),
    };
  }, [words, books, myNotebooks]);

  const openBook = (b: Pick<LibraryBook, 'notebookId' | 'title' | 'bookName'>) => {
    emitCompanion({ type: 'book_opened', title: b.bookName || b.title });
    setSelectedBook(b.notebookId);
  };
  const openPaper = (p: PyqSource) => {
    emitCompanion({ type: 'pyq_opened', label: [p.examName, p.year].filter(Boolean).join(' ') });
    setSelectedPaper(p);
  };
  const openNotebook = (id: string) => navigate(`/notebooks?open=${id}`);
  const showYear = (year?: number) => {
    setPaperFilter({ year });
    setType('papers');
  };

  if (selectedBook) {
    return (
      <div className="w-full h-full max-w-5xl mx-auto pb-12 pt-4 px-4 sm:px-6">
        <BookDetailView notebookId={selectedBook} onBack={() => setSelectedBook(null)} />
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
  if (selectedSubject) {
    return (
      <div className="w-full max-w-7xl mx-auto pb-12 pt-4 px-4 sm:px-6">
        <SubjectBooksView
          subject={selectedSubject}
          books={books.filter((b) => b.subject === selectedSubject)}
          onBack={() => setSelectedSubject(null)}
          onOpenBook={openBook}
        />
      </div>
    );
  }

  const paperCount = papers?.total ?? 0;
  const types = [
    { id: 'all', label: 'All', count: books.length + myNotebooks.length + paperCount },
    { id: 'curriculum', label: 'Books', count: books.length },
    { id: 'papers', label: 'Past papers', count: paperCount },
    { id: 'mine', label: 'My notes', count: myNotebooks.length },
  ];
  const copy = library.data ? heroCopy(library.data, brief.data, top) : null;
  const shows = (t: TypeId) => type === 'all' || type === t;
  const missing = (what: string) => library.data?.degraded.includes(what);
  const name = scope?.label ?? 'your goal';

  return (
    <div className="w-full min-h-full pb-14 bg-slate-50 dark:bg-[#131315] text-slate-900 dark:text-slate-100 font-sans transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5">
        {/* ── What to do next; the companion's desk stands on the line of tabs ── */}
        <div className="flex flex-col gap-x-6 md:h-[356px] md:flex-row md:items-end">
          <div className="min-w-0 pb-7 md:w-[42%] md:shrink-0 md:self-center md:pb-0">
            {copy && (
              <>
                <h1 className="max-w-[14ch] text-balance text-[32px] font-semibold leading-[1.06] tracking-[-0.03em] sm:text-[42px]">{copy.title}</h1>
                <p className="mt-3.5 max-w-[46ch] text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">{copy.line}</p>
                <div className="mt-6 flex min-h-[44px] flex-wrap gap-2.5">
                  {recents[0] && top?.kind !== 'EXAM_APPROACHING' ? (
                    <button type="button" className={PRIMARY} onClick={() => navigate(readerLink(recents[0]))}>Continue reading <ArrowRight className="h-4 w-4" /></button>
                  ) : top?.actions[0] && (
                    <button type="button" className={PRIMARY} onClick={() => runAction(top.actions[0])}><span className="max-w-[26ch] truncate">{top.actions[0].label}</span> <ArrowRight className="h-4 w-4 shrink-0" /></button>
                  )}
                  <button type="button" className={SECONDARY} onClick={openActivities}><Coffee className="h-4 w-4" /> Short break</button>
                </div>
              </>
            )}
          </div>
          {library.data && !notebooksLoading && (
            <LibraryCompanion
              books={pile.length ? pile : BLANK}
              handle={companion.handle}
              line={companion.line}
              onPoke={companion.onPoke}
              onReading={companion.onReading}
              onAction={onBubble}
              className="order-first mb-4 h-[230px] w-full sm:h-[290px] md:order-none md:mb-0 md:h-full md:min-w-0 md:flex-1"
            />
          )}
        </div>
        <div className="mb-8 flex flex-col-reverse gap-x-8 gap-y-4 border-b border-slate-200 dark:border-white/10 lg:flex-row lg:items-end lg:justify-between">
          <DocumentTypeRail types={types} active={type} onChange={(id) => setType(id as TypeId)} />
          <div className="relative w-full lg:mb-2.5 lg:max-w-[22rem]">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
            <input
              type="text"
              aria-label="Search your library"
              placeholder="Search a topic, book or year"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-10 text-[14px] text-slate-900 transition-colors placeholder:text-slate-500 hover:border-slate-400 focus:border-[#8ba32b] focus:outline-none focus:ring-4 focus:ring-[#8ba32b]/15 dark:border-white/15 dark:bg-[#1a1a1e] dark:text-white dark:placeholder:text-slate-400 dark:hover:border-white/25 dark:focus:border-[#c8e558] dark:focus:ring-[#c8e558]/15"
            />
            {search && (
              <button onClick={() => setSearch('')} aria-label="Clear search" className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-lg p-1.5 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {library.isLoading || !uid ? (
          <CardSkeletons count={10} />
        ) : !library.data ? (
          <Problem line="Your library could not be loaded." onRetry={() => library.refetch()} />
        ) : matched ? (
          <>
            {matched.books.length > 0 && (
              <Section title="Books" count={matched.books.length}>
                <Shelf>{matched.books.map((b, i) => <PremiumBookCard key={b.notebookId} book={b} onOpen={openBook} index={i} />)}</Shelf>
              </Section>
            )}
            {!!chapters.data?.length && (
              <Section title="Chapters" count={chapters.data.length}>
                <Rows>
                  {chapters.data.map((c) => (
                    <Row key={`${c.notebookId}/${c.sourceId}`} title={c.title} line={[c.book, c.subject].filter(Boolean).join(' · ')}>
                      <button type="button" className={LINK} aria-label={`Read ${c.title}`} onClick={() => navigate(readerLink(c))}>Read</button>
                    </Row>
                  ))}
                </Rows>
              </Section>
            )}
            {matched.notebooks.length > 0 && (
              <Section title="My notes" count={matched.notebooks.length}>
                <Shelf>{matched.notebooks.map((n: any, i: number) => <NotebookBook key={n.id} notebook={n} index={i} onOpen={openNotebook} />)}</Shelf>
              </Section>
            )}
            {paperCount + (papers?.otherSubjects ?? 0) > 0 && settledWords && (
              <Section title="Past papers"><PaperShelf papers={papers!} filter={NO_FILTER} onFilter={setPaperFilter} onOpen={openPaper} q={settledWords} /></Section>
            )}
            {!matched.books.length && !matched.notebooks.length && !chapters.data?.length && !chapters.isFetching && (
              <p className="py-2 text-[14px] text-slate-600 dark:text-slate-400">No book, chapter or note in your {scope?.label ? `${name} ` : ''}library matches “{words}”.</p>
            )}
          </>
        ) : (
          <>
            {type === 'all' && recents.length > 0 && (
              <Section title="Continue learning">
                <Rows>
                  {recents.map((r) => (
                    <Row key={r.sourceId} title={r.title} line={[r.book, r.page > 1 && r.pages ? `page ${r.page} of ${r.pages}` : r.subject].filter(Boolean).join(' · ')}>
                      <button type="button" className={LINK} aria-label={`Continue ${r.title}`} onClick={() => navigate(readerLink(r))}>Continue</button>
                    </Row>
                  ))}
                </Rows>
              </Section>
            )}

            {type === 'all' && scope?.status !== 'UNSET' && advice.length > 0 && (
              <Section title="Recommended for you">
                <Rows>
                  {advice.slice(0, 3).map((r) => (
                    <Row key={r.id} title={ADVICE_TITLE[r.kind](r.topic, name)} line={r.reason}>
                      {r.actions.map((a) => <button key={a.label} type="button" className={LINK} onClick={() => runAction(a)}>{a.label}</button>)}
                    </Row>
                  ))}
                </Rows>
              </Section>
            )}

            {shows('curriculum') && (collections.length > 0 ? (
              <Section title={books.every((b) => b.foundation) ? 'Books for the basics' : 'Your books'} count={books.length}>
                <Shelf>
                  {collections.map(({ subject, books: list, chapters: n, serves }, i) => (
                    <LeatherCard
                      key={subject}
                      index={i}
                      spec={subjectVolume(subject, list.length, n)}
                      title={subject}
                      subtitle={serves && serves !== subject ? `For ${serves}` : `${list.length} book${list.length === 1 ? '' : 's'}`}
                      facts={[`${n} chapters`]}
                      action="Explore"
                      onClick={() => setSelectedSubject(subject)}
                    />
                  ))}
                </Shelf>
              </Section>
            ) : type === 'curriculum' && (
              missing('books') ? <Problem line="Books could not be loaded." onRetry={() => library.refetch()} /> : <Nothing line={scope?.status === 'UNSET' ? 'Choose your exam or class to see its books.' : `There are no books for ${name} yet.`} />
            ))}

            {type === 'all' && paperCount > 0 && papers && (
              <Section
                title="Past papers"
                count={paperCount}
                aside={<button type="button" className={LINK} onClick={() => showYear()}>All papers</button>}
              >
                <Shelf>
                  {papers.years.slice(0, RECENT_YEARS).map((y, i) => (
                    <LeatherCard
                      key={y.value}
                      index={i}
                      spec={examArchive(name, y.count, String(y.value))}
                      title={`${name} ${y.value}`}
                      subtitle={`${y.count} paper${y.count === 1 ? '' : 's'}`}
                      action="Explore"
                      onClick={() => showYear(y.value)}
                    />
                  ))}
                </Shelf>
              </Section>
            )}
            {type === 'papers' && (papers && paperCount + papers.otherSubjects > 0 ? (
              <PaperShelf papers={papers} filter={paperFilter} onFilter={setPaperFilter} onOpen={openPaper} />
            ) : missing('papers') ? <Problem line="Past papers could not be loaded." onRetry={() => library.refetch()} /> : (
              <Nothing line={scope?.status === 'UNSET' ? 'Choose your exam to see its past papers.' : `There are no past papers for ${name} yet.`} />
            ))}

            {shows('mine') && (myNotebooks.length > 0 ? (
              <Section title="My notes" count={myNotebooks.length}>
                <Shelf>{myNotebooks.map((n: any, i: number) => <NotebookBook key={n.id} notebook={n} index={i} onOpen={openNotebook} />)}</Shelf>
              </Section>
            ) : type === 'mine' && !notebooksLoading && (
              <Nothing line="No notes yet. Upload a PDF in Notebooks and it appears here.">
                <button type="button" className={LINK} onClick={() => navigate('/notebooks')}>Open Notebooks</button>
              </Nothing>
            ))}
          </>
        )}
      </div>
    </div>
  );
}

const NONE: never[] = [];
const NO_FILTER: PaperFilter = {};
/** For a student whose library is still empty: the companion needs something to sit on. */
const BLANK = [personalJournal({ id: 'blank', title: 'Notes', files: 0 })];
const ADVICE_TITLE: Record<string, (topic: string | null, name: string) => string> = {
  CHOOSE_GOAL: () => 'Choose your exam',
  EXAM_APPROACHING: (_, name) => `${name} is coming up`,
  SMALLER_STEP: () => 'Take a smaller step',
  WEAK_TOPIC: (topic) => topic ?? 'A topic to revise',
  WELCOME_BACK: () => 'Warm up again',
  FIRST_EVIDENCE: () => 'Find your starting point',
  STRETCH: () => 'Try something harder',
  NEXT_STEP: () => 'Carry on with your plan',
};
const Nothing = ({ line, children }: { line: string; children?: React.ReactNode }) => (
  <p className="flex flex-wrap items-baseline gap-x-3 py-4 text-[14px] text-slate-600 dark:text-slate-400">{line} {children}</p>
);
