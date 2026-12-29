import { useEffect, useRef, useState } from 'react';
import { StudentMascot3D, type StudentMascotHandle, type MascotActionName } from '../dashboard/StudentMascot3D';
import { SpeechBubble } from '../dashboard/AvatarThoughtBubble';
import { canUseWebGL, chosenCompanion, prefersStill } from '../../lib/companion/chosen';
import type { CompanionId } from '../dashboard/StudentMascotStage';
import type { SpeechTone } from '../../lib/companionGuide';
import { useTheme } from '../../lib/ThemeContext';
import ProductPreview, { type PreviewPart } from './ProductPreview';

/**
 * The hero visual: the study companion stands on top of the chat window and shows what is in it.
 *
 * It goes through the chat once, then leaves it alone. After that, pointing at a part of the chat
 * makes it explain that part. The part it talks about stays bright while the rest dims.
 *
 * The 3D model is about 4 MB, so it is fetched only on wide screens, after the page has settled,
 * and never with data saver on. Everyone else gets a small still picture of the same companion.
 */

interface Line { text: string; tone: SpeechTone; clip: MascotActionName; part?: PreviewPart }

const HELLO: Line = { text: 'Hi! Let me show you how this works.', tone: 'friendly', clip: 'Wave_Greeting' };
const TOUR: Line[] = [
  { part: 'question', text: 'Ask it the way you would ask a friend.', tone: 'friendly', clip: 'Point_Down' },
  { part: 'steps', text: 'It thinks first. You can open every step it took.', tone: 'friendly', clip: 'Thinking' },
  { part: 'mistake', text: 'It tells you where people usually slip up.', tone: 'happy', clip: 'Explain' },
  { part: 'sources', text: 'And these are the pages the answer came from.', tone: 'friendly', clip: 'Point_Down' },
];
const YOUR_TURN: Line = { text: 'Your turn. What are you stuck on?', tone: 'happy', clip: 'Thumbs_Up' };
const SCRIPT = [HELLO, ...TOUR, YOUR_TURN];
const LINE_MS = 4600;

const still = (id: CompanionId) => `/images/landing/companion-${id}.webp`;

export default function HeroDemo() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const rootRef = useRef<HTMLDivElement>(null);
  const mascot = useRef<StudentMascotHandle>(null);
  const [who] = useState(chosenCompanion);
  const [mode, setMode] = useState<'waiting' | 'still' | '3d'>('waiting');
  /** The model is on screen, or has taken so long that its still picture should show instead. */
  const [shown, setShown] = useState(false);
  const [onScreen, setOnScreen] = useState(true);
  /** Index into SCRIPT; -1 until the companion has arrived. */
  const [step, setStep] = useState(-1);
  const [pointed, setPointed] = useState<PreviewPart | null>(null);

  useEffect(() => {
    const saveData = (navigator as any).connection?.saveData === true;
    if (!window.matchMedia('(min-width: 1024px)').matches || prefersStill() || saveData || !canUseWebGL()) {
      setMode('still');
      setStep(SCRIPT.length - 1);
      return;
    }
    let idle = 0;
    let giveUp = 0;
    const begin = () => {
      idle = window.setTimeout(() => {
        setMode('3d');
        giveUp = window.setTimeout(() => setShown(true), 12000);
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
    const seen = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting));
    if (rootRef.current) seen.observe(rootRef.current);
    return () => seen.disconnect();
  }, []);

  const touring = step >= 0 && step < SCRIPT.length - 1;
  useEffect(() => {
    if (!touring || !onScreen || pointed) return;
    const t = window.setTimeout(() => setStep((s) => s + 1), LINE_MS);
    return () => window.clearTimeout(t);
  }, [step, touring, onScreen, pointed]);

  /** On a phone the bubble gets whatever is left beside the companion. */
  const bubbleWidth = mode === 'still' ? Math.min(270, window.innerWidth - 182) : 270;
  const line = pointed ? TOUR.find((l) => l.part === pointed)! : SCRIPT[step];
  const focus = line?.part ?? null;

  useEffect(() => {
    if (!line || mode !== '3d') return;
    if (line !== HELLO) mascot.current?.playReaction([line.clip]);
    const el = focus && rootRef.current?.querySelector(`[data-part="${focus}"]`);
    if (!el) return mascot.current?.lookAt(null);
    const r = el.getBoundingClientRect();
    mascot.current?.lookAt({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
  }, [line, focus, mode]);

  return (
    <div ref={rootRef}>
      <div className="relative z-10 h-[132px] lg:h-[186px] pointer-events-none">
        {/* Feet on the top edge of the window. The model leaves about 2% of air below them. */}
        <div className="absolute left-2 sm:left-6 -bottom-[3px] w-[112px] lg:w-[158px] h-full pointer-events-auto">
          {mode === 'still' && (
            <img src={still(who)} alt="" className="w-full h-full object-contain object-bottom select-none" draggable={false} />
          )}
          {mode === '3d' && (
            <StudentMascot3D
              ref={mascot}
              isDarkMode={isDark}
              companion={who}
              fallbackSrc={still(who)}
              fallbackAlt="Sadhya study companion"
              showSwitcher={false}
              forceInitialClip="Walk_In"
              paused={!onScreen}
              isCrossing // no round glow behind it: here it stands on the window
              onReady={() => setShown(true)}
              onActionChange={(clip) => clip === 'Wave_Greeting' && setStep((s) => (s < 0 ? 0 : s))}
              onTouch={() => mascot.current?.playReaction(['Laugh'])}
              className={`w-full h-full transition-opacity duration-300 ${shown ? '' : 'opacity-0'}`}
            />
          )}
        </div>
        {line && (
          <div className="absolute left-[134px] sm:left-[150px] lg:left-[196px] right-0 top-1 lg:top-5">
            <SpeechBubble key={line.text} speech={line} isDarkMode={isDark} align="left" tail="beside" maxWidth={bubbleWidth} />
          </div>
        )}
      </div>

      <ProductPreview focus={focus} onPoint={step >= 0 ? setPointed : undefined} />
    </div>
  );
}
