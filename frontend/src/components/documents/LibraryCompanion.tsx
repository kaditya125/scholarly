import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { BookSpec } from '../../lib/library3d/bookSpec';
import type { StoryState } from '../../lib/library3d/libraryStory';
import type { LibraryCompanionHandle } from './LibraryCompanionStage';
import type { LibraryLine } from '../../hooks/companion/useLibraryCompanion';
import { SpeechBubble } from '../dashboard/AvatarThoughtBubble';
import { canUseWebGL, chosenCompanion, prefersStill } from '../../lib/companion/chosen';
import { useTheme } from '../../lib/ThemeContext';
import { cn } from '../../lib/utils';

const Stage = React.lazy(async () => {
  const [stage, art] = await Promise.all([import('./LibraryCompanionStage'), import('../../lib/library3d/coverArt')]);
  await art.loadCoverFonts(); // the spines are printed while the set is built
  return stage;
});

/** Coming back from a book should find the companion still reading, not climbing up again. */
let hasSatDown = false;

class Quiet extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? null : this.props.children; }
}

const EDGES = 'linear-gradient(to right, #000 93%, transparent)';
const SOFT_EDGES: React.CSSProperties = {
  maskImage: EDGES, WebkitMaskImage: EDGES,
};

interface Props {
  /** Real documents of this student; the pile is made of them. */
  books: BookSpec[];
  handle: React.MutableRefObject<LibraryCompanionHandle | null>;
  line: LibraryLine | null;
  onPoke: () => void;
  /** It sits and reads, so from now on it can be talked to. */
  onReading: () => void;
  onAction: () => void;
  className?: string;
}

/** The companion that climbs a pile of the student's own books, reads there, and answers when spoken to. */
export function LibraryCompanion({ books, handle, line, onPoke, onReading, onAction, className }: Props) {
  const isDark = useTheme().theme === 'dark';
  const box = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(true);
  const [ready, setReady] = useState(false);
  const [sits, setSits] = useState(false);
  const [at, setAt] = useState<ReturnType<LibraryCompanionHandle['place']>>(null);
  const [usable] = useState(canUseWebGL);
  const [companion] = useState(chosenCompanion);
  const [settled] = useState(hasSatDown);
  const [still] = useState(prefersStill);

  useEffect(() => {
    if (!box.current || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setActive(e.isIntersecting));
    io.observe(box.current);
    return () => io.disconnect();
  }, []);

  const reading = useRef(onReading);
  reading.current = onReading;
  const handlers = useMemo(() => ({
    onReady: () => setReady(true),
    onState: (s: StoryState) => {
      if (s !== 'READING_IDLE') return;
      hasSatDown = true;
      setSits(true);
    },
  }), []);

  // Where it sits on the screen, for the taps and the bubble; it stays there, so once per size is enough
  useEffect(() => {
    if (!ready || !sits || !box.current) return;
    const measure = () => setAt(handle.current?.place() ?? null);
    const timer = window.setTimeout(() => {
      measure();
      reading.current();
    }, 350);
    const ro = new ResizeObserver(() => window.setTimeout(measure, 120));
    ro.observe(box.current);
    return () => {
      window.clearTimeout(timer);
      ro.disconnect();
    };
  }, [ready, sits, handle]);

  // On a phone the bubble gets what is left of the screen; the page's own button does the action there
  const bubbleLeft = at ? at.x + at.width * 0.5 + 22 : 0;
  const room = (box.current?.getBoundingClientRect().right ?? 0) + 8 - (box.current?.getBoundingClientRect().left ?? 0) - bubbleLeft;
  const narrow = room < 260;
  const shown = line && narrow && line.action?.id === 'advice' ? { ...line, action: undefined } : line;

  if (!usable || books.length === 0) return null;
  return (
    <div data-library-companion className={cn('pointer-events-none relative', className)}>
      {/* The picture has no edge: whoever comes in from the right appears softly */}
      <div ref={box} aria-hidden="true" className={cn('absolute inset-0 transition-opacity duration-500', ready ? 'opacity-100' : 'opacity-0')} style={SOFT_EDGES}>
        <Quiet>
          <Suspense fallback={null}>
            <Stage companion={companion} isDark={isDark} books={books} active={active} settled={settled} still={still} handle={handle} {...handlers} />
          </Suspense>
        </Quiet>
      </div>
      {at && (
        <>
          <button
            type="button"
            data-companion-hit
            onClick={onPoke}
            aria-label="Poke your study companion"
            className="pointer-events-auto absolute cursor-pointer touch-manipulation rounded-[40%] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8ba32b] dark:focus-visible:ring-[#c8e558]"
            style={{ left: at.x - at.width / 2, top: Math.max(0, at.y), width: at.width, height: at.height }}
          />
          <div className="absolute z-10" aria-live="polite" style={{ left: bubbleLeft, top: Math.max(4, at.y + at.height * 0.02) }}>
            {shown && <SpeechBubble key={shown.id} speech={shown} isDarkMode={isDark} align="left" tail="beside" maxWidth={narrow ? Math.max(140, room) : undefined} onAction={onAction} />}
          </div>
        </>
      )}
    </div>
  );
}
