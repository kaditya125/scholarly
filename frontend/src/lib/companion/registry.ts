import type { Emotion } from './emotions';
import type { OwlGesture } from '../owlMotion';
import type { PageKey } from './pair/pages';

/**
 * Every companion of Sadhya as the browser knows it: its name, face and body. Who they are and what they
 * may do is in backend-firestore/src/services/companion/pair/companions.ts; a test compares the two.
 */
export type CompanionKey = 'male' | 'female' | 'owl';
export const COMPANION_KEYS: readonly CompanionKey[] = ['male', 'female', 'owl'];
export interface CompanionLook { title: string; face: string; standing: string }
export const COMPANIONS: Record<CompanionKey, CompanionLook> = {
  male: { title: 'Mentor', face: '/images/companion-male.webp', standing: '/images/landing/companion-male.webp' },
  female: { title: 'Motivator', face: '/images/companion-female.webp', standing: '/images/landing/companion-female.webp' },
  owl: { title: 'Owl', face: '/images/companion-owl.webp', standing: '/images/companion-owl-stand.webp' },
};

/** The movement of the owl for each feeling; its face is part of the movement. */
export const OWL_FEELS: Record<Emotion, OwlGesture> = {
  happy: 'wave', excited: 'celebrate', encouraging: 'present', thinking: 'tilt', curious: 'tilt', surprised: 'hoot', confused: 'tilt', sad: 'sad', disappointed: 'sad',
  angry: 'grump', sleepy: 'doze', focused: 'present', celebrating: 'celebrate', proud: 'ruffle', listening: 'tilt',
};
/** Movements the server may ask of the owl. */
export const OWL_GESTURES: readonly OwlGesture[] = ['wave', 'present', 'tilt', 'swivel', 'ruffle', 'stretch', 'hoot', 'wink', 'laugh', 'celebrate'];

/** Pages the owl looks after: it introduces them instead of the other two. */
export const OWLS_PAGES: ReadonlySet<PageKey> = new Set<PageKey>(['passport', 'flashcards', 'research']);
