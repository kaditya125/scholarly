import { notificationService, type InAppNotification, type UserNotificationPreferences } from '../../services/notification/notification.service';
import { getQuietHoursDelay } from '../notifications/SchedulingEngine';
import { companionBriefService } from '../../services/companion/companionBrief.service';
import { PlannerRepository } from '../../repositories/planner.repository';
import type { ExamDate } from '../../services/exam/examDate';
import type { Recommendation } from '../../services/companion/companionBrain';

/**
 * The reminders Sadhya sends on its own: an exam date coming close, tasks waiting in the study plan,
 * or one suggestion from the companion. At most one a day, never in quiet hours, and only from
 * something recorded: a date somebody set, a task in the plan, or a measured result.
 */

/** Days before an exam worth a reminder. Naming the days, not a range, keeps it from repeating nightly. */
const COUNTDOWN_DAYS = [30, 14, 7, 3, 1, 0];
/** Suggestions about results. Plain "next step" advice is not worth interrupting anyone for. */
const WORTH_SAYING = new Set(['WEAK_TOPIC', 'WELCOME_BACK', 'SMALLER_STEP', 'STRETCH']);
const DAY = 86400000;

export interface PlanTask { title: string; completed?: boolean; type?: string }
export type Reminder = Pick<InAppNotification, 'category' | 'type' | 'title' | 'body' | 'actionUrl' | 'priority' | 'metadata'>;

export interface ReminderFacts {
  examName: string | null;
  examDate: ExamDate;
  /** The student's local date, YYYY-MM-DD, and the plan keyed by date. */
  today: string;
  schedule: Record<string, PlanTask[]>;
  recommendations: Pick<Recommendation, 'id' | 'kind' | 'reason' | 'speech' | 'actions'>[];
}

const open = (tasks: PlanTask[] = []) => tasks.filter((t) => !t.completed && t.type !== 'break');
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** The one thing most worth saying today, or null. Pure. */
export function chooseReminder(f: ReminderFacts): Reminder | null {
  const { status, daysRemaining: days, stage, date } = f.examDate;
  if (status !== 'NONE' && days !== null && COUNTDOWN_DAYS.includes(days)) {
    const when = days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
    const exam = f.examName || 'Your exam';
    return {
      category: 'reminder', type: 'exam.countdown', priority: days <= 3 ? 'high' : 'medium',
      title: status === 'OFFICIAL' ? `${exam}${stage ? ` ${stage}` : ''} is ${when}`
        : status === 'TENTATIVE' ? `${exam} may be ${when}` : `Your target date is ${when}`,
      body: status === 'OFFICIAL' ? `Official date: ${date}.`
        : status === 'TENTATIVE' ? `The date ${date} is tentative. Please check the official notice.` : `You set ${date} for ${exam}.`,
      actionUrl: '/plan', metadata: { dateStatus: status, date },
    };
  }

  const todays = open(f.schedule[f.today]);
  const overdue = Object.entries(f.schedule).filter(([d]) => d < f.today).flatMap(([, tasks]) => open(tasks));
  if (todays.length || overdue.length) {
    const first = (todays[0] ?? overdue[0]).title;
    return {
      category: 'reminder', type: 'plan.reminder', priority: 'medium',
      title: todays.length ? `${count(todays.length, 'task')} in your plan today` : `${count(overdue.length, 'task')} waiting in your plan`,
      body: `First: ${first}.${todays.length && overdue.length ? ` ${overdue.length} from earlier ${overdue.length === 1 ? 'is' : 'are'} still open.` : ''}`,
      actionUrl: '/planner', metadata: { today: todays.length, overdue: overdue.length },
    };
  }

  const tip = f.recommendations.find((r) => WORTH_SAYING.has(r.kind));
  if (!tip) return null;
  const link = tip.actions.find((a) => a.kind === 'link');
  return {
    category: 'recommendation', type: 'companion.suggestion', priority: 'low',
    title: 'A suggestion from your companion', body: `${tip.speech[0]} (${tip.reason}.)`,
    actionUrl: link?.kind === 'link' ? link.to : '/plan', metadata: { reasonId: tip.id },
  };
}

/** From the settings screen. Values from the older screen, which nothing read, count as daily. */
export function reminderGapDays(prefs: { frequency?: string; reminder?: boolean }): number | null {
  if (prefs.reminder === false || prefs.frequency === 'off') return null;
  return /weekly/i.test(prefs.frequency ?? '') ? 7 : 1;
}

export interface CompanionTriggerResult { userId: string; triggered: boolean; type?: string }

export class ProactiveCompanion {
  private planner = new PlannerRepository();

  /** Safe to call again the same day: the entry's id is the day (or week) itself. */
  async evaluateUser(userId: string, now = new Date()): Promise<CompanionTriggerResult> {
    const nothing = { userId, triggered: false };
    const prefs = (await notificationService.getPreferences(userId)) as UserNotificationPreferences & { frequency?: string };
    const gap = reminderGapDays(prefs);
    if (gap === null || getQuietHoursDelay(prefs.quietHours, prefs.timezone) > 0) return nothing;

    const [timetable, brief] = await Promise.all([
      this.planner.getTimetableByUserId(userId).catch(() => null),
      companionBriefService.getBrief(userId).catch(() => null),
    ]);
    const today = localDate(now, prefs.timezone);
    const reminder = chooseReminder({
      examName: brief?.scope.label ?? null,
      examDate: brief?.examDate ?? { status: 'NONE', date: null, stage: null, daysRemaining: null, sourceUrl: null },
      today, schedule: (timetable?.schedule ?? {}) as Record<string, PlanTask[]>,
      recommendations: brief?.recommendations ?? [],
    });
    if (!reminder) return nothing;

    const slot = gap === 1 ? today : `week-${Math.floor(Date.parse(today) / (7 * DAY))}`;
    // An exam date is told even to someone who asked for a weekly reminder.
    const key = reminder.type === 'exam.countdown' ? `reminder-exam-${today}`
      // The same advice at most once a week.
      : reminder.type === 'companion.suggestion' ? `reminder-tip-${Math.floor(Date.parse(today) / (7 * DAY))}` : `reminder-${slot}`;
    const triggered = await notificationService.notifyInApp({
      ...reminder, userId, dedupeKey: key,
      // Tomorrow "today's tasks" would be untrue.
      expiresAt: new Date(now.getTime() + (gap === 1 ? 1 : 3) * DAY),
    });
    return triggered ? { userId, triggered, type: reminder.type } : nothing;
  }
}

export function localDate(now: Date, timezone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export const proactiveCompanion = new ProactiveCompanion();
