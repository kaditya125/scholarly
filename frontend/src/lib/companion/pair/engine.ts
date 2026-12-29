import type { CompanionEvent, CompanionEventType } from '../events';
import { PRIORITY } from '../../landingGuide/director';
import { OWLS_PAGES, type CompanionKey } from '../registry';
import { thought, type Thought } from '../talk';
import { hasOwnCompanion, isSilent, PAGE_GUIDES, type Lang, type PageKey } from './pages';
import { inQuietHours, type PairPrefs } from './prefs';
import { replyTo, type PairLine } from './script';
import type { PairAction } from '../../api/companionPair';
import type { Emotion } from '../emotions';

/**
 * Decides whether something that happened deserves a word at all, and whether it needs the server to
 * think about it. No DOM, no network and no 3D: every rule here is unit-tested.
 */
export interface PairContext {
  now: number;
  hour: number;
  page: PageKey;
  lang: Lang;
  prefs: PairPrefs;
  /** Pressing keys in a field at this moment. */
  typing: boolean;
  online: boolean;
  signedIn: boolean;
}
/** An event as it is looked at: numbered, dated and tied to the page it happened on. */
export interface Seen { id: number; at: number; page: PageKey; event: CompanionEvent; priority: number; needsAi: boolean }
export interface PairDecision {
  id: number | string;
  event: string;
  source: 'script' | 'ai' | 'rules';
  intent: string;
  primary: CompanionKey;
  secondary: CompanionKey | null;
  lines: PairLine[];
  /** Acting without words. */
  reactions: { who: CompanionKey; emotion: Emotion; gesture?: string }[];
  emotion: Emotion;
  action: PairAction | null;
  requiresConfirmation: boolean;
  priority: number;
  /** The field it is about: news about a field replaces what was being said about it. */
  about?: string;
  /** Still makes sense after moving to another page. */
  travels: boolean;
}
export type SilenceReason = 'assessment' | 'own_companion' | 'hidden' | 'muted' | 'focus' | 'quiet_hours' | 'typing' | 'repeat' | 'too_soon' | 'not_relevant' | 'nothing_to_say';
export type Outcome =
  | { silent: SilenceReason }
  | { say: PairDecision; think?: Thought };

const MIN = 60_000;
interface Kind { priority: number; cooldownMs: number; travels?: true; asked?: true }
/** `asked`: the direct result of something the student just did, so it may be said at any hour. */
const KINDS: Partial<Record<CompanionEventType, Kind>> = {
  form_error: { priority: PRIORITY.warning, cooldownMs: 6000, asked: true },
  field_invalid: { priority: PRIORITY.warning, cooldownMs: 4000, asked: true },
  field_fixed: { priority: PRIORITY.feedback, cooldownMs: 20_000, asked: true },
  password_focused: { priority: PRIORITY.explain, cooldownMs: 30 * MIN, asked: true },
  role_chosen: { priority: PRIORITY.feedback, cooldownMs: 1500, asked: true },
  account_created: { priority: PRIORITY.asked, cooldownMs: MIN, travels: true, asked: true },
  email_verified: { priority: PRIORITY.asked, cooldownMs: MIN, travels: true, asked: true },
  exam_chosen: { priority: PRIORITY.feedback, cooldownMs: 3000, asked: true },
  setup_step: { priority: PRIORITY.explain, cooldownMs: 3000, asked: true },
  setup_finished: { priority: PRIORITY.asked, cooldownMs: MIN, travels: true, asked: true },
  assessment_completed: { priority: PRIORITY.asked, cooldownMs: 0, asked: true },
  chapter_completed: { priority: PRIORITY.feedback, cooldownMs: 2 * MIN },
  milestone_achieved: { priority: PRIORITY.feedback, cooldownMs: MIN },
  study_streak_updated: { priority: PRIORITY.feedback, cooldownMs: 20 * 60 * MIN },
  plan_task_done: { priority: PRIORITY.play, cooldownMs: 5 * MIN, asked: true },
  long_study_session: { priority: PRIORITY.section, cooldownMs: 25 * MIN },
  notifications_arrived: { priority: PRIORITY.section, cooldownMs: 10 * MIN },
};
/** Two unasked remarks are at least this far apart. */
const GAP_MS = { normal: MIN, quiet: 5 * MIN } as const;
const FOCUS_MS = 45 * MIN;
const NOT_RELEVANT_MS = 7 * 24 * 60 * MIN;

export class PairEngine {
  private seq = 0;
  private last = new Map<string, number>();
  private unaskedAt = -Infinity;
  private focusUntil = 0;
  private unwanted = new Map<string, number>();

  observe(event: CompanionEvent, ctx: PairContext): Seen {
    return { id: ++this.seq, at: ctx.now, page: ctx.page, event, priority: KINDS[event.type]?.priority ?? 0, needsAi: !!thought(event) && ctx.signedIn && ctx.online };
  }

  /** Why nothing may be said now, or null. `asked` is for the direct result of the student's own action. */
  private hush(ctx: PairContext, asked: boolean): SilenceReason | null {
    if (isSilent(ctx.page)) return 'assessment';
    if (hasOwnCompanion(ctx.page)) return 'own_companion';
    if (ctx.prefs.hidden) return 'hidden';
    if (ctx.prefs.muted) return 'muted';
    if (ctx.now < this.focusUntil) return 'focus';
    if (asked) return null;
    if (ctx.typing) return 'typing';
    if (inQuietHours(ctx.prefs.quietHours, ctx.hour)) return 'quiet_hours';
    if (ctx.now - this.unaskedAt < GAP_MS[ctx.prefs.frequency]) return 'too_soon';
    return null;
  }

  decide({ id, event, priority, needsAi }: Seen, ctx: PairContext): Outcome {
    const kind = KINDS[event.type];
    if (!kind) return { silent: 'nothing_to_say' };
    const why = this.hush(ctx, !!kind.asked);
    if (why) return { silent: why };
    if (ctx.now < (this.unwanted.get(event.type) ?? 0)) return { silent: 'not_relevant' };
    // The same thing about another field is news; the same thing again is not
    const { type, ...rest } = event;
    const key = kind.priority === PRIORITY.warning || type === 'setup_step' || type === 'role_chosen' ? `${type}:${JSON.stringify(rest)}` : type;
    if (ctx.now - (this.last.get(key) ?? -Infinity) < kind.cooldownMs) return { silent: 'repeat' };
    const reply = replyTo(event, ctx.lang);
    if (!reply) return { silent: 'nothing_to_say' };
    this.last.set(key, ctx.now);
    if (!kind.asked) this.unaskedAt = ctx.now;
    const say = this.decision(id, event.type, 'script', reply.intent, reply.lines, reply.action ?? null, priority, ctx.prefs.style === 'short', !!kind.travels);
    if (event.type === 'field_invalid' || event.type === 'field_fixed') say.about = `field:${event.field}`;
    const think = needsAi ? thought(event) : null;
    return think ? { say, think } : { say };
  }

  /** The first time on a page: what it is for. */
  introduce(ctx: PairContext, seen: boolean): Outcome {
    const guide = PAGE_GUIDES[ctx.page];
    if (seen || !guide.he[ctx.lang]) return { silent: 'nothing_to_say' };
    // Signing up is asked for step by step, so the next page may be introduced at once
    const guided = !ctx.signedIn || ['onboarding', 'teacher_onboarding', 'select_role', 'verify_email', 'consent', 'baseline'].includes(ctx.page);
    const why = this.hush(ctx, guided);
    if (why) return { silent: why };
    if (!guided) this.unaskedAt = ctx.now;
    const lines: PairLine[] = [{ who: OWLS_PAGES.has(ctx.page) ? 'owl' : 'male', text: guide.he[ctx.lang], emotion: 'happy' }];
    if (guide.she) lines.push({ who: 'female', text: guide.she[ctx.lang], emotion: 'encouraging' });
    return { say: this.decision(++this.seq, 'page_opened', 'script', 'page_help', lines, null, PRIORITY.section, ctx.prefs.style === 'short', false) };
  }

  /** Whether advice about a measured weak topic may be asked for now; counts as an unasked remark. */
  mayAdvise(ctx: PairContext): boolean {
    if (this.hush(ctx, false) || !ctx.signedIn || !ctx.online || ctx.now < (this.unwanted.get('advice') ?? 0)) return false;
    this.unaskedAt = ctx.now;
    return true;
  }

  decision(id: number | string, event: string, source: PairDecision['source'], intent: string, lines: PairLine[], action: PairAction | null, priority: number, short: boolean, travels: boolean, reactions: PairDecision['reactions'] = []): PairDecision {
    const kept = short ? lines.slice(0, 1) : lines;
    const first = kept[0] ?? reactions[0];
    return { id, event, source, intent, primary: first.who, secondary: kept[1]?.who ?? null, lines: kept, reactions, emotion: first.emotion, action, requiresConfirmation: !!action?.requiresConfirmation, priority, travels };
  }

  focus(now: number) { this.focusUntil = now + FOCUS_MS; }
  unfocus() { this.focusUntil = 0; }
  focusing(now: number) { return now < this.focusUntil; }
  notRelevant(event: string, now: number) { this.unwanted.set(event, now + NOT_RELEVANT_MS); }
}
/** One for the whole app, so moving between pages does not reset what was already said. */
export const pairEngine = new PairEngine();

const seenKey = (uid?: string) => `sadhya_pair_seen_v1_${uid ?? 'visitor'}`;
const readSeen = (uid?: string): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(seenKey(uid)) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};
export const pageSeen = (uid: string | undefined, page: PageKey) => readSeen(uid).includes(page);
export function markPageSeen(uid: string | undefined, page: PageKey): void {
  try {
    localStorage.setItem(seenKey(uid), JSON.stringify([...new Set([...readSeen(uid), page])]));
  } catch {
    // storage unavailable: it may be introduced again
  }
}
