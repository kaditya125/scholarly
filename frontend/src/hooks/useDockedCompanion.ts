import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { StudentMascotHandle } from '../components/dashboard/StudentMascotStage';

/** Longer than any walk; covers a render loop that stalls (hidden tab, lost WebGL context). */
const LEAVE_LIMIT_MS = 4000;
const CROSS_LIMIT_MS = 16000;
/** Gap kept under the top bar while it walks across the screen. */
const TOP_GAP = 8;
/** It sets off once its head reaches the top bar, and comes home only when clearly below it again. */
const GO_BELOW = -4;
const HOME_ABOVE = 28;
/** Walking speed at pace 1, as a share of its own height per second. */
const STROLL = 0.467;
const CROSS_SEC = 5.5;

/** header: at home. crossing: walking across the page, out or back. corner: with the student further down. */
export type CompanionPlace = 'header' | 'crossing' | 'corner';

/**
 * Keeps the companion with the student. As its place in the header scrolls away it turns and walks off
 * the right edge of the screen, then strolls into the bottom right corner. When the header is back it
 * turns round if it is still on its way, or leaves the corner and comes in at the header again.
 */
export function useDockedCompanion(
  slotRef: RefObject<HTMLElement | null>,
  boxRef: RefObject<HTMLElement | null>,
  mascotRef: RefObject<StudentMascotHandle | null>,
) {
  const [place, setPlace] = useState<CompanionPlace>('header');
  /** Counts arrivals, so walking off and turning back within the corner is an arrival too. */
  const [arrivals, setArrivals] = useState(0);
  const s = useRef({ place: 'header' as CompanionPlace, wanted: 'header' as 'header' | 'corner', dismissed: false, way: 'out' as 'out' | 'back', leaving: false, scrolled: 0, timer: 0, raf: 0 });

  const updateRef = useRef<() => void>(() => {});

  useEffect(() => {
    const now = s.current;
    const rects = () => {
      const slot = slotRef.current;
      if (!slot) return null;
      const line = Math.max(0, slot.closest('main')?.getBoundingClientRect().top ?? 0) + TOP_GAP;
      return { slot: slot.getBoundingClientRect(), line };
    };
    const place = () => now.place;
    const go = (next: CompanionPlace) => {
      now.place = next;
      setPlace(next);
    };
    const arrive = (next: 'header' | 'corner') => {
      window.clearTimeout(now.timer);
      cancelAnimationFrame(now.raf);
      now.raf = 0;
      now.leaving = false;
      const box = boxRef.current;
      if (box) box.style.cssText = '';
      go(next);
      setArrivals((n) => n + 1);
    };
    const target = () => (now.wanted === 'corner' && !now.dismissed ? 'corner' : 'header');

    /** While it walks, the page scrolls underneath: it stays in view just under the top bar. */
    const hold = () => {
      const r = rects();
      const box = boxRef.current;
      if (r && box) {
        box.style.position = 'fixed';
        box.style.left = `${r.slot.left}px`;
        box.style.top = `${Math.max(r.slot.top, r.line)}px`;
      }
      now.raf = requestAnimationFrame(hold);
    };
    const cross = (way: 'out' | 'back') => {
      const r = rects();
      const mascot = mascotRef.current;
      if (!r || !mascot) return false;
      // Far enough for the whole body to be past the right edge of the page
      const distance = document.documentElement.clientWidth - r.slot.left - r.slot.width / 2 + r.slot.height * 0.3;
      const pace = Math.min(2.1, Math.max(1.35, distance / (r.slot.height * STROLL * CROSS_SEC)));
      const started = mascot.cross(way, {
        distance,
        pace: () => Math.min(2.2, pace + now.scrolled / 1500), // keeps up with someone who scrolls on
        carry: (px) => {
          if (boxRef.current) boxRef.current.style.transform = px ? `translate3d(${px.toFixed(2)}px,0,0)` : '';
        },
        onDone: () => {
          if (way === 'out') arrive(target()); // may have been called back meanwhile
          else {
            window.clearTimeout(now.timer);
            cancelAnimationFrame(now.raf);
            now.raf = 0;
            if (boxRef.current) boxRef.current.style.cssText = '';
            go('header');
            update();
          }
        },
      });
      if (!started) return false;
      now.way = way;
      if (way === 'back' && place() === 'header') return true; // it had barely moved: home already
      if (now.place !== 'crossing') {
        go('crossing');
        cancelAnimationFrame(now.raf);
        hold();
      }
      window.clearTimeout(now.timer);
      now.timer = window.setTimeout(() => arrive(target()), CROSS_LIMIT_MS);
      return true;
    };

    /** Brings where it is in line with where it should be. */
    const update = () => {
      const to = target();
      if (now.place === 'crossing') {
        const way = to === 'corner' ? 'out' : 'back';
        if (way !== now.way) cross(way); // cannot turn round mid-fall: then it walks off first
        return;
      }
      if (now.place === to || now.leaving) return;
      if (now.place === 'header') {
        const r = rects();
        // Jumped far down the page: nothing of it was left to see
        const seen = r && r.slot.bottom - r.line > r.slot.height * 0.45;
        now.scrolled = 0;
        if (!seen || !cross('out')) arrive('corner');
        return;
      }
      now.leaving = true;
      const gone = () => {
        if (now.leaving) arrive(target()); // the student may have scrolled down again meanwhile
      };
      now.timer = window.setTimeout(gone, LEAVE_LIMIT_MS);
      if (mascotRef.current) mascotRef.current.playWalkAway(gone, undefined, { hurry: true });
      else gone();
    };
    updateRef.current = update;

    let frame = 0;
    const measure = () => {
      frame = 0;
      const r = rects();
      if (!r) return;
      const above = r.slot.top - r.line;
      if (above < GO_BELOW) now.wanted = 'corner';
      else if (above > HOME_ABOVE) now.wanted = 'header';
      now.scrolled = Math.max(0, -above);
      update();
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(measure);
    };
    // The page scrolls inside the layout, not the window: catch it on the way down
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    measure();
    return () => {
      document.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(frame);
      cancelAnimationFrame(now.raf);
      window.clearTimeout(now.timer);
    };
  }, [slotRef, boxRef, mascotRef]);

  // Before the browser paints, so it is never seen standing in the new place first
  useLayoutEffect(() => {
    if (arrivals) mascotRef.current?.enter(place === 'corner' ? 'Walk_In_Right' : 'Walk_In');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrivals]);

  /** Sends it home for as long as this page stays open. */
  const dismiss = useCallback(() => {
    s.current.dismissed = true;
    updateRef.current();
  }, []);

  return { place, isDocked: place === 'corner', dismiss };
}
