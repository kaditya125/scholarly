import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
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
import { PassportShareModal } from './components/PassportShareModal';
import { PassportExportModal } from './export/PassportExportModal';
import {
  GATE_PAGES,
  GATE_PAGE_LABELS,
  GATE_PAGE_TITLES,
  GatePageId,
  StudentPassportSnapshot,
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
 * Complete 16-view physical hardcover passport:
 *   - Cover (pebbled cobalt leather + mouse-tracking 3D tilt + dot-matrix foil sheen)
 *   - Chapters 01–13 (recessed inside a continuous cobalt hardcover with raised spine,
 *     waxed-linen stitches, arched page curvature & dual-sided turning leaves)
 *   - Back Cover (minimalist pebbled leather)
 *   - Closing Next-Step Card (dot-matrix gift + actions)
 *   - Real revocable public sharing (/passport/shared/:token) & PDF/Video exports
 */
export const PassportExperience: React.FC<PassportExperienceProps> = ({ forceDemo = false }) => {
  useLoadSelfHostedFonts();
  const navigate = useNavigate();
  const { token: sharedToken } = useParams<{ token?: string }>();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();

  const yearParam = Number(searchParams.get('year')) || 2026;
  const demoFlag = !sharedToken && (forceDemo || searchParams.get('preview') === 'demo');
  const initialPageParam = searchParams.get('page') as GatePageId | null;

  // Read-only public share state (when opened via /passport/shared/:token)
  const [sharedSnapshot, setSharedSnapshot] = useState<StudentPassportSnapshot | null>(null);
  const [sharedLoading, setSharedLoading] = useState<boolean>(Boolean(sharedToken));
  const [sharedError, setSharedError] = useState<string | null>(null);

  useEffect(() => {
    if (!sharedToken) {
      setSharedSnapshot(null);
      setSharedLoading(false);
      setSharedError(null);
      return;
    }
    let cancelled = false;
    setSharedLoading(true);
    setSharedError(null);
    studentPassportApi
      .getPublicShared(sharedToken)
      .then((data) => {
        if (!cancelled) setSharedSnapshot(data);
      })
      .catch(() => {
        if (!cancelled) {
          setSharedError('This shared passport link is invalid, expired, or has been revoked by its owner.');
        }
      })
      .finally(() => {
        if (!cancelled) setSharedLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sharedToken]);

  const hookState = useStudentPassport({
    year: yearParam,
    forceDemo: sharedToken ? true : demoFlag,
    userId: sharedToken ? null : (user?.uid ?? null),
    userName: sharedToken ? null : (user?.displayName ?? null),
  });

  const isPublicShare = Boolean(sharedToken);
  const snapshot = isPublicShare ? sharedSnapshot : hookState.snapshot;
  const loading = isPublicShare ? sharedLoading : hookState.loading;
  const error = isPublicShare ? sharedError : hookState.error;
  const refreshing = isPublicShare ? false : hookState.refreshing;
  const isDemo = isPublicShare ? false : hookState.isDemo;
  const refresh = hookState.refresh;
  const switchToDemo = hookState.switchToDemo;
  const switchToLive = hookState.switchToLive;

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
  const [pledgeStamped, setPledgeStamped] = useState<boolean>(false);
  const [pledgeLoading, setPledgeLoading] = useState<boolean>(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<'video' | 'pdf'>('video');

  const navRef = useRef<HTMLElement>(null);
  const navigatingBackRef = useRef(false);
  const closingWallTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (closingWallTimerRef.current != null) window.clearTimeout(closingWallTimerRef.current);
    };
  }, []);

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
      if (closingWallTimerRef.current != null) {
        window.clearTimeout(closingWallTimerRef.current);
        closingWallTimerRef.current = null;
      }

      const executeTurn = () => {
        if (page === 'cover' || target === 'cover' || page === 'back' || target === 'back') {
          passportAudio.playCoverThud(page === 'cover' || target === 'back');
        } else {
          passportAudio.playPageFlip(GATE_PAGES.indexOf(target) > pageIdx ? 1 : -1);
        }
        setPage(target);
      };

      // If turning away from Ch.02 while the Study Wall gatefold is open, fold it shut first!
      if (page === 'ch02' && wallOpen && target !== 'ch02') {
        passportAudio.playPageFlip(-1);
        setWallOpen(false);
        closingWallTimerRef.current = window.setTimeout(() => {
          closingWallTimerRef.current = null;
          executeTurn();
        }, 420);
        return;
      }

      if (target !== 'ch02') setWallOpen(false);
      executeTurn();
    },
    [page, pageIdx, wallOpen],
  );

  const goNext = useCallback(() => {
    if (pageIdx < GATE_PAGES.length - 1) goToPage(GATE_PAGES[pageIdx + 1]);
  }, [pageIdx, goToPage]);

  const goPrev = useCallback(() => {
    if (pageIdx > 0) goToPage(GATE_PAGES[pageIdx - 1]);
  }, [pageIdx, goToPage]);

  const toggleWall = useCallback(() => {
    if (closingWallTimerRef.current != null) {
      window.clearTimeout(closingWallTimerRef.current);
      closingWallTimerRef.current = null;
    }
    passportAudio.playPageFlip(wallOpen ? -1 : 1);
    setWallOpen((w) => !w);
  }, [wallOpen]);

  /**
   * Reliable Back navigation:
   *   - Returns to the actual previous in-app route when React Router history exists.
   *   - Falls back cleanly to /dashboard (signed in) or / (public/preview direct entry).
   *   - Guards against accidental double navigation.
   */
  const handleBack = useCallback(() => {
    if (navigatingBackRef.current) return;
    navigatingBackRef.current = true;
    const historyIdx = typeof window !== 'undefined' ? (window.history.state as { idx?: number } | null)?.idx : null;
    if (typeof historyIdx === 'number' && historyIdx > 0) {
      navigate(-1);
    } else if (user) {
      navigate('/dashboard');
    } else {
      navigate('/');
    }
    window.setTimeout(() => {
      navigatingBackRef.current = false;
    }, 600);
  }, [navigate, user]);

  const handleStampPledge = useCallback(async () => {
    if (pledgeStamped || pledgeLoading || isPublicShare) return;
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
  }, [isDemo, isPublicShare, pledgeLoading, pledgeStamped, yearParam]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    passportAudio.setMuted(next);
  };

  const openShareModal = useCallback(() => {
    setExportOpen(false);
    setShareOpen(true);
  }, []);

  const openDownloadModal = useCallback((fmt: 'video' | 'pdf' = 'video') => {
    setShareOpen(false);
    setExportFormat(fmt);
    setExportOpen(true);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);

      if (e.key === 'Escape') {
        if (shareOpen) {
          setShareOpen(false);
          return;
        }
        if (exportOpen) {
          setExportOpen(false);
          return;
        }
        return;
      }

      if (shareOpen || exportOpen || inInput) return;

      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        handleBack();
      } else if (e.key === 'ArrowRight') {
        goNext();
      } else if (e.key === 'ArrowLeft') {
        goPrev();
      } else if (e.key.toLowerCase() === 'm') {
        toggleMute();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (loading) {
    return (
      <div className="sp-cutting-mat flex h-dvh w-screen flex-col items-center justify-center px-6 text-center text-white">
        <Loader2 className="h-7 w-7 animate-spin text-white/85 shrink-0" />
        <p className="sp-font-mono mt-3 max-w-xs text-[11px] uppercase tracking-[0.16em] text-white/90">
          Preparing your {yearParam} Student Passport…
        </p>
      </div>
    );
  }

  if (error || !snapshot) {
    return (
      <div className="sp-cutting-mat flex h-dvh w-screen flex-col items-center justify-center px-6 text-center text-white">
        <p className="sp-font-serif text-2xl">
          {isPublicShare ? 'Shared Passport Unavailable' : 'Could not open your Student Passport'}
        </p>
        <p className="mt-2 max-w-md text-sm text-white/75">{error || 'No snapshot available.'}</p>
        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-xs font-semibold text-white backdrop-blur-md hover:bg-white/25"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Go Back
          </button>
          {!isPublicShare && (
            <>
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
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[#38684c] text-white">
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
        onShare={openShareModal}
        onOpenPlan={() => navigate(user ? '/plan' : '/signup')}
      />

      {/* Minimal Top Toolbar — sits cleanly above the top cutting-mat ruler line */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between px-3 py-2.5 sm:px-5">
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Go back"
            title="Back (Alt+←)"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-[#1a1b20]/80 text-white backdrop-blur-md transition hover:bg-[#1a1b20]"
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
          {isPublicShare && (
            <span className="sp-font-mono rounded-full border border-white/15 bg-[#1a1b20]/78 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.12em] text-[#65b99b] backdrop-blur-md">
              SHARED
            </span>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute page-flip audio' : 'Mute page-flip audio'}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-[#1a1b20]/80 text-white backdrop-blur-md transition hover:bg-[#1a1b20]"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5 text-white/65" /> : <Volume2 className="h-3.5 w-3.5 text-[#c8e558]" />}
          </button>
          {!isDemo && !isPublicShare && (
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={refreshing}
              aria-label="Refresh annual snapshot"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-[#1a1b20]/80 text-white backdrop-blur-md transition hover:bg-[#1a1b20] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          )}
          <button
            type="button"
            onClick={() => openDownloadModal('video')}
            aria-label="Download passport"
            className="sp-font-sans inline-flex h-8 items-center gap-1.5 rounded-full border border-white/15 bg-[#1a1b20]/80 px-2.5 text-[11.5px] font-semibold text-white backdrop-blur-md transition hover:bg-[#1a1b20] sm:px-3"
          >
            <Download className="h-3.5 w-3.5 text-[#c8e558]" />
            <span className="hidden sm:inline">Download</span>
          </button>
          <button
            type="button"
            onClick={openShareModal}
            aria-label="Share passport"
            className="sp-font-sans inline-flex h-8 items-center gap-1.5 rounded-full border border-white/15 bg-[#1a1b20]/80 px-2.5 text-[11.5px] font-semibold text-white backdrop-blur-md transition hover:bg-[#1a1b20] sm:px-3"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Share</span>
          </button>
        </div>
      </div>

      {/* Side Chevrons — positioned clearly INSIDE left/right rulers so all 4 scales remain unobstructed */}
      {pageIdx > 0 && (
        <button
          type="button"
          onClick={goPrev}
          aria-label="Previous spread"
          className="fixed left-14 top-1/2 z-30 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-[#1a1b20]/76 text-white backdrop-blur-md transition hover:scale-105 hover:bg-[#1a1b20] md:flex lg:left-[60px]"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      )}
      {pageIdx < GATE_PAGES.length - 1 && (
        <button
          type="button"
          onClick={goNext}
          aria-label="Next spread"
          className="fixed right-14 top-1/2 z-30 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-[#1a1b20]/76 text-white backdrop-blur-md transition hover:scale-105 hover:bg-[#1a1b20] md:flex lg:right-[60px]"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      )}

      {/* Subtle bottom scrim on mobile */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 h-16 bg-gradient-to-t from-[#1a3326]/70 to-transparent md:hidden" />

      {/* Quiet Responsive Bottom Scrubber — sits cleanly below the bottom cutting-mat ruler line */}
      <div className="pointer-events-none fixed inset-x-0 bottom-2.5 z-30 flex items-center justify-center gap-2 px-3 sm:justify-between sm:px-5">
        <div className="pointer-events-auto hidden items-center gap-2 lg:flex">
          {isDemo ? (
            <button
              type="button"
              onClick={user ? switchToLive : undefined}
              className="sp-font-mono rounded-full border border-white/15 bg-[#1a1b20]/78 px-3 py-1 text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#c8e558] backdrop-blur-md"
            >
              SAMPLE{user ? ' · SWITCH LIVE' : ''}
            </button>
          ) : isPublicShare ? (
            <span className="sp-font-mono rounded-full border border-white/15 bg-[#1a1b20]/72 px-3 py-1 text-[9.5px] font-semibold uppercase tracking-[0.1em] text-[#65b99b] backdrop-blur-md">
              READ-ONLY SHARE
            </span>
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
            className="flex max-w-[calc(100vw-6.5rem)] items-center gap-0.5 overflow-x-auto rounded-full border border-white/15 bg-[#1a1b20]/78 p-1 backdrop-blur-md sm:max-w-[72vw] md:max-w-none"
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

      {/* Share & Export Modals */}
      <PassportShareModal
        open={shareOpen}
        snapshot={snapshot}
        isDemo={isDemo}
        isPublicShare={isPublicShare}
        onClose={() => setShareOpen(false)}
        onOpenDownloadVideo={() => openDownloadModal('video')}
      />

      <PassportExportModal
        open={exportOpen}
        initialFormat={exportFormat}
        snapshot={snapshot}
        pledgeStamped={pledgeStamped}
        onClose={() => setExportOpen(false)}
      />
    </div>
  );
};

export default PassportExperience;
