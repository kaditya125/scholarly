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
    from: GatePageId;
    to: GatePageId;
    dir: 'forward' | 'backward';
    key: number;
  } | null>(null);
  const [instantInkPage, setInstantInkPage] = useState<GatePageId | null>(null);
  const flipKeyRef = useRef(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const prev = prevPageRef.current;
    prevPageRef.current = page;
    if (prev === page || isMobile) return;

    // Trigger physical 3D dual-sided REAL CONTENT page turn on any inner spread (Ch.01 <-> Ch.13)
    if (INNER_SPREADS.has(prev) && INNER_SPREADS.has(page)) {
      const dir = GATE_PAGES.indexOf(page) > GATE_PAGES.indexOf(prev) ? 'forward' : 'backward';
      flipKeyRef.current += 1;
      setInstantInkPage(page);
      setFlipState({ from: prev, to: page, dir, key: flipKeyRef.current });
      const timer = window.setTimeout(() => setFlipState(null), 780);
      return () => window.clearTimeout(timer);
    }
    setInstantInkPage(null);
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

  const renderSpread = (id: GatePageId, allowWall = false) => {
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
        {/* Dual-sided real-content 3D page turn (desktop Ch.01 <-> Ch.13) */}
        {!isMobile && flipState ? (
          <div
            key={flipState.key}
            data-flipping="true"
            className="sp-preserve-3d relative flex h-[534px] w-[828px] items-center justify-center"
            aria-hidden="true"
          >
            {/* Stationary LEFT half underneath: outgoing left (forward) OR incoming left (backward) */}
            <div
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
              style={{ clipPath: 'inset(0 50% 0 0)' }}
            >
              {renderSpread(flipState.dir === 'forward' ? flipState.from : flipState.to, false)}
            </div>

            {/* Stationary RIGHT half underneath: incoming right (forward) OR outgoing right (backward) */}
            <div
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
              style={{ clipPath: 'inset(0 0 0 50%)' }}
            >
              {renderSpread(flipState.dir === 'forward' ? flipState.to : flipState.from, false)}
            </div>

            {/* Soft moving cast shadow sweeping cleanly across the open book */}
            <div
              className="sp-leaf-cast-shadow pointer-events-none absolute h-[534px] w-[828px] rounded-[14px]"
              style={{
                zIndex: 35,
                background:
                  flipState.dir === 'forward'
                    ? 'linear-gradient(90deg, rgba(10,14,28,0) 36%, rgba(10,14,28,0.42) 50%, rgba(10,14,28,0) 76%)'
                    : 'linear-gradient(270deg, rgba(10,14,28,0) 36%, rgba(10,14,28,0.42) 50%, rgba(10,14,28,0) 76%)',
              }}
            />

            {/* Hinged 3D turning leaf carrying ACTUAL rendered right/left pages on front & back */}
            <div
              className={`sp-preserve-3d absolute h-[534px] w-[414px] ${
                flipState.dir === 'forward' ? 'sp-leaf-forward' : 'sp-leaf-backward'
              }`}
              style={{ left: '50%', zIndex: 40 }}
            >
              {/* Front face (visible when leaf sits on RIGHT side: 0deg → -90deg) */}
              <div
                className="absolute inset-0 overflow-hidden rounded-r-[14px]"
                style={{ backfaceVisibility: 'hidden' }}
              >
                <div className="pointer-events-none absolute left-[-414px] top-0 h-[534px] w-[828px]">
                  {renderSpread(flipState.dir === 'forward' ? flipState.from : flipState.to, false)}
                </div>
                {/* Curved paper lighting sheen across turning page */}
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(90deg, rgba(12,18,34,0.22) 0%, rgba(255,255,255,0.12) 26%, rgba(12,18,34,0.08) 100%)',
                  }}
                />
              </div>

              {/* Back face (visible once rotated past -90deg toward LEFT side) */}
              <div
                className="absolute inset-0 overflow-hidden rounded-l-[14px]"
                style={{
                  transform: 'rotateY(180deg)',
                  backfaceVisibility: 'hidden',
                }}
              >
                <div className="pointer-events-none absolute left-0 top-0 h-[534px] w-[828px]">
                  {renderSpread(flipState.dir === 'forward' ? flipState.to : flipState.from, false)}
                </div>
                {/* Curved paper lighting sheen across landed page */}
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(270deg, rgba(12,18,34,0.22) 0%, rgba(255,255,255,0.12) 26%, rgba(12,18,34,0.08) 100%)',
                  }}
                />
              </div>
            </div>
          </div>
        ) : (
          <motion.div
            key={`${page}-${isMobile ? 'm' : 'd'}`}
            data-instant-ink={instantInkPage === page ? 'true' : undefined}
            initial={
              isMobile
                ? { opacity: 0, y: 14, scale: 0.985 }
                : page === 'cover'
                  ? { opacity: 0.9, rotateY: -14, scale: 0.96 }
                  : page === 'back'
                    ? { opacity: 0.92, rotateY: 12, scale: 0.96 }
                    : page === 'end'
                      ? { opacity: 0.92, y: 10, scale: 0.975 }
                      : { opacity: 1, scale: 1 }
            }
            animate={{ opacity: 1, y: 0, rotateY: 0, scale: 1 }}
            transition={{ duration: page === 'cover' || page === 'back' || isMobile ? 0.56 : 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="sp-preserve-3d relative flex w-full items-center justify-center"
          >
            {renderSpread(page, true)}
          </motion.div>
        )}
      </div>

      {/* Unified live swaying botanical tree-branch canopy shadow over BOTH mat and passport */}
      <div className="pointer-events-none fixed inset-0 z-20">
        <CanopyShadowOverlay />
      </div>
    </div>
  );
};
