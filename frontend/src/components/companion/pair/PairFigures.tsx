import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import CompanionActor from '../../landing/guide/CompanionActor';
import type { StudentMascotHandle, MascotActionName } from '../../dashboard/StudentMascotStage';
import { EMOTIONS, type Emotion } from '../../../lib/companion/emotions';
import { canUseWebGL, prefersStill } from '../../../lib/companion/chosen';
import type { Speaker } from '../../../lib/landingGuide/director';

const BOTH: Speaker[] = ['male', 'female'];
/** The figure fills only the middle of its box, so the boxes overlap. */
const GAP = 0.62;
const RATIO = 592 / 697;
const LOAD_LIMIT_MS = 20_000;
/** Both of them join in. */
const SHARED: ReadonlySet<Emotion> = new Set<Emotion>(['celebrating']);

export const pairWidth = (height: number) => Math.round(height * RATIO * (1 + GAP));
/** Where a companion's head is, from the left of the pair. */
export const headAt = (who: Speaker, height: number) => Math.round(height * RATIO * (who === 'male' ? 0.5 : GAP + 0.5));

const can3d = () => !prefersStill() && (navigator as any).connection?.saveData !== true && window.matchMedia('(min-width: 1024px)').matches && canUseWebGL();

export interface PairFiguresHandle {
  act: (who: Speaker, emotion: Emotion, gesture?: string) => void;
  think: () => void;
  rest: () => void;
}

/**
 * The two standing side by side. Loaded only when they first have something to say, drawn only while
 * they are up; before the models are there, and where 3D is not wanted, their pictures stand in.
 */
export const PairFigures = forwardRef<PairFiguresHandle, { up: boolean; height: number; animated: boolean; isDark: boolean; onTouch: () => void }>(
  function PairFigures({ up, height, animated, isDark, onTouch }, ref) {
    const [mode, setMode] = useState<'still' | '3d'>(() => (animated && can3d() ? '3d' : 'still'));
    const [ready, setReady] = useState(false);
    /** The 3D pair has faded in, so the pictures behind it can go. */
    const [shown, setShown] = useState(false);
    const [asleep, setAsleep] = useState(false);
    const male = useRef<StudentMascotHandle | null>(null);
    const female = useRef<StudentMascotHandle | null>(null);
    const actors = useMemo(() => ({ male, female }), []);
    const root = useRef<HTMLDivElement>(null);
    const box = height * RATIO;

    useEffect(() => {
      setReady(false);
      setShown(false);
      setMode(animated && can3d() ? '3d' : 'still');
    }, [animated]);

    useEffect(() => {
      if (mode !== '3d' || ready) return;
      const started = performance.now();
      const timer = window.setInterval(() => {
        if (male.current && female.current) setReady(true);
        else if (performance.now() - started > LOAD_LIMIT_MS) setMode('still');
      }, 150);
      return () => window.clearInterval(timer);
    }, [mode, ready]);

    useEffect(() => {
      if (!ready || !up) return;
      const timer = window.setTimeout(() => setShown(true), 700);
      return () => window.clearTimeout(timer);
    }, [ready, up]);

    // Nothing is drawn once they have faded out, or in a hidden tab
    useEffect(() => {
      const sync = () => setAsleep(!up || document.hidden);
      const timer = window.setTimeout(sync, up ? 0 : 350);
      document.addEventListener('visibilitychange', sync);
      return () => {
        window.clearTimeout(timer);
        document.removeEventListener('visibilitychange', sync);
      };
    }, [up]);

    useImperativeHandle(ref, () => ({
      act(who, emotion, gesture) {
        const other: Speaker = who === 'male' ? 'female' : 'male';
        const rect = root.current?.getBoundingClientRect();
        const speaker = actors[who].current;
        const clips = gesture ? [gesture as MascotActionName] : emotion === 'happy' || emotion === 'encouraging' ? (['Explain'] as MascotActionName[]) : EMOTIONS[emotion].clips;
        speaker?.playReaction(clips, { afterCurrent: true });
        speaker?.express(emotion);
        speaker?.lookAt(null);
        const listener = actors[other].current;
        if (SHARED.has(emotion)) listener?.playReaction(['Clap'], { afterCurrent: true });
        listener?.express(SHARED.has(emotion) ? 'happy' : 'listening');
        if (rect) listener?.lookAt({ x: rect.left + headAt(who, height) + (who === 'male' ? -200 : 200), y: rect.top + rect.height * 0.28 }, { whileActing: true });
      },
      think() {
        male.current?.playReaction(['Thinking'], { afterCurrent: true });
        male.current?.express('thinking');
        female.current?.express('curious');
      },
      rest: () => BOTH.forEach((w) => actors[w].current?.lookAt(null)),
    }), [actors, height]);

    const place = useMemo(() => {
      const at = (who: Speaker) => (el: HTMLDivElement | null) => {
        if (el) el.style.transform = `translate3d(${who === 'male' ? 0 : box * GAP}px,0,0)`;
      };
      return { male: at('male'), female: at('female') };
    }, [box]);
    const fail = useCallback(() => setMode('still'), []);

    const layer = (kind: 'still' | '3d', shown: boolean) => (
      <div aria-hidden className={`absolute inset-0 transition-opacity duration-300 ${shown ? '' : 'opacity-0 pointer-events-none'}`}>
        {BOTH.map((id) => (
          <CompanionActor key={id} id={id} walksIn={false} mode={kind} held={kind === '3d' && !ready} paused={asleep} isDarkMode={isDark} boxRef={place[id]} handleRef={actors[id]} onTouch={onTouch} onFail={fail} />
        ))}
      </div>
    );
    const live = mode === '3d' && ready;
    return (
      <div
        ref={root}
        data-pair-figures={live ? '3d' : 'still'}
        style={{ width: pairWidth(height), height }}
        className={`relative transition-[opacity,transform] duration-300 motion-reduce:transition-none ${up ? '' : 'opacity-0 translate-y-2'}`}
      >
        {!(live && shown) && layer('still', true)}
        {mode === '3d' && layer('3d', live)}
      </div>
    );
  },
);
