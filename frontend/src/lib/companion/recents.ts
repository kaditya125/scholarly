/** Chapters this student opened on this device, for "Continue learning". Newest first. */
export interface RecentChapter {
  notebookId: string;
  sourceId: string;
  title: string;
  book: string;
  subject: string;
  page: number;
  pages: number;
  at: number;
}
const MAX = 12;
const key = (uid: string) => `sadhya_recent_chapters_v1_${uid}`;

export function readRecents(uid: string): RecentChapter[] {
  try {
    const list = JSON.parse(localStorage.getItem(key(uid)) ?? '[]');
    return Array.isArray(list) ? list.filter((r) => r?.notebookId && r?.sourceId && r?.title) : [];
  } catch {
    return [];
  }
}

export function saveRecent(uid: string, chapter: RecentChapter): void {
  const rest = readRecents(uid).filter((r) => r.sourceId !== chapter.sourceId || r.notebookId !== chapter.notebookId);
  try {
    localStorage.setItem(key(uid), JSON.stringify([chapter, ...rest].slice(0, MAX)));
  } catch {
    // storage unavailable: nothing to continue from
  }
}

export const readerLink = (r: Pick<RecentChapter, 'notebookId' | 'sourceId' | 'title' | 'book' | 'subject'> & { page?: number }) =>
  `/read?${new URLSearchParams({
    notebookId: r.notebookId, sourceId: r.sourceId, title: r.title, book: r.book, subject: r.subject,
    ...(r.page && r.page > 1 ? { page: String(r.page) } : {}),
  })}`;

/** Reached the last page after seeing most of the others: jumping to the end is not reading it. */
export const isRead = (seen: ReadonlySet<number>, pages: number) => pages > 0 && seen.has(pages) && seen.size >= Math.ceil(pages * 0.7);
