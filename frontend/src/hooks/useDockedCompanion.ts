import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { StudentMascotHandle } from '../components/dashboard/StudentMascotStage';

const DISMISSED_KEY = 'sadhya_companion_dock_hidden_v1';
/** Narrower screens have no spare corner: the companion would cover the content. */
const MIN_WIDTH = 1024;
/** A quick flick past the header and back should not set it walking. */
const SETTLE_MS = 220;
/** Longer than the walk off; covers a render loop that stalls (hidden tab, lost WebGL context). */
const LEAVE_LIMIT_MS = 4000;

const wasDismissed = () => {
  try {
    return sessionStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
};

/**
 * Keeps the companion with the student on a large screen. When its place in the header scrolls away
 * it strolls into the bottom right corner from the edge of the screen; when the header is back (or it
 * is dismissed) it walks off to the right and comes in at the header again.
 */
export function useDockedCompanion(slotRef: RefObject<HTMLElement | null>, mascotRef: RefObject<StudentMascotHandle | null>) {
  const [isWanted, setIsWanted] = useState(false);
  const [isDismissed, setIsDismissed] = useState(wasDismissed);
  const [place, setPlace] = useState<'header' | 'corner'>('header');
  const target: 'header' | 'corner' = isWanted && !isDismissed ? 'corner' : 'header';
  const targetRef = useRef(target);
  targetRef.current = target;
  const leavingRef = useRef(false);
  /** Counts arrivals, so walking off and turning back within the corner is an arrival too. */
  const [arrivals, setArrivals] = useState(0);

  useEffect(() => {
    const slot = slotRef.current;
    if (!slot || typeof IntersectionObserver === 'undefined') return;
    let timer = 0;
    const observer = new IntersectionObserver(
      ([entry]) => {
        window.clearTimeout(timer);
        const away = !entry.isIntersecting && window.innerWidth >= MIN_WIDTH;
        timer = window.setTimeout(() => setIsWanted(away), away ? SETTLE_MS : 0);
      },
      { threshold: 0.12 },
    );
    observer.observe(slot);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [slotRef]);

  useEffect(() => {
    if (target === place || leavingRef.current) return;
    if (place === 'header') {
      // Its header place is out of sight, so nobody sees it go
      setPlace('corner');
      setArrivals((n) => n + 1);
      return;
    }
    leavingRef.current = true;
    let timer = 0;
    const gone = () => {
      if (!leavingRef.current) return;
      leavingRef.current = false;
      window.clearTimeout(timer);
      setPlace(targetRef.current); // the student may have scrolled down again meanwhile
      setArrivals((n) => n + 1);
    };
    timer = window.setTimeout(gone, LEAVE_LIMIT_MS);
    if (mascotRef.current) mascotRef.current.playWalkAway(gone, undefined, { hurry: true });
    else gone();
  }, [target, place, arrivals, mascotRef]);

  // Before the browser paints, so it is never seen standing in the new place first
  useLayoutEffect(() => {
    if (arrivals) mascotRef.current?.enter(place === 'corner' ? 'Walk_In_Right' : 'Walk_In');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrivals]);

  const dismiss = useCallback(() => {
    setIsDismissed(true);
    try {
      sessionStorage.setItem(DISMISSED_KEY, '1');
    } catch {
      // storage unavailable: hidden until the page reloads
    }
  }, []);

  return { isDocked: place === 'corner', dismiss };
}
