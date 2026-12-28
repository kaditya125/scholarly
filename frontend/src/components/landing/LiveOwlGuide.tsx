import { useEffect, useRef, useState } from 'react';
import { lookPointFor, noticeableAt } from '../../lib/companionGuide';
import { CHANNELS, GESTURES, REST, TAP_MEMORY_MS, headFor, idleGesture, owlReply, type OwlGesture, type OwlPose, type OwlZone } from '../../lib/owlMotion';
import { fetchOwl } from './owlFile';

interface LiveOwlGuideProps {
  className?: string;
  /** A short line for the speech bubble; null puts the usual one back. */
  onSay?: (text: string | null) => void;
  /** Turning true makes it celebrate. */
  cheer?: boolean;
}

/** How far the canvas reaches past the button, as parts of its size, so wings and jumps are never cut. */
const REACH = { left: 0.62, right: 0.46, top: 0.4, bottom: 0.06 };
/** Where it stands in the button, and how much of the button's height one metre of owl takes. */
const STAND = { x: 0.42, y: 0.945, scale: 1.12 };
const ASPECT = 51 / 50;

/** How quickly each part answers, in 1/s: heads snap round, a body has weight. */
const SPEED: Partial<Record<keyof OwlPose, number>> = {
  yaw: 13, pitch: 13, roll: 14, turn: 9, lift: 60, shiftX: 40, crouch: 30, lean: 11, sway: 11, puff: 13, openL: 13, openR: 13, raiseL: 24, raiseR: 24,
  wristL: 24, wristR: 24, stepL: 24, stepR: 24, lidU: 45, lidL: 22, wink: 45, beak: 40, pupil: 10,
};

/** At rest it stands a little towards the passport. */
const HOME = { yaw: 5, pitch: 1 };

/** On a very slow line the files wait until the owl is nearly on screen, to leave the page the line. */
const slowLine = () => /2g/.test((navigator as { connection?: { effectiveType?: string } }).connection?.effectiveType ?? '');

const wantsStill = () =>
  typeof window !== 'undefined' &&
  (!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData);

/**
 * The landing page owl: a jointed 3D model that flies in, notices what the visitor points at and
 * answers when touched. The files start coming with the visitor's first scroll, so it is ready when
 * they reach it; someone who never scrolls downloads nothing.
 */
export default function LiveOwlGuide({ className = '', onSay, cheer = false }: LiveOwlGuideProps) {
  const wrapRef = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const shadowRef = useRef<HTMLSpanElement>(null);
  const tapRef = useRef<((at: { x: number; y: number } | null) => void) | null>(null);
  const cheerRef = useRef<(() => void) | null>(null);
  const sayRef = useRef(onSay);
  sayRef.current = onSay;
  const [still, setStill] = useState(wantsStill);

  useEffect(() => {
    if (cheer) cheerRef.current?.();
  }, [cheer]);

  useEffect(() => {
    if (still) return;
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    let disposed = false;
    let stage: import('./owlStage').OwlStage | null = null;
    let loading = false;
    // A failed early download is not the end of it: load() asks again
    const fetchAhead = () => {
      fetchOwl().catch(() => {});
      import('./owlStage').catch(() => {});
    };
    const firstScroll = () => {
      if (!slowLine()) fetchAhead();
    };
    document.addEventListener('scroll', firstScroll, { capture: true, passive: true, once: true });
    const load = () => {
      if (loading) return;
      loading = true;
      fetchAhead();
      import('./owlStage')
        .then((m) => m.createOwlStage(canvas, { reach: REACH, stand: STAND, aspect: ASPECT }))
        .then((made) => {
          if (disposed) return made.dispose();
          stage = made;
          greet();
          wake();
        })
        .catch((err) => {
          console.warn('Owl failed to load', err);
          if (!disposed) setStill(true);
        });
    };

    // ── What it is doing ────────────────────────────────────────────────
    const pose: OwlPose = { ...REST };
    const speed: OwlPose = { ...REST };
    let gesture: OwlGesture | null = null;
    let queued: OwlGesture | null = null;
    let gestureT = 0;
    let clock = 0;
    let arrived = false;
    let inView = false;
    let look: { x: number; y: number } | null = null;
    let glance = HOME;
    let nextIdle = 5;
    let nextBlink = 2;
    let blinkT = -1;
    let quietSince = 0;
    let taps: number[] = [];
    let sayTimer = 0;
    let showing = false; // the visitor is on the passport

    const play = (next: OwlGesture) => {
      if (gesture && GESTURES[gesture].locked) queued = next;
      else {
        gesture = next;
        gestureT = 0;
      }
    };
    const greet = () => {
      if (arrived || !stage || !inView) return;
      arrived = true;
      Object.assign(pose, GESTURES.arrive.at(0));
      play('arrive');
    };
    const say = (text: string | null, ms = 2600) => {
      window.clearTimeout(sayTimer);
      sayRef.current?.(text);
      if (text) sayTimer = window.setTimeout(() => sayRef.current?.(null), ms);
    };
    const stir = () => {
      quietSince = clock;
      if (gesture !== 'doze') return false;
      play('ruffle');
      return true;
    };

    const step = (dt: number) => {
      clock += dt;
      gestureT += dt;
      if (gesture && gestureT >= GESTURES[gesture].length && !GESTURES[gesture].hold) {
        if (gesture === 'arrive') queued ??= 'wave';
        gesture = queued ?? (showing ? 'present' : null);
        queued = null;
        gestureT = 0;
        nextIdle = Math.max(nextIdle, clock + 2.5);
      }
      if (!gesture && clock > nextIdle) {
        nextIdle = clock + 3 + Math.random() * 3.5;
        if (clock - quietSince > 45) play('doze');
        else if (look) glance = HOME;
        else if (Math.random() < 0.45) glance = { yaw: -34 + Math.random() * 68, pitch: -8 + Math.random() * 18 };
        else play(idleGesture(Math.random()));
      }

      const spec = gesture ? GESTURES[gesture] : null;
      const target: OwlPose = { ...REST, ...spec?.at(gestureT) };
      target.turn += 6;
      if (!spec?.ownsHead) {
        let face = glance;
        if (look) {
          const r = wrap.getBoundingClientRect();
          face = headFor(look.x - (r.left + r.width * STAND.x), look.y - (r.top + r.height * 0.3));
        }
        target.yaw += face.yaw - 6;
        target.pitch += face.pitch;
        target.roll += face.yaw * 0.08;
        target.turn += face.yaw * 0.16;
      }
      target.tail += Math.sin(clock * 1.3) * 2;
      target.tailYaw += Math.sin(clock * 0.9) * 3;
      target.sway += Math.sin(clock * 0.7) * 0.8;

      if (clock > nextBlink && blinkT < 0) blinkT = 0;
      let blink = 0;
      if (blinkT >= 0) {
        blinkT += dt;
        blink = blinkT < 0.07 ? blinkT / 0.07 : Math.max(0, 1 - (blinkT - 0.1) / 0.13);
        if (blinkT > 0.24) {
          blinkT = -1;
          nextBlink = clock + (Math.random() < 0.2 ? 0.14 : 2.4 + Math.random() * 3.2);
        }
      }

      // Critically damped springs: any change of mind stays smooth
      for (const k of CHANNELS) {
        const w = SPEED[k] ?? 16;
        const gap = pose[k] - target[k];
        const push = (speed[k] + w * gap) * dt;
        const fade = Math.exp(-w * dt);
        speed[k] = (speed[k] - w * push) * fade;
        pose[k] = target[k] + (gap + push) * fade;
      }
      // The eyes get there first, the head follows
      const lead = (d: number, most: number) => Math.max(-most, Math.min(most, d * 0.4));
      stage!.draw(pose, {
        blink,
        breath: Math.sin(clock * (gesture === 'doze' ? 1.2 : 1.9)),
        gazeX: lead(target.yaw - pose.yaw, 13),
        gazeY: lead(target.pitch - pose.pitch, 9),
      });

      const shown = arrived ? Math.min(1, Math.max(0, (pose.shiftX + 62) / 24)) : 0;
      canvas.style.opacity = String(shown);
      if (shadowRef.current) {
        const air = Math.min(1, pose.lift / 20);
        shadowRef.current.style.transform = `translateX(${((pose.shiftX / 100) * STAND.scale * wrap.clientHeight).toFixed(1)}px) scale(${1 - air * 0.4})`;
        shadowRef.current.style.opacity = String(shown * (1 - air * 0.55));
      }
    };

    // ── Runs only while on screen ───────────────────────────────────────
    let raf = 0;
    let last = 0;
    let onScreen = false;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      step(dt);
    };
    const wake = () => {
      const run = !!stage && onScreen && !document.hidden;
      if (run && !raf) {
        last = 0;
        raf = requestAnimationFrame(frame);
      } else if (!run && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        load();
      },
      { rootMargin: '500px 0px' },
    );
    near.observe(wrap);
    const seen = new IntersectionObserver(
      ([entry]) => {
        onScreen = entry.isIntersecting;
        inView = entry.intersectionRatio >= 0.5;
        greet();
        wake();
      },
      { threshold: [0, 0.5] },
    );
    seen.observe(wrap);
    document.addEventListener('visibilitychange', wake);

    // ── Notices controls and cards, never the pointer over blank space ──
    let noticed: Element | null = null;
    let noticeTimer = 0;
    let pointer: { x: number; y: number } | null = null;
    let farewell = 0;
    let missed = false;
    const notice = (el: Element | null, at: { x: number; y: number }, moved = false) => {
      if (el === noticed && !moved) return;
      noticed = el;
      window.clearTimeout(noticeTimer);
      noticeTimer = window.setTimeout(() => {
        const isPassport = !!el?.closest('[data-owl-show]');
        look = el ? lookPointFor(el.getBoundingClientRect(), at) : null;
        if (!el) glance = HOME;
        if (isPassport && !showing) play('present');
        if (!isPassport && gesture === 'present') gesture = null;
        if (!isPassport && queued === 'present') queued = null;
        showing = isPassport;
      }, el ? 120 : 260);
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      window.clearTimeout(farewell);
      pointer = { x: e.clientX, y: e.clientY };
      if (onScreen) {
        stir();
        notice(noticeableAt(e.target as Element), pointer);
      }
    };
    const focus = (e: FocusEvent) => {
      const el = noticeableAt(e.target as Element);
      if (!el?.matches(':focus-visible')) return;
      const r = el.getBoundingClientRect();
      notice(el, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
    };
    const gone = () => {
      pointer = null;
      notice(null, { x: 0, y: 0 });
      // Sorry to see the visitor go, but only says so once
      window.clearTimeout(farewell);
      farewell = window.setTimeout(() => {
        if (missed || !onScreen || !arrived || gesture) return;
        missed = true;
        play('sad');
      }, 900);
    };
    let scrollTimer = 0;
    const scrolled = () => {
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => {
        if (pointer && onScreen) notice(noticeableAt(document.elementFromPoint(pointer.x, pointer.y)), pointer, true);
      }, 140);
    };
    document.addEventListener('pointerover', over, { passive: true });
    document.addEventListener('focusin', focus);
    document.addEventListener('scroll', scrolled, { passive: true, capture: true });
    document.documentElement.addEventListener('pointerleave', gone);

    tapRef.current = (at) => {
      if (!arrived || !stage) return;
      const now = performance.now();
      taps = [...taps.filter((t) => now - t < TAP_MEMORY_MS), now];
      if (stir()) {
        say('Hoo? I was only resting my eyes');
        return;
      }
      if (gesture && GESTURES[gesture].locked) return;
      // From the keyboard there is no place to touch: say hello
      const zone: OwlZone | null = at ? stage.zoneAt(at.x, at.y) : null;
      const reply = zone ? owlReply(zone, taps, now) : { gesture: 'wave' as const, text: 'Hello there!' };
      play(reply.gesture);
      say(reply.text);
    };
    cheerRef.current = () => {
      if (!arrived) return;
      stir();
      play('celebrate');
      say('Hoo-ray! Thanks for sharing');
    };

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      near.disconnect();
      seen.disconnect();
      window.clearTimeout(noticeTimer);
      window.clearTimeout(scrollTimer);
      window.clearTimeout(sayTimer);
      window.clearTimeout(farewell);
      document.removeEventListener('visibilitychange', wake);
      document.removeEventListener('pointerover', over);
      document.removeEventListener('focusin', focus);
      document.removeEventListener('scroll', scrolled, { capture: true });
      document.removeEventListener('scroll', firstScroll, { capture: true });
      document.documentElement.removeEventListener('pointerleave', gone);
      tapRef.current = null;
      cheerRef.current = null;
      stage?.dispose();
    };
  }, [still]);

  if (still) {
    return (
      <div className={`relative aspect-[51/50] select-none ${className}`}>
        <img
          src="/images/sadhya-owl-still.webp"
          alt="The Sadhya owl beside the 2026 Student Passport"
          width={653}
          height={640}
          loading="lazy"
          decoding="async"
          className="h-full w-full select-none object-contain"
        />
      </div>
    );
  }

  return (
    <button
      ref={wrapRef}
      type="button"
      data-companion
      aria-label="Say hello to the Sadhya owl"
      onClick={(e) => tapRef.current?.(e.detail === 0 ? null : { x: e.clientX, y: e.clientY })}
      className={`relative block aspect-[51/50] cursor-pointer touch-manipulation select-none rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-[#8ba32b] ${className}`}
    >
      <span
        ref={shadowRef}
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[1%] left-[14%] h-[10%] w-[56%] bg-[radial-gradient(closest-side,rgba(15,23,42,0.42),rgba(15,23,42,0.16)_55%,transparent)] opacity-0 dark:bg-[radial-gradient(closest-side,rgba(0,0,0,0.85),rgba(0,0,0,0.4)_55%,transparent)]"
      />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute max-w-none opacity-0"
        style={{
          left: `${-REACH.left * 100}%`,
          top: `${-REACH.top * 100}%`,
          width: `${(1 + REACH.left + REACH.right) * 100}%`,
          height: `${(1 + REACH.top + REACH.bottom) * 100}%`,
        }}
      />
    </button>
  );
}
