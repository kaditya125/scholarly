import type { PairAction } from './contract';
import { pageKnowledge, type PageKey } from './pages';
import type { PairFacts } from './facts';

/**
 * Everything the companions can offer to do. The model only picks an id from the list made for this
 * student and page; what the action does, and whether they are asked first, is decided here. Nothing on
 * this list submits a form, accepts terms, sends a message, spends money, changes an account or marks.
 */

type Lang = 'hi' | 'en';
const say = (lang: Lang, hi: string, en: string) => (lang === 'hi' ? hi : en);

/** Pages a companion may open by itself choosing; checkout, account and legal steps stay the person's own idea. */
const OPENABLE: ReadonlySet<PageKey> = new Set<PageKey>([
  'dashboard', 'chat', 'tests', 'documents', 'plan', 'planner', 'report', 'analytics', 'coverage', 'notebooks', 'flashcards', 'baseline', 'notifications', 'settings', 'support',
  'doubts', 'groups', 'community', 'my_classes', 'podcasts', 'leaderboard', 'passport', 'explore', 'profile', 'refer', 'teach', 'terms', 'privacy', 'refunds',
]);

export interface OfferedAction { action: PairAction; hint: string }

/** Someone without an account can only be shown public pages. */
const FOR_VISITORS: PageKey[] = ['signup', 'signin', 'pricing', 'privacy', 'terms', 'refunds'];
export function visitorActions(page: PageKey, lang: Lang): OfferedAction[] {
  return FOR_VISITORS.filter((p) => p !== page).map((p) => {
    const { title, does } = pageKnowledge(p);
    return { action: { id: `open_${p}`, label: say(lang, `${title} kholo`, `Open ${title}`), level: 'recommend', requiresConfirmation: false, run: { kind: 'page', page: p } }, hint: `Opens ${title}. ${does}` };
  });
}

export function offeredActions(o: { facts: PairFacts; page: PageKey; lang: Lang; question: string | null; unread?: number; declined?: string[] }): OfferedAction[] {
  const { facts, page, lang, question } = o;
  const out: OfferedAction[] = [];
  const no = new Set(o.declined ?? []);
  const add = (action: PairAction, hint: string) => void (no.has(action.id) || out.some((a) => a.action.id === action.id) || out.push({ action, hint }));

  facts.suggestions.forEach((s, i) => s.actions.slice(0, 2).forEach((a, j) => {
    const id = `suggestion_${i + 1}_${j + 1}`;
    if (a.kind === 'link') add({ id, label: a.label, level: 'recommend', requiresConfirmation: false, run: { kind: 'link', to: a.to } }, `${a.label} (because: ${s.reason})`);
    else {
      const { label, kind: _kind, ...test } = a;
      add({ id, label, level: 'prepare', requiresConfirmation: false, run: { kind: 'test', test } }, `${label} (because: ${s.reason})`);
    }
  }));
  add({ id: 'practise_topic', label: say(lang, '10 sawaal lagao', 'Practise 10 questions'), level: 'prepare', requiresConfirmation: false, run: { kind: 'test', test: { mode: 'study', count: 10 } } },
    'Opens 10 practice questions on one topic. Needs "topic", taken from the question or from the facts.');
  if (question) {
    add({ id: 'ask_tutor', label: say(lang, 'Tutor se poora samjho', 'Ask the tutor in full'), level: 'prepare', requiresConfirmation: false, run: { kind: 'tutor', prompt: question } },
      'Opens the AI tutor with this question, for a full explanation with steps and sources.');
  }
  if (facts.plan?.missedEarlier) {
    add({
      id: 'rebalance_plan', label: say(lang, 'Plan dobara baantein', 'Rebalance my plan'), level: 'confirm', requiresConfirmation: true, run: { kind: 'local', what: 'rebalance_plan' },
      confirm: say(lang, `${facts.plan.missedEarlier} chhoote hue kaam aage ke dinon mein baant diye jaayenge. Aapka timetable badal jaayega.`, `Your ${facts.plan.missedEarlier} missed tasks will be spread over the coming days. Your timetable will change.`),
    }, 'Spreads missed plan tasks over the coming days. Changes the timetable, so the student is asked first.');
  }
  if (o.unread) {
    add({
      id: 'read_notifications', label: say(lang, 'Sab read mark karo', 'Mark all as read'), level: 'confirm', requiresConfirmation: true, run: { kind: 'local', what: 'read_notifications' },
      confirm: say(lang, `${o.unread} notifications read mark ho jaayengi.`, `${o.unread} notifications will be marked as read.`),
    }, 'Marks every notification as read. The student is asked first.');
  }
  add({ id: 'take_break', label: say(lang, 'Chhota break', 'Take a break'), level: 'execute', requiresConfirmation: false, run: { kind: 'local', what: 'break' } }, 'Opens short break activities.');
  add({ id: 'focus', label: say(lang, 'Mujhe focus karne do', 'Let me focus'), level: 'execute', requiresConfirmation: false, run: { kind: 'local', what: 'focus' } }, 'The companions stay quiet for 45 minutes.');

  const pages = [...pageKnowledge(page).next, ...OPENABLE].filter((p) => p !== page && OPENABLE.has(p));
  for (const p of new Set(pages)) {
    const { title, does } = pageKnowledge(p);
    add({ id: `open_${p}`, label: say(lang, `${title} kholo`, `Open ${title}`), level: 'recommend', requiresConfirmation: false, run: { kind: 'page', page: p } }, `Opens ${title}. ${does}`);
  }
  return out;
}

/** Turns the model's choice into a real action, or nothing. */
export function resolveAction(id: string | null | undefined, topic: string | null | undefined, offered: OfferedAction[], known: { question: string | null; facts: PairFacts; topic?: string }, lang: Lang): PairAction | null {
  const found = offered.find((o) => o.action.id === id)?.action;
  if (!found) return null;
  if (found.id !== 'practise_topic') return found;
  // The topic must come from the student or from their record, never from the model alone
  const from = [known.question ?? '', known.topic ?? '', ...known.facts.weak.map((t) => t.topic), ...known.facts.strong.map((t) => t.topic)].join('\n').toLowerCase();
  const wanted = topic?.trim();
  if (!wanted || !from.includes(wanted.toLowerCase())) return null;
  const name = wanted.length > 24 ? '' : `${wanted}: `;
  return { ...found, label: `${name}${found.label}`, run: { kind: 'test', test: { mode: 'study', count: 10, topic: wanted } } } as PairAction;
}
