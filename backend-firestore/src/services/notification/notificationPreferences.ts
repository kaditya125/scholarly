/**
 * Translates what the settings screen stores into what delivery needs, and keeps unknown keys out
 * of the preferences document. Pure functions, no Firestore.
 */

const WEEKEND = new Set(['Sat', 'Sun']);
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const isTime = (v: unknown): v is string => typeof v === 'string' && TIME.test(v);

function isWeekend(timezone: string, now: Date): boolean {
  try {
    return WEEKEND.has(new Intl.DateTimeFormat('en-US', { timeZone: timezone, weekday: 'short' }).format(now));
  } catch {
    return WEEKEND.has(new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short' }).format(now));
  }
}

/** Accepts both stored shapes: `{start, end}`, or `true` with quietFrom/quietTo and day toggles. */
export function resolveQuietHours(
  data: Record<string, any>,
  timezone: string,
  now: Date = new Date(),
): { start: string; end: string } | undefined {
  const q = data.quietHours;
  if (q && typeof q === 'object') {
    return isTime(q.start) && isTime(q.end) ? { start: q.start, end: q.end } : undefined;
  }
  if (q !== true) return undefined;
  const dayEnabled = isWeekend(timezone, now) ? data.quietWeekends === true : data.quietWeekdays !== false;
  if (!dayEnabled) return undefined;
  return {
    start: isTime(data.quietFrom) ? data.quietFrom : '22:00',
    end: isTime(data.quietTo) ? data.quietTo : '07:00',
  };
}

const EMAIL_GROUP: Record<string, 'study' | 'community' | 'product'> = {
  learning: 'study', ai: 'study', achievement: 'study', reminder: 'study', progress: 'study', recommendation: 'study',
  social: 'community',
  administrative: 'product',
};

/** Security, payment, subscription and system mail has no toggle, so it is always allowed here. */
export function resolveEmailAllowed(preferences: Record<string, any>, category: string): boolean {
  const group = EMAIL_GROUP[category];
  const chosen = group && preferences.email && typeof preferences.email === 'object' ? preferences.email[group] : undefined;
  return chosen !== false;
}

const BOOLEANS = [
  'learning', 'ai', 'system', 'security', 'social', 'administrative', 'subscription', 'payment', 'achievement',
  'reminder', 'progress', 'recommendation', 'priorityAlerts', 'quietWeekdays', 'quietWeekends', 'customSound',
  'bannerStyle', 'appSpecific',
];
const STRINGS = ['frequency', 'sound', 'banner', 'appScope', 'timezone', 'phoneNumber', 'whatsappNumber'];
const BOOLEAN_MAPS: Record<string, string[]> = {
  email: ['study', 'community', 'product'],
  priority: ['reminders', 'results', 'achievements', 'community'],
  channels: ['inApp', 'push', 'email', 'whatsapp', 'sms'],
  consent: ['marketing', 'transactional'],
};

/** `dm:{uid}` or `group:{groupId}`. */
export const isMuteKey = (v: unknown): v is string => typeof v === 'string' && /^(dm|group):[A-Za-z0-9_-]{1,128}$/.test(v);

/** Keeps only known keys with the right type. Muted conversations have their own route. */
export function sanitizePreferences(body: unknown): Record<string, any> {
  const input = (body && typeof body === 'object' ? body : {}) as Record<string, any>;
  const out: Record<string, any> = {};
  for (const k of BOOLEANS) if (typeof input[k] === 'boolean') out[k] = input[k];
  for (const k of STRINGS) if (typeof input[k] === 'string' && input[k].length <= 64) out[k] = input[k];
  for (const k of ['quietFrom', 'quietTo']) if (isTime(input[k])) out[k] = input[k];
  for (const [k, keys] of Object.entries(BOOLEAN_MAPS)) {
    const value = input[k];
    if (!value || typeof value !== 'object') continue;
    const picked = Object.fromEntries(keys.filter((f) => typeof value[f] === 'boolean').map((f) => [f, value[f]]));
    if (Object.keys(picked).length) out[k] = picked;
  }
  const q = input.quietHours;
  if (typeof q === 'boolean') out.quietHours = q;
  else if (q && isTime(q.start) && isTime(q.end)) out.quietHours = { start: q.start, end: q.end };
  return out;
}
