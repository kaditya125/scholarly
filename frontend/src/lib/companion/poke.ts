import type { Emotion } from './emotions';

/**
 * Being poked: surprised, then confused, then more and more put out, then comically angry, then fine
 * again. The same rules serve the companion on the dashboard and the one reading on Documents.
 */
export interface PokeMood {
  recent: number[];
  /** Sulking until then: more poking is ignored, so the anger cannot be farmed. */
  angryUntil: number;
}
export const calmMood: PokeMood = { recent: [], angryUntil: 0 };

const WINDOW_MS = 9000;
export const ANGRY_MS = 7000;

export type PokeStage = 'surprised' | 'confused' | 'irritated' | 'angry' | 'woken';
const STAGES: PokeStage[] = ['surprised', 'confused', 'irritated', 'irritated', 'irritated', 'angry'];

export function poke(mood: PokeMood, now: number, asleep = false): { mood: PokeMood; stage: PokeStage | null; step: number } {
  if (now < mood.angryUntil) return { mood, stage: null, step: 0 };
  // Waking up is not part of the count: the student could not know it would startle
  if (asleep) return { mood: calmMood, stage: 'woken', step: 0 };
  const recent = [...mood.recent.filter((t) => now - t < WINDOW_MS), now];
  const step = Math.min(recent.length, STAGES.length);
  const stage = STAGES[step - 1];
  return stage === 'angry'
    ? { mood: { recent: [], angryUntil: now + ANGRY_MS }, stage, step }
    : { mood: { recent, angryUntil: 0 }, stage, step };
}

export const POKE_FEELING: Record<PokeStage, Emotion> = {
  surprised: 'surprised', confused: 'confused', irritated: 'disappointed', angry: 'angry', woken: 'surprised',
};
export const POKE_LINES: Record<PokeStage | 'calm', string[]> = {
  surprised: ['Oh! You poked me.', 'Oh! Hello there.', 'Hey! That made me jump.'],
  confused: ['Hmm? Did you need something?', 'Again? What was that for?', 'Is there a question in there somewhere?'],
  irritated: ['Careful, you’ll make me lose my page!', 'Okay, that’s enough poking.', 'I am trying to read here!', 'My sleeve has done nothing wrong.'],
  angry: ['THAT’S IT! I am now a very cross bookmark!', 'Grrr! One more and I read you the whole index!', 'Enough! I’m telling the encyclopaedia about you!'],
  woken: ['Huh? I was only resting my eyes!', 'Wha—? Which chapter are we on?'],
  calm: ['All right, all forgiven. Where were we?', 'Fine, friends again. Shall we study?'],
};
