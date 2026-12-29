/**
 * How many model calls the companions may make. Counted in memory: there is one API process (see
 * middleware/rateLimiter.ts), and a restart only gives a little of the allowance back.
 */
const num = (name: string, def: number) => {
  const v = Number.parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(v) && v >= 0 ? v : def;
};
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export class PairBudget {
  private users = new Map<string, { since: number; used: number; unasked: number }>();
  private hour = { since: 0, used: 0 };

  constructor(private limits = { perUser: ['COMPANION_AI_DAILY_PER_USER', 60], perHour: ['COMPANION_AI_HOURLY_TOTAL', 600] } as Record<'perUser' | 'perHour', [string, number]>) {}

  /** Takes one call out of the allowance; false when there is none left. Remarks nobody asked for may use less than half of it, so questions always find some. */
  take(userId: string, now = Date.now(), unasked = false): boolean {
    if (now - this.hour.since >= HOUR) this.hour = { since: now, used: 0 };
    let mine = this.users.get(userId);
    if (!mine || now - mine.since >= DAY) this.users.set(userId, (mine = { since: now, used: 0, unasked: 0 }));
    const most = num(...this.limits.perUser);
    if (mine.used >= most || (unasked && mine.unasked >= most * 0.4) || this.hour.used >= num(...this.limits.perHour)) return false;
    mine.used += 1;
    if (unasked) mine.unasked += 1;
    this.hour.used += 1;
    if (this.users.size > 5000) for (const [id, u] of this.users) if (now - u.since >= DAY) this.users.delete(id);
    return true;
  }
}
export const pairBudget = new PairBudget();
/** People without an account, counted by address, with a small purse of their own so they can never use up the students'. */
export const visitorBudget = new PairBudget({ perUser: ['COMPANION_AI_DAILY_PER_VISITOR', 12], perHour: ['COMPANION_AI_HOURLY_VISITORS', 100] });
