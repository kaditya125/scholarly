import type { MascotActionName } from '../components/dashboard/StudentMascotStage';
import type { CompanionMoment } from './companionMoments';

/** What the companion says and does. Pure logic only, so every rule here is unit-tested. */

export type SpeechTone = 'friendly' | 'happy' | 'surprised' | 'angry' | 'alert';
export type SpeechAction = 'open-notifications';
export interface CompanionSpeech {
  text: string;
  tone: SpeechTone;
  /** Small line under the message, e.g. a surprise that was just found. */
  note?: string;
  action?: { label: string; id: SpeechAction };
}

/** Asks the notifications menu to open, from anywhere in the app. */
export const OPEN_NOTIFICATIONS_EVENT = 'sadhya:open-notifications';

/* ── Guide: what each part of the screen is for ─────────────────────────────── */

const GUIDE: Record<string, string> = {
  // Page sections and controls, marked with data-guide
  notifications: 'Your messages live here. Tap the bell to read them.',
  search: 'Looking for something? Search the whole app from here.',
  menu: 'This is the menu. Everything in Sadhya starts here.',
  ask: 'Stuck on anything? Type it here and I’ll help you solve it.',
  model: 'Pick which AI answers you. Not sure? The first one is great.',
  readiness: 'This shows how ready you are. Every test makes it sharper.',
  streak: 'Your study streak! Come back tomorrow and keep it alive.',
  surprises: 'I’m hiding a few surprises. Play with me to find them!',
  activity: 'Your study days. Let’s fill this calendar together!',
  focus: 'These topics need a little love. Small steps, big marks.',
  drills: 'Tests I’d pick for you. Try one, I’ll be cheering!',
  achievements: 'Your trophies! Let’s add another one today.',
  'meeting-notes': 'Turn a recording into tidy notes.',
  slides: 'Give me a topic, get a full slide deck.',
  worksheet: 'Practice sheets on any topic, ready to solve.',
  mindmap: 'See a whole chapter in one picture.',
  'study-guide': 'One neat guide for the chapter you’re on.',
  // Places, matched by link address
  '/chat': 'Ask me any doubt, step by step. No question is silly!',
  '/notebooks': 'Upload a PDF and we’ll turn it into easy notes.',
  '/podcasts': 'Tired eyes? Listen to your chapter instead.',
  '/tests': 'Time to practise? Mock tests are waiting here.',
  '/live-classes': 'Join a live class or watch a recording.',
  '/research': 'Need to go deep on a topic? Start here.',
  '/flashcards': 'Quick revision with flashcards. Five minutes is enough!',
  '/passport': 'Your Study Passport: everything you’ve achieved so far.',
  '/documents': 'All your files, safe in one place.',
  '/leaderboard': 'See where you stand. Ready to climb?',
  '/planner': 'Let’s plan your week so nothing gets missed.',
  '/analytics': 'Your progress in charts. Look how far you’ve come!',
  '/doubts': 'Every doubt you’ve asked, saved for revision.',
  '/explore': 'Curious? See every tool Sadhya has.',
  '/community': 'Meet other students preparing like you.',
  '/groups': 'Study with friends. It’s more fun together!',
  '/my-classes': 'Your classes and teachers are here.',
  '/settings': 'Change how Sadhya looks and works for you.',
  '/support': 'Something not working? Our team will help.',
  '/refer': 'Invite a friend and study together.',
  '/baseline-assessment': 'One short test and I’ll know exactly how to help you.',
};

export const guideText = (key: string): string | undefined => GUIDE[key];

/** The guide key for whatever is under the pointer, or null when there is nothing to say. */
export function guideKeyFor(el: Element | null): { key: string; target: Element } | null {
  let target = el?.closest?.('[data-guide], a[href]') ?? null;
  while (target) {
    const own = target.getAttribute('data-guide');
    if (own?.startsWith('step-')) return null; // step cards have their own reaction
    const key = own ?? (target.getAttribute('href') ?? '').split(/[?#]/)[0];
    if (GUIDE[key]) return { key, target };
    // Nothing to say about this link: fall back to the section around it
    target = target.parentElement?.closest('[data-guide], a[href]') ?? null;
  }
  return null;
}

/** Things worth noticing. Empty background is not one of them, so the companion leaves it alone. */
const NOTICEABLE =
  'button, a[href], input, textarea, select, [role="button"], [role="menuitem"], [role="tab"], [data-guide]';

/** The control, card or panel under the pointer, or null over blank space and the companion itself. */
export function noticeableAt(el: Element | null): Element | null {
  if (!el?.closest || el.closest('[data-companion]')) return null;
  return el.closest(NOTICEABLE);
}

/** Where to look: the middle of a thing; in a wide panel, the part the pointer came in by. */
export function lookPointFor(box: Box, pointer: { x: number; y: number }): { x: number; y: number } {
  const WIDE = 420;
  const pick = (from: number, to: number, at: number) =>
    to - from > WIDE ? Math.min(to - 40, Math.max(from + 40, at)) : (from + to) / 2;
  return { x: pick(box.left, box.right, pointer.x), y: pick(box.top, box.bottom, pointer.y) };
}

type Box = { left: number; right: number; top: number; bottom: number };

/** Which way to point from the companion to something on screen. */
export function pointTowards(me: Box, it: Box): MascotActionName {
  const cx = (it.left + it.right) / 2;
  if (cx < me.left) return 'Point_Left';
  const isBelow = (it.top + it.bottom) / 2 > me.bottom;
  if (isBelow) return cx > me.right ? 'Point_Down_Right' : 'Point_Down';
  return 'Point_Right';
}

/* ── Touch: playful at first, annoyed when it never stops ───────────────────── */

export type TouchZone = 'head' | 'body' | 'feet';
export interface TouchMood {
  recent: number[];
  angryUntil: number;
}
export const calmMood: TouchMood = { recent: [], angryUntil: 0 };

const TOUCH_WINDOW_MS = 9000;
const ANGRY_MS = 7000;

export interface Reply {
  clips: MascotActionName[];
  speech: CompanionSpeech;
  surprise?: SurpriseId;
}

export function touchReply(mood: TouchMood, zone: TouchZone, now: number): { mood: TouchMood; reply: Reply | null } {
  // Still sulking: poking more is ignored until it has calmed down
  if (now < mood.angryUntil) return { mood, reply: null };
  const recent = [...mood.recent.filter((t) => now - t < TOUCH_WINDOW_MS), now];
  if (recent.length >= 6) {
    return {
      mood: { recent: [], angryUntil: now + ANGRY_MS },
      reply: { clips: ['Angry'], speech: { text: 'Hey! I said stop. Now I’m really angry!', tone: 'angry' }, surprise: 'angry' },
    };
  }
  const next = { recent, angryUntil: 0 };
  if (recent.length === 4) {
    return { mood: next, reply: { clips: ['Shake_No'], speech: { text: 'Okay, okay, enough! Shall we study a little?', tone: 'surprised' } } };
  }
  const replies: Record<TouchZone, Reply> = {
    head: { clips: ['Smile'], speech: { text: 'Aww, a pat on the head! Thank you.', tone: 'happy' }, surprise: 'pat' },
    body: { clips: ['Laugh'], speech: { text: 'Haha, stop, that tickles!', tone: 'happy' }, surprise: 'tickle' },
    feet: { clips: ['Fall_And_Rise'], speech: { text: 'Hey, my feet! Whoa… whoooa!', tone: 'surprised' }, surprise: 'trip' },
  };
  return { mood: next, reply: replies[zone] };
}

export const calmDownReply: Reply = {
  clips: ['Nod_Yes'],
  speech: { text: 'Fine, I forgive you. Friends again?', tone: 'friendly' },
};
export const angryMs = ANGRY_MS;

/* ── Surprises: little things to discover ───────────────────────────────────── */

export const SURPRISES = {
  pat: 'Try patting my head.',
  tickle: 'I’m ticklish. Tap my tummy!',
  trip: 'What happens if you touch my feet?',
  'walk-trip': 'Switch Boy and Girl, then touch my feet while I’m walking.',
  spin: 'Drag me sideways to turn me around.',
  dizzy: 'Can you spin me two full turns in one go?',
  shove: 'Close the side menu, then open it again. Watch me!',
  angry: 'Keep poking me… if you dare.',
} as const;
export type SurpriseId = keyof typeof SURPRISES;
export const SURPRISE_COUNT = Object.keys(SURPRISES).length;

const surpriseKey = (uid: string) => `sadhya_companion_surprises_${uid}`;

export function readSurprises(uid: string): SurpriseId[] {
  try {
    const list = JSON.parse(localStorage.getItem(surpriseKey(uid)) ?? '[]');
    return Array.isArray(list) ? [...new Set(list)].filter((id): id is SurpriseId => typeof id === 'string' && id in SURPRISES) : [];
  } catch {
    return [];
  }
}

export function saveSurprises(uid: string, found: SurpriseId[]): void {
  try {
    localStorage.setItem(surpriseKey(uid), JSON.stringify(found));
  } catch {
    // storage unavailable: surprises just start over next time
  }
}

export function nextSurpriseHint(found: SurpriseId[]): string {
  const next = (Object.keys(SURPRISES) as SurpriseId[]).find((id) => !found.includes(id));
  return next ? SURPRISES[next] : 'You found every surprise. You know me best!';
}

/* ── Things that happen ─────────────────────────────────────────────────────── */

export function momentSpeech(moment: CompanionMoment): CompanionSpeech {
  if (moment.kind === 'baseline') return { text: 'Assessment done! Now I know exactly how to help you.', tone: 'happy' };
  const score = `${Math.round(moment.accuracy)}%`;
  if (moment.accuracy >= 90) return { text: `${score}?! That’s brilliant! I’m so proud of you.`, tone: 'surprised' };
  if (moment.accuracy >= 70) return { text: `${score}! Well done, that was a strong test.`, tone: 'happy' };
  if (moment.accuracy >= 40) return { text: `${score}. Good effort! Let’s fix the ones you missed.`, tone: 'friendly' };
  return { text: `${score}. Tough one, but we’ll get it next time, together.`, tone: 'friendly' };
}

const shorten = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

/** `fresh` is a message that arrived while the student is here. */
export function notificationSpeech(unread: number, latestTitle: string | undefined, fresh: boolean): CompanionSpeech {
  const title = latestTitle?.trim();
  const text = fresh
    ? title ? `New message: “${shorten(title, 48)}”` : 'You just got a new message!'
    : unread === 1 ? 'You have a new message. Open it and see!' : `You have ${unread} unread messages. Take a look!`;
  return { text, tone: 'alert', action: { label: 'Open it', id: 'open-notifications' } };
}

export const STEP_SPEECH: Record<string, string> = {
  profile: 'Tell me about you, so I can help you better.',
  notebook: 'Upload one PDF. I’ll turn it into easy notes!',
  assessment: 'One short test, and I’ll know where to start.',
  chat: 'Say hi! Ask me any doubt you have.',
  explore: 'Come, let me show you all the tools.',
};
