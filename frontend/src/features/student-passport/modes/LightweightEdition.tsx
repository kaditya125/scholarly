import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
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
import { GATE_PAGES, GatePageId, StudentPassportSnapshot } from '../types/studentPassport.types';
import { CanopyShadowOverlay, StudyDeskBackground } from '../../../components/passport/PassportAssets';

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

/**
 * Single unified Google AI Studio-style edition (lightweight DOM/CSS/SVG + GPU 3D page flips).
 *
 * Includes ALL 16 passport views and physical effects without WebGL overhead:
 *   - Cover (pebbled cobalt leather + dot-matrix foil sheen)
 *   - Chapters 01–13 (physical center-spine folding leaf + Ch.02 interactive gatefold)
 *   - Back Cover (minimalist pebbled leather)
 *   - Closing Next-Step Card (sharp-cornered cream dot-matrix gift card)
 *   - Unified drifting dappled tree-branch canopy shadows above mat and book
 *   - Crisp responsive mobile layout (< 900px) with touch-swipe navigation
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
  const [flipState, setFlipState] = useState<{
    dir: 'forward' | 'backward';
    key: number;
  } | null>(null);
  const flipKeyRef = useRef(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const prev = prevPageRef.current;
    prevPageRef.current = page;
    if (prev === page || isMobile) return;

    // Trigger physical 3D folding leaf on any inner spread turn (Ch.01 <-> Ch.13)
    if (INNER_SPREADS.has(prev) && INNER_SPREADS.has(page)) {
      const dir = GATE_PAGES.indexOf(page) > GATE_PAGES.indexOf(prev) ? 'forward' : 'backward';
      flipKeyRef.current += 1;
      setFlipState({ dir, key: flipKeyRef.current });
      const timer = window.setTimeout(() => setFlipState(null), 700);
      return () => window.clearTimeout(timer);
    }
    setFlipState(null);
  }, [page, isMobile]);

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

  return (
    <div
      ref={scrollRef}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={`sp-stage-3d relative flex min-h-full w-full justify-center overflow-x-hidden overflow-y-auto px-4 ${
        isMobile ? 'items-start pb-24 pt-20' : 'items-center py-16'
      }`}
    >
      <StudyDeskBackground />

      <div className="sp-preserve-3d relative z-10 flex w-full items-center justify-center">
        {/* Smooth cover-open / close & spread entrance choreography */}
        <motion.div
          key={`${page}-${isMobile ? 'm' : 'd'}`}
          initial={
            isMobile
              ? { opacity: 0, y: 14, scale: 0.985 }
              : page === 'cover'
                ? { opacity: 0.9, rotateY: -14, scale: 0.96 }
                : page === 'back'
                  ? { opacity: 0.92, rotateY: 12, scale: 0.96 }
                  : page === 'end'
                    ? { opacity: 0.92, y: 10, scale: 0.975 }
                    : { opacity: 0.95, scale: 0.98 }
          }
          animate={{ opacity: 1, y: 0, rotateY: 0, scale: 1 }}
          transition={{ duration: 0.56, ease: [0.22, 1, 0.36, 1] }}
          className="sp-preserve-3d relative flex w-full items-center justify-center"
        >
          {page === 'cover' && <GateFrontCover snapshot={snapshot} onOpen={onNext} />}
          {page === 'ch01' && <GateCh01Identity snapshot={snapshot} compact={isMobile} />}
          {page === 'ch02' && (
            <GateCh02YearStamped
              snapshot={snapshot}
              wallOpen={wallOpen}
              onToggleWall={onToggleWall}
              compact={isMobile}
            />
          )}
          {page === 'ch03' && <Ch03Syllabus snapshot={snapshot} compact={isMobile} />}
          {page === 'ch04' && <Ch04Mastery snapshot={snapshot} compact={isMobile} />}
          {page === 'ch05' && <Ch05AiJourney snapshot={snapshot} compact={isMobile} />}
          {page === 'ch06' && <Ch06PracticeGround snapshot={snapshot} compact={isMobile} />}
          {page === 'ch07' && <Ch07KnowledgeLibrary snapshot={snapshot} compact={isMobile} />}
          {page === 'ch08' && <Ch08BeyondScreen snapshot={snapshot} compact={isMobile} />}
          {page === 'ch09' && <Ch09LearningRhythm snapshot={snapshot} compact={isMobile} />}
          {page === 'ch10' && <Ch10Achievements snapshot={snapshot} compact={isMobile} />}
          {page === 'ch11' && <Ch11Progress snapshot={snapshot} compact={isMobile} />}
          {page === 'ch12' && (
            <Ch12NextChapter
              snapshot={snapshot}
              pledgeStamped={pledgeStamped}
              pledgeLoading={pledgeLoading}
              onStampPledge={onStampPledge}
              compact={isMobile}
            />
          )}
          {page === 'ch13' && <Ch13FounderNote snapshot={snapshot} compact={isMobile} />}
          {page === 'back' && <GateBackCover snapshot={snapshot} />}
          {page === 'end' && (
            <ClosingNextStepCard
              snapshot={snapshot}
              onShare={onShare}
              onOpenPlan={onOpenPlan}
              compact={isMobile}
            />
          )}

          {/* Physical 3D folding paper page-flip leaf overlay (desktop Ch.01 <-> Ch.13) */}
          {!isMobile && flipState && (
            <div
              key={flipState.key}
              className="sp-preserve-3d pointer-events-none absolute inset-0 z-40 flex items-center justify-center"
              aria-hidden="true"
            >
              {/* Soft cast shadow sweeping cleanly across the book during page arc */}
              <div
                className="sp-leaf-cast-shadow pointer-events-none absolute h-[530px] w-[824px] rounded-[14px]"
                style={{
                  background:
                    flipState.dir === 'forward'
                      ? 'linear-gradient(90deg, rgba(10,14,28,0) 40%, rgba(10,14,28,0.6) 52%, rgba(10,14,28,0) 76%)'
                      : 'linear-gradient(270deg, rgba(10,14,28,0) 40%, rgba(10,14,28,0.6) 52%, rgba(10,14,28,0) 76%)',
                }}
              />
              {/* Hinged turning leaf sheet anchored precisely at center stitched spine */}
              <div
                className={`sp-preserve-3d absolute h-[530px] w-[412px] ${
                  flipState.dir === 'forward' ? 'sp-leaf-forward' : 'sp-leaf-backward'
                }`}
                style={{ left: '50%' }}
              >
                {/* Front face (cream cotton stock w/ smooth full-bleed curved highlight) */}
                <div
                  className="sp-paper-cream absolute inset-0 rounded-r-[14px] border-y border-r border-[#1f3278]/40"
                  style={{
                    backfaceVisibility: 'hidden',
                    backgroundSize: '100% 100%',
                    backgroundRepeat: 'no-repeat',
                    backgroundImage:
                      'linear-gradient(90deg, rgba(16,20,36,0.16) 0%, rgba(255,255,255,0.22) 32%, rgba(16,20,36,0.06) 100%)',
                  }}
                />
                {/* Back face (warm cream cotton stock facing opposite once rotated -180°) */}
                <div
                  className="sp-paper-cream absolute inset-0 rounded-l-[14px] border-y border-l border-[#1f3278]/40"
                  style={{
                    transform: 'rotateY(180deg)',
                    backfaceVisibility: 'hidden',
                    backgroundSize: '100% 100%',
                    backgroundRepeat: 'no-repeat',
                    backgroundImage:
                      'linear-gradient(270deg, rgba(16,20,36,0.16) 0%, rgba(255,255,255,0.2) 30%, rgba(16,20,36,0.05) 100%)',
                  }}
                />
              </div>
            </div>
          )}
        </motion.div>
      </div>

      {/* Unified drifting dappled tree-branch canopy shadow over BOTH mat and passport */}
      <div className="sp-canopy-drift pointer-events-none fixed inset-0 z-20">
        <CanopyShadowOverlay />
      </div>
    </div>
  );
};
