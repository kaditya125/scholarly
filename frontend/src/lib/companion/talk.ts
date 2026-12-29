import type { ServerDecision } from '../api/companionPair';
import type { CompanionEvent } from './events';
import type { CompanionKey } from './registry';

/**
 * What all companions of this browser tab share: what was said a moment ago, by whom and where, and what
 * the student turned down. So the one on the dashboard knows what the owl said on another page, and none
 * of them repeats another. It stays in this tab and is gone when the student signs out or clears it.
 */
export interface Turn { who: 'student' | CompanionKey; text: string }
interface Session { turns: Turn[]; declined: string[] }
const KEEP = 12;
const EMPTY: Session = { turns: [], declined: [] };
const key = (uid: string) => `sadhya_companions_talk_v1_${uid}`;

function read(uid: string): Session {
  try {
    const v = JSON.parse(sessionStorage.getItem(key(uid)) ?? 'null');
    return Array.isArray(v?.turns) && Array.isArray(v?.declined) ? v : EMPTY;
  } catch {
    return EMPTY;
  }
}
function write(uid: string, s: Session): void {
  try {
    sessionStorage.setItem(key(uid), JSON.stringify(s));
  } catch {
    // storage unavailable: they simply forget sooner
  }
}
export const sharedTalk = {
  turns: (uid: string | undefined): Turn[] => (uid ? read(uid).turns : []),
  add(uid: string | undefined, turns: Turn[]): void {
    if (!uid || !turns.length) return;
    const s = read(uid);
    write(uid, { ...s, turns: [...s.turns, ...turns.map((t) => ({ who: t.who, text: t.text.slice(0, 400) }))].slice(-KEEP) });
  },
  decline(uid: string | undefined, actionId: string): void {
    if (!uid) return;
    const s = read(uid);
    write(uid, { ...s, declined: [...new Set([...s.declined, actionId])].slice(-KEEP) });
  },
  declined: (uid: string | undefined): string[] => (uid ? read(uid).declined : []),
  clear(uid: string | undefined): void {
    if (!uid) return;
    try {
      sessionStorage.removeItem(key(uid));
    } catch {
      // nothing was kept then
    }
  },
  /** Somebody else sits down at this computer. */
  clearOthers(uid: string | undefined): void {
    try {
      for (const k of Object.keys(sessionStorage)) if (k.startsWith(key('')) && k !== key(uid ?? '')) sessionStorage.removeItem(k);
    } catch {
      // storage unavailable
    }
  },
};

/** A finished thing worth thinking about; forms and steps are answered at once with fixed words. */
export interface Thought { event: string; data: { accuracy?: number; topic?: string; title?: string; days?: number; minutes?: number } }
export function thought(e: CompanionEvent): Thought | null {
  switch (e.type) {
    case 'assessment_completed': return e.baseline ? { event: 'baseline_result', data: {} } : typeof e.accuracy === 'number' ? { event: 'test_result', data: { accuracy: e.accuracy } } : null;
    case 'chapter_completed': return { event: 'chapter_completed', data: named(e.title) };
    case 'milestone_achieved': return { event: 'milestone', data: named(e.title) };
    case 'study_streak_updated': return { event: 'streak', data: { days: e.days } };
    case 'long_study_session': return { event: 'long_session', data: { minutes: Math.min(1440, Math.round(e.minutes)) } };
    case 'setup_finished': return { event: 'setup_finished', data: {} };
    default: return null;
  }
}
const named = (title: string) => (title.trim() ? { title: title.trim().slice(0, 80) } : {});

/**
 * What to do with an answer about an event: act on it, stay quiet because the model chose to, or use the
 * browser's own words because there was no model.
 */
export function verdict(r: ServerDecision): 'use' | 'quiet' | 'own_words' {
  if (r.source === 'ai' && r.silent) return 'quiet';
  return r.lines.length || r.reactions?.length ? 'use' : 'own_words';
}
