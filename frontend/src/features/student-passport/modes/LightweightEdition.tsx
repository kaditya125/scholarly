import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { toCanvas } from 'html-to-image';
import { GateCh01Identity, GateCh02YearStamped, GateFrontCover } from '../chapters/GateChapters';
import {
  Ch03Syllabus,
  Ch04Mastery,
  Ch05AiJourney,
  Ch06PracticeGround,
  Ch07KnowledgeLibrary,
} from '../chapters/Chapters03to07';
import {
  Ch08BeyondScreen,
  Ch09LearningRhythm,
  Ch10Achievements,
  Ch11Progress,
  Ch12NextChapter,
  Ch13FounderNote,
} from '../chapters/Chapters08to13';
import { ClosingNextStepCard, GateBackCover } from '../chapters/ClosingViews';
import { BookCoverTransition, CoverTransitionMode } from '../components/BookCoverTransition';
import {
  GATEFOLD_PANEL_W,
  HARDCOVER_OPEN_H,
  HARDCOVER_OPEN_W,
  HARDCOVER_PAD_X,
  HARDCOVER_PAD_Y,
  SPREAD_PAGE_H,
  SPREAD_PAGE_W,
} from '../chapters/HardcoverShell';
import { GATE_PAGES, GatePageId, StudentPassportSnapshot } from '../types/studentPassport.types';
import { CanopyShadowOverlay, StudyDeskBackground } from '../../../components/passport/PassportAssets';
import { loadSelfHostedFontEmbedCSS } from '../utils/fontEmbed';
import {
  renderCurvedTurnFrame,
  TURN_CANVAS_H,
  TURN_CANVAS_W,
  TURN_PAD_X,
  TURN_PAD_Y,
} from '../utils/curvedPageTurn';

const INNER_SPREADS: ReadonlySet<GatePageId> = new Set([
  'ch01',
  'ch02',
  'ch03',
  'ch04',
  'ch05',
  'ch06',
  'ch07',
  'ch08',
  'ch09',
  'ch10',
  'ch11',
  'ch12',
  'ch13',
]);

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Computes a crisp responsive scale strictly for the physical book stage (never the whole app,
 * toolbar, bottom navigation, or cutting mat). Guarantees the entire open hardcover diary stays
 * centered inside the cutting mat and clear of all four measurement scales at every desktop size.
 */
function usePassportBookScale(page: GatePageId, wallOpen: boolean, isMobile: boolean): number {
  const [vp, setVp] = useState<{ w: number; h: number }>(() =>
    typeof window !== 'undefined'
      ? { w: window.innerWidth, h: window.innerHeight }
      : { w: 1440, h: 900 },
  );

  useEffect(() => {
    const onResize = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (isMobile) return 1;

  let bookW = HARDCOVER_OPEN_W;
  let bookH = HARDCOVER_OPEN_H;
  if (page === 'cover') {
    bookW = 423;
    bookH = 548;
  } else if (page === 'back') {
    bookW = 423;
    bookH = 548;
  } else if (page === 'end') {
    bookW = 860;
    bookH = 548;
  } else if (page === 'ch02' && wallOpen) {
    bookW = HARDCOVER_OPEN_W + GATEFOLD_PANEL_W - 11;
    bookH = HARDCOVER_OPEN_H;
  }

  const availW = Math.max(360, vp.w - 236);
  const availH = Math.max(320, vp.h - 196);
  // Reserve horizontal clearance so popped right-edge vinyl stickers clear side chevrons even at 1024x768
  const effectiveW = page === 'cover' || page === 'back' || page === 'end' ? bookW : Math.max(bookW, HARDCOVER_OPEN_W + 136);
  const raw = Math.min(availW / effectiveW, availH / bookH);
  return Number(Math.max(0.58, Math.min(1.18, raw)).toFixed(3));
}

export interface LightweightEditionProps {
  snapshot: StudentPassportSnapshot;
  page: GatePageId;
  wallOpen: boolean;
  isMobile: boolean;
  pledgeStamped: boolean;
  pledgeLoading: boolean;
  onNext: () => void;
  onPrev: () => void;
  onToggleWall: () => void;
  onStampPledge: () => void;
  onShare: () => void;
  onOpenPlan: () => void;
}

interface ActiveCurvedTurn {
  from: GatePageId;
  to: GatePageId;
  dir: 'forward' | 'backward';
  mode: 'animate' | 'drag';
  key: number;
}

/**
 * Single unified Google AI Studio-style edition (lightweight DOM/CSS/Canvas — zero WebGL).
 *
 * Physical realism upgrades:
 *   - Neutral bright midday diagonal sunlight coming from upper-left
 *   - Continuous cobalt-indigo real macro-photographed leather hardcover when open & closed
 *   - 32-strip curved-paper mesh canvas page turn (corner lift -> C-arch bend -> spine roll -> settle)
 *   - Interactive outer page corner peel + pointer drag scrubbing (forward & reverse)
 *   - Physical hardcover opening (`cover -> ch01`) & closing (`ch13 -> back`) hinge sequences
 *   - Preserves `Ch.02` Study Wall gatefold, `prefers-reduced-motion`, and mobile touch-swipes
 */
export const LightweightEdition: React.FC<LightweightEditionProps> = ({
  snapshot,
  page,
  wallOpen,
  isMobile,
  pledgeStamped,
  pledgeLoading,
  onNext,
  onPrev,
  onToggleWall,
  onStampPledge,
  onShare,
  onOpenPlan,
}) => {
  const prevPageRef = useRef<GatePageId>(page);
  const [curvedTurn, setCurvedTurn] = useState<ActiveCurvedTurn | null>(null);
  const [cssFlipFallback, setCssFlipFallback] = useState<{
    from: GatePageId;
    to: GatePageId;
    dir: 'forward' | 'backward';
    key: number;
  } | null>(null);
  const [coverAnim, setCoverAnim] = useState<{
    mode: CoverTransitionMode;
    key: number;
  } | null>(null);
  const [instantInkPage, setInstantInkPage] = useState<GatePageId | null>(null);
  const [hoverCorner, setHoverCorner] = useState<'left' | 'right' | null>(null);

  // Offscreen high-res spread canvas cache for zero-latency 60fps curved-paper page turns
  const spreadCanvasesRef = useRef<Map<GatePageId, HTMLCanvasElement>>(new Map());
  const warmStageRef = useRef<HTMLDivElement | null>(null);
  const [warmTarget, setWarmTarget] = useState<GatePageId | null>(null);
  const warmBusyRef = useRef(false);

  const turnCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const animKeyRef = useRef(0);
  const dragRef = useRef<{
    active: boolean;
    dir: 'forward' | 'backward';
    startX: number;
    moved: boolean;
    progress: number;
    targetPage: GatePageId;
  } | null>(null);
  const suppressClickUntilRef = useRef(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const bookScale = usePassportBookScale(page, wallOpen, isMobile);

  // Clear cached canvases whenever underlying snapshot identity/pledge changes
  useEffect(() => {
    spreadCanvasesRef.current.clear();
  }, [snapshot.identity.userId, snapshot.year, pledgeStamped]);

  const renderSpread = useCallback(
    (id: GatePageId, allowWall = false) => {
      switch (id) {
        case 'cover':
          return <GateFrontCover snapshot={snapshot} onOpen={onNext} />;
        case 'ch01':
          return <GateCh01Identity snapshot={snapshot} compact={isMobile} />;
        case 'ch02':
          return (
            <GateCh02YearStamped
              snapshot={snapshot}
              wallOpen={allowWall ? wallOpen : false}
              onToggleWall={onToggleWall}
              compact={isMobile}
            />
          );
        case 'ch03':
          return <Ch03Syllabus snapshot={snapshot} compact={isMobile} />;
        case 'ch04':
          return <Ch04Mastery snapshot={snapshot} compact={isMobile} />;
        case 'ch05':
          return <Ch05AiJourney snapshot={snapshot} compact={isMobile} />;
        case 'ch06':
          return <Ch06PracticeGround snapshot={snapshot} compact={isMobile} />;
        case 'ch07':
          return <Ch07KnowledgeLibrary snapshot={snapshot} compact={isMobile} />;
        case 'ch08':
          return <Ch08BeyondScreen snapshot={snapshot} compact={isMobile} />;
        case 'ch09':
          return <Ch09LearningRhythm snapshot={snapshot} compact={isMobile} />;
        case 'ch10':
          return <Ch10Achievements snapshot={snapshot} compact={isMobile} />;
        case 'ch11':
          return <Ch11Progress snapshot={snapshot} compact={isMobile} />;
        case 'ch12':
          return (
            <Ch12NextChapter
              snapshot={snapshot}
              pledgeStamped={pledgeStamped}
              pledgeLoading={pledgeLoading}
              onStampPledge={onStampPledge}
              compact={isMobile}
            />
          );
        case 'ch13':
          return <Ch13FounderNote snapshot={snapshot} compact={isMobile} />;
        case 'back':
          return <GateBackCover snapshot={snapshot} />;
        case 'end':
          return (
            <ClosingNextStepCard
              snapshot={snapshot}
              onShare={onShare}
              onOpenPlan={onOpenPlan}
              compact={isMobile}
            />
          );
      }
    },
    [
      isMobile,
      onNext,
      onOpenPlan,
      onShare,
      onStampPledge,
      onToggleWall,
      pledgeLoading,
      pledgeStamped,
      snapshot,
      wallOpen,
    ],
  );

  // Expose a clean canvas capture helper so QA or warmers can trigger deterministic capture
  const capturePageToCache = useCallback(async (id: GatePageId): Promise<HTMLCanvasElement | null> => {
    if (isMobile || !INNER_SPREADS.has(id)) return null;
    const cached = spreadCanvasesRef.current.get(id);
    if (cached) return cached;
    if (warmBusyRef.current) return null;
    warmBusyRef.current = true;
    try {
      setWarmTarget(id);
      await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
      await new Promise((r) => window.setTimeout(r, 40));
      const el = warmStageRef.current?.firstElementChild as HTMLElement | null;
      if (!el) return null;
      const fontEmbedCSS = await loadSelfHostedFontEmbedCSS();
      const canvas = await toCanvas(el, {
        fontEmbedCSS,
        skipFonts: !fontEmbedCSS,
        cacheBust: false,
        pixelRatio: 1.5,
      });
      spreadCanvasesRef.current.set(id, canvas);
      return canvas;
    } catch {
      return null;
    } finally {
      setWarmTarget(null);
      warmBusyRef.current = false;
    }
  }, [isMobile]);

  // Idle background warmer for current spread + immediate neighbors so clicks flip instantly at 60fps
  useEffect(() => {
    if (isMobile || prefersReducedMotion() || curvedTurn || cssFlipFallback || coverAnim) return;
    const idx = GATE_PAGES.indexOf(page);
    const candidates: GatePageId[] = [page];
    if (idx + 1 < GATE_PAGES.length) candidates.push(GATE_PAGES[idx + 1]);
    if (idx - 1 >= 0) candidates.push(GATE_PAGES[idx - 1]);
    const nextToWarm = candidates.find((c) => INNER_SPREADS.has(c) && !spreadCanvasesRef.current.has(c));
    if (!nextToWarm) return;

    const timer = window.setTimeout(() => {
      void capturePageToCache(nextToWarm);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [page, isMobile, curvedTurn, cssFlipFallback, coverAnim, capturePageToCache]);

  const stopRaf = useCallback(() => {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => () => stopRaf(), [stopRaf]);

  const drawCanvasAt = useCallback((turn: ActiveCurvedTurn, p: number) => {
    const canvas = turnCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rightId = turn.dir === 'forward' ? turn.from : turn.to;
    const leftId = turn.dir === 'forward' ? turn.to : turn.from;
    const rightC = spreadCanvasesRef.current.get(rightId);
    const leftC = spreadCanvasesRef.current.get(leftId);
    if (!rightC || !leftC) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(TURN_CANVAS_W * dpr) || canvas.height !== Math.round(TURN_CANVAS_H * dpr)) {
      canvas.width = Math.round(TURN_CANVAS_W * dpr);
      canvas.height = Math.round(TURN_CANVAS_H * dpr);
    }
    renderCurvedTurnFrame({
      ctx,
      rightSpreadCanvas: rightC,
      leftSpreadCanvas: leftC,
      progress: p,
      dpr,
    });
  }, []);

  // Animate `curvedTurn` from `startP` -> `endP` via rAF (also used when releasing a pointer drag!)
  const runCurvedAnimation = useCallback(
    (turn: ActiveCurvedTurn, startP: number, endP: number, durationMs: number, onComplete: () => void) => {
      stopRaf();
      const startTime = performance.now();
      const tick = (now: number) => {
        const elapsed = now - startTime;
        const frac = Math.min(1, elapsed / Math.max(1, durationMs));
        const p = startP + (endP - startP) * frac;
        drawCanvasAt(turn, p);
        if (frac < 1) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
          onComplete();
        }
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [drawCanvasAt, stopRaf],
  );

  // Trigger page turn or physical hardcover open/close on `page` prop changes
  useEffect(() => {
    const prev = prevPageRef.current;
    prevPageRef.current = page;
    if (prev === page || isMobile || prefersReducedMotion()) return;

    stopRaf();
    setHoverCorner(null);

    // 1. Bidirectional physical front & back hardcover hinge transitions (423x548 <-> 846x548)
    let coverMode: CoverTransitionMode | null = null;
    if (prev === 'cover' && page === 'ch01') coverMode = 'open-front';
    else if (prev === 'ch01' && page === 'cover') coverMode = 'close-front';
    else if (prev === 'ch13' && page === 'back') coverMode = 'close-back';
    else if (prev === 'back' && page === 'ch13') coverMode = 'open-back';

    if (coverMode) {
      animKeyRef.current += 1;
      setCurvedTurn(null);
      setCssFlipFallback(null);
      if (coverMode === 'open-front') setInstantInkPage('ch01');
      else if (coverMode === 'open-back') setInstantInkPage('ch13');
      setCoverAnim({ mode: coverMode, key: animKeyRef.current });
      const t = window.setTimeout(() => setCoverAnim(null), 960);
      return () => window.clearTimeout(t);
    }

    // 3. Inner spread -> Inner spread: curved-paper 32-strip mesh when both canvases are cached!
    if (INNER_SPREADS.has(prev) && INNER_SPREADS.has(page)) {
      const dir = GATE_PAGES.indexOf(page) > GATE_PAGES.indexOf(prev) ? 'forward' : 'backward';
      animKeyRef.current += 1;
      setCoverAnim(null);
      setInstantInkPage(page);

      const hasBoth = spreadCanvasesRef.current.has(prev) && spreadCanvasesRef.current.has(page);
      if (hasBoth) {
        const turn: ActiveCurvedTurn = { from: prev, to: page, dir, mode: 'animate', key: animKeyRef.current };
        setCssFlipFallback(null);
        setCurvedTurn(turn);
        // Let the <canvas> mount on the next frame, then animate 0->1 (forward) or 1->0 (backward)
        const kick = requestAnimationFrame(() => {
          const startP = dir === 'forward' ? 0 : 1;
          const endP = dir === 'forward' ? 1 : 0;
          drawCanvasAt(turn, startP);
          runCurvedAnimation(turn, startP, endP, 860, () => setCurvedTurn(null));
        });
        return () => cancelAnimationFrame(kick);
      }

      // Cold-cache graceful CSS dual-sided fallback
      setCurvedTurn(null);
      setCssFlipFallback({ from: prev, to: page, dir, key: animKeyRef.current });
      const timer = window.setTimeout(() => setCssFlipFallback(null), 780);
      return () => window.clearTimeout(timer);
    }

    setCoverAnim(null);
    setCurvedTurn(null);
    setCssFlipFallback(null);
    setInstantInkPage(null);
  }, [page, isMobile, drawCanvasAt, runCurvedAnimation, stopRaf]);

  // Interactive corner drag scrubbing (desktop inner spreads)
  const startCornerDrag = (dir: 'forward' | 'backward', e: React.PointerEvent<HTMLDivElement>) => {
    if (isMobile || prefersReducedMotion() || curvedTurn || cssFlipFallback || coverAnim) return;
    if (dir === 'forward' && !INNER_SPREADS.has(GATE_PAGES[GATE_PAGES.indexOf(page) + 1])) return;
    if (dir === 'backward' && !INNER_SPREADS.has(GATE_PAGES[GATE_PAGES.indexOf(page) - 1])) return;

    const targetPage = GATE_PAGES[GATE_PAGES.indexOf(page) + (dir === 'forward' ? 1 : -1)];
    const hasBoth = spreadCanvasesRef.current.has(page) && spreadCanvasesRef.current.has(targetPage);
    if (!hasBoth) return; // Plain click still fires normal navigation!

    e.currentTarget.setPointerCapture(e.pointerId);
    animKeyRef.current += 1;
    const turn: ActiveCurvedTurn = { from: page, to: targetPage, dir, mode: 'drag', key: animKeyRef.current };
    dragRef.current = {
      active: true,
      dir,
      startX: e.clientX,
      moved: false,
      progress: dir === 'forward' ? 0.04 : 0.96,
      targetPage,
    };
    setCurvedTurn(turn);
    requestAnimationFrame(() => drawCanvasAt(turn, dragRef.current?.progress ?? 0));
  };

  const moveCornerDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d?.active || !curvedTurn) return;
    const span = 340 * bookScale;
    const dx = e.clientX - d.startX;
    if (Math.abs(dx) > 5) d.moved = true;
    const p =
      d.dir === 'forward'
        ? Math.max(0.01, Math.min(0.99, -dx / span))
        : Math.max(0.01, Math.min(0.99, 1 - dx / span));
    d.progress = p;
    drawCanvasAt(curvedTurn, p);
  };

  const endCornerDrag = () => {
    const d = dragRef.current;
    if (!d?.active || !curvedTurn) return;
    d.active = false;
    if (d.moved) suppressClickUntilRef.current = performance.now() + 350;
    const turn = curvedTurn;
    const p = d.progress;
    const commit = d.moved ? (d.dir === 'forward' ? p > 0.24 : p < 0.76) : true;

    if (commit) {
      const endP = d.dir === 'forward' ? 1 : 0;
      const ms = Math.max(240, Math.round(Math.abs(endP - p) * 680));
      runCurvedAnimation(turn, p, endP, ms, () => {
        prevPageRef.current = d.targetPage;
        setInstantInkPage(d.targetPage);
        setCurvedTurn(null);
        if (d.dir === 'forward') onNext();
        else onPrev();
      });
    } else {
      const endP = d.dir === 'forward' ? 0 : 1;
      const ms = Math.max(180, Math.round(Math.abs(endP - p) * 420));
      runCurvedAnimation(turn, p, endP, ms, () => setCurvedTurn(null));
    }
    dragRef.current = null;
  };

  // Expose debug helper on window exclusively for headless QA curve-stage capture (non-intrusive!)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const win = window as any;
    win.__sadhyaPassportQA = {
      async showCurvedStage(from: GatePageId, to: GatePageId, progress: number) {
        const dir = GATE_PAGES.indexOf(to) >= GATE_PAGES.indexOf(from) ? 'forward' : 'backward';
        await capturePageToCache(from);
        await capturePageToCache(to);
        stopRaf();
        animKeyRef.current += 1;
        const turn: ActiveCurvedTurn = { from, to, dir, mode: 'drag', key: animKeyRef.current };
        setCoverAnim(null);
        setCssFlipFallback(null);
        setCurvedTurn(turn);
        await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
        drawCanvasAt(turn, progress);
      },
      async showCoverStage(mode: CoverTransitionMode, timeMs: number) {
        stopRaf();
        animKeyRef.current += 1;
        setCurvedTurn(null);
        setCssFlipFallback(null);
        setCoverAnim({ mode, key: animKeyRef.current });
        await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
        const root = document.querySelector(`[data-cover-anim="${mode}"]`);
        if (root) {
          for (const a of root.getAnimations({ subtree: true })) {
            a.pause();
            a.currentTime = timeMs;
          }
        }
      },
      clearQA() {
        stopRaf();
        setCurvedTurn(null);
        setCoverAnim(null);
      },
    };
    return () => {
      delete win.__sadhyaPassportQA;
    };
  }, [capturePageToCache, drawCanvasAt, stopRaf]);

  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isMobile && scrollRef.current) {
      scrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [page, isMobile]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isMobile || e.touches.length !== 1) return;
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isMobile || !touchStartRef.current || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx < 0) onNext();
      else onPrev();
    }
  };

  const pageIdx = GATE_PAGES.indexOf(page);
  const canPeelRight =
    !isMobile &&
    INNER_SPREADS.has(page) &&
    !(page === 'ch02' && wallOpen) &&
    pageIdx < GATE_PAGES.length - 1 &&
    !curvedTurn &&
    !cssFlipFallback &&
    !coverAnim;
  const canPeelLeft =
    !isMobile &&
    INNER_SPREADS.has(page) &&
    pageIdx > 0 &&
    !curvedTurn &&
    !cssFlipFallback &&
    !coverAnim;

  return (
    <div
      ref={scrollRef}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={`sp-stage-3d relative flex h-full w-full justify-center overflow-x-hidden px-4 ${
        isMobile ? 'items-start overflow-y-auto pb-24 pt-20' : 'items-center overflow-hidden pb-[66px] pt-[70px]'
      }`}
    >
      <StudyDeskBackground />

      {/* Book-only responsive scaler (toolbar, cutting mat & bottom nav remain 1:1 native px) */}
      <div
        className="sp-preserve-3d relative z-10 flex items-center justify-center transition-transform duration-300 ease-out"
        style={isMobile ? undefined : { transform: `scale(${bookScale})`, transformOrigin: 'center center' }}
        data-book-scale={bookScale}
      >
        {/* 1. Bidirectional physical hardcover opening / closing hinge sequences */}
        {!isMobile && coverAnim ? (
          <BookCoverTransition
            key={coverAnim.key}
            mode={coverAnim.mode}
            snapshot={snapshot}
            innerSpread={renderSpread(
              coverAnim.mode === 'open-front' || coverAnim.mode === 'close-front' ? 'ch01' : 'ch13',
              false,
            )}
          />
        ) : !isMobile && curvedTurn ? (
          /* 2. Physically articulated 32-strip curved-paper turn over stationary cobalt hardcover */
          <div
            data-flipping="true"
            data-curved-turn="true"
            className="sp-preserve-3d relative flex items-center justify-center"
            style={{ width: HARDCOVER_OPEN_W, height: HARDCOVER_OPEN_H }}
            aria-hidden="true"
          >
            {/* Stationary LEFT half underneath */}
            <div
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
              style={{ clipPath: 'inset(0 50% 0 0)' }}
            >
              {renderSpread(curvedTurn.dir === 'forward' ? curvedTurn.from : curvedTurn.to, false)}
            </div>
            {/* Stationary RIGHT half underneath */}
            <div
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
              style={{ clipPath: 'inset(0 0 0 50%)' }}
            >
              {renderSpread(curvedTurn.dir === 'forward' ? curvedTurn.to : curvedTurn.from, false)}
            </div>
            {/* Curved-paper mesh canvas extending cleanly above/below book well so arches never clip */}
            <canvas
              ref={turnCanvasRef}
              className="pointer-events-none absolute"
              style={{
                left: HARDCOVER_PAD_X - TURN_PAD_X,
                top: HARDCOVER_PAD_Y - TURN_PAD_Y,
                width: TURN_CANVAS_W,
                height: TURN_CANVAS_H,
                zIndex: 45,
              }}
            />
          </div>
        ) : !isMobile && cssFlipFallback ? (
          /* 3. Cold-cache graceful CSS dual-sided fallback */
          <div
            key={cssFlipFallback.key}
            data-flipping="true"
            className="sp-preserve-3d relative flex items-center justify-center"
            style={{ width: HARDCOVER_OPEN_W, height: HARDCOVER_OPEN_H }}
            aria-hidden="true"
          >
            <div
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
              style={{ clipPath: 'inset(0 50% 0 0)' }}
            >
              {renderSpread(cssFlipFallback.dir === 'forward' ? cssFlipFallback.from : cssFlipFallback.to, false)}
            </div>
            <div
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
              style={{ clipPath: 'inset(0 0 0 50%)' }}
            >
              {renderSpread(cssFlipFallback.dir === 'forward' ? cssFlipFallback.to : cssFlipFallback.from, false)}
            </div>
            <div
              className="sp-leaf-cast-shadow pointer-events-none absolute rounded-[10px]"
              style={{
                left: HARDCOVER_PAD_X,
                top: HARDCOVER_PAD_Y,
                width: SPREAD_PAGE_W * 2,
                height: SPREAD_PAGE_H,
                zIndex: 35,
                background:
                  cssFlipFallback.dir === 'forward'
                    ? 'linear-gradient(90deg, rgba(10,14,28,0) 36%, rgba(10,14,28,0.44) 50%, rgba(10,14,28,0) 76%)'
                    : 'linear-gradient(270deg, rgba(10,14,28,0) 36%, rgba(10,14,28,0.44) 50%, rgba(10,14,28,0) 76%)',
              }}
            />
            <div
              className={`sp-preserve-3d absolute ${
                cssFlipFallback.dir === 'forward' ? 'sp-leaf-forward' : 'sp-leaf-backward'
              }`}
              style={{
                left: HARDCOVER_PAD_X + SPREAD_PAGE_W,
                top: HARDCOVER_PAD_Y,
                width: SPREAD_PAGE_W,
                height: SPREAD_PAGE_H,
                zIndex: 40,
              }}
            >
              <div
                className="absolute inset-0 overflow-hidden rounded-r-[10px] border-r-[2px] border-[#dfd6c2]"
                style={{ backfaceVisibility: 'hidden' }}
              >
                <div
                  className="pointer-events-none absolute"
                  style={{
                    left: -(HARDCOVER_PAD_X + SPREAD_PAGE_W),
                    top: -HARDCOVER_PAD_Y,
                    width: HARDCOVER_OPEN_W,
                    height: HARDCOVER_OPEN_H,
                  }}
                >
                  {renderSpread(cssFlipFallback.dir === 'forward' ? cssFlipFallback.from : cssFlipFallback.to, false)}
                </div>
              </div>
              <div
                className="absolute inset-0 overflow-hidden rounded-l-[10px] border-l-[2px] border-[#dfd6c2]"
                style={{ transform: 'rotateY(180deg)', backfaceVisibility: 'hidden' }}
              >
                <div
                  className="pointer-events-none absolute"
                  style={{
                    left: -HARDCOVER_PAD_X,
                    top: -HARDCOVER_PAD_Y,
                    width: HARDCOVER_OPEN_W,
                    height: HARDCOVER_OPEN_H,
                  }}
                >
                  {renderSpread(cssFlipFallback.dir === 'forward' ? cssFlipFallback.to : cssFlipFallback.from, false)}
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* 4. Resting interactive spread + clickable/draggable bottom outer corners */
          <motion.div
            key={`${page}-${isMobile ? 'm' : 'd'}`}
            data-instant-ink={instantInkPage === page ? 'true' : undefined}
            initial={
              isMobile
                ? { opacity: 0, y: 14, scale: 0.985 }
                : page === 'end'
                  ? { opacity: 0.94, y: 10, scale: 0.98 }
                  : { opacity: 1, scale: 1 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: isMobile ? 0.5 : 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="sp-preserve-3d relative flex items-center justify-center"
          >
            {renderSpread(page, true)}

            {/* Right outer page-corner click/drag zone (forward turn) */}
            {canPeelRight && (
              <div
                role="button"
                tabIndex={-1}
                aria-label="Turn to next page"
                title="Click or drag corner to turn page"
                onMouseEnter={() => setHoverCorner('right')}
                onMouseLeave={() => setHoverCorner(null)}
                onPointerDown={(e) => startCornerDrag('forward', e)}
                onPointerMove={moveCornerDrag}
                onPointerUp={endCornerDrag}
                onClick={() => {
                  if (!dragRef.current && performance.now() > suppressClickUntilRef.current) onNext();
                }}
                className="absolute bottom-[9px] right-[11px] z-30 h-[72px] w-[72px] cursor-grab rounded-br-[10px] active:cursor-grabbing"
              >
                <span
                  className="sp-corner-peel-right pointer-events-none block h-full w-full rounded-br-[10px]"
                  style={{
                    opacity: hoverCorner === 'right' ? 0.9 : 0,
                    transform: hoverCorner === 'right' ? 'scale(0.64)' : 'scale(0.28)',
                  }}
                />
              </div>
            )}

            {/* Left outer page-corner click/drag zone (backward turn) */}
            {canPeelLeft && (
              <div
                role="button"
                tabIndex={-1}
                aria-label="Turn to previous page"
                title="Click or drag corner to turn back"
                onMouseEnter={() => setHoverCorner('left')}
                onMouseLeave={() => setHoverCorner(null)}
                onPointerDown={(e) => startCornerDrag('backward', e)}
                onPointerMove={moveCornerDrag}
                onPointerUp={endCornerDrag}
                onClick={() => {
                  if (!dragRef.current && performance.now() > suppressClickUntilRef.current) onPrev();
                }}
                className="absolute bottom-[9px] left-[11px] z-30 h-[72px] w-[72px] cursor-grab rounded-bl-[10px] active:cursor-grabbing"
              >
                <span
                  className="sp-corner-peel-left pointer-events-none block h-full w-full rounded-bl-[10px]"
                  style={{
                    opacity: hoverCorner === 'left' ? 0.9 : 0,
                    transform: hoverCorner === 'left' ? 'scale(0.64)' : 'scale(0.28)',
                  }}
                />
              </div>
            )}
          </motion.div>
        )}
      </div>

      {/* Unified live swaying botanical tree-branch canopy shadow over BOTH mat and passport */}
      <div className="pointer-events-none fixed inset-0 z-20">
        <CanopyShadowOverlay />
      </div>

      {/* Offscreen canvas cache warmer (captures resting spreads with zero flicker) */}
      {warmTarget &&
        createPortal(
          <div
            ref={warmStageRef}
            data-flipping="true"
            aria-hidden="true"
            style={{
              position: 'fixed',
              left: '-14000px',
              top: 0,
              pointerEvents: 'none',
              width: HARDCOVER_OPEN_W,
              height: HARDCOVER_OPEN_H,
              zIndex: -1,
            }}
          >
            {renderSpread(warmTarget, false)}
          </div>,
          document.body,
        )}
    </div>
  );
};
