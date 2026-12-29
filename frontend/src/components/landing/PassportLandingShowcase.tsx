import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, Check, Share2 } from 'lucide-react';
import matTileUrl from '../../features/student-passport/assets/green-cutting-mat-tile.jpg';
import leatherUrl from '../../features/student-passport/assets/cobalt-leather-cover.jpg';
import { MiniSadhyaDots } from '../passport/PassportPromoCard';
import LiveOwlGuide from './LiveOwlGuide';
import OwlAsk from './OwlAsk';
import type { OwlGesture } from '../../lib/owlMotion';
import { useAuth } from '../../lib/AuthContext';
import '../passport/passport-promo.css';

/**
 * Minimalist year-end Student Passport 2026 promo strip designed to match the exact
 * light/dark visual language, spacing, and typography of Landing.tsx.
 */
export default function PassportLandingShowcase() {
  const { user } = useAuth();
  const [tilt, setTilt] = useState({ rx: -1.5, ry: 3, hovered: false });
  const [owlSays, setOwlSays] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [owlAct, setOwlAct] = useState<{ gesture: OwlGesture; n: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const [shared, setShared] = useState(false);

  const primaryTo = user ? '/passport' : '/passport/preview';
  const primaryLabel = user ? 'Open My Passport' : 'Preview 2026 Passport';

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - r.left) / r.width - 0.5) * 2;
    const ny = ((e.clientY - r.top) / r.height - 0.5) * 2;
    setTilt({ rx: -ny * 6, ry: nx * 8, hovered: true });
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/passport/preview`;
    const text = 'Check out the Sadhya Student Passport 2026 — an interactive hardcover year-in-review diary.';
    const thank = () => {
      setShared(true);
      window.setTimeout(() => setShared(false), 2400);
    };
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title: 'Sadhya Student Passport 2026', text, url: shareUrl });
        thank();
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      thank();
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      // dismissed or denied
    }
  };

  return (
    <section
      id="student-passport-2026"
      className="scroll-mt-16 border-b border-slate-100 dark:border-white/[0.07]"
    >
      <div className="max-w-[1160px] mx-auto px-5 sm:px-8 py-12 sm:py-16">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="grid items-center gap-8 sm:gap-10 lg:grid-cols-[1.02fr_0.98fr]"
        >
          {/* Left: quiet, minimalist copy aligned strictly to Landing.tsx typography & palette */}
          <div className="max-w-[33rem]">
            <p className="inline-flex items-center gap-2 text-[12px] font-medium tracking-[0.04em] text-[#7a9220] dark:text-[#c8e558]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#8ba32b] dark:bg-[#c8e558] animate-pulse" />
              2026 Annual Edition
            </p>

            <h2 className="mt-2.5 text-[26px] sm:text-[32px] font-semibold leading-[1.16] tracking-[-0.028em] text-slate-900 dark:text-white">
              Your year in Sadhya, bound in one passport.
            </h2>

            <p className="mt-3 text-[14.5px] sm:text-[15.5px] leading-relaxed text-slate-500 dark:text-gray-400">
              Every active day, test, solved doubt, and podcast — shaped into a shareable
              13-chapter hardcover diary with a signed note from the founder.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <Link
                to={primaryTo}
                className="group inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-[13.5px] font-semibold text-white transition-all hover:bg-slate-800 dark:bg-[#c8e558] dark:text-[#11170e] dark:hover:bg-[#d4ee6f] whitespace-nowrap"
              >
                <span>{primaryLabel}</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </Link>

              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] px-3.5 py-2.5 text-[13.5px] font-medium text-slate-700 dark:text-gray-200 transition hover:border-slate-300 hover:text-slate-950 dark:hover:border-white/30 dark:hover:text-white whitespace-nowrap"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#6ca855] dark:text-[#c8e558]" /> : <Share2 className="h-3.5 w-3.5" />}
                <span>{copied ? 'Link copied' : 'Share'}</span>
              </button>
            </div>
          </div>

          {/* Right: the owl guide beside the passport preview */}
          <div className="relative flex w-full items-end justify-center lg:justify-end">
            <div className="relative z-20 -mr-7 mb-[-9px] w-[134px] shrink-0 pt-5 sm:-mr-9 sm:mb-[-12px] sm:w-[196px]">
              {/* Grows upwards from the owl's head, however long the answer is */}
              {asking && (
                <div className="absolute bottom-[calc(100%-26px)] left-0 z-30">
                  <OwlAsk hello={owlSays} onAct={(gesture) => setOwlAct((a) => ({ gesture, n: (a?.n ?? 0) + 1 }))} onClose={() => setAsking(false)} />
                </div>
              )}
              {!asking && <Link
                to={primaryTo}
                data-owl-show
                aria-label={primaryLabel}
                className="absolute left-[42%] top-0 z-10 -translate-x-1/2"
              >
                <span className="sp-bubble-bob relative inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-slate-200/90 bg-white px-2.5 py-1 text-[10.5px] font-semibold text-slate-800 shadow-sm dark:border-white/15 dark:bg-[#1a1c1f]/95 dark:text-[#c8e558]">
                  <span aria-live="polite">{owlSays ?? 'Look inside'}</span>
                  {!owlSays && <ArrowRight className="h-2.5 w-2.5 text-[#8ba32b] dark:text-[#c8e558]" />}
                  <span className="absolute -bottom-[4px] left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 border-b border-r border-slate-200/90 bg-white dark:border-white/15 dark:bg-[#1a1c1f]" />
                </span>
              </Link>}

              <LiveOwlGuide onSay={setOwlSays} cheer={shared} onTouched={() => setAsking(true)} act={owlAct} className="w-full" />
            </div>

            <Link
              to={primaryTo}
              data-owl-show
              aria-label={primaryLabel}
              tabIndex={-1}
              className="group block w-full max-w-[368px] flex-1"
            >
            <div
              onMouseMove={handleMouseMove}
              onMouseLeave={() => setTilt({ rx: -1.5, ry: 3, hovered: false })}
              className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-slate-200/90 dark:border-white/10 shadow-sm transition-shadow duration-300 group-hover:shadow-md"
              style={{
                backgroundColor: '#66976c',
                backgroundImage: `radial-gradient(ellipse 76% 70% at 28% 24%, rgba(250,255,242,0.24) 0%, rgba(0,0,0,0) 76%), linear-gradient(134deg, rgba(248,255,240,0.08) 0%, rgba(0,0,0,0) 44%, rgba(14,42,22,0.32) 100%), url(${matTileUrl})`,
                backgroundBlendMode: 'screen, normal, normal',
                backgroundSize: 'auto, auto, 260px 260px',
                perspective: '1000px',
              }}
            >
              {/* Subtle grid + center '+' crosshairs */}
              <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
                <defs>
                  <pattern id="sp-landing-min-grid" width="32" height="32" patternUnits="userSpaceOnUse">
                    <path d="M 32 0 L 0 0 0 32" fill="none" stroke="rgba(248,255,246,0.28)" strokeWidth="0.8" />
                    <path d="M 13.5 16 H 18.5 M 16 13.5 V 18.5" fill="none" stroke="rgba(248,255,246,0.24)" strokeWidth="0.7" />
                  </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#sp-landing-min-grid)" />
              </svg>

              <div className="pointer-events-none absolute inset-2.5 rounded-[4px] border border-white/60" />

              {/* Animated tilting mini cobalt leather passport + peeking stickers */}
              <div className="absolute inset-0 flex items-center justify-center">
                <motion.div
                  animate={{ rotateX: tilt.rx, rotateY: tilt.ry, scale: tilt.hovered ? 1.04 : 1 }}
                  transition={{ type: 'spring', stiffness: 210, damping: 20 }}
                  className="sp-promo-float relative h-[82%] w-[45%]"
                  style={{ transformStyle: 'preserve-3d' }}
                >
                  <div className="absolute -top-4 left-[14%] h-[34px] w-[58px] -rotate-[4deg] rounded-t-[5px] border-[1.8px] border-[#fcfbf7] bg-gradient-to-b from-[#6da8cb] via-[#c7e0dc] to-[#ecd1a0] shadow-md transition-transform duration-500 group-hover:-translate-y-1.5 group-hover:-rotate-[7deg]">
                    <span className="block px-1 pt-0.5 text-[5.5px] italic text-[#122938]">Greetings</span>
                  </div>

                  <div className="absolute -right-[17px] top-[31%] flex h-[44px] w-[28px] rotate-[4deg] flex-col items-center justify-center rounded-r-[6px] border-[1.8px] border-[#fcfbf7] bg-[#f8f5ec] shadow-md transition-transform duration-500 group-hover:translate-x-1.5 group-hover:rotate-[9deg]">
                    <span className="h-[6px] w-[14px] rounded-[1.5px] bg-[#1a1d26]" />
                    <span className="my-1 h-[12px] w-[12px] rounded-b-[3px] bg-[#3c54c8]" />
                    <span className="h-[5px] w-[16px] rounded-[1.5px] bg-[#df5555]" />
                  </div>

                  <div className="absolute -right-[14px] bottom-[10%] flex h-[36px] w-[25px] rotate-[6deg] flex-col items-center justify-center rounded-r-[5px] border-[1.8px] border-[#fcfbf7] bg-[#e04856] shadow-md transition-transform duration-500 group-hover:translate-x-2 group-hover:rotate-[12deg]">
                    <span className="h-[14px] w-[18px] rounded-[1.5px] bg-[#fcfaf4]" />
                  </div>

                  <div
                    className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-r-[9px] rounded-l-[2.5px] px-3 py-3 text-white sm:px-3.5 sm:py-3.5"
                    style={{
                      backgroundColor: '#394885',
                      backgroundImage: `radial-gradient(ellipse 80% 66% at 22% 16%, rgba(232,240,255,0.24) 0%, transparent 72%), linear-gradient(135deg, rgba(248,252,255,0.12) 0%, transparent 45%, rgba(8,12,34,0.34) 100%), url(${leatherUrl})`,
                      backgroundBlendMode: 'screen, normal, normal',
                      backgroundSize: 'auto, auto, cover',
                      boxShadow: '8px 14px 28px rgba(6,20,14,0.52), inset 1px 1px 0 rgba(242,248,255,0.34)',
                    }}
                  >
                    <div
                      className="pointer-events-none absolute inset-y-0 left-[9%] w-1.5"
                      style={{
                        background:
                          'linear-gradient(90deg, transparent, rgba(8,12,32,0.72) 50%, rgba(205,220,255,0.24) 70%, transparent)',
                      }}
                    />
                    <div className="sp-promo-foil-sweep pointer-events-none absolute -inset-y-10 w-[55%]" />

                    <div className="relative z-10 flex items-start justify-between pl-1.5">
                      <span className="text-[4.5px] font-bold tracking-[0.12em] text-white/85">SADHYA</span>
                      <div className="text-center text-[10px] sm:text-[12px] font-black uppercase leading-[0.88] tracking-tight text-[#f4f7ff]">
                        <div>STUDENT</div>
                        <div>PASSPORT</div>
                      </div>
                      <span className="text-[4.5px] font-bold text-white/85">2026</span>
                    </div>

                    <div className="relative z-10 my-auto flex items-center justify-center pl-1.5">
                      <MiniSadhyaDots className="h-auto w-[72%]" />
                    </div>

                    <div className="relative z-10 pl-1.5 text-center">
                      <div className="text-[4px] font-semibold tracking-[0.18em] text-white/70">2026 EDITION</div>
                      <div className="mt-0.5 text-[5px] font-bold uppercase tracking-[0.14em] text-white/95">
                        SADHYA.APP
                      </div>
                    </div>
                  </div>
                </motion.div>
              </div>

              {/* Subtle swaying canopy shadow */}
              <svg
                className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.34] mix-blend-multiply"
                viewBox="0 0 400 250"
                preserveAspectRatio="xMidYMid slice"
                aria-hidden="true"
              >
                <defs>
                  <filter id="sp-landing-min-blur" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="6" />
                  </filter>
                </defs>
                <g className="sp-promo-sway-a" filter="url(#sp-landing-min-blur)" fill="#0a2018">
                  <ellipse cx="28" cy="38" rx="48" ry="22" transform="rotate(-32 28 38)" />
                  <ellipse cx="44" cy="128" rx="54" ry="24" transform="rotate(14 44 128)" />
                  <ellipse cx="26" cy="212" rx="60" ry="26" transform="rotate(-20 26 212)" />
                </g>
                <g className="sp-promo-sway-b" filter="url(#sp-landing-min-blur)" fill="#0a2018">
                  <ellipse cx="366" cy="48" rx="56" ry="24" transform="rotate(24 366 48)" />
                  <ellipse cx="324" cy="124" rx="42" ry="18" transform="rotate(-28 324 124)" />
                  <ellipse cx="362" cy="208" rx="62" ry="26" transform="rotate(-14 362 208)" />
                </g>
              </svg>
            </div>
            </Link>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
