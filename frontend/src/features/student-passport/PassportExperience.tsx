import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
  Share2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAuth } from '../../lib/AuthContext';
import { passportAudio } from '../../components/passport/pageFlipSound';
import { useStudentPassport } from './hooks/useStudentPassport';
import { LightweightEdition } from './modes/LightweightEdition';
import { studentPassportApi } from './services/passportApi';
import {
  GATE_PAGES,
  GATE_PAGE_LABELS,
  GATE_PAGE_TITLES,
  GatePageId,
} from './types/studentPassport.types';
import './passport-gate.css';

const MOBILE_BREAKPOINT = 900;

function useLoadSelfHostedFonts() {
  useEffect(() => {
    if (typeof document === 'undefined' || !document.fonts) return;
    // Self-hosted SIL OFL fonts under /fonts/*.woff2 — zero Google Fonts requests!
    void Promise.allSettled([
      document.fonts.load('400 40px "Anton"'),
      document.fonts.load('400 32px "Instrument Serif"'),
      document.fonts.load('italic 400 32px "Instrument Serif"'),
      document.fonts.load('600 18px "IBM Plex Mono"'),
      document.fonts.load('700 18px "Inter"'),
      document.fonts.load('700 36px "Caveat"'),
    ]);
  }, []);
}

export interface PassportExperienceProps {
  forceDemo?: boolean;
}

/**
 * Sadhya Student Passport — Single Unified Google AI Studio-Style Experience.
 *
 * No mode toggle switch (mirrors AI Studio directly): ultra-lightweight DOM/CSS/SVG
 * with full GPU-accelerated 3D perspective cover swing, folding paper page-flip leaf,
 * hinged Ch.02 interactive gatefold, drifting dappled canopy shadows, self-hosted fonts,
 * and synthesized Web Audio foley — with zero WebGL bundle weight.
 *
 * Complete 16-view Sadhya Student Passport experience:
 *   - Cover (Physical pebbled cobalt leather)
 *   - Chapters 01–13 (Identity, Year Stamped, Syllabus, Mastery, AI Journey,
 *     Practice Ground, Knowledge Library, Audio/Podcasts, Learning Rhythm,
 *     Achievements, Progress, Next Chapter/Pledge, Note From the Founder)
 *   - Back Cover (Minimalist pebbled leather)
 *   - Closing Next-Step Card (Dot-matrix gift + actions)
 */
export const PassportExperience: React.FC<PassportExperienceProps> = ({ forceDemo = false }) => {
  useLoadSelfHostedFonts();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();

  const yearParam = Number(searchParams.get('year')) || 2026;
  const demoFlag = forceDemo || searchParams.get('preview') === 'demo';
  const initialPageParam = searchParams.get('page') as GatePageId | null;

  const {
    snapshot,
    loading,
    error,
    refreshing,
    isDemo,
    refresh,
    switchToDemo,
    switchToLive,
  } = useStudentPassport({
    year: yearParam,
    forceDemo: demoFlag,
    userId: user?.uid ?? null,
    userName: user?.displayName ?? null,
  });

  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < MOBILE_BREAKPOINT : false,
  );
  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const [page, setPage] = useState<GatePageId>(() =>
    initialPageParam && GATE_PAGES.includes(initialPageParam) ? initialPageParam : 'cover',
  );
  const [wallOpen, setWallOpen] = useState(false);
  const [muted, setMuted] = useState<boolean>(() => passportAudio.isMuted());
  const [copied, setCopied] = useState(false);
  const [pledgeStamped, setPledgeStamped] = useState<boolean>(false);
  const [pledgeLoading, setPledgeLoading] = useState<boolean>(false);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setPledgeStamped(Boolean(snapshot?.pledge?.stamped));
  }, [snapshot?.year, snapshot?.identity.userId, snapshot?.pledge?.stamped]);

  useEffect(() => {
    const activeBtn = navRef.current?.querySelector<HTMLButtonElement>('[aria-current="page"]');
    activeBtn?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [page]);

  const pageIdx = GATE_PAGES.indexOf(page);

  const goToPage = useCallback(
    (target: GatePageId) => {
      if (target === page) return;
      if (page === 'cover' || target === 'cover' || page === 'back' || target === 'back') {
        passportAudio.playCoverThud(page === 'cover' || target === 'back');
      } else {
        passportAudio.playPageFlip(GATE_PAGES.indexOf(target) > pageIdx ? 1 : -1);
      }
      if (target !== 'ch02') setWallOpen(false);
      setPage(target);
    },
    [page, pageIdx],
  );

  const goNext = useCallback(() => {
    if (pageIdx < GATE_PAGES.length - 1) goToPage(GATE_PAGES[pageIdx + 1]);
  }, [pageIdx, goToPage]);

  const goPrev = useCallback(() => {
    if (pageIdx > 0) goToPage(GATE_PAGES[pageIdx - 1]);
  }, [pageIdx, goToPage]);

  const toggleWall = useCallback(() => {
    passportAudio.playPageFlip(wallOpen ? -1 : 1);
    setWallOpen((w) => !w);
  }, [wallOpen]);

  const handleStampPledge = useCallback(async () => {
    if (pledgeStamped || pledgeLoading) return;
    if (isDemo) {
      passportAudio.playInkStamp();
      setPledgeStamped(true);
      return;
    }
    setPledgeLoading(true);
    try {
      await studentPassportApi.stampPledge(yearParam);
      passportAudio.playInkStamp();
      setPledgeStamped(true);
    } catch {
      // Leave unstamped so the student can retry if the network request fails
    } finally {
      setPledgeLoading(false);
    }
  }, [isDemo, pledgeLoading, pledgeStamped, yearParam]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    passportAudio.setMuted(next);
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') goNext();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key.toLowerCase() === 'm') toggleMute();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (loading) {
    return (
      <div className="sp-cutting-mat flex h-screen w-screen flex-col items-center justify-center text-white">
        <Loader2 className="h-7 w-7 animate-spin text-white/85" />
        <p className="sp-font-mono mt-3 text-[11px] uppercase tracking-[0.18em] text-white/80">
          Preparing your {yearParam} Student Passport…
        </p>
      </div>
    );
  }

  if (error || !snapshot) {
    return (
      <div className="sp-cutting-mat flex h-screen w-screen flex-col items-center justify-center px-6 text-center text-white">
        <p className="sp-font-serif text-2xl">Could not open your Student Passport</p>
        <p className="mt-2 max-w-md text-sm text-white/75">{error || 'No snapshot available.'}</p>
        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            onClick={() => void refresh()}
            className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-xs font-semibold text-white backdrop-blur-md hover:bg-white/25"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </button>
          <button
            type="button"
            onClick={switchToDemo}
            className="rounded-full bg-[#1a1b20] px-4 py-2 text-xs font-semibold text-white hover:bg-black"
          >
            Open Sample Preview
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#38684c] text-white">
      <LightweightEdition
        snapshot={snapshot}
        page={page}
        wallOpen={wallOpen}
        isMobile={isMobile}
        pledgeStamped={pledgeStamped}
        pledgeLoading={pledgeLoading}
        onNext={goNext}
        onPrev={goPrev}
        onToggleWall={toggleWall}
        onStampPledge={() => void handleStampPledge()}
        onShare={() => void handleShare()}
        onOpenPlan={() => navigate('/plan')}
      />

      {/* Minimal Google AI Studio Chrome: circular Back, Share pill + discreet Sound toggle */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between px-4 py-3.5 sm:px-6">
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            aria-label="Back to Sadhya Dashboard"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#1a1b20]/74 text-white backdrop-blur-md transition hover:bg-[#1a1b20]"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          {isDemo && (
            <button
              type="button"
              onClick={user ? switchToLive : undefined}
              className="sp-font-mono rounded-full border border-white/15 bg-[#1a1b20]/78 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.12em] text-[#c8e558] backdrop-blur-md lg:hidden"
            >
              SAMPLE
            </button>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute page-flip audio' : 'Mute page-flip audio'}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#1a1b20]/74 text-white backdrop-blur-md transition hover:bg-[#1a1b20]"
          >
            {muted ? <VolumeX className="h-4 w-4 text-white/65" /> : <Volume2 className="h-4 w-4 text-[#c8e558]" />}
          </button>
          {!isDemo && (
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={refreshing}
              aria-label="Refresh annual snapshot"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#1a1b20]/74 text-white backdrop-blur-md transition hover:bg-[#1a1b20] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleShare()}
            className="sp-font-sans inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-[#1a1b20]/78 px-3.5 text-[12px] font-semibold text-white backdrop-blur-md transition hover:bg-[#1a1b20]"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#c8e558]" /> : <Share2 className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copied' : 'Share'}</span>
          </button>
        </div>
      </div>

      {/* Side Chevrons (desktop/tablet only — never overlap mobile content) */}
      {pageIdx > 0 && (
        <button
          type="button"
          onClick={goPrev}
          aria-label="Previous spread"
          className="fixed left-3 top-1/2 z-30 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-[#1a1b20]/74 text-white backdrop-blur-md transition hover:scale-105 hover:bg-[#1a1b20] sm:left-5 md:flex"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      )}
      {pageIdx < GATE_PAGES.length - 1 && (
        <button
          type="button"
          onClick={goNext}
          aria-label="Next spread"
          className="fixed right-3 top-1/2 z-30 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-[#1a1b20]/74 text-white backdrop-blur-md transition hover:scale-105 hover:bg-[#1a1b20] sm:right-5 md:flex"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      )}

      {/* Subtle bottom scrim on mobile */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 h-16 bg-gradient-to-t from-[#1a3326]/70 to-transparent md:hidden" />

      {/* Quiet Responsive Bottom Scrubber (16 views w/ mobile Prev/Next + auto-centered scroll) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-3.5 z-30 flex items-center justify-center gap-2 px-3 sm:justify-between sm:px-6">
        <div className="pointer-events-auto hidden items-center gap-2 lg:flex">
          {isDemo ? (
            <button
              type="button"
              onClick={user ? switchToLive : undefined}
              className="sp-font-mono rounded-full border border-white/15 bg-[#1a1b20]/78 px-3 py-1 text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#c8e558] backdrop-blur-md"
            >
              SAMPLE{user ? ' · SWITCH LIVE' : ''}
            </button>
          ) : (
            <span className="sp-font-mono rounded-full border border-white/15 bg-[#1a1b20]/72 px-3 py-1 text-[9.5px] font-semibold uppercase tracking-[0.1em] text-white/80 backdrop-blur-md">
              {snapshot.meta.snapshotHit ? 'SNAPSHOT' : 'FRESH BUILD'} · v{snapshot.schemaVersion ?? 2}
            </span>
          )}
        </div>

        <div className="pointer-events-auto flex max-w-full items-center gap-1.5">
          <button
            type="button"
            onClick={goPrev}
            disabled={pageIdx === 0}
            aria-label="Previous spread"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#1a1b20]/78 text-white backdrop-blur-md transition disabled:opacity-35 md:hidden"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <nav
            ref={navRef}
            aria-label="Passport spreads"
            className="flex max-w-[calc(100vw-6.5rem)] items-center gap-0.5 overflow-x-auto rounded-full border border-white/15 bg-[#1a1b20]/76 p-1 backdrop-blur-md sm:max-w-[72vw] md:max-w-none"
            style={{ scrollbarWidth: 'none' }}
          >
            {GATE_PAGES.map((p) => {
              const active = p === page;
              return (
                <button
                  key={p}
                  type="button"
                  title={GATE_PAGE_TITLES[p]}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => goToPage(p)}
                  className={`sp-font-mono shrink-0 rounded-full px-2 py-1 text-[9.5px] font-semibold tracking-[0.04em] transition sm:px-2.5 ${
                    active ? 'bg-white text-[#1a1b20]' : 'text-white/75 hover:text-white'
                  }`}
                >
                  {GATE_PAGE_LABELS[p]}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={goNext}
            disabled={pageIdx === GATE_PAGES.length - 1}
            aria-label="Next spread"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#1a1b20]/78 text-white backdrop-blur-md transition disabled:opacity-35 md:hidden"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <span className="sp-font-mono hidden text-[10px] font-semibold tracking-[0.1em] text-white/70 lg:inline">
          sadhya.app/passport
        </span>
      </div>
    </div>
  );
};

export default PassportExperience;
