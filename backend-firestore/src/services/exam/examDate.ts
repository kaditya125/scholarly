import type { ExamOfficialNotification } from '../../types/exam.types';

/**
 * How sure we are of an exam date. A student plans months around it, so a guess must never look like
 * a fact:
 *   OFFICIAL   read from the authority's own notice, which is on file (source page and its hash)
 *   TENTATIVE  a date we hold without that notice behind it
 *   STUDENT    the date the student set as their own target
 *   NONE       nothing known; nothing is said
 */
export type ExamDateStatus = 'OFFICIAL' | 'TENTATIVE' | 'STUDENT' | 'NONE';

export interface ExamDate {
  status: ExamDateStatus;
  date: string | null;
  /** "Tier I (CBE)"; null for the student's own date. */
  stage: string | null;
  daysRemaining: number | null;
  sourceUrl: string | null;
}

export const NO_EXAM_DATE: ExamDate = { status: 'NONE', date: null, stage: null, daysRemaining: null, sourceUrl: null };

const DAY = 86400000;
const ISO = /^\d{4}-\d{2}-\d{2}/;
/** Whole calendar days in India, where every exam on Sadhya is held. */
const dayNumber = (ms: number) => Math.floor((ms + 5.5 * 3600000) / DAY);

export function daysUntil(date: string, now: number): number | null {
  if (!ISO.test(date)) return null;
  const at = Date.parse(`${date.slice(0, 10)}T00:00:00+05:30`);
  return Number.isNaN(at) ? null : dayNumber(at) - dayNumber(now);
}

/** A notice is a particular document. A link to the authority's front page proves nothing. */
function hasOfficialNotice(n: ExamOfficialNotification): boolean {
  if (!/^[a-f0-9]{64}$/i.test(n.sourceDocumentHash || '')) return false;
  try {
    const url = new URL(n.sourceUrl);
    return url.protocol === 'https:' && url.pathname.length > 1;
  } catch {
    return false;
  }
}

export function examDateOf(input: {
  notification: ExamOfficialNotification | null;
  /** The year the student is sitting the exam; another cycle's dates are not theirs. */
  targetYear?: string | null;
  goalDate?: string | null;
  now: number;
}): ExamDate {
  const { notification: n, targetYear, goalDate, now } = input;
  if (n && (!targetYear || !n.cycleId || String(n.cycleId).includes(targetYear))) {
    const next = (n.importantDates?.examStagesDates ?? [])
      .map((s) => ({ stage: s.stageName, date: s.startDate, days: s.startDate ? daysUntil(s.startDate, now) : null }))
      .filter((s) => s.days !== null && s.days >= 0)
      .sort((a, b) => a.days! - b.days!)[0];
    if (next) {
      const official = hasOfficialNotice(n);
      return {
        status: official ? 'OFFICIAL' : 'TENTATIVE', date: next.date!, stage: next.stage ?? null,
        daysRemaining: next.days, sourceUrl: official ? n.sourceUrl : null,
      };
    }
  }
  const own = goalDate ? daysUntil(goalDate, now) : null;
  if (own !== null && own >= 0) return { status: 'STUDENT', date: goalDate!.slice(0, 10), stage: null, daysRemaining: own, sourceUrl: null };
  return NO_EXAM_DATE;
}
