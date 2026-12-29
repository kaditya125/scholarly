/**
 * What happens in the app, told to whichever companion is on screen.
 *
 * Every event is sent by the code that saw it happen (a graded test, an opened chapter); nothing here
 * makes one up. If no companion is there to react, as during a test, the most important result is kept
 * for a short while and delivered once, on the next page that has one.
 */
export interface CompanionEventMap {
  dashboard_opened: Record<never, never>;
  documents_opened: Record<never, never>;
  book_opened: { title: string };
  chapter_started: { title: string };
  chapter_completed: { title: string; notebookId?: string };
  practice_started: { topic?: string };
  answer_correct: Record<never, never>;
  answer_incorrect: Record<never, never>;
  assessment_completed: { accuracy?: number; baseline?: boolean };
  pyq_opened: { label: string };
  study_streak_updated: { days: number };
  milestone_achieved: { title: string };
  long_study_session: { minutes: number };
  exam_approaching: { text: string; days: number };
  weak_topic_detected: { topic: string };
  student_returned: { minutes: number };
  mascot_poked: { zone: 'head' | 'body' | 'feet' };
  /* Forms and set-up. Which field and what kind of problem, never what was typed. */
  role_chosen: { role: 'student' | 'teacher' };
  field_invalid: { field: FormField; problem: 'format' | 'short' | 'missing' };
  field_fixed: { field: FormField };
  password_focused: Record<never, never>;
  form_error: { kind: FormErrorKind };
  account_created: Record<never, never>;
  email_verified: Record<never, never>;
  exam_chosen: { exam: string; step?: string };
  setup_step: { step: string };
  setup_finished: { /** The exam has a starting check, which comes next. */ check: boolean };
  notifications_arrived: { count: number };
  plan_task_done: Record<never, never>;
}
export type FormField = 'email' | 'password' | 'name' | 'other';
export type FormErrorKind = 'email_taken' | 'wrong_credentials' | 'bad_email' | 'weak_password' | 'name_missing' | 'network' | 'too_many' | 'popup' | 'role_conflict' | 'link_expired' | 'not_verified' | 'choice_missing' | 'other';
export type CompanionEventType = keyof CompanionEventMap;
export type CompanionEvent = { [K in CompanionEventType]: { type: K } & CompanionEventMap[K] }[CompanionEventType];

/** Returns true when it reacted; then nobody else does, so two companions never answer at once. */
type Listener = (event: CompanionEvent) => boolean | void;

/** The companion on the page comes before the small note used on pages without one. */
export const enum Rank { Note, Stage }
const listeners: { fn: Listener; rank: Rank }[] = [];

export function onCompanionEvent(fn: Listener, rank: Rank = Rank.Stage): () => void {
  const entry = { fn, rank };
  listeners.push(entry);
  listeners.sort((a, b) => b.rank - a.rank);
  return () => void listeners.splice(listeners.indexOf(entry), 1);
}

/** Worth hearing about a little later. Everything else only means something at that moment. */
const KEPT: Partial<Record<CompanionEventType, number>> = { assessment_completed: 3, milestone_achieved: 2, chapter_completed: 1, account_created: 1, email_verified: 1, setup_finished: 1 };
const KEY = 'sadhya_companion_event_v1';
/** Older than this, a reaction would look unrelated to what the student just did. */
export const KEPT_MAX_AGE_MS = 30 * 60 * 1000;

function readKept(now: number): CompanionEvent | null {
  try {
    const { at, event } = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') ?? {};
    if (typeof at !== 'number' || now - at > KEPT_MAX_AGE_MS || !KEPT[event?.type as CompanionEventType]) return null;
    return event;
  } catch {
    return null;
  }
}

export function emitCompanion(event: CompanionEvent, now = Date.now()): void {
  for (const { fn } of [...listeners]) if (fn(event)) return;
  const worth = KEPT[event.type];
  if (!worth) return;
  const kept = readKept(now);
  if (kept && KEPT[kept.type]! > worth) return;
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ at: now, event }));
  } catch {
    // storage unavailable: the student simply gets no reaction
  }
}

/** Reads and clears the kept event, so a reaction never replays. */
export function takeKeptEvent(now = Date.now()): CompanionEvent | null {
  const event = readKept(now);
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // nothing was kept then
  }
  return event;
}
