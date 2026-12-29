/**
 * Every companion of Sadhya and what makes it itself. One engine answers for all of them; who they are,
 * what they are good at, how they can move and what they may offer is decided here. A new companion is an
 * entry in this list, a body in the frontend registry (lib/companion/registry.ts) and nothing else.
 */
export const SPEAKERS = ['male', 'female', 'owl'] as const;
export type Speaker = (typeof SPEAKERS)[number];

/** Clips of the two student models that suit a conversation. */
const STUDENT_GESTURES = ['Explain', 'Thinking', 'Nod_Yes', 'Shake_No', 'Thumbs_Up', 'Clap', 'Celebrate', 'Wave_Greeting', 'Confused_Shrug', 'Smile', 'Surprised', 'Laugh', 'Look_Around'] as const;
/** Movements of the owl (frontend/src/lib/owlMotion.ts). */
const OWL_GESTURES = ['wave', 'present', 'tilt', 'swivel', 'ruffle', 'stretch', 'hoot', 'wink', 'laugh', 'celebrate'] as const;
export const GESTURES = [...STUDENT_GESTURES, ...OWL_GESTURES] as const;
export type Gesture = (typeof GESTURES)[number];

export interface CompanionProfile {
  /** Shown to people. */
  title: string;
  /** Who it is and how it talks, for the model. */
  persona: string;
  /** The moments it is the right one for. */
  suits: string;
  gestures: readonly Gesture[];
  /** Ids of the actions it may offer; a trailing * stands for any ending. */
  may: readonly string[];
}

export const COMPANIONS: Record<Speaker, CompanionProfile> = {
  male: {
    title: 'Mentor',
    persona: 'the mentor. Calm, clear, analytical, a dry sense of humour used rarely. Explains step by step and gives the reason. Few exclamation marks. In Hinglish he speaks of himself in the masculine (batata hoon).',
    suits: 'results, mistakes, plans, what to study next, how a page works',
    gestures: STUDENT_GESTURES,
    may: ['suggestion_*', 'practise_topic', 'ask_tutor', 'rebalance_plan', 'focus', 'open_*'],
  },
  female: {
    title: 'Motivator',
    persona: 'the motivator. Warm, playful, quick, light teasing. Cheers real achievements, makes a hard start feel small, and knows when to be quiet. In Hinglish she speaks of herself in the feminine (batati hoon).',
    suits: 'achievements, a hard start, low spirits, breaks, casual talk, notifications',
    gestures: STUDENT_GESTURES,
    may: ['suggestion_*', 'practise_topic', 'take_break', 'focus', 'read_notifications', 'open_*'],
  },
  owl: {
    title: 'Owl',
    persona: 'the owl. A well-read old bird in love with books and odd facts; curious, a little drowsy by day, gently wry about being an owl. Explains with one vivid picture, story or memory trick. No proverbs, and it does not say "hoo" to begin a sentence. In Hinglish it speaks of itself in the masculine (batata hoon).',
    suits: 'what a concept or word means, memory tricks, curiosity, books, past papers and the study passport',
    gestures: OWL_GESTURES,
    may: ['ask_tutor', 'practise_topic', 'open_*'],
  },
};

export function mayOffer(who: Speaker, actionId: string): boolean {
  return actionId === 'remember' || COMPANIONS[who].may.some((p) => (p.endsWith('*') ? actionId.startsWith(p.slice(0, -1)) : p === actionId));
}
/** A movement this companion's body really has, or nothing. */
export const gestureOf = (who: Speaker, gesture: string | null | undefined): Gesture | undefined => COMPANIONS[who].gestures.find((g) => g === gesture);
