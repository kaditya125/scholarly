import { useSyncExternalStore } from 'react';

/** How far the hero chat has got, set by the companions as they talk. Beat 3 is a complete answer. */
export interface HeroScene { doubt: number; beat: number }

let scene: HeroScene = { doubt: 0, beat: 3 };
const listeners = new Set<() => void>();

export const setHeroScene = (next: HeroScene) => {
  scene = next;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useHeroScene = () => useSyncExternalStore(subscribe, () => scene, () => scene);
