import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Share2,
  Printer,
  Check,
  Sparkles,
  RefreshCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { toPng } from 'html-to-image';
import { useAuth } from '../lib/AuthContext';
import { buildDemoPassport, passportApi } from '../lib/api/passport';
import type { StudentPassportData } from '../types/passport.types';
import { CanopyShadowOverlay, StudyDeskBackground } from '../components/passport/PassportAssets';
import { passportAudio } from '../components/passport/pageFlipSound';
import {
  BackCover,
  FrontCover,
  Spread01YourYear,
  Spread02WhatYouBuilt,
  Spread03HowYouStudied,
  Spread04WhatItTook,
  Spread05YourRhythm,
  Spread06ExitYear,
} from '../components/passport/PassportSpreads';
import {
  Spread04TestsDoubtsPodcasts,
  Spread06CoursesAndLearned,
} from '../components/passport/PassportSpreadsExtra';
import '../components/passport/passport.css';
import { cn } from '../lib/utils';

const TOTAL_PAGES = 10; // 0: Cover, 1..8: Spreads 01..08, 9: Back Cover
const PAGE_LABELS = ['Cover', '01', '02', '03', '04', '05', '06', '07', '08', 'Back'];
const DEFAULT_YEAR = 2026;

function loadPassportFonts() {
  if (typeof document === 'undefined') return;
  const id = 'sadhya-passport-fonts';
  if (document.getElementById(id)) return;
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href =
    'https://fonts.googleapis.com/css2?family=Anton&family=IBM+Plex+Mono:wght@400;500;600;700&family=Instrument+Serif:ital@0;1&display=swap';
  document.head.appendChild(link);
}

export default function StudyPassport({ forceDemo = false }: { forceDemo?: boolean }) {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const yearParam = Number(searchParams.get('year'));
  const year =
    Number.isInteger(yearParam) && yearParam >= 2024 && yearParam <= DEFAULT_YEAR + 1
      ? yearParam
      : DEFAULT_YEAR;

  const isPreviewMode = forceDemo || searchParams.get('preview') === 'demo';

  const [page, setPage] = useState(0);
  const [flipSeq, setFlipSeq] = useState(0);
  const [flipDir, setFlipDir] = useState<1 | -1>(1);
  const [isFlipping, setIsFlipping] = useState(false);
  const [isMuted, setIsMuted] = useState(() => passportAudio.isMuted());
  const [data, setData] = useState<StudentPassportData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [exportHint, setExportHint] = useState<string | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 760,
  }));

  const captureRef = useRef<HTMLDivElement | null>(null);
  const pointerStartX = useRef<number | null>(null);
  const flipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    loadPassportFonts();
    const prevTitle = document.title;
    document.title = `Sadhya Study Passport ${year} — Every goal, attainable.`;
    return () => {
      document.title = prevTitle;
      if (flipTimerRef.current) clearTimeout(flipTimerRef.current);
    };
  }, [year]);

  useEffect(() => {
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const fetchPassport = useCallback(
    async (refresh = false) => {
      setErrorMsg(null);
      if (isPreviewMode) {
        setData(buildDemoPassport(year, user?.displayName || undefined));
        setIsLoading(false);
        return;
      }
      if (authLoading) return;
      if (!user?.uid) {
        setData(null);
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        const res = await passportApi.get(year, refresh);
        setData(res);
      } catch (err: any) {
        setErrorMsg(err?.response?.data?.message || 'Could not load your Study Passport right now.');
        setData(null);
      } finally {
        setIsLoading(false);
      }
    },
    [authLoading, isPreviewMode, user?.displayName, user?.uid, year],
  );

  useEffect(() => {
    fetchPassport(false);
  }, [fetchPassport]);

  const goToPage = useCallback(
    (next: number) => {
      const clamped = Math.max(0, Math.min(TOTAL_PAGES - 1, next));
      if (clamped === page) return;

      const dir: 1 | -1 = clamped > page ? 1 : -1;
      const touchingCover = page === 0 || clamped === 0 || page === TOTAL_PAGES - 1 || clamped === TOTAL_PAGES - 1;

      if (touchingCover) {
        passportAudio.playCoverThud(clamped > 0 && clamped < TOTAL_PAGES - 1);
      } else {
        passportAudio.playPageFlip(dir);
      }

      setFlipDir(dir);
      setIsFlipping(true);
      setFlipSeq((s) => s + 1);
      setPage(clamped);

      if (flipTimerRef.current) clearTimeout(flipTimerRef.current);
      flipTimerRef.current = setTimeout(() => setIsFlipping(false), 580);
    },
    [page],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight') goToPage(page + 1);
      else if (e.key === 'ArrowLeft') goToPage(page - 1);
      else if (e.key === 'Home') goToPage(0);
      else if (e.key === 'End') goToPage(TOTAL_PAGES - 1);
      else if (e.key.toLowerCase() === 'm') {
        setIsMuted(passportAudio.toggleMute());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goToPage, page]);

  // Scale book smoothly so the wooden study desk props frame it harmoniously!
  const scale = useMemo(() => {
    const padX = viewport.w < 640 ? 28 : 132;
    const padY = viewport.w < 640 ? 120 : 120;
    const availW = Math.max(260, viewport.w - padX);
    const availH = Math.max(240, viewport.h - padY);
    const isCover = page === 0 || page === TOTAL_PAGES - 1;
    const logicalW = isCover ? 450 : page === 2 ? 980 : 840;
    const logicalH = 576;
    return Math.min(1.18, Math.max(0.32, Math.min(availW / logicalW, availH / logicalH)));
  }, [page, viewport.h, viewport.w]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (page !== 0 && page !== TOTAL_PAGES - 1) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -ny * 7, ry: nx * 9 });
  };

  const handleToggleMute = () => {
    const nextMuted = passportAudio.toggleMute();
    setIsMuted(nextMuted);
    if (!nextMuted) passportAudio.playPageFlip(1);
  };

  const handleExportPng = async () => {
    if (!captureRef.current || exporting) return;
    setExporting(true);
    setExportHint(null);
    try {
      const dataUrl = await toPng(captureRef.current, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: '#2c5a46',
      });
      const link = document.createElement('a');
      link.download = `sadhya-passport-${year}-${PAGE_LABELS[page].toLowerCase()}.png`;
      link.href = dataUrl;
      link.click();
      setExportHint('Saved PNG');
      setTimeout(() => setExportHint(null), 2200);
    } catch {
      setExportHint('Try Print PDF');
      setTimeout(() => setExportHint(null), 2800);
    } finally {
      setExporting(false);
    }
  };

  const handleCopyShareLink = async () => {
    try {
      const url = `${window.location.origin}${window.location.pathname}${isPreviewMode ? '?preview=demo' : ''}`;
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const togglePreviewMode = () => {
    if (forceDemo) {
      navigate('/passport');
      return;
    }
    const next = new URLSearchParams(searchParams);
    if (isPreviewMode) next.delete('preview');
    else next.set('preview', 'demo');
    setSearchParams(next, { replace: true });
    setPage(0);
  };

  const isSpreadView = page > 0 && page < TOTAL_PAGES - 1;

  const renderPage = () => {
    if (!data) return null;
    switch (page) {
      case 0:
        return (
          <FrontCover
            data={data}
            onOpen={() => goToPage(1)}
            tiltStyle={{
              transform: `perspective(1400px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              transition: tilt.rx === 0 && tilt.ry === 0 ? 'transform 0.5s ease-out' : 'transform 0.1s linear',
            }}
          />
        );
      case 1:
        return <Spread01YourYear data={data} />;
      case 2:
        return <Spread02WhatYouBuilt data={data} onOpenRoute={(href) => navigate(href)} />;
      case 3:
        return <Spread03HowYouStudied data={data} onOpenRoute={(href) => navigate(href)} />;
      case 4:
        return <Spread04TestsDoubtsPodcasts data={data} onOpenRoute={(href) => navigate(href)} />;
      case 5:
        return <Spread04WhatItTook data={data} />;
      case 6:
        return <Spread06CoursesAndLearned data={data} />;
      case 7:
        return <Spread05YourRhythm data={data} />;
      case 8:
        return <Spread06ExitYear data={data} />;
      case 9:
        return <BackCover data={data} onRestart={() => goToPage(0)} />;
      default:
        return null;
    }
  };

  return (
    <div
      className="relative w-full h-screen min-h-[580px] overflow-hidden flex flex-col justify-between text-white select-none"
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
    >
      {/* Full-Bleed Architectural 25x10 Sage Cutting Mat */}
      <StudyDeskBackground year={year} targetExam={data?.identity.targetExam || 'UPSC CSE'} />

      {/* Minimalist Top Bar (exact AI Studio reference chrome: <- left, Share pill right) */}
      <header className="passport-no-print relative z-40 flex items-center justify-between gap-2 px-4 sm:px-5 pt-4">
        <Link
          to={user ? '/dashboard' : '/'}
          aria-label={user ? 'Back to Dashboard' : 'Back Home'}
          title={user ? 'Back to Dashboard' : 'Back Home'}
          className="w-9 h-9 rounded-full bg-[#1a241d]/75 hover:bg-[#1a241d]/95 backdrop-blur-md border border-white/10 flex items-center justify-center text-white/95 transition-colors shadow-sm"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleMute}
            className="w-8 h-8 rounded-full bg-[#1a241d]/60 hover:bg-[#1a241d]/85 backdrop-blur-md border border-white/10 flex items-center justify-center text-white/85 transition-colors cursor-pointer"
            title={isMuted ? 'Unmute page-flip sounds (M)' : 'Mute page-flip sounds (M)'}
            aria-label={isMuted ? 'Unmute page-flip sounds' : 'Mute page-flip sounds'}
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5 text-white/55" /> : <Volume2 className="w-3.5 h-3.5 text-[#c8e558]" />}
          </button>

          {data && (
            <button
              type="button"
              onClick={handleExportPng}
              disabled={exporting}
              className="w-8 h-8 rounded-full bg-[#1a241d]/60 hover:bg-[#1a241d]/85 backdrop-blur-md border border-white/10 flex items-center justify-center text-white/85 transition-colors cursor-pointer disabled:opacity-50"
              title={exportHint || 'Save current page as PNG'}
              aria-label="Save PNG"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          )}

          {data && (
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="inline-flex items-center gap-1.5 px-4 h-9 rounded-full bg-[#1a241d]/80 hover:bg-[#1a241d]/95 backdrop-blur-md border border-white/12 text-[12.5px] font-medium text-white shadow-sm transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#c8e558]" /> : <Share2 className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Share'}</span>
            </button>
          )}
        </div>
      </header>

      {/* Right/Left edge minimal circular navigation arrows (exact match) */}
      {data && (
        <>
          {page > 0 && (
            <button
              type="button"
              onClick={() => goToPage(page - 1)}
              aria-label="Previous page"
              className="passport-no-print fixed left-4 top-1/2 -translate-y-1/2 z-40 w-9 h-9 rounded-full bg-[#1a241d]/75 hover:bg-[#1a241d]/95 backdrop-blur-md border border-white/10 flex items-center justify-center text-white/95 transition-colors cursor-pointer shadow-sm"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
          {page < TOTAL_PAGES - 1 && (
            <button
              type="button"
              onClick={() => goToPage(page + 1)}
              aria-label="Next page"
              className="passport-no-print fixed right-4 top-1/2 -translate-y-1/2 z-40 w-9 h-9 rounded-full bg-[#1a241d]/75 hover:bg-[#1a241d]/95 backdrop-blur-md border border-white/10 flex items-center justify-center text-white/95 transition-colors cursor-pointer shadow-sm"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </>
      )}

      {/* Center Stage: Passport Diary */}
      <main
        className="relative z-20 flex-1 flex items-center justify-center px-4"
        onPointerDown={(e) => {
          pointerStartX.current = e.clientX;
        }}
        onPointerUp={(e) => {
          if (pointerStartX.current == null) return;
          const dx = e.clientX - pointerStartX.current;
          pointerStartX.current = null;
          if (Math.abs(dx) > 65) {
            goToPage(dx < 0 ? page + 1 : page - 1);
          }
        }}
      >
        {isLoading && (
          <div className="flex flex-col items-center gap-4">
            <div className="w-[240px] h-[320px] rounded-l-[6px] rounded-r-[14px] leather-cover-cobalt flex flex-col items-center justify-center p-6 animate-pulse">
              <div className="passport-font-display text-[20px] tracking-[0.06em] foil-text uppercase">
                STAMPING {year}
              </div>
              <div className="passport-font-mono text-[8px] tracking-[0.18em] text-white/60 uppercase mt-3">
                BINDING YOUR RECORDS…
              </div>
            </div>
          </div>
        )}

        {!isLoading && errorMsg && (
          <div className="max-w-sm rounded-2xl bg-[#1e140c]/90 backdrop-blur-md border border-white/15 p-6 text-center shadow-2xl">
            <div className="passport-font-display text-[24px] tracking-[0.02em] text-white uppercase">
              Passport Unavailable
            </div>
            <p className="text-[13px] text-white/75 mt-2">{errorMsg}</p>
            <div className="flex items-center justify-center gap-2 mt-5">
              <button
                type="button"
                onClick={() => fetchPassport(true)}
                className="px-4 py-2 rounded-full bg-[#c8e558] text-[#14291f] text-[12px] font-bold cursor-pointer"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={togglePreviewMode}
                className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-white text-[12px] font-semibold cursor-pointer"
              >
                Open Sample Preview
              </button>
            </div>
          </div>
        )}

        {!isLoading && data && (
          <div
            style={{
              transform: `scale(${scale})`,
              transformOrigin: 'center center',
            }}
            className="flex items-center justify-center"
          >
            <div className="relative p-5" style={{ perspective: 2000 }}>
              <motion.div
                key={page}
                ref={captureRef}
                initial={{
                  opacity: 0.2,
                  scale: 0.985,
                  rotateY: flipDir > 0 ? 11 : -11,
                }}
                animate={{ opacity: 1, scale: 1, rotateY: 0 }}
                transition={{ duration: 0.44, ease: [0.22, 1, 0.36, 1] }}
              >
                {renderPage()}
              </motion.div>

              {/* Realistic 3D Folding Paper Leaf Sweeping Across the Spine */}
              {isFlipping && isSpreadView && (
                <div
                  key={`flip-${flipSeq}`}
                  className="pointer-events-none absolute top-[25px] left-[410px] w-[385px] h-[510px] z-50"
                  style={{ perspective: 1800 }}
                >
                  <div
                    className={cn(
                      'absolute inset-0 rounded-r-[11px] passport-paper-cream border-l border-black/15',
                      flipDir > 0 ? 'page-flip-leaf-forward' : 'page-flip-leaf-back',
                    )}
                  >
                    {/* Subtle paper crease highlight during mid-flip */}
                    <div
                      className="page-flip-shadow-sweep absolute inset-0 rounded-r-[11px]"
                      style={{
                        background:
                          'linear-gradient(90deg, rgba(15,10,5,0.22) 0%, rgba(255,255,255,0.26) 40%, rgba(15,10,5,0.16) 100%)',
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Bottom minimalist bar — keeps cutting mat serene and clear */}
      <footer className="passport-no-print relative z-40 flex items-center justify-between gap-3 px-4 sm:px-5 pb-3.5">
        <div className="flex items-center gap-2">
          {(user || forceDemo) && (
            <button
              type="button"
              onClick={togglePreviewMode}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#1a241d]/55 hover:bg-[#1a241d]/80 backdrop-blur-md border border-white/10 passport-font-mono text-[9px] font-semibold uppercase tracking-[0.08em] text-white/80 transition-colors cursor-pointer"
            >
              <Sparkles className="w-2.5 h-2.5 text-[#c8e558]" />
              <span>{isPreviewMode ? 'Sample · Switch Live' : 'Live · Preview Sample'}</span>
            </button>
          )}
          {data && !isPreviewMode && (
            <button
              type="button"
              onClick={() => fetchPassport(true)}
              className="p-1.5 rounded-full bg-[#1a241d]/55 hover:bg-[#1a241d]/80 border border-white/10 text-white/75 cursor-pointer"
              title="Refresh data"
              aria-label="Refresh data"
            >
              <RefreshCw className={cn('w-3 h-3', isLoading && 'animate-spin')} />
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="hidden sm:inline-flex p-1.5 rounded-full bg-[#1a241d]/55 hover:bg-[#1a241d]/80 border border-white/10 text-white/75 cursor-pointer"
            title="Print / Save PDF"
            aria-label="Print passport"
          >
            <Printer className="w-3 h-3" />
          </button>
        </div>

        {data && (
          <nav
            aria-label="Passport pages"
            className="flex items-center gap-0.5 px-2 py-1 rounded-full bg-[#1a241d]/60 backdrop-blur-md border border-white/10 shadow-sm overflow-x-auto max-w-full"
          >
            {PAGE_LABELS.map((label, idx) => {
              const active = page === idx;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => goToPage(idx)}
                  className={cn(
                    'px-2 py-0.5 rounded-full passport-font-mono text-[9.5px] font-semibold tracking-[0.04em] transition-all cursor-pointer whitespace-nowrap',
                    active
                      ? 'bg-white/95 text-[#17281e]'
                      : 'text-white/70 hover:text-white hover:bg-white/10',
                  )}
                >
                  {label}
                </button>
              );
            })}
          </nav>
        )}

        <span className="hidden sm:inline passport-font-mono text-[10px] font-medium tracking-[0.04em] text-white/75 shrink-0">
          sadhya.app/passport
        </span>
      </footer>

      {/* Sunlit dappled tree-branch shadows falling ACROSS both the green cutting mat AND the passport book! */}
      <CanopyShadowOverlay />
    </div>
  );
}
