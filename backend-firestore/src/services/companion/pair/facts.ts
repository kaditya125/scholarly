import { companionBriefService } from '../companionBrief.service';
import type { CompanionAction } from '../companionBrain';
import { userProfileService } from '../../userProfile.service';
import { PlannerRepository } from '../../../repositories/planner.repository';
import { logger } from '../../../utils/logger';

/** What the companions may say about a student: measured or saved by the student, nothing inferred. */
export interface PairFacts {
  goal: string | null;
  targetYear: string | null;
  subjects: string[];
  selfReportedLevel: string | null;
  examDate: { status: string; date: string | null; daysRemaining: number | null };
  weak: { topic: string; accuracy: number; answered: number }[];
  strong: { topic: string; accuracy: number; answered: number }[];
  practice: { testsTaken: number; /** What the last result is in words, so it is not called good when it is not. */ reading: 'low' | 'middling' | 'good' | null; lastAccuracy: number | null; daysSinceLast: number | null; recentAccuracies: number[] } | null;
  plan: { tasksToday: number; doneToday: number; missedEarlier: number; next: string | null } | null;
  suggestions: { reason: string; actions: CompanionAction[] }[];
  /** Parts that could not be read just now. Not the same as "none". */
  unavailable: string[];
  /** The language they chose in their profile. */
  language: string | null;
}

const TTL_MS = 60_000;
const cache = new Map<string, { at: number; facts: PairFacts }>();
const planner = new PlannerRepository();
const DAY = 86_400_000;

export async function loadFacts(userId: string, now = Date.now()): Promise<PairFacts> {
  const kept = cache.get(userId);
  if (kept && now - kept.at < TTL_MS) return kept.facts;

  const unavailable: string[] = [];
  const failed = (part: string) => (e: any) => {
    logger.warn('[CompanionPair] fact unavailable', { part, error: e?.message });
    unavailable.push(part);
    return null;
  };
  const [brief, profile, timetable] = await Promise.all([
    companionBriefService.getBrief(userId).catch(failed('progress')),
    userProfileService.getProfile(userId).catch(failed('profile')),
    planner.getTimetableByUserId(userId).catch(failed('plan')),
  ]);
  unavailable.push(...(brief?.degraded ?? []));

  const topics = (list: { topic: string; accuracy: number; answered: number }[] = []) =>
    list.slice(0, 3).map((t) => ({ topic: t.topic, accuracy: Math.round(t.accuracy), answered: t.answered }));
  const today = new Date(now).toISOString().slice(0, 10);
  const days = timetable?.schedule ?? null;
  const todays = days?.[today] ?? [];
  const last = brief?.attempts?.[0];

  const facts: PairFacts = {
    goal: brief?.scope.label ?? profile?.targetExam ?? null,
    targetYear: brief?.scope.targetYear ?? null,
    subjects: (profile?.subjects ?? []).slice(0, 8),
    selfReportedLevel: profile?.preparationLevel ?? null,
    examDate: { status: brief?.examDate.status ?? 'NONE', date: brief?.examDate.date ?? null, daysRemaining: brief?.examDate.daysRemaining ?? null },
    weak: topics(brief?.weak),
    strong: topics(brief?.strong),
    practice: !brief || unavailable.includes('progress') ? null : {
      testsTaken: brief.testsTaken,
      reading: !last ? null : last.accuracy >= 75 ? 'good' : last.accuracy >= 60 ? 'middling' : 'low',
      lastAccuracy: last ? Math.round(last.accuracy) : null,
      daysSinceLast: last ? Math.max(0, Math.floor((now - last.at) / DAY)) : null,
      recentAccuracies: brief.attempts.map((a) => Math.round(a.accuracy)),
    },
    plan: days && {
      tasksToday: todays.length,
      doneToday: todays.filter((t) => t.completed).length,
      missedEarlier: Object.entries(days).filter(([d]) => d < today).flatMap(([, tasks]) => tasks).filter((t) => !t.completed).length,
      next: todays.find((t) => !t.completed)?.title ?? null,
    },
    suggestions: (brief?.recommendations ?? []).slice(0, 3).map((r) => ({ reason: r.reason, actions: r.actions })),
    unavailable: [...new Set(unavailable)],
    language: profile?.preferredLanguage ?? null,
  };
  // Something failed: try again next time instead of repeating the gap for a minute
  if (!facts.unavailable.length) cache.set(userId, { at: now, facts });
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return facts;
}

/** After a graded test or a changed plan. */
export const forgetFacts = (userId: string) => void cache.delete(userId);
