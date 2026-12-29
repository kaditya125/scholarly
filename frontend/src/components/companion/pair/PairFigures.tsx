import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import CompanionActor from '../../landing/guide/CompanionActor';
import type { StudentMascotHandle, MascotActionName } from '../../dashboard/StudentMascotStage';
import { EMOTIONS, type Emotion } from '../../../lib/companion/emotions';
import { OWL_FEELS, OWL_GESTURES, type CompanionKey } from '../../../lib/companion/registry';
import type { OwlGesture } from '../../../lib/owlMotion';
import { OWL_ASPECT, OwlActor, type OwlHandle } from './OwlActor';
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
/** The owl is smaller and stands outside the pair, on the side away from the edge of the screen. */
const OWL_SIZE = 0.6;
const owlWidth = (height: number) => height * OWL_SIZE * OWL_ASPECT;
/** Where a companion's head is, from the left of the pair. */
export const headAt = (who: CompanionKey, height: number, owlRight = false) =>
  Math.round(who === 'owl' ? (owlRight ? pairWidth(height) + owlWidth(height) / 2 : -owlWidth(height) / 2) : height * RATIO * (who === 'male' ? 0.5 : GAP + 0.5));

const can3d = () => !prefersStill() && (navigator as any).connection?.saveData !== true && window.matchMedia('(min-width: 1024px)').matches && canUseWebGL();

export interface PairFiguresHandle {
  /** One speaks or acts; the others who are there listen. */
  act: (who: CompanionKey, emotion: Emotion, gesture?: string) => void;
  /** A silent reaction beside somebody else's words. */
  react: (who: CompanionKey, emotion: Emotion, gesture?: string) => void;
  think: () => void;
  rest: () => void;
}

/**
 * The two standing side by side. Loaded only when they first have something to say, drawn only while
 * they are up; before the models are there, and where 3D is not wanted, their pictures stand in.
 */
export const PairFigures = forwardRef<PairFiguresHandle, { up: boolean; height: number; animated: boolean; isDark: boolean; /** The owl is in this talk. */ owl: boolean; owlRight: boolean; onTouch: (who: CompanionKey) => void }>(
  function PairFigures({ up, height, animated, isDark, owl, owlRight, onTouch }, ref) {
    const [mode, setMode] = useState<'still' | '3d'>(() => (animated && can3d() ? '3d' : 'still'));
    const [ready, setReady] = useState(false);
    /** The 3D pair has faded in, so the pictures behind it can go. */
    const [shown, setShown] = useState(false);
    const [asleep, setAsleep] = useState(false);
    const male = useRef<StudentMascotHandle | null>(null);
    const female = useRef<StudentMascotHandle | null>(null);
    const actors = useMemo(() => ({ male, female }), []);
    const bird = useRef<OwlHandle>(null);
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

    /** Asked for while the models were still loading: done once they stand there, unless it is long past. */
    const missed = useRef<{ at: number; again: () => void } | null>(null);
    useImperativeHandle(ref, () => {
      const hoot = (emotion: Emotion, gesture?: string) => bird.current?.play(OWL_GESTURES.includes(gesture as OwlGesture) ? (gesture as OwlGesture) : OWL_FEELS[emotion]);
      const show = (who: CompanionKey, emotion: Emotion, clips: MascotActionName[]) => {
        if (who === 'owl') return;
        actors[who].current?.playReaction(clips, { afterCurrent: true });
        actors[who].current?.express(emotion);
      };
      const clipsOf = (emotion: Emotion, gesture?: string) => (gesture ? [gesture as MascotActionName] : EMOTIONS[emotion].clips);
      const handle: PairFiguresHandle = {
        act(who, emotion, gesture) {
          missed.current = { at: Date.now(), again: () => handle.act(who, emotion, gesture) };
          const rect = root.current?.getBoundingClientRect();
          if (who === 'owl') {
            hoot(emotion, gesture);
            bird.current?.face(0);
          } else {
            show(who, emotion, !gesture && (emotion === 'happy' || emotion === 'encouraging') ? ['Explain'] : clipsOf(emotion, gesture));
            actors[who].current?.lookAt(null);
            bird.current?.face(owlRight ? -1 : 1);
          }
          for (const other of BOTH) {
            if (other === who) continue;
            const listener = actors[other].current;
            if (SHARED.has(emotion)) listener?.playReaction(['Clap'], { afterCurrent: true });
            listener?.express(SHARED.has(emotion) ? 'happy' : 'listening');
            const at = headAt(who, height, owlRight);
            const aside = at > headAt(other, height) ? 200 : -200;
            if (rect) listener?.lookAt({ x: rect.left + at + aside, y: rect.top + rect.height * (who === 'owl' ? 0.55 : 0.28) }, { whileActing: true });
          }
        },
        react(who, emotion, gesture) {
          if (who === 'owl') hoot(emotion, gesture);
          else show(who, emotion, clipsOf(emotion, gesture));
        },
        think() {
          show('male', 'thinking', ['Thinking']);
          female.current?.express('curious');
          hoot('thinking');
        },
        rest() {
          missed.current = null;
          BOTH.forEach((w) => actors[w].current?.lookAt(null));
          bird.current?.face(0);
        },
      };
      return handle;
    }, [actors, height, owlRight]);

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
          <CompanionActor key={id} id={id} walksIn={false} mode={kind} held={kind === '3d' && !ready} paused={asleep} isDarkMode={isDark} boxRef={place[id]} handleRef={actors[id]} onTouch={() => onTouch(id)} onFail={fail} />
        ))}
      </div>
    );
    const live = mode === '3d' && ready;
    useEffect(() => {
      const last = missed.current;
      if (live && last && Date.now() - last.at < 6000) last.again();
    }, [live]);
    return (
      <div
        ref={root}
        data-pair-figures={live ? '3d' : 'still'}
        style={{ width: pairWidth(height), height }}
        className={`relative transition-[opacity,transform] duration-300 motion-reduce:transition-none ${up ? '' : 'opacity-0 translate-y-2'}`}
      >
        {!(live && shown) && layer('still', true)}
        {mode === '3d' && layer('3d', live)}
        {owl && (
          <div className="absolute bottom-0" style={owlRight ? { left: '100%' } : { right: '100%' }}>
            <OwlActor ref={bird} height={height * OWL_SIZE} up={up} still={mode === 'still'} onTouch={() => onTouch('owl')} />
          </div>
        )}
      </div>
    );
  },
);
