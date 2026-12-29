import { db, auth } from '../config/firebase';
import { masteryEngine } from '../core/intelligence/MasteryEngine';
import { entitlementService } from './entitlement.service';
import { learningStateService } from './learningState.service';
import {
  PASSPORT_SCHEMA_VERSION,
  PassportBookEquivalent,
  PassportCourseItem,
  PassportDayActivity,
  PassportDoubtItem,
  PassportFeaturedItem,
  PassportInteractionSlice,
  PassportLearnedTopic,
  PassportMetricStatus,
  PassportMonthStamp,
  PassportPodcastItem,
  PassportSkillMilestone,
  PassportTestItem,
  PassportTopConversation,
  StudentPassportData,
} from '../types/passport.types';
import { logger } from '../utils/logger';

const IST_OFFSET_MS = 330 * 60 * 1000; // Asia/Kolkata (UTC+05:30)
const DAY_MS = 24 * 60 * 60 * 1000;
const MONTH_LABELS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;
const MAX_SAMPLED_CHAT_SESSIONS = 40;
const MAX_MESSAGES_PER_SESSION = 120;
const MAX_SAMPLED_PODCASTS = 25;
const MAX_EVENTS_PER_PODCAST = 100;
const MAX_COST_RECORDS = 1000;
const FEET_PER_STEP_MILE = 0.00047; // playful ~2.5 ft stride per study action

/** BUG-08 fix: bounded LRU cache so memory never grows unboundedly across users. */
export class BoundedLruCache<T> {
  private map = new Map<string, { expiresAt: number; value: T }>();

  constructor(private readonly maxEntries: number, private readonly ttlMs: number) {}

  get(key: string, now = Date.now()): T | null {
    const hit = this.map.get(key);
    if (!hit) return null;
    if (hit.expiresAt <= now) {
      this.map.delete(key);
      return null;
    }
    // Refresh recency
    this.map.delete(key);
    this.map.set(key, hit);
    return hit.value;
  }

  set(key: string, value: T, now = Date.now()): void {
    if (this.map.has(key)) this.map.delete(key);
    while (this.map.size >= this.maxEntries) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey === undefined) break;
      this.map.delete(oldestKey);
    }
    this.map.set(key, { expiresAt: now + this.ttlMs, value });
  }

  deleteByPrefix(prefix: string): void {
    for (const key of Array.from(this.map.keys())) {
      if (key.startsWith(prefix)) this.map.delete(key);
    }
  }

  clear(): void {
    this.map.clear();
  }

  get size(): number {
    return this.map.size;
  }
}

export interface ActivityEvent {
  ts: number;
  kind: 'chat' | 'quiz' | 'notebook' | 'podcast' | 'doubt' | 'task' | 'discussion';
}

// ── Pure Date / IST helpers (exported for unit tests) ────────────────────────

export function toTimestampMs(value: unknown): number | null {
  if (value == null) return null;
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return value < 1e12 ? value * 1000 : value;
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (typeof value === 'object') {
    const v = value as { toMillis?: () => number; seconds?: number; _seconds?: number };
    if (typeof v.toMillis === 'function') {
      const ms = v.toMillis();
      return Number.isFinite(ms) ? ms : null;
    }
    const sec = typeof v.seconds === 'number' ? v.seconds : v._seconds;
    if (typeof sec === 'number' && Number.isFinite(sec)) {
      return sec * 1000;
    }
  }
  return null;
}

/** Shifts a UTC epoch ms into an "IST wall-clock" Date whose UTC getters yield IST values. */
export function toIstWallDate(ts: number): Date {
  return new Date(ts + IST_OFFSET_MS);
}

export function formatIstDateKey(ts: number): string {
  const d = toIstWallDate(ts);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatShortMonthDay(ts: number): string {
  const d = toIstWallDate(ts);
  return `${MONTH_LABELS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

export function getIstYear(ts: number): number {
  return toIstWallDate(ts).getUTCFullYear();
}

export function getIstMonth(ts: number): number {
  return toIstWallDate(ts).getUTCMonth();
}

export function getIstHour(ts: number): number {
  return toIstWallDate(ts).getUTCHours();
}

/** 0 = Monday .. 6 = Sunday */
export function getIstWeekdayMonFirst(ts: number): number {
  const sunFirst = toIstWallDate(ts).getUTCDay();
  return (sunFirst + 6) % 7;
}

// ── Pure Passport Builders (exported for unit tests) ─────────────────────────

export function getInitials(name: string): string {
  const parts = (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'SD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function sanitizeMrzToken(raw: string): string {
  return (raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, '')
    .trim()
    .replace(/\s+/g, '<');
}

export function padMrz(line: string, length = 44): string {
  const clean = line.toUpperCase().replace(/[^A-Z0-9<]/g, '<');
  return clean.length >= length ? clean.slice(0, length) : clean.padEnd(length, '<');
}

export function buildExamCode(targetExam: string): string {
  const upper = (targetExam || '').toUpperCase();
  if (upper.includes('UPSC')) return 'UPSC';
  if (upper.includes('JEE')) return 'JEE';
  if (upper.includes('NEET')) return 'NEET';
  if (upper.includes('BPSC')) return 'BPSC';
  if (upper.includes('SSC')) return 'SSC';
  if (upper.includes('CUET')) return 'CUET';
  if (upper.includes('IBPS') || upper.includes('SBI') || upper.includes('RBI')) return 'BANK';
  if (upper.includes('RRB')) return 'RAIL';
  if (upper.includes('CTET') || upper.includes('STET') || upper.includes('TRE') || upper.includes('NET')) return 'EDU';
  const alpha = upper.replace(/[^A-Z]/g, '');
  return (alpha || 'GEN').slice(0, 4);
}

export function buildMrzLines(params: {
  displayName: string;
  targetExam: string;
  year: number;
  activeDays: number;
  activeMonths: number;
  peakMonthLabel: string | null;
  accuracy: number | null;
}): { mrzLine1: string; mrzLine2: string } {
  const parts = (params.displayName || 'SCHOLAR').trim().split(/\s+/).filter(Boolean);
  const surname = sanitizeMrzToken(parts.length > 1 ? parts[parts.length - 1] : parts[0] || 'SCHOLAR');
  const given = sanitizeMrzToken(parts.length > 1 ? parts.slice(0, -1).join(' ') : 'STUDENT');
  const exam = buildExamCode(params.targetExam);
  const yy = String(params.year).slice(-2);
  const peak = params.peakMonthLabel || 'NON';
  const accPart = params.accuracy != null ? `A${Math.round(params.accuracy)}` : 'GEN';

  const line1 = padMrz(`P<SDY${surname}<<${given}<<${exam}`, 44);
  const line2 = padMrz(
    `SDY${params.year}<<${params.activeDays}D<<${params.activeMonths}M12<<PEAK<${peak}<<${accPart}<<${yy}`,
    44,
  );
  return { mrzLine1: line1, mrzLine2: line2 };
}

export function buildBookEquivalent(totalTokens: number, targetExam: string): PassportBookEquivalent {
  const upper = (targetExam || '').toUpperCase();
  let title = 'Wings of Fire';
  let author = 'A.P.J. Abdul Kalam';
  let tokensPerCopy = 82_000;

  if (upper.includes('UPSC') || upper.includes('BPSC') || upper.includes('PSC') || upper.includes('SSC')) {
    title = 'Indian Polity';
    author = 'M. Laxmikanth';
    tokensPerCopy = 260_000;
  } else if (upper.includes('JEE')) {
    title = 'Concepts of Physics';
    author = 'H.C. Verma';
    tokensPerCopy = 220_000;
  } else if (upper.includes('NEET')) {
    title = 'NCERT Biology XI–XII';
    author = 'NCERT';
    tokensPerCopy = 240_000;
  } else if (upper.includes('NET') || upper.includes('CUET')) {
    title = 'Discovery of India';
    author = 'Jawaharlal Nehru';
    tokensPerCopy = 210_000;
  }

  const copies = totalTokens > 0 ? Math.max(0.1, Number((totalTokens / tokensPerCopy).toFixed(1))) : 0;
  const badgeLabel = copies > 0 ? `≈ ${copies}× ${title.toUpperCase()}` : `TARGET: ${title.toUpperCase()}`;

  return { title, author, tokensPerCopy, copies, badgeLabel };
}

export function buildMonthlyStamps(params: {
  year: number;
  dayCounts: Map<string, number>;
  daySessions: Map<string, number>;
  joinedAtMs: number | null;
}): {
  months: PassportMonthStamp[];
  activeDays: number;
  activeMonths: number;
  startMonthLabel: string | null;
  peakMonthIndex: number | null;
  peakMonthLabel: string | null;
  peakMonthDays: number;
} {
  const monthDays = Array.from({ length: 12 }, () => 0);
  const monthSessions = Array.from({ length: 12 }, () => 0);
  const prefix = `${params.year}-`;

  for (const [dateKey, count] of params.dayCounts.entries()) {
    if (!dateKey.startsWith(prefix) || count <= 0) continue;
    const monthIdx = Number(dateKey.slice(5, 7)) - 1;
    if (monthIdx >= 0 && monthIdx < 12) {
      monthDays[monthIdx] += 1;
      monthSessions[monthIdx] += params.daySessions.get(dateKey) || count;
    }
  }

  const firstActiveMonth = monthDays.findIndex((d) => d > 0);
  let joinMonth = firstActiveMonth >= 0 ? firstActiveMonth : 12;
  if (params.joinedAtMs != null) {
    const joinedYear = getIstYear(params.joinedAtMs);
    if (joinedYear < params.year) {
      joinMonth = 0;
    } else if (joinedYear === params.year) {
      const m = getIstMonth(params.joinedAtMs);
      joinMonth = firstActiveMonth >= 0 ? Math.min(m, firstActiveMonth) : m;
    }
  }

  let peakMonthIndex: number | null = null;
  let peakMonthDays = 0;
  for (let i = 0; i < 12; i += 1) {
    if (monthDays[i] > peakMonthDays) {
      peakMonthDays = monthDays[i];
      peakMonthIndex = i;
    }
  }

  const months: PassportMonthStamp[] = MONTH_LABELS.map((label, month) => {
    const activeDays = monthDays[month];
    let status: PassportMonthStamp['status'] = 'off';
    if (activeDays > 0 && month === peakMonthIndex) status = 'peak';
    else if (activeDays > 0) status = 'active';
    else if (month < joinMonth) status = 'not_started';
    return { month, label, activeDays, sessionsCount: monthSessions[month], status };
  });

  const activeDays = monthDays.reduce((a, b) => a + b, 0);
  const activeMonths = monthDays.filter((d) => d > 0).length;

  return {
    months,
    activeDays,
    activeMonths,
    startMonthLabel: firstActiveMonth >= 0 ? MONTH_NAMES[firstActiveMonth] : null,
    peakMonthIndex,
    peakMonthLabel: peakMonthIndex != null ? MONTH_LABELS[peakMonthIndex] : null,
    peakMonthDays,
  };
}

export function buildDailyHeatmap(year: number, dayCounts: Map<string, number>): PassportDayActivity[] {
  const days: PassportDayActivity[] = [];
  let maxCount = 0;
  const prefix = `${year}-`;
  for (const [k, v] of dayCounts.entries()) {
    if (k.startsWith(prefix) && v > maxCount) maxCount = v;
  }

  const startUtc = Date.UTC(year, 0, 1);
  const endUtc = Date.UTC(year + 1, 0, 1);
  for (let ms = startUtc; ms < endUtc; ms += 24 * 60 * 60 * 1000) {
    const d = new Date(ms);
    const date = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
      d.getUTCDate(),
    ).padStart(2, '0')}`;
    const count = dayCounts.get(date) || 0;
    let level: 0 | 1 | 2 | 3 | 4 = 0;
    if (count > 0 && maxCount > 0) {
      const ratio = count / maxCount;
      if (ratio >= 0.75) level = 4;
      else if (ratio >= 0.5) level = 3;
      else if (ratio >= 0.25) level = 2;
      else level = 1;
    }
    days.push({ date, count, level });
  }
  return days;
}

export function computeLongestStreak(dateKeys: string[]): {
  longestStreak: number;
  streakRangeLabel: string | null;
  streakCalendarDays: number[];
} {
  const unique = Array.from(new Set(dateKeys.filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k)))).sort();
  if (unique.length === 0) {
    return { longestStreak: 0, streakRangeLabel: null, streakCalendarDays: [] };
  }

  const toDayNum = (key: string) => {
    const [y, m, d] = key.split('-').map(Number);
    return Math.floor(Date.UTC(y, m - 1, d) / (24 * 60 * 60 * 1000));
  };

  let bestLen = 1;
  let bestStartIdx = 0;
  let curLen = 1;
  let curStartIdx = 0;

  for (let i = 1; i < unique.length; i += 1) {
    if (toDayNum(unique[i]) === toDayNum(unique[i - 1]) + 1) {
      curLen += 1;
    } else {
      curLen = 1;
      curStartIdx = i;
    }
    if (curLen > bestLen || (curLen === bestLen && i > bestStartIdx)) {
      bestLen = curLen;
      bestStartIdx = curStartIdx;
    }
  }

  const slice = unique.slice(bestStartIdx, bestStartIdx + bestLen);
  const fmt = (k: string) => {
    const [, m, d] = k.split('-').map(Number);
    return `${MONTH_LABELS[m - 1]} ${d}`;
  };
  const streakRangeLabel = slice[0] === slice[slice.length - 1]
    ? fmt(slice[0])
    : `${fmt(slice[0])} – ${fmt(slice[slice.length - 1])}`;
  const displaySlice = slice.length > 7 ? slice.slice(-7) : slice;
  return {
    longestStreak: bestLen,
    streakRangeLabel,
    streakCalendarDays: displaySlice.map((k) => Number(k.slice(8, 10))),
  };
}

/** BUG-07 fix: compute current IST streak strictly from verified activity date keys. */
export function computeCurrentStreak(dateKeys: string[], todayIstKey = formatIstDateKey(Date.now())): number {
  const uniqueSet = new Set(dateKeys.filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k)));
  if (uniqueSet.size === 0 || !/^\d{4}-\d{2}-\d{2}$/.test(todayIstKey)) return 0;

  const toDayNum = (key: string) => {
    const [y, m, d] = key.split('-').map(Number);
    return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS);
  };
  const fromDayNum = (dayNum: number) => {
    const dt = new Date(dayNum * DAY_MS);
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
      dt.getUTCDate(),
    ).padStart(2, '0')}`;
  };

  const todayNum = toDayNum(todayIstKey);
  // Streak stays alive through today or yesterday; older activity means current streak is 0.
  let cursor = uniqueSet.has(todayIstKey) ? todayNum : uniqueSet.has(fromDayNum(todayNum - 1)) ? todayNum - 1 : null;
  if (cursor == null) return 0;

  let streak = 0;
  while (uniqueSet.has(fromDayNum(cursor))) {
    streak += 1;
    cursor -= 1;
  }
  return streak;
}

/** BUG-01 fix: read nested stats.documentCount (NotebookRepository.incrementStat), falling back to legacy field. */
export function extractNotebookDocumentCount(notebook: Record<string, any>): number {
  const nested = Number(notebook?.stats?.documentCount);
  if (Number.isFinite(nested) && nested >= 0) return nested;
  const legacy = Number(notebook?.documentCount);
  return Number.isFinite(legacy) && legacy >= 0 ? legacy : 0;
}

/** BUG-02 fix: compute podcast minutes across ALL READY podcasts (never truncated to slice(0, 6)). */
export function aggregatePodcastMinutes(podcasts: Record<string, any>[]): {
  readyCount: number;
  totalMinutes: number;
} {
  let readyCount = 0;
  let totalMinutes = 0;
  for (const p of podcasts) {
    const status = String(p?.status || '').toUpperCase();
    if (status && status !== 'READY') continue;
    readyCount += 1;
    const mins = p.durationMs
      ? Math.max(1, Math.round(Number(p.durationMs) / 60000))
      : p.duration
        ? Math.max(1, Math.round(Number(p.duration) / 60))
        : 0;
    totalMinutes += mins;
  }
  return { readyCount, totalMinutes };
}

/** BUG-03 fix: clean course enrollment classification without unreachable pending branches. */
export function classifyCourseEnrollment(enrollment: Record<string, any>): PassportCourseItem | null {
  const eState = String(enrollment?.state || '').toUpperCase();
  const c = enrollment?.classInfo || {};
  const cStatus = String(c?.status || '').toLowerCase();
  const isCompletedByTeacher = cStatus === 'completed';

  if (eState !== 'ACTIVE' && eState !== 'INVITED' && eState !== 'REQUESTED' && !isCompletedByTeacher) {
    return null;
  }

  let state: PassportCourseItem['state'] = 'active';
  let statusLabel = 'IN PROGRESS';
  if (isCompletedByTeacher && (eState === 'ACTIVE' || eState === '')) {
    state = 'completed';
    statusLabel = 'COMPLETED (BY TEACHER)';
  } else if (eState === 'INVITED' || eState === 'REQUESTED') {
    state = 'pending';
    statusLabel = eState;
  }

  return {
    classId: String(enrollment?.classId || ''),
    title: String(c?.title || 'Enrolled Class').trim(),
    subject: c?.subject ? String(c.subject) : null,
    state,
    statusLabel,
  };
}

/** BUG-05 fix: honest token resolution emitting measured | mixed | estimated | none. */
export function resolveTokenUsage(params: {
  measuredPromptTokens: number;
  measuredCompletionTokens: number;
  measuredRecordCount: number;
  costRecordsTruncated: boolean;
  estimatedPromptTokens: number;
  estimatedCompletionTokens: number;
  hasChatMessages: boolean;
}): {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  tokenSource: StudentPassportData['knowledge']['tokenSource'];
} {
  const measuredTotal = params.measuredPromptTokens + params.measuredCompletionTokens;
  const estTotal = params.estimatedPromptTokens + params.estimatedCompletionTokens;

  if (measuredTotal > 0) {
    if (params.costRecordsTruncated && estTotal > measuredTotal) {
      return {
        promptTokens: Math.max(params.measuredPromptTokens, params.estimatedPromptTokens),
        completionTokens: Math.max(params.measuredCompletionTokens, params.estimatedCompletionTokens),
        totalTokens: Math.max(measuredTotal, estTotal),
        tokenSource: 'mixed',
      };
    }
    return {
      promptTokens: params.measuredPromptTokens,
      completionTokens: params.measuredCompletionTokens,
      totalTokens: measuredTotal,
      tokenSource: params.costRecordsTruncated ? 'mixed' : 'measured',
    };
  }
  if (params.hasChatMessages && estTotal > 0) {
    return {
      promptTokens: params.estimatedPromptTokens,
      completionTokens: params.estimatedCompletionTokens,
      totalTokens: estTotal,
      tokenSource: 'estimated',
    };
  }
  return { promptTokens: 0, completionTokens: 0, totalTokens: 0, tokenSource: 'none' };
}

function formatHourShort(hour24: number): string {
  const h = ((hour24 % 24) + 24) % 24;
  if (h === 0) return '12AM';
  if (h < 12) return `${h}AM`;
  if (h === 12) return '12PM';
  return `${h - 12}PM`;
}

export function computeRhythm(timestamps: number[]): {
  hasData: boolean;
  headline: string;
  postcardTitle: string;
  peakWindowLabel: string;
  hourlyCounts: number[];
  peakHours: number[];
  weekdayCounts: number[];
  peakWeekdayIndex: number | null;
} {
  const hourlyCounts = Array.from({ length: 24 }, () => 0);
  const weekdayCounts = Array.from({ length: 7 }, () => 0);

  for (const ts of timestamps) {
    hourlyCounts[getIstHour(ts)] += 1;
    weekdayCounts[getIstWeekdayMonFirst(ts)] += 1;
  }

  if (timestamps.length === 0) {
    return {
      hasData: false,
      headline: 'Your rhythm awaits.',
      postcardTitle: 'STUDY RHYTHM',
      peakWindowLabel: 'IST · NO DATA',
      hourlyCounts,
      peakHours: [],
      weekdayCounts,
      peakWeekdayIndex: null,
    };
  }

  let peakWeekdayIndex = 0;
  for (let i = 1; i < 7; i += 1) {
    if (weekdayCounts[i] > weekdayCounts[peakWeekdayIndex]) peakWeekdayIndex = i;
  }

  let bestStart = 0;
  let bestSum = -1;
  for (let start = 0; start < 24; start += 1) {
    let sum = 0;
    for (let offset = 0; offset < 4; offset += 1) {
      sum += hourlyCounts[(start + offset) % 24];
    }
    if (sum > bestSum) {
      bestSum = sum;
      bestStart = start;
    }
  }

  const peakHours = [0, 1, 2, 3].map((offset) => (bestStart + offset) % 24);
  const midHour = (bestStart + 2) % 24;
  let dayPart = 'days';
  if (midHour >= 5 && midHour < 12) dayPart = 'mornings';
  else if (midHour >= 12 && midHour < 17) dayPart = 'afternoons';
  else if (midHour >= 17 && midHour < 21) dayPart = 'evenings';
  else dayPart = 'nights';

  const dayName = WEEKDAY_NAMES[peakWeekdayIndex];
  return {
    hasData: true,
    headline: `${dayName} ${dayPart}.`,
    postcardTitle: `${dayName.toUpperCase()} ${dayPart.toUpperCase()}`,
    peakWindowLabel: `${formatHourShort(bestStart)}–${formatHourShort(bestStart + 4)}`,
    hourlyCounts,
    peakHours,
    weekdayCounts,
    peakWeekdayIndex,
  };
}

export function computeFinishLine(totalActions: number): {
  distanceMiles: number;
  finishLineMiles: number;
  finishLineLabel: string;
  distanceCopy: string;
} {
  const distanceMiles = Number((totalActions * FEET_PER_STEP_MILE).toFixed(1));
  const milestones = [
    { miles: 1, label: '1 mi warm-up' },
    { miles: 2, label: '2 mi stroll' },
    { miles: 3.1, label: '5K run' },
    { miles: 6.2, label: '10K pace' },
    { miles: 13.1, label: 'Half marathon' },
    { miles: 26.2, label: 'Full marathon' },
  ];
  const target = milestones.find((m) => distanceMiles < m.miles) || milestones[milestones.length - 1];
  const distanceCopy =
    totalActions === 0
      ? 'Start your first quiz or AI chat to step onto the track.'
      : distanceMiles >= target.miles
        ? `That's ${distanceMiles.toFixed(1)} mi — past the ${target.label} finish line!`
        : `That's ${distanceMiles.toFixed(1)} mi, with the ${target.label} finish line in sight!`;

  return {
    distanceMiles,
    finishLineMiles: target.miles,
    finishLineLabel: target.label,
    distanceCopy,
  };
}

export function buildPassportNumber(userId: string, year: number): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i += 1) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  return `SDY-${String(year).slice(-2)}-${String(hash % 1_000_000).padStart(6, '0')}`;
}

export function estimateTokensFromChars(charCount: number): number {
  if (!Number.isFinite(charCount) || charCount <= 0) return 0;
  return Math.round(charCount / 4);
}

export function buildInteractionBreakdown(
  counts: { id: string; label: string; count: number; color: string }[],
): { interactions: PassportInteractionSlice[]; totalInteractions: number } {
  const nonZero = counts.filter((c) => c.count > 0).sort((a, b) => b.count - a.count);
  const totalInteractions = nonZero.reduce((acc, c) => acc + c.count, 0);
  const interactions: PassportInteractionSlice[] = nonZero.map((c) => ({
    ...c,
    sharePercent: totalInteractions > 0 ? Math.max(1, Math.round((c.count / totalInteractions) * 100)) : 0,
  }));
  return { interactions, totalInteractions };
}

export function buildProgressStageLabel(
  readinessScore: number | null,
  avgAccuracy: number | null,
  totalMilestones: number,
): string {
  const metric = readinessScore ?? avgAccuracy;
  if (metric != null) {
    if (metric >= 80) return 'Exam-Ready Momentum';
    if (metric >= 65) return 'Strong Intermediate';
    if (metric >= 45) return 'Steady Building';
    return 'Foundation Stage';
  }
  if (totalMilestones > 0) return 'Diagnostic Pending';
  return 'Journey Ready';
}

// ── Service Implementation ───────────────────────────────────────────────────

export class PassportService {
  private cache = new BoundedLruCache<StudentPassportData>(MAX_CACHE_ENTRIES, CACHE_TTL_MS);

  public clearCache(userId?: string): void {
    if (!userId) {
      this.cache.clear();
      return;
    }
    this.cache.deleteByPrefix(`${userId}:`);
  }

  async getStudentPassport(userId: string, year: number): Promise<StudentPassportData> {
    const cacheKey = `${userId}:${year}`;
    const cached = this.cache.get(cacheKey);
    if (cached) {
      return { ...cached, meta: { ...cached.meta, cacheHit: true } };
    }

    const degradedSources: string[] = [];
    let failedClassesCount = 0;
    const safeFetch = async <T>(label: string, fn: () => Promise<T>, fallback: T): Promise<T> => {
      try {
        return await fn();
      } catch (err: any) {
        logger.warn(`[Passport] source "${label}" unavailable`, { userId, year, error: err?.message });
        degradedSources.push(label);
        return fallback;
      }
    };

    // Padded UTC range covering the entire IST calendar year (±1 day buffer)
    const yearStartUtcMs = Date.UTC(year, 0, 1) - DAY_MS;
    const yearEndUtcMs = Date.UTC(year + 1, 0, 1) + DAY_MS;

    const [
      authUser,
      canonicalUser,
      onboardingProfile,
      declaredGoal,
      userStats,
      entitlement,
      learningState,
      baselineDoc,
      usageDocsRaw,
      chatSessionsRaw,
      quizAttemptsRaw,
      notebooksRaw,
      podcastsRaw,
      doubtsRaw,
      costRecordsMeta,
      timetableDoc,
      enrollmentsRaw,
      masteryListRaw,
      discussionsRaw,
    ] = await Promise.all([
      safeFetch('auth', () => auth.getUser(userId), null),
      safeFetch('users', async () => {
        const snap = await db.collection('users').doc(userId).get();
        return snap.exists ? (snap.data() as Record<string, any>) : null;
      }, null),
      safeFetch('profile', async () => {
        const snap = await db.collection('users').doc(userId).collection('profile').doc('onboarding').get();
        return snap.exists ? (snap.data() as Record<string, any>) : null;
      }, null),
      safeFetch('goal', async () => {
        const snap = await db.collection('users').doc(userId).collection('profile').doc('goal').get();
        return snap.exists ? (snap.data() as Record<string, any>) : null;
      }, null),
      safeFetch('user_stats', async () => {
        const snap = await db.collection('user_stats').doc(userId).get();
        return snap.exists ? (snap.data() as Record<string, any>) : null;
      }, null),
      // BUG-04 fix: authoritative plan evaluation via entitlementService
      safeFetch('entitlement', () => entitlementService.getUserPlan(userId), {
        plan: 'free' as const,
        isPro: false,
        subscription: null,
      }),
      // BUG-06 fix: authoritative readiness & honesty semantics via LearningStateService
      safeFetch('learning_state', () => learningStateService.getLearningState(userId), null),
      safeFetch('baseline', async () => {
        const snap = await db.collection('users').doc(userId).collection('assessments').doc('baselineSession').get();
        return snap.exists ? (snap.data() as Record<string, any>) : null;
      }, null),
      safeFetch('user_usage', async () => {
        const snap = await db
          .collection('user_usage')
          .where('userId', '==', userId)
          .limit(24)
          .select('periodKey', 'voiceSeconds', 'periodStart', 'periodEnd')
          .get();
        return snap.docs.map((d) => d.data() as Record<string, any>);
      }, [] as Record<string, any>[]),
      safeFetch('chat_sessions', async () => {
        const snap = await db
          .collection('chat_sessions')
          .where('userId', '==', userId)
          .select('title', 'topicType', 'selectedModel', 'createdAt', 'updatedAt')
          .get();
        return snap.docs.map((d) => ({ sessionId: d.id, ...(d.data() as Record<string, any>) }));
      }, [] as Record<string, any>[]),
      safeFetch('quiz_attempts', async () => {
        const snap = await db
          .collection('quiz_attempts')
          .where('userId', '==', userId)
          .select(
            'title', 'source', 'topic', 'notebookTitle', 'status',
            'createdAt', 'completedAt', 'totalQuestions', 'accuracy',
            'correctCount', 'topicBreakdown', 'score', 'maxMarks', 'timeSpentSeconds',
          )
          .get();
        return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, any>) }));
      }, [] as Record<string, any>[]),
      // BUG-01 fix: select nested `stats` (where NotebookRepository stores documentCount/flashcardsCount/quizCount)
      safeFetch('notebooks', async () => {
        const [ownedSnap, legacySnap] = await Promise.all([
          db.collection('notebooks')
            .where('owner', '==', userId)
            .select('title', 'subject', 'createdAt', 'updatedAt', 'stats', 'documentCount')
            .get(),
          db.collection('notebooks')
            .where('userId', '==', userId)
            .select('title', 'subject', 'createdAt', 'updatedAt', 'stats', 'documentCount')
            .get(),
        ]);
        const byId = new Map<string, Record<string, any>>();
        for (const doc of [...ownedSnap.docs, ...legacySnap.docs]) {
          byId.set(doc.id, { id: doc.id, ...(doc.data() as Record<string, any>) });
        }
        return Array.from(byId.values());
      }, [] as Record<string, any>[]),
      safeFetch('podcasts', async () => {
        const snap = await db
          .collection('podcasts')
          .where('userId', '==', userId)
          .select('title', 'status', 'createdAt', 'duration', 'durationMs', 'language', 'sourceKind', 'totalWords')
          .get();
        return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, any>) }));
      }, [] as Record<string, any>[]),
      safeFetch('doubts', async () => {
        const snap = await db
          .collection('users')
          .doc(userId)
          .collection('doubts')
          .limit(300)
          .select('questionText', 'subject', 'chapterTitle', 'bookTitle', 'status', 'createdAt')
          .get();
        return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, any>) }));
      }, [] as Record<string, any>[]),
      // BUG-05 fix: date-bounded query on (userId, timestamp) with graceful fallback if index isn't deployed yet
      safeFetch('cost_records', async () => {
        try {
          const snap = await db
            .collection('cost_records')
            .where('userId', '==', userId)
            .where('timestamp', '>=', yearStartUtcMs)
            .where('timestamp', '<', yearEndUtcMs)
            .limit(MAX_COST_RECORDS)
            .select('promptTokens', 'completionTokens', 'provider', 'model', 'operation', 'timestamp')
            .get();
          return {
            rows: snap.docs.map((d) => d.data() as Record<string, any>),
            truncated: snap.size >= MAX_COST_RECORDS,
          };
        } catch (idxErr: any) {
          logger.warn('[Passport] cost_records date-bounded query fell back to userId-only limit', {
            userId,
            year,
            error: idxErr?.message,
          });
          const fallbackSnap = await db
            .collection('cost_records')
            .where('userId', '==', userId)
            .limit(MAX_COST_RECORDS)
            .select('promptTokens', 'completionTokens', 'provider', 'model', 'operation', 'timestamp')
            .get();
          return {
            rows: fallbackSnap.docs.map((d) => d.data() as Record<string, any>),
            truncated: fallbackSnap.size >= MAX_COST_RECORDS,
          };
        }
      }, { rows: [] as Record<string, any>[], truncated: false }),
      safeFetch('timetables', async () => {
        const snap = await db.collection('timetables').doc(userId).get();
        return snap.exists ? (snap.data() as Record<string, any>) : null;
      }, null),
      safeFetch('classEnrollments', async () => {
        const snap = await db
          .collection('classEnrollments')
          .where('studentUid', '==', userId)
          .limit(100)
          .get();
        const edges = snap.docs.map((d) => d.data() as Record<string, any>);
        if (edges.length === 0) return [] as Record<string, any>[];
        const uniqueIds = Array.from(new Set(edges.map((e) => String(e.classId || '')).filter(Boolean)));
        const docs = await Promise.all(
          uniqueIds.map(async (id) => {
            try {
              const d = await db.collection('classes').doc(id).get();
              return d.exists ? (d.data() as Record<string, any>) : null;
            } catch {
              failedClassesCount += 1;
              return null;
            }
          }),
        );
        const byId = new Map<string, Record<string, any>>();
        docs.forEach((d, idx) => {
          if (d) byId.set(uniqueIds[idx], d);
        });
        return edges.map((e) => ({ ...e, classInfo: byId.get(String(e.classId || '')) || null }));
      }, [] as Record<string, any>[]),
      safeFetch('mastery', () => masteryEngine.listConcepts(userId), [] as any[]),
      safeFetch('discussions', async () => {
        const snap = await db
          .collection('discussions')
          .where('participants', 'array-contains', userId)
          .limit(150)
          .select('createdAt', 'title', 'topic')
          .get();
        return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, any>) }));
      }, [] as Record<string, any>[]),
    ]);

    if (failedClassesCount > 0) {
      degradedSources.push('classes_partial');
    }

    const costRecordsRaw = costRecordsMeta.rows;

    // Filter sessions belonging to target year, sample message metadata & track top conversation!
    const chatSessionsInYear: Array<Record<string, any> & { _ts: number | null }> = (
      chatSessionsRaw as Record<string, any>[]
    )
      .map((s): Record<string, any> & { _ts: number | null } => ({
        ...s,
        _ts: toTimestampMs(s.createdAt) ?? toTimestampMs(s.updatedAt),
      }))
      .filter((s) => s._ts != null && getIstYear(s._ts) === year)
      .sort((a, b) => (b._ts || 0) - (a._ts || 0));

    const sampledSessions = chatSessionsInYear.slice(0, MAX_SAMPLED_CHAT_SESSIONS);
    let failedChatSessions = 0;
    const sessionStats = await safeFetch('chat_messages', async () => {
      return Promise.all(
        sampledSessions.map(async (s) => {
          try {
            const snap = await db
              .collection('chat_sessions')
              .doc(String(s.sessionId))
              .collection('messages')
              .limit(MAX_MESSAGES_PER_SESSION)
              .select('role', 'timestamp', 'content')
              .get();
            const msgs = snap.docs.map((d) => {
              const data = d.data() as Record<string, any>;
              const contentLen = typeof data.content === 'string' ? data.content.length : 0;
              return {
                role: String(data.role || ''),
                ts: toTimestampMs(data.timestamp),
                contentLen,
              };
            });
            return { session: s, msgs };
          } catch (msgErr: any) {
            // BUG-09 fix: surface per-session read errors instead of swallowing silently
            failedChatSessions += 1;
            logger.warn('[Passport] chat_messages fetch failed for session', {
              userId,
              sessionId: s.sessionId,
              error: msgErr?.message,
            });
            return { session: s, msgs: [] as { role: string; ts: number | null; contentLen: number }[] };
          }
        }),
      );
    }, [] as { session: Record<string, any> & { _ts: number | null }; msgs: { role: string; ts: number | null; contentLen: number }[] }[]);

    if (failedChatSessions > 0) {
      degradedSources.push('chat_messages_partial');
    }

    const chatMessagesMeta = sessionStats.flatMap((entry) => entry.msgs);

    // Most-active conversation by total message count (tie-broken by user messages)
    let topConversation: PassportTopConversation | null = null;
    let bestMsgCount = 0;
    for (const entry of sessionStats) {
      const total = entry.msgs.length;
      const userCount = entry.msgs.filter((m) => m.role === 'user').length;
      if (total > bestMsgCount && entry.session.sessionId) {
        bestMsgCount = total;
        const s = entry.session;
        topConversation = {
          sessionId: String(s.sessionId),
          title: String(s.title || (s.topicType ? `${s.topicType} session` : 'AI Study Session')).trim(),
          topicType: String(s.topicType || 'chat'),
          selectedModel: typeof s.selectedModel === 'string' ? s.selectedModel : null,
          messageCount: total,
          userMessageCount: userCount,
          dateLabel: s._ts ? formatShortMonthDay(s._ts) : String(year),
          href: `/chat?session=${encodeURIComponent(String(s.sessionId))}`,
        };
      }
    }

    // ── Identity ─────────────────────────────────────────────────────────────
    // Never derive public displayName from email local-part (prevents indirect email leakage).
    const displayName = String(
      canonicalUser?.displayName ||
        authUser?.displayName ||
        'Sadhya Scholar',
    ).trim();
    const firstName = displayName.split(/\s+/)[0] || 'Scholar';
    const targetExam = String(
      onboardingProfile?.targetExam ||
        onboardingProfile?.goal ||
        userStats?.activeExam ||
        'Competitive Exams',
    ).trim();
    const joinedAtMs =
      toTimestampMs(canonicalUser?.createdAt) ??
      toTimestampMs(onboardingProfile?.createdAt) ??
      toTimestampMs(authUser?.metadata?.creationTime) ??
      null;

    // ── Collect year-scoped events ───────────────────────────────────────────
    const events: ActivityEvent[] = [];
    const dayCounts = new Map<string, number>();
    const daySessions = new Map<string, number>();
    const addEvent = (ts: number | null, kind: ActivityEvent['kind'], weight = 1) => {
      if (ts == null || getIstYear(ts) !== year) return;
      events.push({ ts, kind });
      const key = formatIstDateKey(ts);
      dayCounts.set(key, (dayCounts.get(key) || 0) + weight);
      if (kind === 'chat' || kind === 'quiz') {
        daySessions.set(key, (daySessions.get(key) || 0) + 1);
      }
    };

    const userMessageEvents = chatMessagesMeta.filter((m) => m.role === 'user');
    const aiMessageEvents = chatMessagesMeta.filter((m) => m.role === 'ai' || m.role === 'assistant');

    for (const s of chatSessionsInYear) addEvent(s._ts, 'chat', 1);
    for (const m of userMessageEvents) addEvent(m.ts, 'chat', 1);

    const quizzesInYear: Array<Record<string, any> & { _ts: number | null }> = (
      quizAttemptsRaw as Record<string, any>[]
    )
      .map((q): Record<string, any> & { _ts: number | null } => ({
        ...q,
        _ts: toTimestampMs(q.completedAt) ?? toTimestampMs(q.createdAt),
      }))
      .filter((q) => q._ts != null && getIstYear(q._ts) === year)
      .sort((a, b) => (b._ts || 0) - (a._ts || 0));

    const completedQuizzes = quizzesInYear.filter((q) => q.status === 'completed');
    for (const q of quizzesInYear) addEvent(q._ts, 'quiz', 2);

    const notebooksInYear: Array<Record<string, any> & { _ts: number | null }> = (
      notebooksRaw as Record<string, any>[]
    )
      .map((n): Record<string, any> & { _ts: number | null } => ({
        ...n,
        _ts: toTimestampMs(n.createdAt) ?? toTimestampMs(n.updatedAt),
      }))
      .filter((n) => n._ts != null && getIstYear(n._ts) === year)
      .sort((a, b) => (b._ts || 0) - (a._ts || 0));
    for (const n of notebooksInYear) addEvent(n._ts, 'notebook', 2);

    const podcastsInYear: Array<Record<string, any> & { _ts: number | null }> = (
      podcastsRaw as Record<string, any>[]
    )
      .map((p): Record<string, any> & { _ts: number | null } => ({
        ...p,
        _ts: toTimestampMs(p.createdAt),
      }))
      .filter((p) => p._ts != null && getIstYear(p._ts) === year)
      .sort((a, b) => (b._ts || 0) - (a._ts || 0));
    for (const p of podcastsInYear) addEvent(p._ts, 'podcast', 2);

    const doubtsInYear: Array<Record<string, any> & { _ts: number | null }> = (
      doubtsRaw as Record<string, any>[]
    )
      .map((d): Record<string, any> & { _ts: number | null } => ({
        ...d,
        _ts: toTimestampMs(d.createdAt),
      }))
      .filter((d) => d._ts != null && getIstYear(d._ts) === year)
      .sort((a, b) => (b._ts || 0) - (a._ts || 0));
    for (const d of doubtsInYear) addEvent(d._ts, 'doubt', 1);

    const discussionsInYear: Array<Record<string, any> & { _ts: number | null }> = (
      discussionsRaw as Record<string, any>[]
    )
      .map((disc): Record<string, any> & { _ts: number | null } => ({
        ...disc,
        _ts: toTimestampMs(disc.createdAt),
      }))
      .filter((disc) => disc._ts != null && getIstYear(disc._ts) === year);
    for (const disc of discussionsInYear) addEvent(disc._ts, 'discussion', 1);

    let plannerTasksCompleted = 0;
    if (timetableDoc && timetableDoc.schedule && typeof timetableDoc.schedule === 'object') {
      for (const [dateKey, tasks] of Object.entries(timetableDoc.schedule as Record<string, any[]>)) {
        if (!Array.isArray(tasks) || !dateKey.startsWith(`${year}-`)) continue;
        const done = tasks.filter((t) => t?.completed).length;
        if (done > 0) {
          plannerTasksCompleted += done;
          dayCounts.set(dateKey, (dayCounts.get(dateKey) || 0) + done);
        }
      }
    }

    // ── Year activity & monthly stamps ───────────────────────────────────────
    const monthly = buildMonthlyStamps({ year, dayCounts, daySessions, joinedAtMs });
    const dailyHeatmap = buildDailyHeatmap(year, dayCounts);
    const hasAnyActivity = events.length > 0 || plannerTasksCompleted > 0 || enrollmentsRaw.length > 0;

    const narrative =
      monthly.activeDays === 0
        ? `Your ${year} passport is ready. Start your first session to earn your opening stamp.`
        : monthly.startMonthLabel && monthly.peakMonthLabel
          ? `You started in ${monthly.startMonthLabel} and studied on ${monthly.activeDays} day${
              monthly.activeDays === 1 ? '' : 's'
            }. ${MONTH_NAMES[monthly.peakMonthIndex ?? 0]} was your busiest month.`
          : `You studied on ${monthly.activeDays} day${monthly.activeDays === 1 ? '' : 's'} in ${year}.`;

    // ── Tests, Accuracy & Breakdown ──────────────────────────────────────────
    // BUG-10 fix: keep true message count distinct from session-count fallback
    const promptsSource: StudentPassportData['studyEffort']['promptsSource'] =
      userMessageEvents.length > 0 ? 'messages' : chatSessionsInYear.length > 0 ? 'sessions_fallback' : 'none';
    const promptsSent = userMessageEvents.length > 0 ? userMessageEvents.length : chatSessionsInYear.length;
    const aiSessionsCount = chatSessionsInYear.length;
    const avgPromptsPerSession =
      aiSessionsCount > 0 ? Math.max(1, Math.round((promptsSent / aiSessionsCount) * 10) / 10) : 0;

    // Metered live voice tutoring minutes from `user_usage`
    const voiceSecondsTotal = (usageDocsRaw as Record<string, any>[])
      .filter((u) => {
        const key = String(u.periodKey || '');
        const pStart = toTimestampMs(u.periodStart);
        if (key.includes(`${year}-`)) return true;
        return pStart != null && getIstYear(pStart) === year;
      })
      .reduce((acc, u) => acc + (Number(u.voiceSeconds) || 0), 0);
    const voiceMinutes = Math.round(voiceSecondsTotal / 60);

    let questionsAttempted = 0;
    let questionsCorrect = 0;
    let accuracySum = 0;
    let accuracyCount = 0;
    let bestAccuracy: number | null = null;
    let mockTestsCount = 0;
    let pyqPapersCount = 0;
    let topicQuizzesCount = 0;
    let totalQuizSeconds = 0;

    for (const q of completedQuizzes) {
      const totalQ = Number(q.totalQuestions) || 0;
      questionsAttempted += totalQ;
      if (typeof q.correctCount === 'number' && Number.isFinite(q.correctCount)) {
        questionsCorrect += q.correctCount;
      } else if (typeof q.accuracy === 'number' && Number.isFinite(q.accuracy) && totalQ > 0) {
        questionsCorrect += Math.round((q.accuracy / 100) * totalQ);
      }
      if (typeof q.accuracy === 'number' && Number.isFinite(q.accuracy)) {
        accuracySum += q.accuracy;
        accuracyCount += 1;
        if (bestAccuracy == null || q.accuracy > bestAccuracy) bestAccuracy = Math.round(q.accuracy);
      }
      if (typeof q.timeSpentSeconds === 'number' && Number.isFinite(q.timeSpentSeconds)) {
        totalQuizSeconds += q.timeSpentSeconds;
      }
      if (q.source === 'mock-test') mockTestsCount += 1;
      else if (q.source === 'pyq-paper') pyqPapersCount += 1;
      else topicQuizzesCount += 1;
    }

    const averageAccuracy =
      accuracyCount > 0
        ? Math.round(accuracySum / accuracyCount)
        : typeof userStats?.averageAccuracy === 'number' && userStats.averageAccuracy > 0 && completedQuizzes.length > 0
          ? Math.round(userStats.averageAccuracy)
          : null;

    const recentTests: PassportTestItem[] = completedQuizzes.slice(0, 6).map((q) => {
      const rawSrc = String(q.source || 'quiz');
      const kind: PassportTestItem['kind'] =
        rawSrc === 'mock-test' || rawSrc === 'pyq-paper' || rawSrc === 'topic' || rawSrc === 'weak-areas' || rawSrc === 'notebook'
          ? rawSrc
          : 'quiz';
      return {
        id: String(q.id),
        title: String(q.title || q.topic || 'Practice Test').trim(),
        kind,
        totalQuestions: Number(q.totalQuestions) || 0,
        accuracy: typeof q.accuracy === 'number' && Number.isFinite(q.accuracy) ? Math.round(q.accuracy) : null,
        score: typeof q.score === 'number' && Number.isFinite(q.score) ? Number(q.score.toFixed(1)) : null,
        maxMarks: typeof q.maxMarks === 'number' && Number.isFinite(q.maxMarks) ? q.maxMarks : null,
        dateLabel: q._ts ? formatShortMonthDay(q._ts) : String(year),
        href: `/quiz/attempts/${encodeURIComponent(String(q.id))}`,
      };
    });

    // ── Doubts solved & Podcasts created ─────────────────────────────────────
    const reviewedDoubts = doubtsInYear.filter((d) => d.status === 'reviewed');
    const openDoubtsCount = doubtsInYear.length - reviewedDoubts.length;
    const solvedDoubts: PassportDoubtItem[] = [...reviewedDoubts, ...doubtsInYear.filter((d) => d.status !== 'reviewed')]
      .slice(0, 6)
      .map((d) => {
        const rawQ = String(d.questionText || d.chapterTitle || d.bookTitle || 'Saved doubt').replace(/\s+/g, ' ').trim();
        return {
          id: String(d.id),
          question: rawQ.length > 74 ? `${rawQ.slice(0, 71)}…` : rawQ,
          subject: String(d.subject || d.bookTitle || 'General'),
          chapter: d.chapterTitle ? String(d.chapterTitle) : null,
          status: d.status === 'reviewed' ? 'reviewed' : 'open',
          dateLabel: d._ts ? formatShortMonthDay(d._ts) : String(year),
        };
      });

    // BUG-02 fix: sum duration across ALL READY podcasts in year (never truncated to slice(0, 6)),
    // and pull real playback/completion telemetry from `podcasts/{id}/events` (bounded).
    const { readyCount: podcastsReadyCount, totalMinutes: totalPodcastMinutes } = aggregatePodcastMinutes(podcastsInYear);

    const sampledPodcasts = podcastsInYear.slice(0, MAX_SAMPLED_PODCASTS);
    const podcastTelemetryById = new Map<string, { plays: number; completed: boolean; replays: number; bookmarks: number; asks: number }>();
    await safeFetch('podcast_events', async () => {
      await Promise.all(
        sampledPodcasts.map(async (p) => {
          try {
            const evSnap = await db
              .collection('podcasts')
              .doc(String(p.id))
              .collection('events')
              .limit(MAX_EVENTS_PER_PODCAST)
              .select('type', 'createdAt')
              .get();
            let plays = 0;
            let completed = false;
            let replays = 0;
            let bookmarks = 0;
            let asks = 0;
            for (const doc of evSnap.docs) {
              const t = String((doc.data() as Record<string, any>).type || '');
              if (t === 'play') plays += 1;
              else if (t === 'complete') completed = true;
              else if (t === 'replay') replays += 1;
              else if (t === 'bookmark') bookmarks += 1;
              else if (t === 'ask') asks += 1;
            }
            podcastTelemetryById.set(String(p.id), { plays, completed, replays, bookmarks, asks });
          } catch {
            // Leave podcast telemetry empty for this doc
          }
        }),
      );
    }, undefined);

    let podcastsPlayedCount = 0;
    let podcastsCompletedCount = 0;
    let podcastsReplayedCount = 0;
    let podcastBookmarksCount = 0;
    let podcastLiveQuestionsCount = 0;
    for (const stats of podcastTelemetryById.values()) {
      if (stats.plays > 0 || stats.completed) podcastsPlayedCount += 1;
      if (stats.completed) podcastsCompletedCount += 1;
      podcastsReplayedCount += stats.replays;
      podcastBookmarksCount += stats.bookmarks;
      podcastLiveQuestionsCount += stats.asks;
    }

    const podcastsList: PassportPodcastItem[] = podcastsInYear.slice(0, 6).map((p) => {
      const mins = p.durationMs
        ? Math.max(1, Math.round(Number(p.durationMs) / 60000))
        : p.duration
          ? Math.max(1, Math.round(Number(p.duration) / 60))
          : null;
      const tele = podcastTelemetryById.get(String(p.id));
      return {
        id: String(p.id),
        title: String(p.title || 'AI Study Podcast').trim(),
        durationMin: mins,
        language: String(p.language || 'English'),
        status: String(p.status || 'READY'),
        dateLabel: p._ts ? formatShortMonthDay(p._ts) : String(year),
        playsCount: tele?.plays ?? 0,
        completed: tele?.completed ?? false,
      };
    });

    // ── Courses / Classes Completed, Active & Pending (BUG-03 fix) ───────────
    const courses: PassportCourseItem[] = (enrollmentsRaw as Record<string, any>[])
      .map((e) => classifyCourseEnrollment(e))
      .filter((c): c is PassportCourseItem => c != null);
    const coursesCompletedCount = courses.filter((c) => c.state === 'completed').length;
    const coursesActiveCount = courses.filter((c) => c.state === 'active').length;
    const coursesPendingCount = courses.filter((c) => c.state === 'pending').length;

    // ── Concepts & Topics Learned (from MasteryEngine + quiz topic breakdown) ─
    const learnedMap = new Map<string, PassportLearnedTopic>();
    for (const m of (masteryListRaw as any[]) || []) {
      const title = String(m.title || m.topic || m.conceptId || '').trim();
      if (!title) continue;
      const pct = typeof m.masteryScore === 'number' ? Math.round(m.masteryScore * 100) : 0;
      const trend =
        m.masteryTrend === 'improving' || m.masteryTrend === 'declining' || m.masteryTrend === 'steady'
          ? m.masteryTrend
          : null;
      learnedMap.set(title.toLowerCase(), {
        id: String(m.conceptId || title),
        title,
        subject: m.subject ? String(m.subject) : null,
        masteryPercent: Math.max(0, Math.min(100, pct)),
        attempts: Number(m.attempts) || 0,
        trend,
        source: 'mastery_engine',
      });
    }

    const topicAccAgg = new Map<string, { title: string; correct: number; total: number }>();
    for (const q of completedQuizzes) {
      const rows = Array.isArray(q.topicBreakdown) ? q.topicBreakdown : [];
      for (const row of rows) {
        const name = typeof row?.topic === 'string' ? row.topic.trim() : '';
        if (!name) continue;
        const k = name.toLowerCase();
        const prev = topicAccAgg.get(k) || { title: name, correct: 0, total: 0 };
        prev.correct += Number(row.correct) || 0;
        prev.total += Number(row.total) || 0;
        topicAccAgg.set(k, prev);
      }
    }
    for (const [k, agg] of topicAccAgg.entries()) {
      if (learnedMap.has(k) || agg.total <= 0) continue;
      learnedMap.set(k, {
        id: `topic-${k.replace(/[^a-z0-9]+/g, '-')}`,
        title: agg.title,
        subject: null,
        masteryPercent: Math.round((agg.correct / agg.total) * 100),
        attempts: agg.total,
        trend: null,
        source: 'quiz_accuracy',
      });
    }

    const learnedTopics = Array.from(learnedMap.values())
      .sort((a, b) => b.masteryPercent - a.masteryPercent || b.attempts - a.attempts)
      .slice(0, 6);
    const topicsLearnedCount = learnedMap.size;

    // ── Model & Effort Summary ───────────────────────────────────────────────
    const modelCounts = new Map<string, number>();
    for (const s of chatSessionsInYear) {
      if (typeof s.selectedModel === 'string' && s.selectedModel.trim()) {
        modelCounts.set(s.selectedModel, (modelCounts.get(s.selectedModel) || 0) + 1);
      }
    }
    const bestModelUsed =
      Array.from(modelCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || null;

    // BUG-01 fix: read nested stats.documentCount
    const sourcesCount = notebooksInYear.reduce((acc, n) => acc + extractNotebookDocumentCount(n), 0);
    const totalMilestones =
      notebooksInYear.length + completedQuizzes.length + podcastsInYear.length + doubtsInYear.length;

    const totalActions =
      promptsSent +
      questionsAttempted +
      notebooksInYear.length +
      sourcesCount +
      podcastsInYear.length +
      doubtsInYear.length +
      plannerTasksCompleted +
      discussionsInYear.length;

    const finish = computeFinishLine(totalActions);

    // ── Featured Polaroid items ──────────────────────────────────────────────
    const featuredItems: PassportFeaturedItem[] = [];
    const accents: PassportFeaturedItem['accent'][] = ['mint', 'lavender', 'sky', 'amber', 'rose'];

    for (const n of notebooksInYear.slice(0, 2)) {
      const title = String(n.title || 'Untitled Notebook').trim();
      featuredItems.push({
        id: String(n.id),
        kind: 'notebook',
        title,
        subtitle: `${extractNotebookDocumentCount(n)} sources`,
        initials: getInitials(title),
        accent: accents[featuredItems.length % accents.length],
        href: `/notebooks?id=${encodeURIComponent(String(n.id))}`,
        meta: n.subject ? String(n.subject) : 'Notebook',
      });
    }
    for (const q of completedQuizzes.slice(0, 2)) {
      const title = String(q.title || q.topic || 'Practice Quiz').trim();
      const acc = typeof q.accuracy === 'number' ? Math.round(q.accuracy) : null;
      featuredItems.push({
        id: String(q.id),
        kind: 'quiz',
        title,
        subtitle: acc != null ? `${acc}% · ${Number(q.totalQuestions) || 0} Qs` : `${Number(q.totalQuestions) || 0} Qs`,
        initials: getInitials(title),
        accent: accents[featuredItems.length % accents.length],
        href: `/quiz/attempts/${encodeURIComponent(String(q.id))}`,
        meta: q.source === 'mock-test' ? 'Mock Test' : q.source === 'pyq-paper' ? 'PYQ Paper' : 'Quiz',
        score: acc ?? undefined,
      });
    }
    for (const p of podcastsList.slice(0, 1)) {
      if (featuredItems.length >= 3) break;
      featuredItems.push({
        id: p.id,
        kind: 'podcast',
        title: p.title,
        subtitle: p.durationMin ? `${p.durationMin} min audio` : p.language,
        initials: getInitials(p.title),
        accent: 'amber',
        href: '/podcasts',
        meta: 'Podcast',
      });
    }
    for (const s of chatSessionsInYear.slice(0, Math.max(0, 3 - featuredItems.length))) {
      const title = String(s.title || (s.topicType ? `${s.topicType} session` : 'AI Study Chat')).trim();
      featuredItems.push({
        id: String(s.sessionId),
        kind: 'chat',
        title,
        subtitle: s.topicType ? String(s.topicType) : 'AI Tutor',
        initials: getInitials(title),
        accent: accents[featuredItems.length % accents.length],
        href: `/chat?session=${encodeURIComponent(String(s.sessionId))}`,
        meta: 'AI Chat',
      });
    }

    // ── Tokens & Knowledge (BUG-05 fix) ──────────────────────────────────────
    const costInYear = costRecordsRaw.filter((c) => {
      const ts = toTimestampMs(c.timestamp);
      return ts != null && getIstYear(ts) === year;
    });

    let measuredPromptTokens = 0;
    let measuredCompletionTokens = 0;
    for (const c of costInYear) {
      measuredPromptTokens += Number(c.promptTokens) || 0;
      measuredCompletionTokens += Number(c.completionTokens) || 0;
    }

    const estimatedPromptTokens = estimateTokensFromChars(userMessageEvents.reduce((a, m) => a + m.contentLen, 0));
    const estimatedCompletionTokens = estimateTokensFromChars(aiMessageEvents.reduce((a, m) => a + m.contentLen, 0));
    const resolvedTokens = resolveTokenUsage({
      measuredPromptTokens,
      measuredCompletionTokens,
      measuredRecordCount: costInYear.length,
      costRecordsTruncated: costRecordsMeta.truncated,
      estimatedPromptTokens,
      estimatedCompletionTokens,
      hasChatMessages: chatMessagesMeta.length > 0,
    });
    const { promptTokens, completionTokens, totalTokens, tokenSource } = resolvedTokens;
    const bookEquivalent = buildBookEquivalent(totalTokens, targetExam);

    const milestones: PassportSkillMilestone[] = [];
    const registerMilestone = (
      id: string,
      label: string,
      shortLabel: string,
      timestamps: (number | null)[],
      color: PassportSkillMilestone['color'],
      kind: PassportSkillMilestone['kind'],
    ) => {
      const valid = timestamps.filter((t): t is number => t != null && getIstYear(t) === year).sort((a, b) => a - b);
      if (valid.length === 0) return;
      milestones.push({
        id,
        label,
        shortLabel,
        firstMonth: getIstMonth(valid[0]),
        firstDateLabel: formatShortMonthDay(valid[0]),
        count: valid.length,
        color,
        kind,
      });
    };

    registerMilestone('ai-chat', 'AI Tutor Chat', 'AI CHAT', chatSessionsInYear.map((s) => s._ts), 'cobalt', 'tool');
    registerMilestone('quizzes', 'Mock Tests & Quizzes', 'MOCK TESTS', quizzesInYear.map((q) => q._ts), 'terracotta', 'tool');
    registerMilestone('notebooks', 'Smart Notebooks', 'NOTEBOOKS', notebooksInYear.map((n) => n._ts), 'mustard', 'tool');
    registerMilestone('podcasts', 'AI Podcasts', 'PODCASTS', podcastsInYear.map((p) => p._ts), 'sage', 'tool');
    registerMilestone('doubts', 'Doubt Scanner', 'DOUBT SCAN', doubtsInYear.map((d) => d._ts), 'coral', 'tool');
    milestones.sort((a, b) => a.firstMonth - b.firstMonth || b.count - a.count);

    // ── Rhythm & Streaks (BUG-07 fix: verified recency, no stale stored inflation) ─
    const rhythmComputed = computeRhythm(events.map((e) => e.ts));
    const yearDateKeys = Array.from(dayCounts.keys())
      .filter((k) => k.startsWith(`${year}-`) && (dayCounts.get(k) || 0) > 0)
      .sort();
    const firstActivityDate = yearDateKeys[0] || null;
    const computedStreak = computeLongestStreak(yearDateKeys);
    const storedLongestStreak = Number(userStats?.gamification?.longestStreak) || 0;
    const longestStreak = computedStreak.longestStreak;
    const currentStreak = computeCurrentStreak(yearDateKeys);

    // ── Summary, Overall Progress & Per-Feature Interaction Breakdown ────────
    const toolsUsed: StudentPassportData['summary']['toolsUsed'] = [];
    if (aiSessionsCount > 0) toolsUsed.push({ id: 'chat', label: 'AI CHAT', count: aiSessionsCount, color: '#3f5ce0' });
    if (quizzesInYear.length > 0) toolsUsed.push({ id: 'tests', label: 'QUIZZES', count: quizzesInYear.length, color: '#f26f6c' });
    if (notebooksInYear.length > 0) toolsUsed.push({ id: 'notebooks', label: 'NOTEBOOKS', count: notebooksInYear.length, color: '#e4b730' });
    if (podcastsInYear.length > 0) toolsUsed.push({ id: 'podcasts', label: 'PODCASTS', count: podcastsInYear.length, color: '#4c9e78' });
    if (doubtsInYear.length > 0) toolsUsed.push({ id: 'doubts', label: 'DOUBTS', count: doubtsInYear.length, color: '#c2574f' });
    if (plannerTasksCompleted > 0) toolsUsed.push({ id: 'planner', label: 'PLANNER', count: plannerTasksCompleted, color: '#6457a6' });
    if (courses.length > 0) toolsUsed.push({ id: 'courses', label: 'CLASSES', count: courses.length, color: '#2b7a78' });
    if (discussionsInYear.length > 0) toolsUsed.push({ id: 'community', label: 'COMMUNITY', count: discussionsInYear.length, color: '#b5651d' });

    const { interactions, totalInteractions } = buildInteractionBreakdown([
      { id: 'chat', label: 'AI Tutor Prompts', count: promptsSent, color: '#3a57db' },
      { id: 'questions', label: 'Questions Solved', count: questionsAttempted, color: '#f26c69' },
      { id: 'planner', label: 'Planner Tasks Done', count: plannerTasksCompleted, color: '#6457a6' },
      { id: 'notebooks', label: 'Notebooks & Sources', count: notebooksInYear.length + sourcesCount, color: '#e4b730' },
      { id: 'doubts', label: 'Doubts Saved & Solved', count: doubtsInYear.length, color: '#c2574f' },
      { id: 'podcasts', label: 'Podcasts Created', count: podcastsInYear.length, color: '#4c9e78' },
      { id: 'courses', label: 'Classes Enrolled', count: courses.length, color: '#2b7a78' },
      { id: 'community', label: 'Community Threads', count: discussionsInYear.length, color: '#b5651d' },
    ]);

    const strongTopics: string[] = Array.isArray(userStats?.strongTopics) ? userStats.strongTopics.slice(0, 5) : [];
    const weakTopics: string[] = Array.isArray(userStats?.weakTopics) ? userStats.weakTopics.slice(0, 5) : [];

    // BUG-06 fix: LearningStateService is authoritative for readiness & honesty semantics.
    // Never treat unverified user_stats.examReadiness as a composite exam readiness score.
    const lsReadiness = learningState?.readiness ?? null;
    const readinessStatus: PassportMetricStatus = lsReadiness?.status ?? 'UNAVAILABLE';
    const readinessScore =
      lsReadiness?.status === 'AVAILABLE' && typeof lsReadiness.score === 'number' && Number.isFinite(lsReadiness.score)
        ? Math.round(lsReadiness.score)
        : null;
    const readinessReason = lsReadiness?.reason ?? 'Learning state service unavailable';
    const measuredDimensionsCount = lsReadiness?.dimensions
      ? Object.values(lsReadiness.dimensions).filter((d: any) => d?.status === 'AVAILABLE').length
      : 0;
    const syllabusCoverageStatus: PassportMetricStatus =
      lsReadiness?.dimensions?.syllabusCoverage?.status ?? 'INSUFFICIENT_DATA';
    const baselineReadinessScore =
      typeof baselineDoc?.readinessScore === 'number' && Number.isFinite(baselineDoc.readinessScore)
        ? Math.round(baselineDoc.readinessScore)
        : null;

    // Measured by the starting check for the current exam, and always shown with its evidence.
    const observedBaseline = learningState?.observations?.baseline ?? null;
    const baselineLevel = observedBaseline?.assessedLevel
      ? { level: String(observedBaseline.assessedLevel), evidence: String(observedBaseline.evidence) }
      : null;

    // Only report syllabus completion percentage if LearningStateService has real coverage
    const rawCompletion =
      syllabusCoverageStatus === 'AVAILABLE' &&
      typeof lsReadiness?.dimensions?.syllabusCoverage?.value === 'number'
        ? Math.round(lsReadiness.dimensions.syllabusCoverage.value)
        : null;

    const targetGoalNote =
      declaredGoal && declaredGoal.status === 'ACTIVE' && declaredGoal.targetScore != null
        ? `Goal: ${declaredGoal.targetScore}${declaredGoal.targetScoreUnit ? ` ${declaredGoal.targetScoreUnit}` : ''}`
        : onboardingProfile?.targetYear
          ? `Target cycle: ${targetExam} ${onboardingProfile.targetYear}`
          : null;

    const nextYear = year + 1;
    const shortExam = buildExamCode(targetExam);
    const nextYearCta =
      targetExam && targetExam !== 'Competitive Exams'
        ? `CRACK ${shortExam}\nIN ${nextYear}?`
        : `STUDY IN\n${nextYear}?`;

    const { mrzLine1, mrzLine2 } = buildMrzLines({
      displayName,
      targetExam,
      year,
      activeDays: monthly.activeDays,
      activeMonths: monthly.activeMonths,
      peakMonthLabel: monthly.peakMonthLabel,
      accuracy: averageAccuracy,
    });

    const data: StudentPassportData = {
      year,
      schemaVersion: PASSPORT_SCHEMA_VERSION,
      isDemo: false,
      timezone: 'Asia/Kolkata',
      identity: {
        userId,
        displayName,
        firstName,
        initials: getInitials(displayName),
        photoURL: canonicalUser?.photoURL || authUser?.photoURL || null,
        email: canonicalUser?.email || authUser?.email || null,
        plan: entitlement.plan,
        targetExam,
        targetYear: onboardingProfile?.targetYear ? String(onboardingProfile.targetYear) : null,
        board: onboardingProfile?.board ? String(onboardingProfile.board) : null,
        classLevel: onboardingProfile?.classLevel ? String(onboardingProfile.classLevel) : null,
        stream: onboardingProfile?.stream ? String(onboardingProfile.stream) : null,
        preferredLanguage: onboardingProfile?.preferredLanguage ? String(onboardingProfile.preferredLanguage) : null,
        preparationLevel: onboardingProfile?.preparationLevel ? String(onboardingProfile.preparationLevel) : null,
        learningStyles: Array.isArray(onboardingProfile?.learningStyles)
          ? onboardingProfile.learningStyles.slice(0, 6).map(String)
          : [],
        subjects: Array.isArray(onboardingProfile?.subjects) ? onboardingProfile.subjects.slice(0, 8) : [],
        joinedAt: joinedAtMs != null ? new Date(joinedAtMs).toISOString() : null,
        joinedMonthLabel:
          joinedAtMs != null ? `${MONTH_NAMES[getIstMonth(joinedAtMs)]} ${getIstYear(joinedAtMs)}` : null,
        passportNumber: buildPassportNumber(userId, year),
        mrzLine1,
        mrzLine2,
      },
      yearActivity: {
        activeDays: monthly.activeDays,
        activeMonths: monthly.activeMonths,
        firstActivityDate,
        startMonthLabel: monthly.startMonthLabel,
        peakMonthIndex: monthly.peakMonthIndex,
        peakMonthLabel: monthly.peakMonthLabel,
        peakMonthDays: monthly.peakMonthDays,
        narrative,
        months: monthly.months,
        dailyHeatmap,
      },
      creations: {
        totalMilestones,
        heroLabel: totalMilestones === 1 ? 'study milestone.' : 'study milestones.',
        notebooksCount: notebooksInYear.length,
        sourcesCount,
        quizzesCompleted: completedQuizzes.length,
        podcastsCount: podcastsInYear.length,
        doubtsSaved: doubtsInYear.length,
        doubtsSolved: reviewedDoubts.length,
        plannerTasksCompleted,
        discussionsCount: discussionsInYear.length,
        featuredItems,
      },
      studyEffort: {
        promptsSent,
        promptsSource,
        aiSessionsCount,
        voiceMinutes,
        questionsAttempted,
        questionsCorrect,
        averageAccuracy,
        mockTestsCount,
        pyqPapersCount,
        topicQuizzesCount,
        bestAccuracy,
        totalQuizMinutes: Math.round(totalQuizSeconds / 60),
        avgPromptsPerSession,
        totalActions,
        totalActionsLabel: 'STUDY ACTIONS TOTAL',
        distanceMiles: finish.distanceMiles,
        finishLineMiles: finish.finishLineMiles,
        finishLineLabel: finish.finishLineLabel,
        distanceCopy: finish.distanceCopy,
        bestModelUsed,
        topConversation,
      },
      records: {
        recentTests,
        solvedDoubts,
        podcasts: podcastsList,
        totalPodcastMinutes,
        podcastsReadyCount,
        podcastsPlayedCount,
        podcastsCompletedCount,
        podcastsReplayedCount,
        podcastBookmarksCount,
        podcastLiveQuestionsCount,
        openDoubtsCount,
      },
      learning: {
        coursesCompletedCount,
        coursesActiveCount,
        coursesPendingCount,
        courses: courses.slice(0, 5),
        topicsLearnedCount,
        learnedTopics,
        syllabusCoverageStatus,
        baselineReadinessScore,
        baselineLevel,
      },
      knowledge: {
        totalTokens,
        promptTokens,
        completionTokens,
        tokenSource,
        costRecordsTruncated: costRecordsMeta.truncated,
        bookEquivalent,
        milestones: milestones.slice(0, 4),
        strongTopics,
        weakTopics,
      },
      rhythm: {
        ...rhythmComputed,
        longestStreak,
        storedLongestStreak,
        currentStreak,
        streakRangeLabel: computedStreak.streakRangeLabel,
        streakCalendarDays: computedStreak.streakCalendarDays,
        xp: Number(userStats?.gamification?.xp) || 0,
        level: Number(userStats?.gamification?.level) || 1,
        rank: String(userStats?.gamification?.rank || 'Bronze'),
      },
      summary: {
        toolsUsed,
        interactions,
        totalInteractions,
        readinessScore,
        readinessStatus,
        readinessReason,
        measuredDimensionsCount,
        completionPercentage: rawCompletion,
        progressLabel: buildProgressStageLabel(readinessScore, averageAccuracy, totalMilestones),
        topStrength: strongTopics[0] || learnedTopics[0]?.title || null,
        nextFocus: learningState?.decisions?.currentPriority?.topicLabel || weakTopics[0] || null,
        targetGoalNote,
        nextYearCta,
      },
      meta: {
        generatedAt: new Date().toISOString(),
        hasAnyActivity,
        degradedSources,
        sampledChatSessions: sampledSessions.length,
        totalChatSessions: chatSessionsInYear.length,
        failedChatSessions,
        failedClassesCount,
        cacheHit: false,
      },
    };

    this.cache.set(cacheKey, data);
    return data;
  }
}

export const passportService = new PassportService();
