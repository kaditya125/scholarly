import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Link2,
  Loader2,
  MessageCircle,
  RefreshCw,
  Share2,
  ShieldCheck,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { StudentPassportSnapshot } from '../types/studentPassport.types';
import { studentPassportApi } from '../services/passportApi';

export interface PassportShareModalProps {
  open: boolean;
  snapshot: StudentPassportSnapshot;
  isDemo: boolean;
  isPublicShare: boolean;
  onClose: () => void;
  onOpenDownloadVideo: () => void;
}

const SESSION_KEY_PREFIX = 'sadhya_passport_share_url_';

function loadSessionUrl(year: number): string | null {
  try {
    return sessionStorage.getItem(`${SESSION_KEY_PREFIX}${year}`);
  } catch {
    return null;
  }
}

function saveSessionUrl(year: number, url: string | null) {
  try {
    const key = `${SESSION_KEY_PREFIX}${year}`;
    if (url) sessionStorage.setItem(key, url);
    else sessionStorage.removeItem(key);
  } catch {
    // Ignore storage restrictions
  }
}

export const PassportShareModal: React.FC<PassportShareModalProps> = ({
  open,
  snapshot,
  isDemo,
  isPublicShare,
  onClose,
  onOpenDownloadVideo,
}) => {
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [working, setWorking] = useState<'create' | 'revoke' | null>(null);
  const [activeOnServer, setActiveOnServer] = useState(false);
  const [createdAt, setCreatedAt] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(() => loadSessionUrl(snapshot.year));
  const [backendError, setBackendError] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'ok' | 'err'>('idle');
  const [nativeNote, setNativeNote] = useState<string | null>(null);

  // Sample preview & already-opened public shares already have a real public URL
  const directPublicUrl = useMemo(() => {
    if (isDemo) {
      return typeof window !== 'undefined'
        ? `${window.location.origin}/passport/preview`
        : 'https://sadhya.app/passport/preview';
    }
    if (isPublicShare) {
      return typeof window !== 'undefined' ? window.location.href : null;
    }
    return null;
  }, [isDemo, isPublicShare]);

  const effectiveUrl = directPublicUrl ?? shareUrl;

  useEffect(() => {
    if (!open || isDemo || isPublicShare) return;
    let cancelled = false;
    setLoadingStatus(true);
    setBackendError(null);
    studentPassportApi
      .getShareStatus(snapshot.year)
      .then((status) => {
        if (cancelled) return;
        setActiveOnServer(status.active);
        setCreatedAt(status.createdAt);
        if (!status.active) {
          setShareUrl(null);
          saveSessionUrl(snapshot.year, null);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setBackendError(
          'Public link sharing is temporarily unavailable from the server. You can still download your PDF or video below.',
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingStatus(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, isDemo, isPublicShare, snapshot.year]);

  useEffect(() => {
    if (!open) return;
    setCopyState('idle');
    setNativeNote(null);
  }, [open]);

  if (!open) return null;

  const shareMessage = `My ${snapshot.year} Sadhya Student Passport — ${snapshot.yearActivity.activeDays} active study days toward ${snapshot.identity.targetExam}.`;
  const shareTitle = `${snapshot.identity.firstName}'s ${snapshot.year} Sadhya Student Passport`;

  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCreateOrRotate = async () => {
    setWorking('create');
    setBackendError(null);
    setCopyState('idle');
    try {
      const created = await studentPassportApi.createShare(snapshot.year);
      setActiveOnServer(true);
      setCreatedAt(created.createdAt);
      setShareUrl(created.shareUrl);
      saveSessionUrl(snapshot.year, created.shareUrl);
    } catch {
      setBackendError(
        'Could not create a public share link right now. Please make sure the sharing service is online and try again.',
      );
    } finally {
      setWorking(null);
    }
  };

  const handleRevoke = async () => {
    setWorking('revoke');
    setBackendError(null);
    setCopyState('idle');
    try {
      await studentPassportApi.revokeShare(snapshot.year);
      setActiveOnServer(false);
      setCreatedAt(null);
      setShareUrl(null);
      saveSessionUrl(snapshot.year, null);
    } catch {
      setBackendError('Could not revoke the public link right now. Please try again.');
    } finally {
      setWorking(null);
    }
  };

  const handleCopy = async () => {
    if (!effectiveUrl) return;
    try {
      await navigator.clipboard.writeText(effectiveUrl);
      setCopyState('ok');
      window.setTimeout(() => setCopyState('idle'), 2200);
    } catch {
      setCopyState('err');
    }
  };

  const handleNativeShare = async () => {
    if (!effectiveUrl || !canNativeShare) return;
    try {
      await navigator.share({ title: shareTitle, text: shareMessage, url: effectiveUrl });
      setNativeNote('Share dialog opened.');
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setNativeNote('Native sharing was blocked — use Copy Link, WhatsApp, or LinkedIn.');
      }
    }
  };

  const whatsappHref = effectiveUrl
    ? `https://wa.me/?text=${encodeURIComponent(`${shareMessage} ${effectiveUrl}`)}`
    : undefined;
  const linkedinHref = effectiveUrl
    ? `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(effectiveUrl)}`
    : undefined;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sp-share-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#08130e]/65 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-[460px] overflow-hidden rounded-2xl border border-white/15 bg-[#15181f]/96 text-white shadow-[0_32px_80px_rgba(0,0,0,0.65)]">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-white/10 px-5 py-4">
          <div>
            <p className="sp-font-mono text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#c8e558]">
              Share Passport · {snapshot.year}
            </p>
            <h2 id="sp-share-title" className="sp-font-serif mt-0.5 text-[26px] leading-tight text-white">
              Share your year in learning
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/12 text-white/70 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[75vh] space-y-4 overflow-y-auto px-5 py-4">
          {/* Privacy & Public Token Control */}
          <div className="rounded-xl border border-white/12 bg-white/[0.04] p-3.5">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#65b99b]" />
              <div className="min-w-0 flex-1">
                <p className="sp-font-sans text-[12px] font-semibold text-white">
                  {isDemo
                    ? 'Sample Preview Link (Public Demo)'
                    : isPublicShare
                      ? 'Shared Read-Only Passport'
                      : 'Private by default · Revocable token'}
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-white/65">
                  {isDemo
                    ? 'This link opens the interactive sample passport. Personal student passports use a revocable server-verified share token.'
                    : 'Shared links never expose your email, AI chat transcripts, notebook files, personal doubts, or internal identifiers.'}
                </p>
              </div>
            </div>

            {!isDemo && !isPublicShare && (
              <div className="mt-3 space-y-2.5 border-t border-white/10 pt-3">
                {loadingStatus ? (
                  <div className="flex items-center gap-2 text-[11px] text-white/65">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking share status…
                  </div>
                ) : (
                  <>
                    {backendError && (
                      <p className="rounded-lg border border-[#ed6b76]/35 bg-[#ed6b76]/12 px-3 py-2 text-[11px] text-[#ffc4c9]">
                        {backendError}
                      </p>
                    )}

                    {activeOnServer && !shareUrl && (
                      <p className="text-[11px] text-white/75">
                        A public link is active (created{' '}
                        {createdAt ? new Date(createdAt).toLocaleDateString() : 'earlier'}). For security, the raw token is only shown when generated — rotate to copy a fresh URL or revoke access.
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCreateOrRotate()}
                        disabled={working !== null}
                        className="sp-font-sans inline-flex items-center gap-1.5 rounded-full bg-[#3b54d8] px-3.5 py-1.5 text-[11.5px] font-semibold text-white transition hover:bg-[#4963eb] disabled:opacity-50"
                      >
                        {working === 'create' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : activeOnServer ? (
                          <RefreshCw className="h-3.5 w-3.5" />
                        ) : (
                          <Link2 className="h-3.5 w-3.5" />
                        )}
                        {activeOnServer ? 'Rotate Public Link' : 'Create Public Link'}
                      </button>

                      {activeOnServer && (
                        <button
                          type="button"
                          onClick={() => void handleRevoke()}
                          disabled={working !== null}
                          className="sp-font-sans inline-flex items-center gap-1.5 rounded-full border border-[#ed6b76]/40 bg-[#ed6b76]/12 px-3 py-1.5 text-[11.5px] font-semibold text-[#ffb3ba] transition hover:bg-[#ed6b76]/22 disabled:opacity-50"
                        >
                          {working === 'revoke' ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                          Revoke
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Active Share URL + Copy */}
            {effectiveUrl && (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-white/12 bg-black/30 px-2.5 py-2">
                <span className="sp-font-mono min-w-0 flex-1 truncate text-[10.5px] text-white/85">
                  {effectiveUrl}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="sp-font-sans inline-flex shrink-0 items-center gap-1 rounded-md bg-white px-2.5 py-1 text-[10.5px] font-bold text-[#14171d] transition hover:bg-white/90"
                >
                  {copyState === 'ok' ? (
                    <>
                      <Check className="h-3 w-3 text-[#206a4d]" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" /> {copyState === 'err' ? 'Failed' : 'Copy'}
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Share Destinations */}
          <div className="space-y-2">
            <p className="sp-font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-white/50">
              Share destinations
            </p>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-disabled={!effectiveUrl}
                onClick={(e) => {
                  if (!effectiveUrl) e.preventDefault();
                }}
                className={`flex items-center justify-between rounded-xl border border-white/12 px-3.5 py-2.5 transition ${
                  effectiveUrl
                    ? 'bg-[#25d366]/14 text-white hover:bg-[#25d366]/24'
                    : 'cursor-not-allowed bg-white/[0.03] text-white/35'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <MessageCircle className="h-4 w-4 text-[#4ce082]" />
                  <span className="text-[12px] font-semibold">WhatsApp</span>
                </span>
                <ExternalLink className="h-3.5 w-3.5 opacity-60" />
              </a>

              <a
                href={linkedinHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-disabled={!effectiveUrl}
                onClick={(e) => {
                  if (!effectiveUrl) e.preventDefault();
                }}
                className={`flex items-center justify-between rounded-xl border border-white/12 px-3.5 py-2.5 transition ${
                  effectiveUrl
                    ? 'bg-[#0a66c2]/18 text-white hover:bg-[#0a66c2]/30'
                    : 'cursor-not-allowed bg-white/[0.03] text-white/35'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Share2 className="h-4 w-4 text-[#6cb4ff]" />
                  <span className="text-[12px] font-semibold">LinkedIn</span>
                </span>
                <ExternalLink className="h-3.5 w-3.5 opacity-60" />
              </a>
            </div>

            {canNativeShare && (
              <button
                type="button"
                disabled={!effectiveUrl}
                onClick={() => void handleNativeShare()}
                className="flex w-full items-center justify-between rounded-xl border border-white/12 bg-white/[0.06] px-3.5 py-2.5 text-left text-[12px] font-semibold text-white transition hover:bg-white/[0.12] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span className="flex items-center gap-2.5">
                  <Share2 className="h-4 w-4 text-[#c8e558]" />
                  <span>Share via Device Menu</span>
                </span>
                <span className="sp-font-mono text-[9px] uppercase text-white/55">Web Share</span>
              </button>
            )}
            {nativeNote && <p className="text-[10.5px] text-white/65">{nativeNote}</p>}

            {/* YouTube: honest download-and-upload flow */}
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenDownloadVideo();
              }}
              className="flex w-full items-start justify-between gap-3 rounded-xl border border-[#ed6b76]/28 bg-[#ed6b76]/10 px-3.5 py-2.5 text-left transition hover:bg-[#ed6b76]/18"
            >
              <span className="flex items-start gap-2.5">
                <Video className="mt-0.5 h-4 w-4 shrink-0 text-[#ff8690]" />
                <span>
                  <span className="block text-[12px] font-semibold text-white">YouTube Video Export</span>
                  <span className="mt-0.5 block text-[10.5px] leading-snug text-white/65">
                    Download the animated passport video and upload it directly to your own YouTube channel (no auto-posting).
                  </span>
                </span>
              </span>
              <Download className="mt-0.5 h-4 w-4 shrink-0 text-white/75" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
