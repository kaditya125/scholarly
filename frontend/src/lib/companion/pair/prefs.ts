import type { Lang } from './pages';

export interface PairPrefs {
  lang?: Lang;
  frequency: 'normal' | 'quiet';
  style: 'normal' | 'short' | 'simple';
  muted: boolean;
  hidden: boolean;
  animation: boolean;
  quietHours: { from: number; to: number } | null;
}
export const DEFAULT_PREFS: PairPrefs = { frequency: 'normal', style: 'normal', muted: false, hidden: false, animation: true, quietHours: { from: 23, to: 6 } };

const key = (uid?: string) => `sadhya_pair_prefs_v1_${uid ?? 'visitor'}`;
export function readPrefs(uid?: string): PairPrefs {
  try {
    const v = JSON.parse(localStorage.getItem(key(uid)) ?? 'null');
    return v && typeof v === 'object' ? { ...DEFAULT_PREFS, ...v } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}
export function keepPrefs(uid: string | undefined, prefs: PairPrefs): void {
  try {
    localStorage.setItem(key(uid), JSON.stringify(prefs));
  } catch {
    // storage unavailable: they last until the page is reloaded
  }
}

/** Their own choice, else the language in their learning profile, else Hinglish. */
export function langOf(prefs: Pick<PairPrefs, 'lang'>, profileLanguage?: string | null): Lang {
  return prefs.lang ?? (/^english$/i.test(profileLanguage?.trim() ?? '') ? 'en' : 'hi');
}
export function inQuietHours(q: PairPrefs['quietHours'], hour: number): boolean {
  if (!q || q.from === q.to) return false;
  return q.from < q.to ? hour >= q.from && hour < q.to : hour >= q.from || hour < q.to;
}
