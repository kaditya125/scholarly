import { companionPairApi, type RespondBody, type ServerDecision } from '../api/companionPair';
import type { Lang, PageKey } from './pair/pages';
import type { PairPrefs } from './pair/prefs';
import type { CompanionKey } from './registry';
import { sharedTalk, type Turn } from './talk';

export interface Asking { uid: string; page: PageKey; lang: Lang; style: PairPrefs['style']; cast?: CompanionKey[]; to?: CompanionKey; unread?: number; recent?: Turn[] }
/** One question to the shared mind. Everything about the student comes from the server's own records. */
export function askMind(trigger: RespondBody['trigger'], a: Asking, signal?: AbortSignal): Promise<ServerDecision> {
  const recent = (a.recent ?? sharedTalk.turns(a.uid)).slice(-5).map((t) => ({ who: t.who, text: t.text.slice(0, 400) }));
  return companionPairApi.respond({
    trigger, page: a.page, lang: a.lang, style: a.style, recent, declined: sharedTalk.declined(a.uid),
    ...(a.unread !== undefined ? { unread: a.unread } : {}), ...(a.cast ? { cast: a.cast } : {}), ...(a.to ? { to: a.to } : {}),
  }, signal);
}
