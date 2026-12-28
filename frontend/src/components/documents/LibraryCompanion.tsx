import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { BookSpec } from '../../lib/library3d/bookSpec';
import type { StoryState } from '../../lib/library3d/libraryStory';
import { useTheme } from '../../lib/ThemeContext';
import { cn } from '../../lib/utils';

const Stage = React.lazy(async () => {
  const [stage, art] = await Promise.all([import('./LibraryCompanionStage'), import('../../lib/library3d/coverArt')]);
  await art.loadCoverFonts(); // the spines are printed while the set is built
  return stage;
});

/** Chosen on the dashboard; the same companion reads here. */
const chosenCompanion = () => {
  try {
    return localStorage.getItem('sadhya_companion_v1') === 'female' ? 'female' as const : 'male' as const;
  } catch {
    return 'male' as const;
  }
};
const canUseWebGL = () => {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
};

/** Coming back from a book should find the companion still reading, not climbing up again. */
let hasSatDown = false;

class Quiet extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? null : this.props.children; }
}

const EDGES = 'linear-gradient(to right, transparent, #000 10px, #000 90%, transparent), linear-gradient(to top, transparent, #000 9%)';
const SOFT_EDGES: React.CSSProperties = {
  maskImage: EDGES, maskComposite: 'intersect', WebkitMaskImage: EDGES, WebkitMaskComposite: 'source-in',
};

interface Props {
  /** Real documents of this student; the pile is made of them. */
  books: BookSpec[];
  className?: string;
}

/** The companion that climbs a pile of the student's own books and reads there. Purely decorative. */
export function LibraryCompanion({ books, className }: Props) {
  const isDark = useTheme().theme === 'dark';
  const box = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(true);
  const [ready, setReady] = useState(false);
  const [usable] = useState(canUseWebGL);
  const [companion] = useState(chosenCompanion);
  const [settled] = useState(hasSatDown);
  const [still] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

  useEffect(() => {
    if (!box.current || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setActive(e.isIntersecting));
    io.observe(box.current);
    return () => io.disconnect();
  }, []);

  const handlers = useMemo(() => ({
    onReady: () => setReady(true),
    onState: (s: StoryState) => { if (s === 'READING_IDLE') hasSatDown = true; },
  }), []);

  if (!usable || books.length === 0) return null;
  return (
    <div
      ref={box}
      aria-hidden="true"
      data-library-companion
      className={cn('pointer-events-none transition-opacity duration-500', ready ? 'opacity-100' : 'opacity-0', className)}
      // The picture has no edge: whoever comes in from the right appears softly
      style={SOFT_EDGES}
    >
      <Quiet>
        <Suspense fallback={null}>
          <Stage companion={companion} isDark={isDark} books={books} active={active} settled={settled} still={still} {...handlers} />
        </Suspense>
      </Quiet>
    </div>
  );
}
