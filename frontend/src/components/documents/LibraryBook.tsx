import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { BookPose } from '../../lib/library3d/bookPress';
import type { BookSpec } from '../../lib/library3d/bookSpec';
import { useTheme } from '../../lib/ThemeContext';
import { cn } from '../../lib/utils';

const EASE = [0.16, 1, 0.3, 1] as const;
/** three.js arrives only when a library is actually shown. */
const press = () => import('../../lib/library3d/bookPress');

type Axis = { x: number; v: number };
const settle = (a: Axis, to: number, speed: number, dt: number) => {
  // Critically damped: no wobble, and a slow frame cannot overshoot
  const d = a.x - to;
  const c = a.v + speed * d;
  const e = Math.exp(-speed * dt);
  a.x = to + (d + c * dt) * e;
  a.v = (a.v - speed * c * dt) * e;
};

export interface LibraryBookProps {
  spec: BookSpec;
  title: string;
  subtitle?: string;
  facts?: (string | number | undefined | null)[];
  status?: { label: string; tone: 'ready' | 'pending' };
  onClick: () => void;
  index?: number;
  /** Told once when the book is about to be seen, so its real cover can be fetched. */
  onNear?: () => void;
}

/**
 * A document as a real book: solid geometry with boards, spine and pages, standing on the page. Touching
 * it lifts it and lets the cover fall open a little; choosing it opens the cover on the way in.
 */
export function LibraryBook({ spec, title, subtitle, facts = [], status, onClick, index = 0, onNear }: LibraryBookProps) {
  const isDark = useTheme().theme === 'dark';
  const still = useReducedMotion() ?? false;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);
  const [state, setState] = useState<'waiting' | 'drawn' | 'flat'>('waiting');
  const live = useRef({ lift: { x: 0, v: 0 }, open: { x: 0, v: 0 }, tiltX: { x: 0, v: 0 }, tiltY: { x: 0, v: 0 }, to: { lift: 0, open: 0, tiltX: 0, tiltY: 0 } as BookPose, frame: 0, last: 0 });
  const specRef = useRef(spec);
  specRef.current = spec;
  const darkRef = useRef(isDark);
  darkRef.current = isDark;
  const nearRef = useRef(onNear);
  nearRef.current = onNear;
  const leaving = useRef(0);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') { setNear(true); return; }
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: '500px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => { if (near) nearRef.current?.(); }, [near]);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    if (!near) { // far away: give its memory back
      el.width = el.height = 0;
      return;
    }
    let cancelled = false;
    let give = () => {};
    const show = async () => {
      const p = await press().catch(() => null);
      if (cancelled) return;
      if (!p?.canPressBooks()) { setState('flat'); return; }
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(el.clientWidth * ratio);
      const h = Math.round(el.clientHeight * ratio);
      if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
      give();
      give = p.pressBook(el, specRef.current, isDark, () => { if (!cancelled) setState('drawn'); });
    };
    void show();
    const ro = new ResizeObserver(() => {
      const w = Math.round(el.clientWidth * Math.min(window.devicePixelRatio || 1, 2));
      if (el.width && Math.abs(w - el.width) > 1) void show();
    });
    ro.observe(el);
    return () => { cancelled = true; give(); ro.disconnect(); };
  }, [near, isDark, spec.key]);

  useEffect(() => () => {
    cancelAnimationFrame(live.current.frame);
    window.clearTimeout(leaving.current);
  }, []);

  const move = (to: Partial<BookPose>) => {
    if (still || state !== 'drawn') return;
    const l = live.current;
    Object.assign(l.to, to);
    if (l.frame) return;
    l.last = performance.now();
    const tick = async () => {
      const el = canvasRef.current;
      if (!el || !el.width) { l.frame = 0; return; }
      const now = performance.now();
      const dt = Math.min((now - l.last) / 1000, 0.05);
      l.last = now;
      settle(l.lift, l.to.lift, 10, dt);
      settle(l.open, l.to.open, leaving.current ? 11 : 7, dt);
      settle(l.tiltX, l.to.tiltX, 9, dt);
      settle(l.tiltY, l.to.tiltY, 9, dt);
      const axes = [[l.lift, l.to.lift], [l.open, l.to.open], [l.tiltX, l.to.tiltX], [l.tiltY, l.to.tiltY]] as const;
      const done = axes.every(([a, t]) => Math.abs(a.x - t) < 0.0015 && Math.abs(a.v) < 0.01);
      if (done) axes.forEach(([a, t]) => { a.x = t; a.v = 0; });
      const p = await press();
      await p.poseBook(el, specRef.current, { lift: l.lift.x, open: l.open.x, tiltX: l.tiltX.x, tiltY: l.tiltY.x }, darkRef.current);
      l.frame = done ? 0 : requestAnimationFrame(tick);
    };
    l.frame = requestAnimationFrame(tick);
  };
  const rest = () => { if (!leaving.current) move({ lift: 0, open: 0, tiltX: 0, tiltY: 0 }); };

  const choose = () => {
    if (leaving.current) return;
    if (still || state !== 'drawn') { onClick(); return; }
    move({ lift: 1, open: 1, tiltX: 0, tiltY: 0 });
    leaving.current = window.setTimeout(() => { leaving.current = 0; onClick(); rest(); }, 260);
  };

  const shown = facts.filter((f) => f !== undefined && f !== null && f !== '');
  return (
    <motion.button
      type="button"
      onClick={choose}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') move({ lift: 1, open: 0.5 }); }}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse') return;
        const r = e.currentTarget.getBoundingClientRect();
        move({ tiltY: ((e.clientX - r.left) / r.width - 0.5) * 0.22, tiltX: ((e.clientY - r.top) / r.height - 0.5) * 0.08 });
      }}
      onPointerLeave={rest}
      onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) move({ lift: 1, open: 0.5 }); }}
      onBlur={rest}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3, delay: Math.min(index, 12) * 0.02, ease: EASE }}
      className="group flex w-full cursor-pointer flex-col items-center rounded-2xl pb-1 text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8ba32b]/50 dark:focus-visible:ring-[#c8e558]/50"
    >
      <span className="relative block aspect-[10/11] w-full">
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className={cn('absolute inset-0 h-full w-full transition-opacity duration-300', state === 'drawn' ? 'opacity-100' : 'opacity-0')}
        />
        {state === 'flat' && <FlatBook spec={spec} />}
      </span>
      <span className="-mt-1 line-clamp-2 px-1 text-[13.5px] font-semibold leading-snug text-slate-900 dark:text-white">{title}</span>
      {subtitle && <span className="mt-0.5 max-w-full truncate px-1 text-[12px] text-slate-600 dark:text-slate-300">{subtitle}</span>}
      {(shown.length > 0 || status) && (
        <span className="mt-0.5 flex max-w-full flex-wrap items-center justify-center gap-x-1.5 px-1 text-[11.5px] text-slate-500 dark:text-slate-400">
          {shown.map((f, i) => (
            <React.Fragment key={i}>
              {i > 0 && <span className="opacity-50">·</span>}
              <span className="truncate">{f}</span>
            </React.Fragment>
          ))}
          {status && (
            <>
              {shown.length > 0 && <span className="opacity-50">·</span>}
              <span className={status.tone === 'ready' ? 'text-[#5f7a18] dark:text-[#c8e558]' : 'text-amber-700 dark:text-amber-400'}>{status.label}</span>
            </>
          )}
        </span>
      )}
    </motion.button>
  );
}

/** Where 3D is not available: the same book, drawn plainly. */
function FlatBook({ spec }: { spec: BookSpec }) {
  const dark = spec.kind !== 'booklet';
  return (
    <span
      className="absolute inset-x-[21%] bottom-[9%] top-[8%] flex flex-col items-center justify-center rounded-r-md rounded-l-[3px] border-l-[7px] border-black/25 px-2 shadow-[3px_4px_0_-1px_#e8dfcc,6px_9px_16px_rgba(15,23,42,.28)]"
      style={{ backgroundColor: spec.color, color: dark ? spec.foil : '#24211d' }}
    >
      <span className="line-clamp-4 font-serif text-[15px] leading-tight">{spec.title}</span>
    </span>
  );
}
