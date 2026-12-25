import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Share2 } from 'lucide-react';
import matTileUrl from '../../features/student-passport/assets/green-cutting-mat-tile.jpg';
import leatherUrl from '../../features/student-passport/assets/cobalt-leather-cover.jpg';
import { cn } from '../../lib/utils';
import './passport-promo.css';

/** Compact vector Sadhya mountain + sun dot-matrix foil emblem for promo thumbnails */
export const MiniSadhyaDots: React.FC<{ className?: string }> = ({ className }) => {
  const dots: { x: number; y: number; fill: string }[] = [];
  // Left big peak + right smaller peak + sun disc in clean dot grid
  for (let row = 0; row < 14; row += 1) {
    for (let col = 0; col < 18; col += 1) {
      const y = row;
      const x = col;
      const inLeftPeak =
        y >= 3 && y <= 12 && Math.abs(x - 6.2) <= (y - 3) * 0.62;
      const inRightPeak =
        y >= 6 && y <= 12 && Math.abs(x - 12.2) <= (y - 6) * 0.62;
      const inSun = Math.hypot(x - 13.5, y - 3.2) <= 2.1;
      if (inSun) {
        dots.push({ x: 8 + col * 5.2, y: 8 + row * 5.2, fill: '#f3efc4' });
      } else if (inLeftPeak || inRightPeak) {
        const shade = (col + row) / 30;
        const c = shade > 0.62 ? '#b4c6fa' : shade > 0.36 ? '#dde5ff' : '#f4f7ff';
        dots.push({ x: 8 + col * 5.2, y: 8 + row * 5.2, fill: c });
      }
    }
  }
  return (
    <svg viewBox="0 0 106 84" className={className} aria-hidden="true">
      {dots.map((d, i) => (
        <circle key={i} cx={d.x} cy={d.y} r="1.9" fill={d.fill} />
      ))}
    </svg>
  );
};

/**
 * Live animated miniature cutting-mat + pebbled cobalt leather passport diorama
 * inspired by the Google AI Studio "Build Wrapped 2026" promo card.
 *
 * Uses the actual Sadhya seamless PVC cutting-mat tile and macro cobalt leather cover
 * so the thumbnail feels 100% authentic to the real interactive passport.
 */
export const PassportMiniPreview: React.FC<{
  className?: string;
  compact?: boolean;
}> = ({ className, compact = false }) => {
  return (
    <div
      className={cn(
        'relative overflow-hidden select-none',
        className,
      )}
      style={{
        backgroundColor: '#66976c',
        backgroundImage: `radial-gradient(ellipse 76% 70% at 28% 24%, rgba(250,255,242,0.24) 0%, rgba(0,0,0,0) 76%), linear-gradient(134deg, rgba(248,255,240,0.08) 0%, rgba(0,0,0,0) 44%, rgba(14,42,22,0.32) 100%), url(${matTileUrl})`,
        backgroundBlendMode: 'screen, normal, normal',
        backgroundSize: 'auto, auto, 220px 220px',
      }}
      aria-hidden="true"
    >
      {/* Fine responsive cutting-mat ruler grid + signature '+' crosshairs */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full" preserveAspectRatio="none">
        <defs>
          <pattern id="sp-mini-mat-grid" width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(248,255,246,0.28)" strokeWidth="0.7" />
            <path d="M 10.5 12 H 13.5 M 12 10.5 V 13.5" fill="none" stroke="rgba(248,255,246,0.24)" strokeWidth="0.6" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#sp-mini-mat-grid)" />
      </svg>

      {/* Top miniature ruler border ticks matching the AI Studio thumbnail */}
      <div
        className="pointer-events-none absolute inset-x-2 top-1.5 h-[5px] border-b border-white/60 opacity-80"
        style={{
          backgroundImage:
            'repeating-linear-gradient(90deg, rgba(248,255,246,0.75) 0 1px, transparent 1px 6px)',
        }}
      />

      {/* Centered mini passport + 3 peeking stickers that fan slightly on group hover */}
      <div className="absolute inset-0 flex items-center justify-center pt-2">
        <div
          className={cn(
            'relative transition-transform duration-500 ease-out group-hover:-translate-y-1 group-hover:scale-[1.04] group-hover:-rotate-[1.5deg]',
            compact ? 'h-[112%] w-[52%]' : 'h-[110%] w-[56%]',
          )}
        >
          {/* Peeking Top Vintage Postcard sticker */}
          <div
            className="absolute -top-3.5 left-[12%] h-[28px] w-[48px] -rotate-[4deg] rounded-t-[4px] border-[1.5px] border-[#fcfbf7] bg-gradient-to-b from-[#6da8cb] to-[#ecd1a0] shadow-md transition-transform duration-500 ease-out group-hover:-translate-y-1.5 group-hover:-rotate-[7deg]"
          >
            <span className="block px-1 pt-0.5 text-[4.5px] italic text-[#122938]/90">Greetings</span>
          </div>

          {/* Peeking Mid-Right Book/Cup token sticker */}
          <div
            className="absolute -right-[13px] top-[34%] flex h-[34px] w-[22px] rotate-[4deg] flex-col items-center justify-center rounded-r-[5px] border-[1.5px] border-[#fcfbf7] bg-[#f8f5ec] shadow-md transition-transform duration-500 ease-out group-hover:translate-x-1.5 group-hover:rotate-[9deg]"
          >
            <span className="h-[6px] w-[11px] rounded-[1px] bg-[#1a1d26]" />
            <span className="my-[2px] h-[9px] w-[9px] rounded-b-[3px] bg-[#3c54c8]" />
            <span className="h-[4px] w-[12px] rounded-[1px] bg-[#df5555]" />
          </div>

          {/* Peeking Lower-Right Red HELLO tag sticker */}
          <div
            className="absolute -right-[11px] bottom-[10%] flex h-[28px] w-[20px] rotate-[7deg] flex-col items-center justify-center rounded-r-[4px] border-[1.5px] border-[#fcfbf7] bg-[#e04856] shadow-md transition-transform duration-500 ease-out group-hover:translate-x-2 group-hover:rotate-[13deg]"
          >
            <span className="h-[11px] w-[14px] rounded-[1px] bg-[#fcfaf4]" />
          </div>

          {/* Miniature real pebbled cobalt-indigo hardcover */}
          <div
            className={cn(
              'relative flex h-full w-full flex-col justify-between overflow-hidden rounded-r-[7px] rounded-l-[2px] text-white',
              compact ? 'px-1.5 pb-1.5 pt-2' : 'px-2 pb-2 pt-2.5',
            )}
            style={{
              backgroundColor: '#394885',
              backgroundImage: `radial-gradient(ellipse 80% 66% at 22% 16%, rgba(232,240,255,0.24) 0%, transparent 72%), linear-gradient(135deg, rgba(248,252,255,0.12) 0%, transparent 45%, rgba(8,12,34,0.34) 100%), url(${leatherUrl})`,
              backgroundBlendMode: 'screen, normal, normal',
              backgroundSize: 'auto, auto, cover',
              boxShadow: '4px 8px 18px rgba(6,20,14,0.48), inset 1px 1px 0 rgba(240,246,255,0.3)',
            }}
          >
            {/* Stitched spine groove */}
            <div
              className="pointer-events-none absolute inset-y-0 left-[9%] w-[4px]"
              style={{
                background:
                  'linear-gradient(90deg, transparent, rgba(8,12,32,0.72) 50%, rgba(205,220,255,0.24) 70%, transparent)',
              }}
            />

            {/* Foil sheen sweep */}
            <div className="sp-promo-foil-sweep pointer-events-none absolute -inset-y-8 w-[58%]" />

            {/* Top miniature cover title */}
            <div className="relative z-10 flex items-start justify-between pl-1.5">
              <span className={cn('font-bold tracking-[0.1em] text-white/80', compact ? 'text-[3px]' : 'text-[3.5px]')}>SADHYA</span>
              <div className={cn('text-center font-black uppercase leading-[0.88] tracking-tight text-[#f4f7ff]', compact ? 'text-[6.5px]' : 'text-[8px]')}>
                <div>STUDENT</div>
                <div>PASSPORT</div>
              </div>
              <span className={cn('font-bold text-white/80', compact ? 'text-[3px]' : 'text-[3.5px]')}>2026</span>
            </div>

            {/* Center dot-matrix emblem */}
            <div className="relative z-10 my-auto flex items-center justify-center pl-1.5">
              <MiniSadhyaDots className="h-auto w-[70%]" />
            </div>
          </div>
        </div>
      </div>

      {/* Live swaying dappled botanical canopy shadows */}
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.36] mix-blend-multiply"
        viewBox="0 0 280 180"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <filter id="sp-mini-leaf-blur" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
        </defs>
        <g className="sp-promo-sway-a" filter="url(#sp-mini-leaf-blur)" fill="#0a2018">
          <ellipse cx="18" cy="24" rx="34" ry="16" transform="rotate(-32 18 24)" />
          <ellipse cx="32" cy="78" rx="38" ry="18" transform="rotate(16 32 78)" />
          <ellipse cx="14" cy="140" rx="44" ry="20" transform="rotate(-22 14 140)" />
        </g>
        <g className="sp-promo-sway-b" filter="url(#sp-mini-leaf-blur)" fill="#0a2018">
          <ellipse cx="256" cy="34" rx="40" ry="18" transform="rotate(24 256 34)" />
          <ellipse cx="222" cy="86" rx="30" ry="14" transform="rotate(-26 222 86)" />
          <ellipse cx="252" cy="138" rx="46" ry="20" transform="rotate(-14 252 138)" />
        </g>
      </svg>
    </div>
  );
};

export interface PassportPromoCardProps {
  /** 'card' = vertical Dashboard card alongside the 5 step cards; 'compact' = sleek horizontal AI Chat banner */
  variant?: 'card' | 'compact';
  to?: string;
  className?: string;
}

/**
 * Animated Sadhya Student Passport 2026 promo card modeled after Google AI Studio's
 * "Build Wrapped 2026" card. Adapts automatically to light and dark Sadhya themes.
 */
export const PassportPromoCard: React.FC<PassportPromoCardProps> = ({
  variant = 'card',
  to = '/passport',
  className,
}) => {
  if (variant === 'compact') {
    return (
      <Link
        to={to}
        className={cn(
          'group flex flex-col gap-3.5 rounded-2xl border p-3 transition-all duration-300 sm:flex-row sm:items-center sm:gap-4',
          'bg-white border-slate-200/90 hover:border-slate-300 hover:shadow-xs',
          'dark:bg-[#161619] dark:border-white/[0.08] dark:hover:border-[#c8e558]/40 dark:hover:bg-[#1b1c20]',
          className,
        )}
      >
        <PassportMiniPreview
          compact
          className="aspect-[16/10] w-full shrink-0 rounded-xl sm:h-[104px] sm:w-[172px]"
        />
        <div className="min-w-0 flex-1 px-0.5">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-medium tracking-[0.03em] text-[#7a9220] dark:text-[#c8e558]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#8ba32b] dark:bg-[#c8e558] animate-pulse" />
            2026 Annual Edition
          </p>
          <h3 className="mt-1 text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white">
            Student Passport 2026
          </h3>
          <p className="mt-0.5 text-[12.5px] leading-snug text-slate-500 dark:text-slate-400">
            See your year in Sadhya — tests, AI chats, podcasts &amp; a signed Founder&rsquo;s Note.
          </p>
        </div>
        <div className="flex shrink-0 items-center justify-between gap-2 px-0.5 pb-0.5 sm:flex-col sm:items-end sm:justify-center sm:pr-2">
          <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-900 transition-colors group-hover:text-[#223578] dark:text-[#c8e558]">
            <span>Explore</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
          </span>
          <span className="inline-flex items-center gap-1 text-[10.5px] text-slate-400 dark:text-slate-500">
            <Share2 className="h-3 w-3" /> Shareable
          </span>
        </div>
      </Link>
    );
  }

  return (
    <Link
      to={to}
      className={cn(
        'group flex h-full w-full flex-col justify-between overflow-hidden rounded-2xl border p-2.5 transition-all duration-300 shadow-2xs hover:shadow-xs',
        'bg-white border-slate-200/90 hover:border-slate-300',
        'dark:bg-[#161619] dark:border-white/[0.08] dark:hover:border-[#c8e558]/40 dark:hover:bg-[#1b1c20]',
        className,
      )}
    >
      <div className="flex flex-col">
        <PassportMiniPreview className="aspect-[16/10] w-full rounded-xl" />
        <div className="px-1.5 pt-3">
          <div className="text-[13.5px] font-semibold leading-snug tracking-tight text-slate-900 dark:text-white">
            Student Passport 2026
          </div>
          <p className="mt-1 text-[11.5px] leading-snug text-slate-500 dark:text-slate-400">
            See your year in Sadhya.
          </p>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between px-1.5 pb-1 text-[12px] font-medium text-slate-600 transition-colors group-hover:text-slate-900 dark:text-slate-400 dark:group-hover:text-[#c8e558]">
        <span>Explore</span>
        <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
      </div>
    </Link>
  );
};
