import { useEffect } from 'react';
import { emitCompanion } from '../../lib/companion/events';

/** Tells the companion when the student's real streak or badges have grown since the last visit. */
export function useStudentMilestones(uid: string | undefined, streak: number | undefined, badges: string[] | undefined) {
  const list = badges?.join('\n');
  useEffect(() => {
    if (!uid || streak === undefined) return;
    const key = `sadhya_companion_milestones_v1_${uid}`;
    // Once the companion has walked in and said hello; before that the news would be lost
    const timer = window.setTimeout(() => {
      let before: { streak?: number; badges?: string[] } | null = null;
      try {
        before = JSON.parse(localStorage.getItem(key) ?? 'null');
        localStorage.setItem(key, JSON.stringify({ streak, badges: badges ?? [] }));
      } catch {
        return;
      }
      if (!before) return; // first time here: nothing to compare with, so nothing is new
      const fresh = (badges ?? []).find((b) => !before.badges?.includes(b));
      if (fresh) emitCompanion({ type: 'milestone_achieved', title: fresh });
      else if (streak > (before.streak ?? 0)) emitCompanion({ type: 'study_streak_updated', days: streak });
    }, 7000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, streak, list]);
}
