import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { SpeechBubble } from '../../dashboard/AvatarThoughtBubble';
import type { StudentMascotHandle } from '../../dashboard/StudentMascotStage';
import { useTheme } from '../../../lib/ThemeContext';
import { useAuth } from '../../../lib/AuthContext';
import { pointTowards } from '../../../lib/companionGuide';
import { canUseWebGL, prefersStill } from '../../../lib/companion/chosen';
import { DuoDirector, PRIORITY, walkPlan, type Beat, type Scene, type Speaker } from '../../../lib/landingGuide/director';
import { onDuoEvent } from '../../../lib/landingGuide/events';
import { setHeroScene } from '../../../lib/landingGuide/heroScene';
import { DOUBTS, reactionTo, SECTIONS, tickled, tipFor, WELCOME, type SpotId } from '../../../lib/landingGuide/script';
import CompanionActor from './CompanionActor';

/**
 * The two companions who show visitors round the landing page.
 *
 * There is one pair for the whole page. It comes to the free place (DuoSpot) of the section in view,
 * he from the left and she from the right, introduces the section once, and explains whatever the
 * pointer or keyboard rests on. Pieces: script.ts has the words, director.ts decides who speaks when,
 * this file moves them and listens to the page.
 *
 * The models are about 4 MB each: fetched only on wide screens, after the page has settled, never with
 * data saver or reduced motion. Everyone else gets small still pictures and the same words.
 */

const HIDDEN_KEY = 'sadhya_landing_guides_hidden';
const HEADER = 64;
const DWELL_MS = 350;
const SETTLE_MS = 260;
const HER_DELAY_MS = 700;
const INTRO_DELAY_MS = 2300;
const LOAD_LIMIT_MS = 20000;
const PLAY_EVERY_MS = 16000;
/** Body to body, as a share of the box width: the figure fills only the middle of its box. */
const GAP = 0.7;
const OTHER: Record<Speaker, Speaker> = { male: 'female', female: 'male' };
const BOTH: Speaker[] = ['male', 'female'];

const readHidden = () => {
  try {
    return localStorage.getItem(HIDDEN_KEY) === '1';
  } catch {
    return false;
  }
};

/** How much of an element is in view below the header, 0 to 1. */
const inView = (el: Element) => {
  const r = el.getBoundingClientRect();
  if (!r.height || !r.width) return 0;
  return Math.max(0, Math.min(r.bottom, window.innerHeight) - Math.max(r.top, HEADER)) / r.height;
};
const byKey = (key?: string) => (key ? document.querySelector(`[data-duo="${CSS.escape(key)}"]`) : null);

/** When nobody has said anything for a while they have a little moment of their own, without words. */
const MOMENTS: Beat[] = [
  { who: 'female', acts: { female: ['Wave_Greeting'], male: ['Smile'] }, ms: 3400 },
  { who: 'male', acts: { male: ['Laugh'], female: ['Laugh'] }, ms: 3600 },
  { who: 'female', acts: { female: ['Clap'], male: ['Nod_Yes'] }, ms: 3200 },
];

/** They are in view and what they say above their heads clears the page header. */
const inEarshot = (el: Element) => inView(el) >= 0.4 && el.getBoundingClientRect().top >= 120;

export default function LandingGuide() {
  const isDark = useTheme().theme === 'dark';
  const { user } = useAuth();
  const signedIn = useRef(false);
  signedIn.current = !!user;

  const [mode, setMode] = useState<'waiting' | 'still' | '3d'>('waiting');
  const [hidden, setHidden] = useState(readHidden);
  const [spot, setSpot] = useState<HTMLElement | null>(null);
  const [asleep, setAsleep] = useState(true);
  const [held, setHeld] = useState<Record<Speaker, boolean>>({ male: true, female: true });
  const [line, setLine] = useState<{ beat: Beat; key: number; left?: number; right?: number; align: 'left' | 'right'; width: number } | null>(null);
  /** Read out by screen readers: only what someone asked for with the keyboard or a click. */
  const [spoken, setSpoken] = useState('');

  const layerRef = useRef<HTMLDivElement>(null);
  const boxes = useRef<Record<Speaker, HTMLDivElement | null>>({ male: null, female: null });
  const maleRef = useRef<StudentMascotHandle | null>(null);
  const femaleRef = useRef<StudentMascotHandle | null>(null);
  const actors = useMemo(() => ({ male: maleRef, female: femaleRef }), []);
  const homes = useRef<Record<Speaker, number>>({ male: 0, female: 0 });
  const size = useRef({ width: 0, box: 0 });
  const spotRef = useRef<HTMLElement | null>(null);
  const entered = useRef<Record<Speaker, boolean>>({ male: false, female: false });
  const visit = useRef(0);
  const settled = useRef(false);
  const hushed = useRef(false);
  const lit = useRef<Element | null>(null);
  const lineKey = useRef(0);
  const calm = useRef(false);
  const announce = useRef(false);
  const moment = useRef(0);

  /* ── What each beat looks like ── */

  const setHome = (who: Speaker, x: number, carry = 0) => {
    homes.current[who] = x;
    const box = boxes.current[who];
    if (box) box.style.transform = `translate3d(${(x + carry).toFixed(1)}px,0,0)`;
  };

  const baseHomes = (el: HTMLElement) => {
    const { width, box } = size.current;
    if (el.dataset.align === 'apart') return { male: 0, female: width - box };
    const pair = box * (1 + GAP);
    const left = el.dataset.align === 'left' ? 0 : el.dataset.align === 'right' ? width - pair : (width - pair) / 2;
    return { male: left, female: left + box * GAP };
  };

  const walkTo = useCallback((who: Speaker, to: number) => {
    const from = homes.current[who];
    const started = actors[who].current?.walkFrom(from - to, {
      carry: (px) => setHome(who, to, px),
      onDone: () => setHome(who, to),
    });
    if (!started) setHome(who, from);
  }, [actors]);

  const light = (el: Element | null) => {
    if (lit.current === el) return;
    lit.current?.removeAttribute('data-duo-lit');
    el?.setAttribute('data-duo-lit', '');
    lit.current = el;
  };

  const enter = useCallback((who: Speaker, quiet: boolean) => {
    if (entered.current[who]) actors[who].current?.enter(who === 'male' ? 'Walk_In' : 'Walk_In_Right', { quiet });
    entered.current[who] = true;
    setHeld((h) => ({ ...h, [who]: false }));
  }, [actors]);

  const directorRef = useRef<DuoDirector | null>(null);

  const onBeat = useCallback((beat: Beat | null, scene: Scene | null) => {
    if (!beat) {
      setLine(null);
      light(null);
      BOTH.forEach((w) => actors[w].current?.lookAt(null));
      if (!settled.current || !spotRef.current) return;
      if (spotRef.current.dataset.duoSpot === 'hero' && !calm.current) {
        // Between two scenes, not inside this one
        window.setTimeout(() => settled.current && !directorRef.current?.current && directorRef.current?.play(DOUBTS), 0);
        return;
      }
      // Whoever walked off to show something comes back
      const base = baseHomes(spotRef.current);
      BOTH.forEach((w) => Math.abs(base[w] - homes.current[w]) > 40 && walkTo(w, base[w]));
      return;
    }

    if (beat.cue === 'enter-female') enter('female', false);
    else if (beat.cue?.startsWith('doubt:')) {
      const [, doubt, at] = beat.cue.split(':').map(Number);
      setHeroScene({ doubt, beat: at });
    }

    const { width, box } = size.current;
    const layer = layerRef.current?.getBoundingClientRect();
    const target = byKey(beat.target);
    const shown = target && inView(target) > 0.15 ? target : null;
    light(shown);

    // Who shows the way: whoever is nearer to it
    let guide: Speaker = beat.who;
    if (shown && layer) {
      const t = shown.getBoundingClientRect();
      const x = t.left + t.width / 2 - layer.left - box / 2;
      guide = x < (homes.current.male + homes.current.female) / 2 ? 'male' : 'female';
      if (beat.walk) {
        const plan = walkPlan(homes.current, x, { min: -box * 0.2, max: width - box * 0.8, gap: box * GAP, reach: 190 });
        if (plan) walkTo(plan.who, plan.to);
      }
    }

    for (const who of BOTH) {
      const actor = actors[who].current;
      if (!actor) continue;
      let clips = beat.acts?.[who];
      if (!clips && shown && layer && who === guide) {
        const left = layer.left + homes.current[who] + box * 0.3;
        const t = shown.getBoundingClientRect();
        const me = { left, right: left + box * 0.4, top: layer.top, bottom: layer.bottom };
        // Standing on or right above it: down, not across the partner
        const below = t.top > me.bottom - 24 && t.left < me.left && t.right > me.right;
        clips = [below ? 'Point_Down' : pointTowards(me, t)];
      } else if (!clips && who === beat.who && beat.text) clips = ['Explain'];
      if (clips) actor.playReaction(clips);
      else if (beat.text) actor.express('listening');

      const look = beat.look ?? (shown ? 'target' : 'each');
      if (look === 'student' || !layer) actor.lookAt(null);
      else if (look === 'target' && shown) {
        const t = shown.getBoundingClientRect();
        actor.lookAt({ x: t.left + Math.min(t.width / 2, 300), y: t.top + Math.min(t.height / 2, 120) });
      } else {
        // They stand close, so the head has to turn further than the distance alone would ask for
        const me = layer.left + homes.current[who] + box / 2;
        actor.lookAt({ x: me + (who === 'male' ? 330 : -330), y: layer.top + layer.height * 0.28 }, { whileActing: true });
      }
    }

    if (!beat.text) {
      setLine(null);
      return;
    }
    const cx = homes.current[beat.who] + box / 2;
    const align = cx > width / 2 || (scene === DOUBTS && beat.who === 'female') ? 'right' : 'left';
    const edge = layer?.left ?? 0;
    // Tail over the head, and never beyond the screen
    const room = align === 'left' ? window.innerWidth - 24 - (edge + cx - 40) : edge + cx + 40 - 16;
    setLine({
      beat, align, key: ++lineKey.current,
      ...(align === 'left' ? { left: cx - 40 } : { right: width - cx - 40 }),
      width: Math.min(
        room,
        window.innerWidth >= 1024 && width < 300 ? 200 : 260,
        // Between them is the page's own text, 36rem wide
        spotRef.current?.dataset.align === 'apart' ? (width - 576) / 2 - box / 2 + 36 : Infinity,
      ),
    });
    if (announce.current && scene?.about) setSpoken(beat.text);
  }, [actors, enter, walkTo]);

  const onBeatRef = useRef(onBeat);
  onBeatRef.current = onBeat;
  const director = useMemo(() => new DuoDirector((b, s) => onBeatRef.current(b, s)), []);
  directorRef.current = director;
  useEffect(() => () => {
    director.stop();
    light(null);
    setHeroScene({ doubt: 0, beat: 3 });
  }, [director]);

  /* ── 3D or stills ── */

  useEffect(() => {
    if (hidden || mode !== 'waiting') return;
    calm.current = prefersStill();
    const saveData = (navigator as any).connection?.saveData === true;
    if (calm.current || saveData || !window.matchMedia('(min-width: 1024px)').matches || !canUseWebGL()) {
      setMode('still');
      return;
    }
    let idle = 0;
    const begin = () => { idle = window.setTimeout(() => setMode('3d'), 600); };
    if (document.readyState === 'complete') begin();
    else window.addEventListener('load', begin, { once: true });
    return () => {
      window.removeEventListener('load', begin);
      window.clearTimeout(idle);
    };
  }, [hidden, mode]);

  /* ── Coming to a section ── */

  const place = useCallback((el: HTMLElement) => {
    const layer = layerRef.current;
    const parent = layer?.offsetParent;
    if (!layer || !parent) return;
    // Layout offsets, not screen rectangles: sections slide in as they appear, and this must be where they end up
    let left = 0;
    let top = 0;
    for (let at: HTMLElement | null = el; at && at !== parent; at = at.offsetParent as HTMLElement | null) {
      left += at.offsetLeft;
      top += at.offsetTop;
    }
    const width = el.offsetWidth;
    const height = el.offsetHeight;
    layer.style.left = `${left}px`;
    layer.style.top = `${top}px`;
    layer.style.width = `${width}px`;
    layer.style.height = `${height}px`;
    size.current = { width, box: height * (592 / 697) };
  }, []);

  const arrive = useCallback((el: HTMLElement) => {
    const id = el.dataset.duoSpot as SpotId;
    const mine = ++visit.current;
    const here = () => visit.current === mine;
    settled.current = false;
    hushed.current = false;
    director.stop();
    spotRef.current = el;
    setSpot(el);
    setAsleep(false);
    setHeld({ male: true, female: true });
    place(el);
    const base = baseHomes(el);
    BOTH.forEach((w) => setHome(w, base[w]));

    const started = performance.now();
    const go = () => {
      if (!here()) return;
      if (mode === '3d' && !(maleRef.current && femaleRef.current)) {
        if (performance.now() - started > LOAD_LIMIT_MS) setMode('still');
        else window.setTimeout(go, 150);
        return;
      }
      const welcome = id === 'hero' && !calm.current && mode === '3d' && !entered.current.male;
      enter('male', !welcome);
      if (!welcome) window.setTimeout(() => here() && enter('female', true), HER_DELAY_MS);
      window.setTimeout(() => {
        if (!here()) return;
        settled.current = true;
        director.resume();
        if (welcome) director.play(WELCOME);
        else if (id === 'hero') {
          if (!calm.current) director.play(DOUBTS);
        } else if (SECTIONS[id]) director.play(SECTIONS[id]);
      }, mode === '3d' ? INTRO_DELAY_MS : 900);
    };
    window.setTimeout(go, 120);
  }, [director, enter, mode, place]);

  useEffect(() => {
    if (mode === 'waiting' && !hidden) return;
    let frame = 0;
    let settle = 0;
    const choose = () => {
      const now = spotRef.current;
      if (now && inEarshot(now)) return;
      const middle = window.innerHeight / 2;
      const off = (el: Element) => {
        const r = el.getBoundingClientRect();
        return Math.abs((r.top + r.bottom) / 2 - middle);
      };
      const next = [...document.querySelectorAll<HTMLElement>('[data-duo-spot]')]
        .filter((el) => inView(el) >= 0.9 && inEarshot(el))
        .sort((a, b) => off(a) - off(b))[0];
      if (!next || next === now) return;
      if (hidden) {
        spotRef.current = next;
        setSpot(next);
        place(next);
      } else arrive(next);
    };
    const look = () => {
      frame = 0;
      const now = spotRef.current;
      // In another tab nothing is drawn, so nothing should be said either
      const seen = now && !document.hidden ? inView(now) : 0;
      setAsleep(seen === 0);
      if (now && seen && inEarshot(now)) {
        if (settled.current) director.resume();
      } else {
        if (settled.current) {
          director.pause();
          setLine(null);
          light(null);
        }
      }
      // Only once the page has come to rest: scrolling past is not arriving
      window.clearTimeout(settle);
      settle = window.setTimeout(choose, SETTLE_MS);
    };
    const onScroll = () => { frame ||= requestAnimationFrame(look); };
    const onLayout = () => {
      if (!spotRef.current) return onScroll();
      const { width, box } = size.current;
      place(spotRef.current);
      if (width !== size.current.width || box !== size.current.box) {
        const base = baseHomes(spotRef.current);
        BOTH.forEach((w) => setHome(w, base[w]));
      }
      onScroll();
    };
    // Sections below the fold load late and push everything after them down
    const grown = new ResizeObserver(onLayout);
    if (layerRef.current?.offsetParent) grown.observe(layerRef.current.offsetParent);
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', look);
    window.addEventListener('resize', onLayout, { passive: true });
    look();
    return () => {
      grown.disconnect();
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', look);
      window.removeEventListener('resize', onLayout);
      cancelAnimationFrame(frame);
      window.clearTimeout(settle);
    };
  }, [arrive, director, hidden, mode, place]);

  /* ── Pointer, keyboard and what the student did ── */

  const say = useCallback((scene: Scene | null) => {
    if (!scene || !settled.current || !spotRef.current || !inEarshot(spotRef.current)) return false;
    if (hushed.current && scene.priority < PRIORITY.warning) return false;
    return director.play(scene);
  }, [director]);

  useEffect(() => {
    if (hidden || mode === 'waiting') return;
    let key: string | null = null;
    let dwell = 0;
    const rest = (el: Element | null, asked: boolean) => {
      const next = el?.closest?.('[data-duo]')?.getAttribute('data-duo') ?? null;
      if (next === key) return;
      window.clearTimeout(dwell);
      if (key) director.leave(key);
      key = next;
      if (!next) return;
      dwell = window.setTimeout(() => {
        announce.current = asked;
        if (say(tipFor(next, { signedIn: signedIn.current })) || director.current) return;
        // Said that already: just look at it together
        const r = byKey(next)?.getBoundingClientRect();
        if (r && settled.current) BOTH.forEach((w) => actors[w].current?.lookAt({ x: r.left + r.width / 2, y: r.top + r.height / 2 }));
      }, DWELL_MS);
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const el = e.target as Element | null;
      director.holding = !!el?.closest?.('[data-duo-hold]');
      rest(el, false);
    };
    const focus = (e: FocusEvent) => {
      const el = e.target as Element | null;
      if (el?.matches?.(':focus-visible')) rest(el, true);
    };
    document.addEventListener('pointerover', over, { passive: true });
    document.addEventListener('focusin', focus);
    const off = onDuoEvent((event) => {
      announce.current = true;
      if (event.type === 'voice-started') {
        // The recording speaks now; they listen to it
        director.stop();
        hushed.current = true;
        const r = byKey('voice-play')?.getBoundingClientRect();
        BOTH.forEach((w) => {
          actors[w].current?.express('listening');
          if (r) actors[w].current?.lookAt({ x: r.left + r.width / 2, y: r.top - 60 });
        });
        return;
      }
      if (event.type.startsWith('voice-')) {
        hushed.current = false;
        if (event.type === 'voice-stopped') BOTH.forEach((w) => actors[w].current?.lookAt(null));
      }
      if (event.type === 'help-asked') {
        // Say it is open only when it is
        window.setTimeout(() => document.querySelector('[aria-label="Sadhya Helpdesk Support Panel"]') && say(reactionTo(event)), 500);
      } else say(reactionTo(event));
    });
    const play = window.setInterval(() => {
      if (document.hidden || hushed.current || director.current) return;
      const beat = MOMENTS[moment.current++ % MOMENTS.length];
      say({ id: `moment:${moment.current}`, priority: PRIORITY.idle, beats: [beat] });
    }, PLAY_EVERY_MS);
    return () => {
      document.removeEventListener('pointerover', over);
      document.removeEventListener('focusin', focus);
      off();
      window.clearInterval(play);
      window.clearTimeout(dwell);
    };
  }, [actors, director, hidden, mode, say]);

  /* ── Hide and show ── */

  const toggle = useRef<HTMLButtonElement>(null);
  const hide = (next: boolean) => {
    // The button that was pressed goes away; whoever used the keyboard continues from its successor
    window.setTimeout(() => toggle.current?.focus({ preventScroll: true }), 50);
    try {
      if (next) localStorage.setItem(HIDDEN_KEY, '1');
      else localStorage.removeItem(HIDDEN_KEY);
    } catch {
      // storage unavailable: lasts until the page is reloaded
    }
    visit.current++;
    settled.current = false;
    director.stop();
    setHeroScene({ doubt: 0, beat: 3 });
    entered.current = { male: false, female: false };
    setHeld({ male: true, female: true });
    spotRef.current = null;
    if (!next) setMode('waiting');
    setHidden(next);
  };

  // Stable, or every new line would put a walking companion back at its place for a moment
  const boxRefs = useMemo(() => {
    const at = (id: Speaker) => (el: HTMLDivElement | null) => {
      boxes.current[id] = el;
      if (el) setHome(id, homes.current[id]);
    };
    return { male: at('male'), female: at('female') };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const touch = (who: Speaker) => () => {
    say(tickled(who));
  };

  const shown = !hidden && mode !== 'waiting';
  return (
    <div ref={layerRef} data-duo-layer={hidden ? 'hidden' : mode} className={`absolute z-20 pointer-events-none ${spot ? '' : 'invisible'}`}>
      {shown && BOTH.map((id) => (
        <CompanionActor
          key={`${id}-${mode}`}
          id={id}
          mode={mode as 'still' | '3d'}
          held={held[id]}
          paused={asleep}
          isDarkMode={isDark}
          boxRef={boxRefs[id]}
          handleRef={actors[id]}
          onTouch={touch(id)}
          onFail={() => setMode('still')}
        />
      ))}
      {shown && line && (
        <div className="absolute bottom-[calc(100%+16px)] w-max" style={{ left: line.left, right: line.right }}>
          <SpeechBubble
            key={line.key}
            speech={{ text: line.beat.text!, tone: line.beat.tone ?? 'friendly' }}
            isDarkMode={isDark}
            align={line.align}
            maxWidth={line.width}
          />
        </div>
      )}
      {shown && spot && (
        <button
          type="button"
          onClick={() => hide(true)}
          aria-label="Hide the guides"
          title="Hide the guides"
          style={line ? { left: line.left === undefined ? undefined : line.left - 8, right: line.right === undefined ? undefined : line.right - 8 } : { left: '50%' }}
          className={`pointer-events-auto absolute bottom-[calc(100%+4px)] grid h-6 w-6 place-items-center rounded-full border border-slate-200 bg-white text-slate-400 hover:text-slate-900 dark:border-white/15 dark:bg-[#1c1c1f] dark:text-gray-400 dark:hover:text-white focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-[#6ca855] cursor-pointer transition-[color,opacity] ${line ? '' : 'opacity-0 hover:opacity-100'}`}
        >
          <X className="h-3 w-3" aria-hidden />
        </button>
      )}
      {hidden && spot && (
        <button
          ref={toggle}
          type="button"
          onClick={() => hide(false)}
          className={`pointer-events-auto absolute bottom-2 whitespace-nowrap rounded text-[12px] text-slate-500 underline decoration-slate-300 underline-offset-4 hover:text-slate-900 dark:text-gray-400 dark:decoration-white/20 dark:hover:text-white focus-visible:outline-2 focus-visible:outline-[#6ca855] cursor-pointer ${spot.dataset.align === 'right' ? 'right-8' : spot.dataset.align === 'center' ? 'left-1/2 -translate-x-1/2' : 'left-0'}`}
        >
          Show the guides
        </button>
      )}
      <p className="sr-only" role="status">{spoken}</p>
    </div>
  );
}
