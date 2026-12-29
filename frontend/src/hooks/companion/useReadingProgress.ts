import { useEffect, useRef, type RefObject } from 'react';
import { emitCompanion } from '../../lib/companion/events';
import { isRead, readRecents, saveRecent, type RecentChapter } from '../../lib/companion/recents';

/** Opening a chapter by mistake is not starting it. */
const SETTLE_MS = 5000;
/** The shortest time in which an article can be called read rather than scrolled through. */
const ARTICLE_MS = 90000;

/** Remembers the place in a chapter, and tells the companion when it is started and when it is read. */
export function useReadingProgress({ uid, chapter, page, pages, article }: {
  uid?: string;
  chapter: Pick<RecentChapter, 'notebookId' | 'sourceId' | 'title' | 'book' | 'subject'>;
  /** The page of the PDF on screen; null while the article is read instead. */
  page: number | null;
  pages: number;
  article: RefObject<HTMLElement | null>;
}) {
  const seen = useRef(new Set<number>());
  const done = useRef(false);
  const started = useRef(false);
  const latest = useRef(chapter);
  latest.current = chapter;
  const key = `${chapter.notebookId}/${chapter.sourceId}`;

  useEffect(() => {
    seen.current = new Set();
    done.current = false;
    started.current = false;
  }, [key]);

  const finish = useRef(() => {});
  finish.current = () => {
    if (done.current) return;
    done.current = true;
    emitCompanion({ type: 'chapter_completed', title: latest.current.title, notebookId: latest.current.notebookId });
  };

  useEffect(() => {
    if (!uid) return;
    const save = () => {
      const { notebookId, sourceId } = latest.current;
      const before = readRecents(uid).find((r) => r.notebookId === notebookId && r.sourceId === sourceId);
      // While the article is open the page of the PDF stays where it was
      saveRecent(uid, { ...latest.current, page: page ?? before?.page ?? 1, pages: pages || before?.pages || 0, at: Date.now() });
    };
    const timer = window.setTimeout(() => {
      save();
      if (!started.current) {
        started.current = true;
        emitCompanion({ type: 'chapter_started', title: latest.current.title });
      }
    }, started.current ? 800 : SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [uid, key, page, pages]);

  // A page counts once it has been on screen for a moment, not while leafing past
  useEffect(() => {
    if (page === null || !pages) return;
    const timer = window.setTimeout(() => {
      seen.current.add(page);
      if (isRead(seen.current, pages)) finish.current();
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [page, pages, key]);

  useEffect(() => {
    if (page !== null) return;
    const since = Date.now();
    const scrolled = (e: Event) => {
      const el = article.current;
      if (!el || e.target !== el || Date.now() - since < ARTICLE_MS) return;
      if (el.scrollHeight > el.clientHeight * 1.5 && el.scrollTop + el.clientHeight > el.scrollHeight - 240) finish.current();
    };
    document.addEventListener('scroll', scrolled, { capture: true, passive: true });
    return () => document.removeEventListener('scroll', scrolled, { capture: true });
  }, [page === null, key, article]);
}
