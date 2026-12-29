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
  private users = new Map<string, { since: number; used: number }>();
  private hour = { since: 0, used: 0 };

  /** Takes one call out of the allowance; false when there is none left. */
  take(userId: string, now = Date.now()): boolean {
    if (now - this.hour.since >= HOUR) this.hour = { since: now, used: 0 };
    let mine = this.users.get(userId);
    if (!mine || now - mine.since >= DAY) this.users.set(userId, (mine = { since: now, used: 0 }));
    if (mine.used >= num('COMPANION_AI_DAILY_PER_USER', 60) || this.hour.used >= num('COMPANION_AI_HOURLY_TOTAL', 600)) return false;
    mine.used += 1;
    this.hour.used += 1;
    if (this.users.size > 5000) for (const [id, u] of this.users) if (now - u.since >= DAY) this.users.delete(id);
    return true;
  }
}
export const pairBudget = new PairBudget();
