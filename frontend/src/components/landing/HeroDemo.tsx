import { useEffect, useRef, useState } from 'react';
import { StudentMascot3D, type StudentMascotHandle } from '../dashboard/StudentMascot3D';
import { SpeechBubble } from '../dashboard/AvatarThoughtBubble';
import { canUseWebGL, prefersStill } from '../../lib/companion/chosen';
import { useTheme } from '../../lib/ThemeContext';
import { HERO_DOUBTS, type Speaker } from './heroDoubts';
import ProductPreview from './ProductPreview';

/**
 * The hero visual: both study companions beside the chat window, working through doubts.
 *
 * One asks, the other explains, and the chat fills in along with them; then they change roles for the
 * next doubt. While the pointer is on the chat a finished answer stays, so nothing is swapped away from
 * someone who is reading, and everything waits while the hero is out of view.
 *
 * Renders two children for the hero's grid. On wide screens the pair stands in the gap to the left of
 * the chat, feet on its bottom edge; on narrow ones it stands on top of it.
 *
 * The two 3D models are about 4 MB each, so they are fetched only on wide screens, after the page has
 * settled, and never with data saver on. Everyone else gets small still pictures of them.
 */

/** Asking, looking it up, explaining, getting it. */
const BEAT_MS = [2400, 1800, 4400, 5200];
const LAST_BEAT = BEAT_MS.length - 1;
const HELLO_MS = 3200;

const still = (id: Speaker) => `/images/landing/companion-${id}.webp`;
const other = (id: Speaker): Speaker => (id === 'male' ? 'female' : 'male');

export default function HeroDemo() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const duoRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const male = useRef<StudentMascotHandle>(null);
  const female = useRef<StudentMascotHandle>(null);
  const [mode, setMode] = useState<'waiting' | 'still' | '3d'>('waiting');
  const [shown, setShown] = useState({ male: false, female: false });
  const [onScreen, setOnScreen] = useState(true);
  const [reading, setReading] = useState(false);
  const [calm, setCalm] = useState(false);
  /** Both have arrived; until the first doubt starts they say hello over a finished answer. */
  const [arrived, setArrived] = useState(false);
  const [scene, setScene] = useState<{ doubt: number; beat: number; hello: boolean }>({ doubt: 0, beat: LAST_BEAT, hello: true });

  useEffect(() => {
    if (prefersStill()) {
      setCalm(true);
      setMode('still');
      setArrived(true);
      return;
    }
    const saveData = (navigator as any).connection?.saveData === true;
    if (!window.matchMedia('(min-width: 1024px)').matches || saveData || !canUseWebGL()) {
      setMode('still');
      setArrived(true);
      return;
    }
    let idle = 0;
    let giveUp = 0;
    const begin = () => {
      idle = window.setTimeout(() => {
        setMode('3d');
        // On a very slow connection: show the stills and carry on
        giveUp = window.setTimeout(() => {
          setShown({ male: true, female: true });
          setArrived(true);
        }, 15000);
      }, 600);
    };
    if (document.readyState === 'complete') begin();
    else window.addEventListener('load', begin, { once: true });
    return () => {
      window.removeEventListener('load', begin);
      window.clearTimeout(idle);
      window.clearTimeout(giveUp);
    };
  }, []);

  useEffect(() => {
    const visible = new Map<Element, boolean>();
    const seen = new IntersectionObserver((entries) => {
      entries.forEach((e) => visible.set(e.target, e.isIntersecting));
      setOnScreen([...visible.values()].some(Boolean));
    });
    [duoRef.current, cardRef.current].forEach((el) => el && seen.observe(el));
    return () => seen.disconnect();
  }, []);

  useEffect(() => {
    if (!arrived || calm || !onScreen || (reading && scene.beat === LAST_BEAT)) return;
    const t = window.setTimeout(
      () =>
        setScene((s) =>
          s.hello ? { doubt: 0, beat: 0, hello: false }
          : s.beat < LAST_BEAT ? { ...s, beat: s.beat + 1 }
          : { doubt: (s.doubt + 1) % HERO_DOUBTS.length, beat: 0, hello: false }),
      scene.hello ? HELLO_MS : BEAT_MS[scene.beat]
    );
    return () => window.clearTimeout(t);
  }, [arrived, calm, onScreen, reading, scene]);

  const doubt = HERO_DOUBTS[scene.doubt];
  const asks = scene.beat === 0 || scene.beat === LAST_BEAT;
  const speaker: Speaker = scene.hello ? 'female' : asks ? doubt.asker : other(doubt.asker);
  const says = scene.hello ? 'Stuck on something? So are we.' : doubt.says[scene.beat];

  useEffect(() => {
    if (mode !== '3d' || !arrived || scene.hello) return;
    const handles = { male: male.current, female: female.current };
    const asker = handles[doubt.asker];
    const helper = handles[other(doubt.asker)];
    if (scene.beat === 0) asker?.playReaction([doubt.gestures[0]]);
    if (scene.beat === 1) helper?.playReaction(['Thinking']);
    if (scene.beat === 2) helper?.playReaction(['Explain']);
    if (scene.beat === LAST_BEAT) {
      asker?.playReaction([doubt.gestures[1]]);
      helper?.playReaction(['Smile']);
    }
    // While one talks the other looks at them; whoever explains, or has understood, looks at the chat
    const middle = (el: Element | null | undefined, high = 0.5) => {
      const r = el?.getBoundingClientRect();
      return r ? { x: r.left + r.width / 2, y: r.top + r.height * high } : null;
    };
    const chat = middle(cardRef.current);
    const face = middle(duoRef.current?.querySelector(`[data-who="${speaker}"]`), 0.2);
    handles[speaker]?.lookAt(chat);
    handles[other(speaker)]?.lookAt(scene.beat === LAST_BEAT ? chat : face);
  }, [scene, mode, arrived, doubt, speaker]);

  const figure = (id: Speaker) => (
    // The shape of the stills. A figure fills only the middle of it, hence the overlap.
    <div key={id} data-who={id} className="relative h-[116px] lg:h-[140px] xl:h-[182px] aspect-[592/697] [&+&]:-ml-5 lg:[&+&]:-ml-11 xl:[&+&]:-ml-[50px] pointer-events-auto">
      {mode === 'still' && (
        <img src={still(id)} alt="" className="w-full h-full object-contain object-bottom select-none" draggable={false} />
      )}
      {/* She walks in first, to the far place; he follows once she is loaded, so they never cross */}
      {mode === '3d' && (id === 'female' || shown.female) && (
        <StudentMascot3D
          ref={id === 'male' ? male : female}
          isDarkMode={isDark}
          companion={id}
          fallbackSrc={still(id)}
          fallbackAlt="Sadhya study companion"
          showSwitcher={false}
          forceInitialClip="Walk_In"
          paused={!onScreen}
          isCrossing // no round glow behind them
          onReady={() => setShown((s) => ({ ...s, [id]: true }))}
          onActionChange={(clip) => id === 'male' && clip === 'Wave_Greeting' && setArrived(true)}
          onTouch={() => (id === 'male' ? male : female).current?.playReaction(['Laugh'])}
          className={`w-full h-full transition-opacity duration-300 ${shown[id] ? '' : 'opacity-0'}`}
        />
      )}
    </div>
  );

  return (
    <>
      <div
        ref={duoRef}
        className="relative z-10 justify-self-start ml-9 lg:ml-0 -mb-12 pt-[104px] flex pointer-events-none
                   lg:absolute lg:mb-0 lg:pt-0 lg:bottom-0 lg:right-[calc((100%-4rem)*0.5122-1rem)] xl:right-[calc((100%-5rem)*0.5122-1rem)]"
      >
        {figure('male')}
        {figure('female')}
        {arrived && (
          <div className={`absolute bottom-[calc(100%-86px)] lg:bottom-[calc(100%+18px)] w-max ${speaker === 'male' ? 'left-1 xl:left-6' : 'right-1 lg:right-4 xl:right-6'}`}>
            <SpeechBubble
              key={`${scene.doubt}-${scene.beat}-${scene.hello}`}
              speech={{ text: says, tone: scene.beat === LAST_BEAT ? 'happy' : 'friendly' }}
              isDarkMode={isDark}
              align={speaker === 'male' ? 'left' : 'right'}
              maxWidth={200}
            />
          </div>
        )}
      </div>

      <div ref={cardRef} className="lg:self-end min-w-0" onPointerEnter={(e) => e.pointerType === 'mouse' && setReading(true)} onPointerLeave={() => setReading(false)}>
        <ProductPreview doubt={scene.doubt} beat={scene.beat} />
      </div>
    </>
  );
}
