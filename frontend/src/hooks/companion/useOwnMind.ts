import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useProfile } from '../api/useProfile';
import { usePairAction } from './usePairAction';
import type { PairAction, ServerDecision } from '../../lib/api/companionPair';
import { chosenCompanion } from '../../lib/companion/chosen';
import { askMind } from '../../lib/companion/mind';
import { pairEngine } from '../../lib/companion/pair/engine';
import type { PageKey } from '../../lib/companion/pair/pages';
import { inQuietHours, langOf, readPrefs } from '../../lib/companion/pair/prefs';
import { sharedTalk, verdict, type Thought } from '../../lib/companion/talk';

/**
 * Connects a companion that stands on a page by itself (dashboard, documents) to the mind all of them
 * share. It speaks as itself: only it is in the cast. Settings made in the companions' box count here too.
 */
export function useOwnMind(uid: string | undefined, page: PageKey) {
  const { profile } = useProfile();
  const language = useRef<string | undefined>(undefined);
  language.current = (profile as { preferredLanguage?: string } | undefined)?.preferredLanguage;
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), [page, uid]);

  /** Whether the student wants to hear nothing they did not ask for right now. */
  const hushed = useCallback(() => {
    const p = readPrefs(uid);
    return p.muted || p.hidden || pairEngine.focusing(Date.now()) || inQuietHours(p.quietHours, new Date().getHours());
  }, [uid]);

  /** What to say about something that happened: a decision, 'quiet', or 'own_words' when nobody could think. */
  const think = useCallback(async (about: Thought): Promise<ServerDecision | 'quiet' | 'own_words'> => {
    if (!uid || !navigator.onLine) return 'own_words';
    stop.current?.abort();
    const mine = new AbortController();
    stop.current = mine;
    const p = readPrefs(uid);
    try {
      const d = await askMind({ type: 'event', ...about }, { uid, page, lang: langOf(p, language.current), style: p.style, cast: [chosenCompanion()] }, mine.signal);
      const v = verdict(d);
      return v === 'use' ? d : v;
    } catch {
      // Left the page, or something newer happened: say nothing about the old thing
      return mine.signal.aborted ? 'quiet' : 'own_words';
    }
  }, [page, uid]);

  const said = useCallback((text: string) => sharedTalk.add(uid, [{ who: chosenCompanion(), text }]), [uid]);
  const run = usePairAction(uid);
  return useMemo(() => ({ hushed, think, said, run, offer }), [hushed, think, said, run]);
}
/** Only what needs no second question may hang on a speech bubble. */
const offer = (a: PairAction | null | undefined) => (a && !a.requiresConfirmation ? a : null);
