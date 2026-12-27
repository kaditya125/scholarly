import { useEffect, useState, type RefObject } from 'react';

const DISMISSED_KEY = 'sadhya_companion_dock_hidden_v1';
/** Narrower screens have no spare corner: the companion would cover the content. */
const MIN_WIDTH = 1024;

const wasDismissed = () => {
  try {
    return sessionStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
};

/** True while the companion's place in the header is scrolled out of view on a large screen. */
export function useDockedCompanion(slotRef: RefObject<HTMLElement | null>) {
  const [isAway, setIsAway] = useState(false);
  const [isDismissed, setIsDismissed] = useState(wasDismissed);

  useEffect(() => {
    const slot = slotRef.current;
    if (!slot || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => setIsAway(!entry.isIntersecting && window.innerWidth >= MIN_WIDTH),
      { threshold: 0.12 },
    );
    observer.observe(slot);
    return () => observer.disconnect();
  }, [slotRef]);

  return {
    isDocked: isAway && !isDismissed,
    dismiss: () => {
      setIsDismissed(true);
      try {
        sessionStorage.setItem(DISMISSED_KEY, '1');
      } catch {
        // storage unavailable: hidden until the page reloads
      }
    },
  };
}
