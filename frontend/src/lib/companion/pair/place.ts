import { useEffect, useSyncExternalStore } from 'react';
import type { PageKey } from './pages';

/** For pages whose address does not say what is on screen, e.g. a question of the starting check. */
let place: PageKey | null = null;
const listeners = new Set<() => void>();
const set = (next: PageKey | null) => {
  if (place === next) return;
  place = next;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export function useCompanionPlace(key: PageKey | null): void {
  useEffect(() => {
    if (!key) return;
    set(key);
    return () => { if (place === key) set(null); };
  }, [key]);
}
export const usePlaceOverride = () => useSyncExternalStore(subscribe, () => place, () => null);
