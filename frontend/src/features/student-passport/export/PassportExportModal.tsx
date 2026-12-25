import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toCanvas, toJpeg } from 'html-to-image';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileText,
  Film,
  Loader2,
  X,
} from 'lucide-react';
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
import {
  GATE_PAGES,
  GATE_PAGE_TITLES,
  GatePageId,
  StudentPassportSnapshot,
} from '../types/studentPassport.types';
import { buildPdfFromJpegPages, dataUrlToBytes, PdfJpegPage } from './passportPdfBuilder';
import { loadSelfHostedFontEmbedCSS } from '../utils/fontEmbed';
import {
  CapturedVideoSlide,
  detectSupportedVideoFormat,
  renderPassportVideo,
} from './passportVideoExporter';

export interface PassportExportModalProps {
  open: boolean;
  initialFormat?: 'video' | 'pdf';
  snapshot: StudentPassportSnapshot;
  pledgeStamped: boolean;
  onClose: () => void;
}

const VIDEO_CHAPTER_IDS: readonly GatePageId[] = [
  'cover',
  'ch01',
  'ch02',
  'ch05',
  'ch06',
  'ch08',
  'ch10',
  'ch11',
  'ch13',
  'end',
];

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function waitPaintFrames(count = 3): Promise<void> {
  return new Promise((resolve) => {
    const step = (n: number) => {
      if (n <= 0) resolve();
      else requestAnimationFrame(() => step(n - 1));
    };
    step(count);
  });
}

export const PassportExportModal: React.FC<PassportExportModalProps> = ({
  open,
  initialFormat = 'video',
  snapshot,
  pledgeStamped,
  onClose,
}) => {
  const [format, setFormat] = useState<'video' | 'pdf'>(initialFormat);
  const [phase, setPhase] = useState<'idle' | 'working' | 'done' | 'error'>('idle');
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [stagePage, setStagePage] = useState<GatePageId | null>(null);
  const [lastDownload, setLastDownload] = useState<{ blob: Blob; filename: string; extLabel: string } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const videoFormat = useMemo(() => detectSupportedVideoFormat(), []);

  useEffect(() => {
    if (open) {
      setFormat(initialFormat);
      if (phase === 'done' || phase === 'error') {
        setPhase('idle');
        setProgress(0);
        setStatusText('');
        setErrorMsg(null);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialFormat]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const renderStageNode = useCallback(
    (id: GatePageId) => {
      const noop = () => {};
      switch (id) {
        case 'cover':
          return <GateFrontCover snapshot={snapshot} onOpen={noop} />;
        case 'ch01':
          return <GateCh01Identity snapshot={snapshot} />;
        case 'ch02':
          return <GateCh02YearStamped snapshot={snapshot} wallOpen={false} onToggleWall={noop} />;
        case 'ch03':
          return <Ch03Syllabus snapshot={snapshot} />;
        case 'ch04':
          return <Ch04Mastery snapshot={snapshot} />;
        case 'ch05':
          return <Ch05AiJourney snapshot={snapshot} />;
        case 'ch06':
          return <Ch06PracticeGround snapshot={snapshot} />;
        case 'ch07':
          return <Ch07KnowledgeLibrary snapshot={snapshot} />;
        case 'ch08':
          return <Ch08BeyondScreen snapshot={snapshot} />;
        case 'ch09':
          return <Ch09LearningRhythm snapshot={snapshot} />;
        case 'ch10':
          return <Ch10Achievements snapshot={snapshot} />;
        case 'ch11':
          return <Ch11Progress snapshot={snapshot} />;
        case 'ch12':
          return (
            <Ch12NextChapter
              snapshot={snapshot}
              pledgeStamped={pledgeStamped}
              pledgeLoading={false}
              onStampPledge={noop}
            />
          );
        case 'ch13':
          return <Ch13FounderNote snapshot={snapshot} />;
        case 'back':
          return <GateBackCover snapshot={snapshot} />;
        case 'end':
          return <ClosingNextStepCard snapshot={snapshot} onShare={noop} onOpenPlan={noop} />;
      }
    },
    [pledgeStamped, snapshot],
  );

  const captureCurrentStage = async <T extends 'jpeg' | 'canvas'>(
    mode: T,
    fontEmbedCSS: string,
  ): Promise<T extends 'jpeg' ? PdfJpegPage : HTMLCanvasElement> => {
    await waitPaintFrames(3);
    await new Promise((r) => window.setTimeout(r, 40));
    const el = stageRef.current?.firstElementChild as HTMLElement | null;
    if (!el) throw new Error('Offscreen export frame failed to mount.');

    const commonOpts = {
      fontEmbedCSS,
      skipFonts: !fontEmbedCSS,
      cacheBust: false,
      backgroundColor: '#38684c',
    };

    if (mode === 'jpeg') {
      const dataUrl = await toJpeg(el, {
        ...commonOpts,
        pixelRatio: 2,
        quality: 0.92,
      });
      const bytes = dataUrlToBytes(dataUrl);
      // Measure rendered pixel dimensions via Image decode
      const img = await new Promise<HTMLImageElement>((res, rej) => {
        const im = new Image();
        im.onload = () => res(im);
        im.onerror = () => rej(new Error('Could not decode exported JPEG frame.'));
        im.src = dataUrl;
      });
      return {
        jpegBytes: bytes,
        pixelWidth: img.naturalWidth,
        pixelHeight: img.naturalHeight,
      } as any;
    }

    const canvas = await toCanvas(el, {
      ...commonOpts,
      pixelRatio: 1.5,
    });
    return canvas as any;
  };

  const handleStartExport = async () => {
    if (phase === 'working') return;
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;

    setPhase('working');
    setProgress(2);
    setStatusText('Loading typography & preparing passport…');
    setErrorMsg(null);
    setLastDownload(null);

    try {
      // Bound wait so offline/blocked external font tags never stall exports
      if (typeof document !== 'undefined' && document.fonts) {
        await Promise.race([
          document.fonts.ready,
          new Promise((r) => window.setTimeout(r, 800)),
        ]);
      }
      const fontEmbedCSS = await loadSelfHostedFontEmbedCSS();

      const safeSlug = snapshot.identity.firstName.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'student';

      if (format === 'pdf') {
        const pages: PdfJpegPage[] = [];
        for (let i = 0; i < GATE_PAGES.length; i += 1) {
          if (ac.signal.aborted) throw new Error('Export cancelled.');
          const id = GATE_PAGES[i];
          setStatusText(`Capturing ${GATE_PAGE_TITLES[id]} (${i + 1}/${GATE_PAGES.length})…`);
          setProgress(Math.round(((i + 0.3) / GATE_PAGES.length) * 88));
          setStagePage(id);
          await waitPaintFrames(3);
          const page = await captureCurrentStage('jpeg', fontEmbedCSS);
          pages.push(page);
        }
        setStagePage(null);
        setStatusText('Assembling 16-page PDF document…');
        setProgress(95);
        const pdfBlob = buildPdfFromJpegPages(pages);
        const filename = `sadhya-student-passport-${safeSlug}-${snapshot.year}.pdf`;
        triggerBlobDownload(pdfBlob, filename);
        setLastDownload({ blob: pdfBlob, filename, extLabel: 'PDF · 16 pages' });
        setProgress(100);
        setStatusText('PDF passport downloaded!');
        setPhase('done');
        return;
      }

      // Animated Video export
      if (!videoFormat) {
        throw new Error(
          'Your browser does not support in-browser video encoding (MediaRecorder). Try downloading the 16-page PDF instead, or open in Chrome/Edge/Safari.',
        );
      }

      const slides: CapturedVideoSlide[] = [];
      for (let i = 0; i < VIDEO_CHAPTER_IDS.length; i += 1) {
        if (ac.signal.aborted) throw new Error('Export cancelled.');
        const id = VIDEO_CHAPTER_IDS[i];
        setStatusText(`Rendering ${GATE_PAGE_TITLES[id]} (${i + 1}/${VIDEO_CHAPTER_IDS.length})…`);
        setProgress(Math.round(((i + 0.25) / VIDEO_CHAPTER_IDS.length) * 45));
        setStagePage(id);
        await waitPaintFrames(3);
        const canvas = await captureCurrentStage('canvas', fontEmbedCSS);
        slides.push({
          id,
          label: GATE_PAGE_TITLES[id],
          canvas,
          kind: id === 'cover' ? 'cover' : id === 'end' ? 'end' : 'spread',
        });
      }
      setStagePage(null);

      const blob = await renderPassportVideo({
        slides,
        studentLabel: snapshot.identity.displayName,
        year: snapshot.year,
        format: videoFormat,
        signal: ac.signal,
        onProgress: (pct, stage) => {
          setProgress(45 + Math.round(pct * 0.55));
          setStatusText(stage);
        },
      });

      const filename = `sadhya-student-passport-${safeSlug}-${snapshot.year}.${videoFormat.extension}`;
      triggerBlobDownload(blob, filename);
      setLastDownload({ blob, filename, extLabel: videoFormat.label });
      setProgress(100);
      setStatusText(`Animated ${videoFormat.extension.toUpperCase()} downloaded!`);
      setPhase('done');
    } catch (err: any) {
      setStagePage(null);
      if (err?.message === 'Export cancelled.') {
        setPhase('idle');
        setProgress(0);
        setStatusText('');
        return;
      }
      setErrorMsg(err?.message || 'Could not finish generating your passport export. Please try again.');
      setPhase('error');
    }
  };

  if (!open) return null;

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sp-export-title"
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#08130e]/68 p-4 backdrop-blur-sm"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget && phase !== 'working') onClose();
        }}
      >
        <div className="relative w-full max-w-[492px] overflow-hidden rounded-2xl border border-white/15 bg-[#15181f]/96 text-white shadow-[0_32px_80px_rgba(0,0,0,0.68)]">
          {/* Header */}
          <div className="flex items-start justify-between border-b border-white/10 px-5 py-4">
            <div className="flex items-center gap-3.5">
              {/* Miniature cobalt hardcover preview badge */}
              <div className="sp-leather-cover flex h-[58px] w-[44px] shrink-0 flex-col items-center justify-between rounded-r-[5px] rounded-l-[2px] border border-white/15 p-1.5 shadow-md">
                <span className="sp-font-mono text-[4.5px] tracking-[0.12em] text-white/80">{snapshot.year}</span>
                <span className="sp-font-display text-[7px] leading-none text-white">SADHYA</span>
                <span className="h-[1px] w-4 bg-white/40" />
              </div>
              <div>
                <p className="sp-font-mono text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#c8e558]">
                  Export Edition · {snapshot.year}
                </p>
                <h2 id="sp-export-title" className="sp-font-serif text-[25px] leading-tight text-white">
                  Download Passport
                </h2>
                <p className="text-[11px] text-white/60">
                  {snapshot.identity.displayName} · {snapshot.identity.targetExam}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (phase === 'working') abortRef.current?.abort();
                onClose();
              }}
              aria-label="Close download dialog"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/12 text-white/70 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-4 px-5 py-4">
            {/* Format Selector */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                disabled={phase === 'working'}
                onClick={() => {
                  setFormat('video');
                  if (phase === 'done' || phase === 'error') {
                    setPhase('idle');
                    setLastDownload(null);
                    setErrorMsg(null);
                  }
                }}
                className={`rounded-xl border p-3.5 text-left transition ${
                  format === 'video'
                    ? 'border-[#c8e558]/70 bg-[#c8e558]/12'
                    : 'border-white/12 bg-white/[0.03] hover:bg-white/[0.07]'
                } disabled:opacity-60`}
              >
                <div className="flex items-center justify-between">
                  <Film className={`h-4 w-4 ${format === 'video' ? 'text-[#c8e558]' : 'text-white/75'}`} />
                  <span className="sp-font-mono rounded bg-black/35 px-1.5 py-0.5 text-[8.5px] font-bold uppercase text-white/80">
                    {videoFormat ? videoFormat.extension.toUpperCase() : 'UNAVAILABLE'}
                  </span>
                </div>
                <p className="mt-2.5 text-[12.5px] font-semibold text-white">Animated Video</p>
                <p className="mt-0.5 text-[10.5px] leading-snug text-white/62">
                  {videoFormat
                    ? `Cover swing + page flips across key chapters & Founder’s Note (${videoFormat.label}).`
                    : 'Video encoder unavailable in this browser; use PDF below.'}
                </p>
              </button>

              <button
                type="button"
                disabled={phase === 'working'}
                onClick={() => {
                  setFormat('pdf');
                  if (phase === 'done' || phase === 'error') {
                    setPhase('idle');
                    setLastDownload(null);
                    setErrorMsg(null);
                  }
                }}
                className={`rounded-xl border p-3.5 text-left transition ${
                  format === 'pdf'
                    ? 'border-[#c8e558]/70 bg-[#c8e558]/12'
                    : 'border-white/12 bg-white/[0.03] hover:bg-white/[0.07]'
                } disabled:opacity-60`}
              >
                <div className="flex items-center justify-between">
                  <FileText className={`h-4 w-4 ${format === 'pdf' ? 'text-[#c8e558]' : 'text-white/75'}`} />
                  <span className="sp-font-mono rounded bg-black/35 px-1.5 py-0.5 text-[8.5px] font-bold uppercase text-white/80">
                    PDF
                  </span>
                </div>
                <p className="mt-2.5 text-[12.5px] font-semibold text-white">Complete PDF</p>
                <p className="mt-0.5 text-[10.5px] leading-snug text-white/62">
                  All 16 views in high resolution, print-ready landscape layout including seal & signature.
                </p>
              </button>
            </div>

            {/* Progress / Status / Error */}
            {phase === 'working' && (
              <div className="rounded-xl border border-white/12 bg-white/[0.04] p-3.5">
                <div className="flex items-center justify-between gap-2 text-[11.5px]">
                  <span className="flex items-center gap-2 font-medium text-white">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#c8e558]" />
                    {statusText}
                  </span>
                  <span className="sp-font-mono text-[10.5px] text-[#c8e558]">{progress}%</span>
                </div>
                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-[#c8e558] transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}

            {phase === 'done' && lastDownload && (
              <div className="rounded-xl border border-[#65b99b]/45 bg-[#65b99b]/14 p-3.5">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#65b99b]" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[12px] font-semibold text-white">{statusText}</p>
                    <p className="sp-font-mono mt-0.5 truncate text-[10px] text-white/75">
                      {lastDownload.filename} ({lastDownload.extLabel} · {(lastDownload.blob.size / 1024 / 1024).toFixed(2)} MB)
                    </p>
                    {format === 'video' && (
                      <p className="mt-1.5 text-[10.5px] leading-snug text-white/70">
                        You can upload this downloaded file directly to your YouTube channel, LinkedIn feed, or WhatsApp status.
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => triggerBlobDownload(lastDownload.blob, lastDownload.filename)}
                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#14171d] transition hover:bg-white/90"
                >
                  <Download className="h-3 w-3" /> Download Again
                </button>
              </div>
            )}

            {phase === 'error' && errorMsg && (
              <div className="flex items-start gap-2.5 rounded-xl border border-[#ed6b76]/45 bg-[#ed6b76]/12 p-3.5 text-[11.5px] text-[#ffc4c9]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#ff8690]" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Action Footer */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <p className="sp-font-mono text-[9px] text-white/45">
                {format === 'video' ? 'Rendered directly from passport pages (~20s)' : 'Client-side · Zero server uploads'}
              </p>
              <div className="flex items-center gap-2">
                {phase === 'working' ? (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="rounded-full border border-white/18 px-3.5 py-2 text-[11.5px] font-semibold text-white/85 transition hover:bg-white/10"
                  >
                    Cancel
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={format === 'video' && !videoFormat}
                    onClick={() => void handleStartExport()}
                    className="sp-font-sans inline-flex items-center gap-1.5 rounded-full bg-[#c8e558] px-4 py-2 text-[12px] font-bold text-[#14171d] transition hover:bg-[#d6f06d] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{format === 'pdf' ? 'Export 16-Page PDF' : `Export ${videoFormat?.extension.toUpperCase() || 'Video'}`}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Offscreen native-size export capture stage (fully painted, invisible to user) */}
      {stagePage &&
        createPortal(
          <div
            ref={stageRef}
            data-export-stage="true"
            aria-hidden="true"
            style={{
              position: 'fixed',
              left: '-12000px',
              top: 0,
              pointerEvents: 'none',
              backgroundColor: '#38684c',
              padding: '62px 102px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: -1,
            }}
          >
            {renderStageNode(stagePage)}
          </div>,
          document.body,
        )}
    </>
  );
};
