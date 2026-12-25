import React, { useId } from 'react';
import { motion } from 'motion/react';
import { GatePageId, StudentPassportSnapshot } from '../types/studentPassport.types';

/**
 * Shared premium vinyl die-cut sticker set for Sadhya Student Passport.
 *
 * Physical consistency guarantee:
 *   - All 3 stickers occupy fixed real-world tab slots around the hardcover diary
 *     on the Front Cover, Back Cover (matte white adhesive backs), AND every inner
 *     spread (Ch.01–Ch.13):
 *       1. Vintage Postcard ("Greetings from") -> top-right slot (pops full on Ch.09)
 *       2. Illustrated Book & Quill Token badge -> mid-right slot (pops full on Ch.07)
 *       3. Red "HELLO my name is" tag (Caveat) -> lower-right slot (pops full on Ch.01)
 *   - Thick 3.5px die-cut vinyl border, crisp midday diagonal drop shadow, and
 *     delicate laminated top sheen matching bright neutral noon lighting.
 */

const VINYL_SHADOW =
  '0 14px 26px rgba(8, 22, 16, 0.34), 4px 7px 12px rgba(8, 22, 16, 0.24)';

const GlossyVinylSheen: React.FC = () => (
  <div
    className="pointer-events-none absolute inset-0 z-20 rounded-[inherit]"
    style={{
      background:
        'linear-gradient(128deg, rgba(255,255,255,0.40) 0%, rgba(255,255,255,0.10) 24%, rgba(255,255,255,0) 44%, rgba(255,255,255,0.11) 82%, rgba(255,255,255,0) 100%)',
    }}
    aria-hidden="true"
  />
);

/** 1. Premium Vintage Travel Postcard Vinyl Sticker (Ch.09 Learning Rhythm) */
export const PostcardVinylSticker: React.FC<{
  title: string;
  windowLabel: string;
  className?: string;
}> = ({ title, windowLabel, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  const skyId = `pc-sky-${uid}`;
  const seaId = `pc-sea-${uid}`;
  return (
  <div
    className={`relative w-[142px] overflow-hidden rounded-[12px] border-[3.5px] border-[#fcfbf7] bg-[#fcfbf7] select-none ${className}`}
    style={{ boxShadow: VINYL_SHADOW }}
  >
    <div className="relative flex h-[152px] flex-col justify-between overflow-hidden rounded-[8px] bg-gradient-to-b from-[#6fa9cb] via-[#c7e0dc] to-[#ecd1a0]">
      {/* Rich layered mountain ridge, sunlit mist, pines & Sadhya study lighthouse */}
      <svg viewBox="0 0 140 152" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <defs>
          <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5d9cc4" />
            <stop offset="56%" stopColor="#cbe3df" />
            <stop offset="100%" stopColor="#f2d5a4" />
          </linearGradient>
          <linearGradient id={seaId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2e7087" />
            <stop offset="100%" stopColor="#163c4f" />
          </linearGradient>
        </defs>
        <rect width="140" height="152" fill={`url(#${skyId})`} />
        {/* Bright midday sun halo */}
        <circle cx="104" cy="44" r="24" fill="#fff7d6" opacity="0.52" />
        <circle cx="104" cy="44" r="13" fill="#ffecb0" opacity="0.96" />
        {/* Soft cumulus clouds */}
        <path d="M8 52c8-8 22-8 30 1 8-5 20-3 24 6H8z" fill="#fffdf8" opacity="0.72" />
        <path d="M76 62c5-4 14-4 18 1 4-3 10-2 12 3H76z" fill="#fffdf8" opacity="0.55" />
        {/* Distant mist ridges */}
        <path d="M0 90l22-18 28 14 26-20 26 18 38-14v30H0z" fill="#4f7c92" opacity="0.58" />
        {/* Calm alpine water horizon */}
        <rect x="0" y="92" width="140" height="60" fill={`url(#${seaId})`} />
        <path d="M8 102q26-3 52 0t56 0" stroke="#a6dce8" strokeWidth="1.4" fill="none" opacity="0.55" />
        <path d="M22 111q18-2 36 0t42 0" stroke="#a6dce8" strokeWidth="1.1" fill="none" opacity="0.4" />
        {/* Foreground cliff + study beacon lighthouse */}
        <path d="M0 152V84l26-14 22 18 24-10 24 14 44-10v70z" fill="#1e3145" />
        <rect x="97" y="54" width="9" height="28" rx="1" fill="#fcfaf4" />
        <rect x="97" y="61" width="9" height="5" fill="#d9534f" />
        <rect x="97" y="71" width="9" height="5" fill="#d9534f" />
        <polygon points="95.5,54 107.5,54 101.5,45" fill="#d9534f" />
        <circle cx="101.5" cy="51.5" r="2.6" fill="#ffeb8a" />
        {/* Crisp pine silhouette along bottom */}
        <path d="M0 128l14-12 12 8 16-10 18 10 24-8 22 10 34-12v38H0z" fill="#122130" />
      </svg>

      {/* Delicate vintage postcard header */}
      <div className="relative z-10 flex items-start justify-between px-2.5 pt-2">
        <span className="sp-font-serif text-[14.5px] italic leading-none text-[#122938] drop-shadow-[0_1px_0_rgba(255,255,255,0.65)]">
          Greetings from
        </span>
      </div>

      {/* Rich bottom banner with peak window & title */}
      <div className="relative z-10 bg-gradient-to-t from-[#0d1926]/95 via-[#0d1926]/72 to-transparent px-2 pb-2.5 pt-8 text-center">
        <div className="sp-font-display text-[15px] uppercase leading-[0.94] tracking-[0.04em] text-[#f6d565]">
          {title}
        </div>
        <div className="sp-font-mono mt-1 text-[6.8px] font-semibold uppercase tracking-[0.14em] text-white/90">
          {windowLabel} · IST
        </div>
      </div>
    </div>
    <GlossyVinylSheen />
  </div>
  );
};

/** 2. Premium Illustrated Die-Cut Book, Ceramic Cup & Token Badge Sticker (Ch.07 Knowledge Library) */
export const BookTokenVinylSticker: React.FC<{
  badgeTop: string;
  bottomValue: string;
  className?: string;
}> = ({ badgeTop, bottomValue, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  const cupId = `bt-cup-${uid}`;
  const sunId = `bt-sun-${uid}`;
  return (
  <div
    className={`relative w-[138px] overflow-hidden rounded-[18px] border-[3.5px] border-[#fcfbf7] bg-[#f8f5ec] p-1.5 select-none ${className}`}
    style={{ boxShadow: VINYL_SHADOW }}
  >
    {/* Top dark ribbon pill */}
    <div className="relative z-10 rounded-[5px] bg-[#1a1d26] px-1.5 py-1 text-center shadow-sm">
      <span className="sp-font-mono block truncate text-[6.5px] font-bold uppercase tracking-[0.08em] text-[#f4d86b]">
        {badgeTop}
      </span>
    </div>

    {/* Rich illustrated open books + cobalt inkwell cup + quill + sunburst */}
    <svg viewBox="0 0 120 92" className="relative z-10 mt-1 h-[84px] w-full" aria-hidden="true">
      <defs>
        <linearGradient id={cupId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#657ee4" />
          <stop offset="55%" stopColor="#3c54c8" />
          <stop offset="100%" stopColor="#1e2f7a" />
        </linearGradient>
        <radialGradient id={sunId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#f6d565" stopOpacity="0.58" />
          <stop offset="100%" stopColor="#f6d565" stopOpacity="0.06" />
        </radialGradient>
      </defs>
      <circle cx="60" cy="46" r="41" fill={`url(#${sunId})`} />
      {/* Delicate halftone rays */}
      <circle cx="24" cy="24" r="2.2" fill="#ebcb62" />
      <circle cx="96" cy="24" r="2" fill="#65b99b" />
      <circle cx="19" cy="48" r="2.4" fill="#ed6b76" />
      {/* Hardcover stacked books */}
      <rect x="13" y="59" width="94" height="16" rx="4" fill="#df5555" stroke="#181920" strokeWidth="2.4" />
      <rect x="20" y="64" width="80" height="6" rx="1.5" fill="#fcfaf4" />
      <rect x="20" y="75" width="80" height="10" rx="3" fill="#2d418c" stroke="#181920" strokeWidth="2.2" />
      <rect x="27" y="78" width="66" height="4" rx="1" fill="#f3eee0" />
      {/* Cobalt ceramic cup */}
      <path d="M35 30h48l-5 28a6 6 0 01-6 5H46a6 6 0 01-6-5l-5-28z" fill={`url(#${cupId})`} stroke="#181920" strokeWidth="2.4" />
      <path d="M82 36c8 0 11 4.5 9.5 9.5-1.5 5-6 7.5-11.5 7.5" fill="none" stroke="#181920" strokeWidth="2.4" />
      <path d="M40 34h10l-3 22H42z" fill="#ffffff" opacity="0.22" />
      {/* Crisp parchment note + sage quill peeking out */}
      <rect x="40" y="10" width="23" height="21" rx="2" transform="rotate(-11 40 10)" fill="#fcfaf4" stroke="#181920" strokeWidth="2" />
      <line x1="45" y1="16" x2="57" y2="14" stroke="#3c54c8" strokeWidth="1.6" strokeLinecap="round" />
      <line x1="46" y1="21" x2="56" y2="19" stroke="#181920" strokeWidth="1.2" strokeLinecap="round" opacity="0.55" />
      <path d="M66 30c4-16 15-24 25-23-2.5 11.5-10 21-22 25.5" fill="#7ec9a2" stroke="#181920" strokeWidth="2" />
      <line x1="63" y1="31" x2="88" y2="8" stroke="#181920" strokeWidth="1.8" strokeLinecap="round" />
      {/* Sadhya twin peak emblem on cup */}
      <path d="M51 47l5-8 4 5 4-4 4 7" stroke="#fcfaf4" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <circle cx="66" cy="39" r="1.8" fill="#f4d86b" />
    </svg>

    {/* Bottom dark token ribbon */}
    <div className="relative z-10 mt-1 rounded-[5px] bg-[#1a1d26] px-1.5 py-1.5 text-center shadow-sm">
      <span className="sp-font-display block text-[12px] leading-none tracking-[0.06em] text-[#f8f5ec]">
        {bottomValue}
      </span>
    </div>
    <GlossyVinylSheen />
  </div>
  );
};

/** 3. Premium Glossy Red "HELLO my name is" Vinyl Name-Tag Sticker (Ch.01 Identity) */
export const HelloNameVinylSticker: React.FC<{
  firstName: string;
  subtitle: string;
  className?: string;
}> = ({ firstName, subtitle, className = '' }) => (
  <div
    className={`relative w-[188px] overflow-hidden rounded-[14px] border-[3.5px] border-[#fcfbf7] bg-[#e04856] p-1.5 select-none ${className}`}
    style={{ boxShadow: VINYL_SHADOW }}
  >
    <div className="pb-1 pt-0.5 text-center leading-none">
      <div className="sp-font-display text-[19px] tracking-[0.05em] text-white drop-shadow-[0_1px_0_rgba(0,0,0,0.18)]">
        HELLO
      </div>
      <div className="sp-font-serif text-[11px] italic text-white/95">my name is</div>
    </div>
    <div className="relative rounded-[4px] bg-[#fcfaf4] px-3 py-2 text-center shadow-[inset_0_1px_3px_rgba(20,16,12,0.12)]">
      {/* Faint ruled signature line like a real paper name badge */}
      <div className="pointer-events-none absolute inset-x-3 bottom-2.5 h-[1px] bg-[#17264b]/12" />
      <span className="sp-font-script relative inline-block -rotate-2 text-[39px] font-bold leading-[0.88] text-[#14151c]">
        {firstName}
      </span>
    </div>
    <div className="sp-font-mono pb-0.5 pt-1 text-center text-[7.5px] font-semibold uppercase tracking-[0.13em] text-white/92">
      {subtitle}
    </div>
    <GlossyVinylSheen />
  </div>
);

/** Helper resolving short token/source label consistently for both peeking tab and popped sticker */
export function getBookStickerCopy(snapshot: StudentPassportSnapshot): { badgeTop: string; bottomValue: string } {
  const { knowledge, creations } = snapshot;
  const badgeTop =
    knowledge.totalTokens > 0
      ? knowledge.bookEquivalent.badgeLabel
      : `${creations.notebooksCount} NOTEBOOKS`;
  const bottomValue =
    knowledge.totalTokens > 0
      ? knowledge.totalTokens >= 1_000_000
        ? `${(knowledge.totalTokens / 1_000_000).toFixed(1)}M TOKENS`
        : `${Math.round(knowledge.totalTokens / 1000)}K TOKENS`
      : `${creations.sourcesCount} SOURCES`;
  return { badgeTop, bottomValue };
}

/**
 * Renders ALL 3 stickers anchored around the open hardcover diary in their exact persistent slots.
 *   - Inactive page: each sticker sits cleanly tucked behind the cover edge so tabs never vanish!
 *   - Active page (`ch01`, `ch07`, `ch09`): that page's sticker glides smoothly OUT into full view!
 */
export const PersistentOpenStickers: React.FC<{
  activeChapter?: GatePageId;
  snapshot: StudentPassportSnapshot;
}> = ({ activeChapter, snapshot }) => {
  const { badgeTop, bottomValue } = getBookStickerCopy(snapshot);
  const { rhythm, identity, year } = snapshot;
  const isCh01 = activeChapter === 'ch01';
  const isCh07 = activeChapter === 'ch07';
  const isCh09 = activeChapter === 'ch09';

  return (
    <>
      {/* SLOT 1 — Top-Right Vintage Postcard (full slide-out on Ch.09, real sticker tucked behind hardcover elsewhere) */}
      {isCh09 ? (
        <motion.div
          key="pc-pop"
          initial={{ x: -58, y: 20, rotate: -2, scale: 0.92 }}
          animate={{ x: 0, y: 0, rotate: 6, scale: 1 }}
          transition={{ type: 'spring', stiffness: 165, damping: 17, delay: 0.34 }}
          className="sp-pop-sticker pointer-events-none absolute -top-10 -right-5 z-30"
        >
          <PostcardVinylSticker title={rhythm.postcardTitle} windowLabel={rhythm.peakWindowLabel} />
        </motion.div>
      ) : (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-[34px] right-[122px] z-0"
          style={{ transform: 'rotate(-2deg)' }}
        >
          <PostcardVinylSticker title={rhythm.postcardTitle} windowLabel={rhythm.peakWindowLabel} />
        </div>
      )}

      {/* SLOT 2 — Mid-Right Book/Quill Token Sticker (full slide-out on Ch.07, real sticker tucked behind hardcover elsewhere) */}
      {isCh07 ? (
        <motion.div
          key="bt-pop"
          initial={{ x: -34, y: 4, rotate: 2.8, scale: 0.94 }}
          animate={{ x: 0, y: 0, rotate: 6.5, scale: 1 }}
          transition={{ type: 'spring', stiffness: 165, damping: 17, delay: 0.34 }}
          className="sp-pop-sticker pointer-events-none absolute -right-[64px] top-[27%] z-30"
        >
          <BookTokenVinylSticker badgeTop={badgeTop} bottomValue={bottomValue} />
        </motion.div>
      ) : (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-[36px] top-[27%] z-0"
          style={{ transform: 'rotate(2.8deg)' }}
        >
          <BookTokenVinylSticker badgeTop={badgeTop} bottomValue={bottomValue} />
        </div>
      )}

      {/* SLOT 3 — Lower-Right Red HELLO Name-Tag Sticker (full slide-out on Ch.01, real sticker tucked behind hardcover elsewhere) */}
      {isCh01 ? (
        <motion.div
          key="hello-pop"
          initial={{ x: -64, y: -14, rotate: 5.5, scale: 0.92 }}
          animate={{ x: 0, y: 0, rotate: -9.5, scale: 1 }}
          transition={{ type: 'spring', stiffness: 165, damping: 17, delay: 0.34 }}
          className="sp-pop-sticker pointer-events-auto absolute -bottom-6 -right-14 z-30"
        >
          <HelloNameVinylSticker
            firstName={identity.firstName}
            subtitle={`${identity.targetExam} · ${year}`}
          />
        </motion.div>
      ) : (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-[30px] bottom-[9%] z-0"
          style={{ transform: 'rotate(5.5deg)' }}
        >
          <HelloNameVinylSticker
            firstName={identity.firstName}
            subtitle={`${identity.targetExam} · ${year}`}
          />
        </div>
      )}
    </>
  );
};
