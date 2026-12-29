import { z } from 'zod';
import { PAGE_KEYS } from './pages';
import { GESTURES, SPEAKERS, type Speaker } from './companions';

/** The one shape in which the companions decide anything. Everything outside it is refused. */

export { GESTURES, SPEAKERS, type Speaker };

/** Same names as frontend/src/lib/companion/emotions.ts, which knows how the rig shows each. */
export const EMOTIONS = ['happy', 'excited', 'encouraging', 'thinking', 'curious', 'surprised', 'confused', 'sad', 'focused', 'celebrating', 'proud', 'listening'] as const;
export const INTENTS = ['page_help', 'progress', 'study_advice', 'explain_result', 'explain_concept', 'encourage', 'celebrate', 'platform_help', 'small_talk', 'cannot_help'] as const;
export type Intent = (typeof INTENTS)[number];

export const EVENTS = ['test_result', 'baseline_result', 'struggling', 'returned', 'weak_topic', 'chapter_completed', 'milestone', 'streak', 'long_session', 'setup_finished'] as const;

const text = (max: number) => z.string().trim().min(1).max(max);

export const respondSchema = z.object({
  trigger: z.discriminatedUnion('type', [
    z.object({ type: z.literal('question'), text: text(500) }).strict(),
    z.object({
      type: z.literal('event'),
      event: z.enum(EVENTS),
      data: z.object({
        accuracy: z.number().min(0).max(100).optional(),
        topic: text(80).optional(),
        /** Of a chapter or a badge. */
        title: text(80).optional(),
        days: z.number().int().min(0).max(5000).optional(),
        minutes: z.number().int().min(0).max(1440).optional(),
      }).strict().default({}),
    }).strict(),
  ]),
  page: z.enum(PAGE_KEYS),
  lang: z.enum(['hi', 'en']).default('hi'),
  style: z.enum(['normal', 'short', 'simple']).default('normal'),
  unread: z.number().int().min(0).max(999).optional(),
  recent: z.array(z.object({ who: z.enum(['student', ...SPEAKERS]), text: text(400) }).strict()).max(6).default([]),
  /** Who is there to speak: on some pages only one of them stands. */
  cast: z.array(z.enum(SPEAKERS)).min(1).max(SPEAKERS.length).default([...SPEAKERS]),
  /** The one the student turned to. */
  to: z.enum(SPEAKERS).optional(),
  /** Actions the student has just turned down. */
  declined: z.array(z.string().max(60)).max(12).default([]),
}).strict();
export type RespondRequest = z.infer<typeof respondSchema>;

/** What the model may answer. It names an action from the offered list; it can never describe a new one. */
export const modelReplySchema = z.object({
  silent: z.boolean().optional(),
  interpretation: z.string().max(200).default(''),
  intent: z.enum(INTENTS),
  speaker: z.enum(SPEAKERS),
  // A face or gesture the rig does not have costs the acting, not the answer
  emotion: z.enum(EMOTIONS).catch('listening'),
  gesture: z.enum(GESTURES).nullish().catch(null),
  /** Empty: a look or a gesture says it all. */
  text: z.string().trim().max(900),
  partner: z.object({
    who: z.enum(SPEAKERS).optional().catch(undefined), text: z.string().trim().max(400).default(''),
    emotion: z.enum(EMOTIONS).catch('happy'), gesture: z.enum(GESTURES).nullish().catch(null),
  }).nullish().catch(null),
  action: z.string().max(60).nullish().catch(null),
  topic: z.string().trim().max(80).nullish().catch(null),
  remember: z.string().trim().max(200).nullish().catch(null),
});
export type ModelReply = z.infer<typeof modelReplySchema>;

/** explain: words only. recommend: opens a page. prepare: opens something ready to start. execute: a harmless switch. confirm: changes the student's data, so they are asked first. */
export type ActionLevel = 'explain' | 'recommend' | 'prepare' | 'execute' | 'confirm';
export type PairAction =
  | { id: string; label: string; level: 'recommend'; requiresConfirmation: false; run: { kind: 'page'; page: string } | { kind: 'link'; to: string } }
  | { id: string; label: string; level: 'prepare'; requiresConfirmation: false; run: { kind: 'test'; test: Record<string, unknown> } | { kind: 'tutor'; prompt: string } }
  | { id: string; label: string; level: 'execute'; requiresConfirmation: false; run: { kind: 'local'; what: 'break' | 'focus' } }
  | { id: string; label: string; level: 'confirm'; requiresConfirmation: true; confirm: string; run: { kind: 'local'; what: 'rebalance_plan' | 'read_notifications' } | { kind: 'remember'; note: string; by: Speaker } };

export interface PairLine { who: Speaker; text: string; emotion: (typeof EMOTIONS)[number]; gesture?: (typeof GESTURES)[number] }
/** Acting without words. */
export interface PairReaction { who: Speaker; emotion: (typeof EMOTIONS)[number]; gesture?: (typeof GESTURES)[number] }
export interface PairDecision {
  id: string;
  /** Who worked it out: the model, or fixed rules when the model is not needed or not available. */
  source: 'ai' | 'rules';
  /** Why the model was not used, for the interface and the logs. */
  fallback?: 'silent_page' | 'ai_off' | 'budget' | 'timeout' | 'error' | 'invalid' | 'unsafe';
  silent: boolean;
  event: string;
  interpretation: string;
  intent: Intent;
  primary: Speaker;
  secondary: Speaker | null;
  lines: PairLine[];
  reactions: PairReaction[];
  action: PairAction | null;
  priority: number;
}

export const preferencesSchema = z.object({
  lang: z.enum(['hi', 'en']),
  frequency: z.enum(['normal', 'quiet']),
  style: z.enum(['normal', 'short', 'simple']),
  muted: z.boolean(),
  hidden: z.boolean(),
  animation: z.boolean(),
  /** Hours of the student's own clock in which nothing is said unasked. */
  quietHours: z.object({ from: z.number().int().min(0).max(23), to: z.number().int().min(0).max(23) }).strict().nullable(),
}).partial().strict();
export type PairPreferences = z.infer<typeof preferencesSchema>;

export const FEEDBACK = ['helpful', 'not_helpful', 'too_frequent', 'too_long', 'not_relevant', 'simpler', 'focus'] as const;
export const feedbackSchema = z.object({
  kind: z.enum(FEEDBACK),
  intent: z.enum(INTENTS).optional(),
  source: z.enum(['ai', 'rules', 'script']).optional(),
}).strict();
