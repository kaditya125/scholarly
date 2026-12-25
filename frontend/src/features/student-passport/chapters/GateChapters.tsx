import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, ArrowRight, Grid3X3 } from 'lucide-react';
import { StudentPassportSnapshot } from '../types/studentPassport.types';
import { SadhyaDotMatrixEmblem } from '../../../components/passport/PassportAssets';
import { SpineStitching } from './Chapters03to07';

/**
 * Printed-photo student portrait box:
 *   - Uses the actual student profile photo (`<img>`) with editorial print grading,
 *     inner cream mounting border, and subtle paper grain when available.
 *   - Falls back cleanly to a cobalt halftone initials identity bust (never a fake portrait).
 */
const StudentPortraitFrame: React.FC<{
  photoURL: string | null;
  displayName: string;
  initials: string;
}> = ({ photoURL, displayName, initials }) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [photoURL]);

  const showPhoto = Boolean(photoURL && !imgFailed);

  const bgDots = React.useMemo(() => {
    const arr: { x: number; y: number; r: number }[] = [];
    let s = 1337;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
    for (let y = 6; y < 194; y += 8) {
      for (let x = 6; x < 156; x += 8) {
        const edgeFade = Math.hypot((x - 80) / 84, (y - 96) / 100);
        if (rand() < (edgeFade > 0.72 ? 0.3 : 0.12)) {
          arr.push({ x, y, r: 0.9 + rand() * 1.05 });
        }
      }
    }
    return arr;
  }, []);

  if (showPhoto) {
    return (
      <div className="relative h-full w-full bg-[#fcfaf4] p-[6px]">
        <div className="relative h-full w-full overflow-hidden border border-[#17264b]/18 bg-[#ebe5d6]">
          <img
            src={photoURL!}
            alt={`${displayName}'s profile portrait`}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover object-top"
            style={{
              filter: 'contrast(1.06) saturate(0.88) sepia(0.10)',
            }}
          />
          {/* Subtle matte editorial print vignette & paper tint */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse at 50% 42%, rgba(255,250,238,0) 56%, rgba(23,38,75,0.16) 100%)',
            }}
          />
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.14]"
            style={{
              backgroundImage: 'radial-gradient(rgba(23,38,75,0.35) 0.5px, transparent 0)',
              backgroundSize: '4px 4px',
            }}
          />
        </div>
        {/* Corner mounting marks */}
        <span className="pointer-events-none absolute left-1.5 top-1.5 h-3 w-3 border-l-2 border-t-2 border-[#2d45bf]" />
        <span className="pointer-events-none absolute right-1.5 top-1.5 h-3 w-3 border-r-2 border-t-2 border-[#2d45bf]" />
        <span className="pointer-events-none absolute bottom-1.5 left-1.5 h-3 w-3 border-b-2 border-l-2 border-[#2d45bf]" />
        <span className="pointer-events-none absolute bottom-1.5 right-1.5 h-3 w-3 border-b-2 border-r-2 border-[#2d45bf]" />
      </div>
    );
  }

  return (
    <svg viewBox="0 0 160 196" className="h-full w-full block" role="img" aria-label={`${displayName} initials emblem`}>
      <rect width="160" height="196" fill="#f7f5f0" />
      {bgDots.map((d, i) => (
        <circle key={i} cx={d.x} cy={d.y} r={d.r} fill="#3c56db" opacity="0.45" />
      ))}
      <defs>
        <pattern id="sp-gate-bust-dots" width="4" height="4" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.5" fill="#3a57db" />
        </pattern>
      </defs>
      {/* Geometric halftone shoulder emblem (initials-only identity, no generated face) */}
      <path d="M 16 196 C 18 142, 46 122, 80 122 C 114 122, 142 142, 144 196 Z" fill="url(#sp-gate-bust-dots)" />
      <path d="M 24 196 C 26 148, 50 130, 80 130 C 110 130, 134 148, 136 196 Z" fill="#3d59df" opacity="0.93" />
      <path d="M 102 169 l3.5-6 2.5 3.5 2.5-2.5 2.5 5" stroke="#f7f5f0" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" fill="none" opacity="0.88" />
      <circle cx="80" cy="76" r="37" fill="#f7f5f0" />
      <circle cx="80" cy="76" r="34" fill="#3d59df" />
      <circle cx="80" cy="76" r="29" fill="none" stroke="#f7f5f0" strokeWidth="2" strokeDasharray="3 3" />
      <text
        x="80"
        y="88"
        textAnchor="middle"
        fontFamily="Anton, sans-serif"
        fontSize="31"
        letterSpacing="1"
        fill="#fcfaf4"
      >
        {initials}
      </text>
      {/* Crisp corner crop brackets */}
      <path d="M 10 22 V 10 H 22 M 138 10 H 150 V 22 M 10 174 V 186 H 22 M 138 186 H 150 V 174" fill="none" stroke="#2d45bf" strokeWidth="2" />
    </svg>
  );
};

/**
 * Pure HTML/CSS/SVG editorial renderings for the Phase 4 Visual Approval Gate:
 *   - Cover (Physical pebbled cobalt leather)
 *   - Chapter 01 — Meet the Learner
 *   - Chapter 02 — Your Year, Stamped (+ Interactive Gatefold Daily Wall)
 *
 * Used by LightweightEdition (mobile default, reduced-motion default, and user mode switch)
 * and keeps all typography 100% selectable, sharp, and accessible.
 */

export const GateFrontCover: React.FC<{ snapshot: StudentPassportSnapshot; onOpen: () => void }> = ({
  snapshot,
  onOpen,
}) => {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, px: 50, py: 35, hovered: false });

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2; // -1..1
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2; // -1..1
    setTilt({
      rx: -ny * 7.5,
      ry: nx * 9,
      px: Math.round(50 + nx * 36),
      py: Math.round(50 + ny * 36),
      hovered: true,
    });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, px: 50, py: 35, hovered: false });
  };

  return (
    <div
      className="relative flex items-center justify-center"
      style={{ perspective: '1300px' }}
    >
      {/* Physical printed & die-cut peeking inserts behind cover (react softly on cover hover) */}
      <div
        className="sp-sticker-peek pointer-events-none absolute -top-7 left-[22%] h-16 w-32 overflow-hidden rounded-t-xl border-[3px] border-white/95 shadow-lg transition-transform duration-500"
        style={{
          background: 'linear-gradient(180deg, #9fc7e8 0%, #d8eaf7 68%, #f4efe2 100%)',
          transform: tilt.hovered ? 'translateY(-4px) rotate(-1.5deg)' : undefined,
        }}
      >
        <div className="absolute right-4 top-2.5 h-3.5 w-3.5 rounded-full bg-[#f5d278]" />
        <div className="absolute bottom-0 right-5 h-7 w-2 bg-[#fff9f0]" />
        <div className="absolute bottom-5 right-5 h-2 w-2 bg-[#cf4d54]" />
        <span className="sp-font-serif relative z-10 block px-2 pt-1.5 text-[12px] italic text-[#182b52]">
          Greetings from
        </span>
      </div>

      {/* Die-cut illustrated academic sticker tab on mid-right */}
      <div
        className="pointer-events-none absolute top-[28%] -right-5 h-32 w-12 overflow-hidden rounded-r-2xl border-[3px] border-[#fcfaf4] bg-[#ebcb62] shadow-lg transition-transform duration-500"
        style={{
          transform: tilt.hovered ? 'translateX(4px) rotate(3.5deg)' : 'rotate(2deg)',
        }}
      >
        <div className="absolute inset-x-0 bottom-0 h-16 bg-[#1e356e]" />
        <div className="absolute right-1.5 top-3 h-3 w-3 rounded-full bg-[#ed6b76]" />
        <div className="absolute right-1.5 top-8 h-3 w-3 rounded-full bg-[#ed6b76]" />
        <div className="absolute right-1 bottom-3 h-7 w-5 rounded bg-[#fcfaf4]" />
      </div>

      {/* Die-cut red HELLO name-tag corner peek */}
      <div
        className="pointer-events-none absolute bottom-[12%] -right-5 h-20 w-11 overflow-hidden rounded-r-xl border-[3px] border-[#fcfaf4] bg-[#df4856] shadow-lg transition-transform duration-500"
        style={{
          transform: tilt.hovered ? 'translateX(5px) rotate(8.5deg)' : 'rotate(6deg)',
        }}
      >
        <div className="absolute inset-x-0 bottom-4 top-6 bg-[#fcfaf4]" />
      </div>

      <motion.button
        type="button"
        onClick={onOpen}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        animate={{
          rotateX: tilt.rx,
          rotateY: tilt.ry,
          scale: tilt.hovered ? 1.022 : 1,
        }}
        transition={{ type: 'spring', stiffness: 220, damping: 20, mass: 0.6 }}
        style={{
          transformStyle: 'preserve-3d',
          boxShadow: tilt.hovered
            ? `${Math.round(-tilt.ry * 2.1)}px ${Math.round(30 + tilt.rx * 1.4)}px 68px rgba(6,20,14,0.6), ${Math.round(-tilt.ry)}px 12px 24px rgba(6,20,14,0.34), inset 0 1px 0 rgba(255,255,255,0.22)`
            : undefined,
        }}
        className="sp-leather-cover group relative flex h-[452px] w-[332px] flex-col justify-between overflow-hidden rounded-r-[18px] rounded-l-[6px] px-6 py-6 text-left text-white focus:outline-none focus:ring-2 focus:ring-white/60 sm:h-[516px] sm:w-[400px] sm:px-7 sm:py-7"
        aria-label={`Open ${snapshot.identity.displayName}'s ${snapshot.year} Sadhya Student Passport`}
      >
        {/* Dynamic mouse-tracking leather specular light */}
        <div
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: tilt.hovered ? 1 : 0,
            background: `radial-gradient(circle at ${tilt.px}% ${tilt.py}%, rgba(255,255,255,0.18) 0%, rgba(160,185,255,0.06) 28%, rgba(0,0,0,0) 60%)`,
          }}
        />
        {/* Stitched vertical spine groove */}
        <div
          className="pointer-events-none absolute inset-y-0 left-[9%] w-3"
          style={{
            background:
              'linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(8,12,32,0.55) 50%, rgba(255,255,255,0.14) 65%, rgba(0,0,0,0) 100%)',
          }}
        />
        {/* Animated diagonal metallic foil sheen sweep */}
        <div className="sp-foil-sheen pointer-events-none absolute -inset-y-12 w-[55%]" />

        {/* Top header */}
        <div className="relative z-10 flex items-start justify-between pl-6">
          <span className="sp-font-sans text-[11px] font-bold tracking-[0.14em] text-[#eef2ff]/90">
            SADHYA
          </span>
          <div className="flex flex-col items-center text-center leading-[0.88]">
            <span className="sp-font-display text-[38px] text-[#f0f3ff] sm:text-[42px]">
              STUDENT
            </span>
            <span className="sp-font-display text-[38px] text-[#f0f3ff] sm:text-[42px]">
              PASSPORT
            </span>
          </div>
          <span className="sp-font-sans text-[11px] font-bold tracking-[0.06em] text-[#eef2ff]/90">
            {snapshot.year}
          </span>
        </div>

        {/* Center dot-matrix emblem */}
        <div className="relative z-10 my-auto flex items-center justify-center pl-6">
          <SadhyaDotMatrixEmblem variant="foil" className="w-[228px] h-auto" />
        </div>

        {/* Bottom edition & student name */}
        <div className="relative z-10 flex flex-col items-center pl-6 text-center">
          <span className="sp-font-mono text-[9px] font-semibold tracking-[0.2em] text-[#e2eaff]/70">
            {snapshot.year} EDITION
          </span>
          <span className="sp-font-sans mt-1 text-[13px] font-bold uppercase tracking-[0.16em] text-[#f5f8ff]">
            {snapshot.identity.displayName}
          </span>
        </div>
      </motion.button>
    </div>
  );
};

export const GateCh01Identity: React.FC<{ snapshot: StudentPassportSnapshot; compact?: boolean }> = ({
  snapshot,
  compact = false,
}) => {
  const ledgerRows: [string, string][] = [
    ['PASSPORT NO.', snapshot.identity.passportNumber],
    ['ISSUED BY', 'Sadhya · First Edition'],
    ['TARGET EXAM', snapshot.identity.targetExam],
    ['CLASS / LEVEL', snapshot.identity.classLevel || snapshot.identity.preparationLevel || 'Not set'],
    ['LANGUAGE', snapshot.identity.preferredLanguage || 'English'],
    ['PLAN TIER', snapshot.identity.plan === 'pro' ? 'Sadhya Pro' : 'Free Scholar'],
    ['FIRST STAMP', snapshot.yearActivity.firstActivityDate || 'Awaiting activity'],
  ];

  const leftPage = (
    <div className={`sp-paper-cream relative flex flex-col justify-between p-6 text-[#181a20] sm:p-7 ${compact ? 'rounded-2xl border border-[#17264b]/10 sp-book-shadow' : 'sp-gutter-right h-[530px] w-[412px] rounded-l-[14px]'}`}>
      <div>
        <div className="flex items-center gap-2.5">
          <span className="sp-font-mono rounded-full bg-[#1a1b20] px-2.5 py-0.5 text-[10px] font-bold text-[#fcfaf4]">
            P 01
          </span>
          <span className="sp-font-sans text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#1a1b20]/76">
            Meet the Learner
          </span>
        </div>

        <div className="mt-5 flex items-start gap-4">
          {/* Printed student photo / initials identity block with L-shaped coral offset */}
          <div className="relative h-[196px] w-[160px] shrink-0">
            <div className="absolute -bottom-2 -right-2 h-full w-full bg-[#ed6b76]" />
            <div className="relative h-full w-full overflow-hidden border border-[#17264b]/15 bg-[#fcfaf4]">
              <StudentPortraitFrame
                photoURL={snapshot.identity.photoURL}
                displayName={snapshot.identity.displayName}
                initials={snapshot.identity.initials}
              />
            </div>
          </div>

          {/* Right telemetry stack */}
          <div className="flex flex-1 flex-col pt-1">
            <span className="sp-font-mono text-[9px] font-semibold tracking-[0.12em] text-[#1a1b20]/55">
              DAYS ACTIVE
            </span>
            <span className="sp-font-display -mt-1 text-[44px] leading-none text-[#3b54d8]">
              {snapshot.yearActivity.activeDays}
            </span>

            <span className="sp-font-mono mt-3 text-[9px] font-semibold tracking-[0.12em] text-[#1a1b20]/55">
              MILESTONES
            </span>
            <span className="sp-font-display -mt-0.5 text-[34px] leading-none text-[#181a20]">
              {snapshot.creations.totalMilestones}
            </span>

            <span className="sp-font-mono mt-3 inline-flex w-fit rounded bg-[#17264b] px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] text-[#fcfaf4]">
              {snapshot.identity.targetExam}
            </span>
            {snapshot.identity.joinedMonthLabel && (
              <span className="sp-font-mono mt-1.5 text-[9px] uppercase tracking-[0.08em] text-[#1a1b20]/55">
                Since {snapshot.identity.joinedMonthLabel}
              </span>
            )}
          </div>
        </div>

        {/* Chromatic Display Name */}
        <div className="mt-5">
          <h2 className="sp-font-display sp-chroma-name text-[38px] uppercase leading-[0.95] sm:text-[42px]">
            {snapshot.identity.displayName}
          </h2>
          {snapshot.identity.subjects.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {snapshot.identity.subjects.slice(0, 4).map((sub) => (
                <span
                  key={sub}
                  className="sp-font-mono rounded border border-[#17264b]/15 bg-[#17264b]/[0.05] px-2 py-0.5 text-[8.5px] font-semibold uppercase tracking-[0.06em] text-[#17264b]"
                >
                  {sub}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 2-line ICAO MRZ strip */}
      <div className="mt-5 rounded-md bg-[#ded7c6]/70 px-3.5 py-2.5 sp-font-mono text-[9px] font-semibold tracking-[0.06em] text-[#171c2a]/85 sm:text-[9.5px]">
        <div className="overflow-hidden text-ellipsis whitespace-nowrap">{snapshot.identity.mrzLine1}</div>
        <div className="mt-1 overflow-hidden text-ellipsis whitespace-nowrap">{snapshot.identity.mrzLine2}</div>
      </div>
    </div>
  );

  const rightPage = (
    <div className={`sp-paper-cream relative flex flex-col justify-between p-6 text-[#181a20] sm:p-7 ${compact ? 'rounded-2xl border border-[#17264b]/10 sp-book-shadow' : 'sp-gutter-left h-[530px] w-[412px] rounded-r-[14px]'}`}>
      <div>
        <h3 className="sp-font-display text-[36px] uppercase leading-[0.95] text-[#181a20]">
          Learner
          <br />
          Profile
        </h3>
        <p className="sp-font-serif mt-2.5 text-[17px] italic leading-snug text-[#181a20]/80">
          {snapshot.identity.targetYear
            ? `Issued to ${snapshot.identity.firstName} for the ${snapshot.identity.targetExam} ${snapshot.identity.targetYear} cycle.`
            : `Issued to ${snapshot.identity.firstName} for the ${snapshot.year} Sadhya learning cycle.`}
        </p>

        <dl className="mt-4 divide-y divide-[#17264b]/12 border-y border-[#17264b]/12">
          {ledgerRows.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between py-2 text-[11px]">
              <dt className="sp-font-mono text-[9px] font-semibold tracking-[0.1em] text-[#17264b]/55">{k}</dt>
              <dd className="sp-font-sans font-semibold text-[#17264b]">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      {/* Tilted HELLO sticker — pops out over the bottom-right edge of the diary on mobile */}
      {compact && (
        <div className="mt-4 flex justify-end">
          <motion.div
            initial={{ x: -34, y: -14, rotate: -1, scale: 0.9, opacity: 0 }}
            animate={{ x: 0, y: 0, rotate: -8, scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 175, damping: 17, delay: 0.34 }}
            className="w-[174px] overflow-hidden rounded-xl border-[3px] border-[#fcfaf4] bg-[#e24c5b] p-1.5 shadow-xl"
          >
            <div className="pb-1 text-center leading-none">
              <div className="sp-font-display text-[17px] tracking-wide text-white">HELLO</div>
              <div className="sp-font-serif text-[10.5px] italic text-white/95">my name is</div>
            </div>
            <div className="rounded bg-[#fcfaf4] px-2 py-1.5 text-center">
              <span className="sp-font-script inline-block -rotate-2 text-[34px] font-bold leading-[0.95] text-[#14151c]">
                {snapshot.identity.firstName}
              </span>
            </div>
            <div className="sp-font-mono pt-1 text-center text-[7.5px] font-semibold uppercase tracking-[0.12em] text-white/90">
              {snapshot.identity.targetExam} · {snapshot.year}
            </div>
          </motion.div>
        </div>
      )}

      {!compact && (
        <div className="sp-font-mono pointer-events-none absolute right-2 top-[22%] flex flex-col gap-3 text-[9px] font-semibold text-[#17264b]/25">
          {'SADHYA'.split('').map((ch, i) => (
            <span key={i}>{ch}</span>
          ))}
        </div>
      )}
    </div>
  );

  if (compact) {
    return <div className="flex w-full max-w-[440px] flex-col gap-4">{leftPage}{rightPage}</div>;
  }

  return (
    <div className="sp-book-shadow relative flex rounded-[14px] border-2 border-[#1f3278]">
      {/* Subtle layered deckled paper stack edges */}
      <div className="sp-paper-stack-edge-left pointer-events-none absolute inset-y-0 left-0 z-20 w-[4px] rounded-l-[12px]" />
      <div className="sp-paper-stack-edge-right pointer-events-none absolute inset-y-0 right-0 z-20 w-[4px] rounded-r-[12px]" />
      {/* Stitched linen binding thread loops along spine */}
      <SpineStitching />
      {leftPage}
      {rightPage}

      {/* Physical die-cut HELLO name-tag sticker sliding OUT past the diary corner onto the mat */}
      <motion.div
        initial={{ x: -86, y: -24, rotate: 2, scale: 0.88, opacity: 0 }}
        animate={{ x: 0, y: 0, rotate: -10, scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 165, damping: 16, delay: 0.56 }}
        className="sp-pop-sticker pointer-events-auto absolute -bottom-7 -right-14 z-30 w-[188px] overflow-hidden rounded-xl border-[3px] border-[#fcfaf4] bg-[#e24c5b] p-1.5 shadow-[0_18px_36px_rgba(8,18,14,0.45)]"
      >
        <div className="pb-1 text-center leading-none">
          <div className="sp-font-display text-[19px] tracking-wide text-white">HELLO</div>
          <div className="sp-font-serif text-[11px] italic text-white/95">my name is</div>
        </div>
        <div className="rounded bg-[#fcfaf4] px-2.5 py-2 text-center shadow-inner">
          <span className="sp-font-script inline-block -rotate-2 text-[38px] font-bold leading-[0.9] text-[#12131a]">
            {snapshot.identity.firstName}
          </span>
        </div>
        <div className="sp-font-mono pt-1 text-center text-[7.5px] font-semibold uppercase tracking-[0.12em] text-white/90">
          {snapshot.identity.targetExam} · {snapshot.year}
        </div>
      </motion.div>
    </div>
  );
};

export const GateCh02YearStamped: React.FC<{
  snapshot: StudentPassportSnapshot;
  wallOpen: boolean;
  onToggleWall: () => void;
  compact?: boolean;
}> = ({ snapshot, wallOpen, onToggleWall, compact = false }) => {
  const monthNames = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const levelColors = ['#e6e0d2', '#b9c6f2', '#738ce4', '#3d56d8', '#17264b'];

  const byMonth: { date: string; level: 0 | 1 | 2 | 3 | 4 }[][] = Array.from({ length: 12 }, () => []);
  for (const d of snapshot.yearActivity.dailyHeatmap) {
    const m = Number(d.date.slice(5, 7)) - 1;
    if (m >= 0 && m < 12) byMonth[m].push({ date: d.date, level: d.level });
  }

  const leftPage = (
    <div className={`sp-paper-cream relative flex flex-col justify-between p-6 text-[#181a20] sm:p-7 ${compact ? 'rounded-2xl border border-[#17264b]/10 sp-book-shadow' : 'sp-gutter-right h-[530px] w-[412px] rounded-l-[14px]'}`}>
      <div>
        <div className="flex items-center gap-2.5">
          <span className="sp-font-mono rounded-full bg-[#1a1b20] px-2.5 py-0.5 text-[10px] font-bold text-[#fcfaf4]">
            P 02
          </span>
          <span className="sp-font-sans text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#1a1b20]/76">
            Your Year, Stamped
          </span>
        </div>

        <h2 className="sp-font-display mt-3 text-[34px] uppercase leading-[0.95] text-[#181a20]">
          Your Year, Stamped
        </h2>
        <p className="sp-font-serif mt-2 text-[16px] leading-snug text-[#181a20]/82">
          {snapshot.yearActivity.narrative}
        </p>

        {/* 4x3 circular monthly ink stamps with staggered rubber-stamp pop-in */}
        <div className="mt-4 grid grid-cols-4 gap-2.5">
          {snapshot.yearActivity.months.map((m, idx) => (
            <div
              key={m.label}
              className="sp-stamp-pop flex items-center justify-center"
              style={{ animationDelay: `${110 + idx * 38}ms` }}
            >
              <div
                className={`relative flex h-[62px] w-[62px] flex-col items-center justify-center rounded-full text-center transition-transform duration-200 hover:scale-105 ${
                  m.status === 'peak'
                    ? 'bg-[#3b54d8] text-white ring-[3px] ring-[#ed6b76] ring-offset-2 ring-offset-[#f4f0e6]'
                    : m.status === 'active'
                      ? 'border-2 border-[#3f57d8] text-[#3f57d8]'
                      : 'border border-dashed border-[#17264b]/25 text-[#17264b]/42'
                }`}
              >
                <span className="sp-font-display text-[14px] leading-none">{m.label}</span>
                <span className="sp-font-mono mt-0.5 text-[8px] font-semibold uppercase tracking-tight">
                  {m.status === 'not_started'
                    ? 'NOT YET'
                    : m.status === 'off'
                      ? 'OFF'
                      : `${m.activeDays}D`}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Verified consistency strip */}
      <div className="mt-4 grid grid-cols-4 gap-2 border-t border-[#17264b]/15 pt-3">
        {[
          ['ACTIVE', String(snapshot.yearActivity.activeDays)],
          ['MONTHS', `${snapshot.yearActivity.activeMonths}/12`],
          ['BEST', `${snapshot.rhythm.longestStreak}D`],
          ['NOW', `${snapshot.rhythm.currentStreak}D`],
        ].map(([lbl, val], i) => (
          <div key={lbl}>
            <div className="sp-font-mono text-[8px] font-semibold tracking-[0.1em] text-[#17264b]/55">{lbl}</div>
            <div className={`sp-font-display text-[22px] leading-tight ${i === 0 ? 'text-[#3b54d8]' : 'text-[#181a20]'}`}>
              {val}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const rightPage = (
    <div className={`sp-paper-coral relative flex flex-col justify-between p-6 text-[#1b1a18] sm:p-7 ${compact ? 'rounded-2xl sp-book-shadow' : 'sp-gutter-left h-[530px] w-[412px] rounded-r-[14px]'}`}>
      {/* Subtle right-edge folded-leaf highlight hinting at the hidden gatefold wall */}
      {!compact && !wallOpen && (
        <div
          className="pointer-events-none absolute inset-y-0 right-0 w-[10px] rounded-r-[14px]"
          style={{
            background:
              'linear-gradient(90deg, rgba(27,26,24,0) 0%, rgba(27,26,24,0.10) 55%, rgba(255,250,242,0.45) 100%)',
          }}
        />
      )}

      <div>
        <div className="flex items-center gap-2.5">
          <span className="sp-font-mono rounded-full bg-[#1a1b20] px-2.5 py-0.5 text-[10px] font-bold text-[#fcfaf4]">
            THE WALL
          </span>
          <span className="sp-font-sans text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#1b1a18]/78">
            {snapshot.year} Daily Log
          </span>
        </div>

        <div className="sp-font-display mt-3 text-[104px] leading-[0.86] text-[#1b1a18]">
          {snapshot.yearActivity.activeDays}
        </div>
        <div className="sp-font-serif text-[30px] italic leading-tight text-[#1b1a18]">
          {snapshot.yearActivity.activeDays === 1 ? 'active day.' : 'active days.'}
        </div>
        <p className="sp-font-serif mt-2 text-[15.5px] leading-snug text-[#1b1a18]/84">
          Every square on the fold-out wall marks a real day you studied, practised, or created on Sadhya.
        </p>

        <div className="mt-3.5 space-y-1.5">
          <div className="sp-font-mono rounded-lg bg-[#1b1a18]/12 px-3 py-1.5 text-[9.5px] font-bold tracking-[0.06em] text-[#1b1a18]">
            BEST STREAK: {snapshot.rhythm.longestStreak} DAYS
            {snapshot.rhythm.streakRangeLabel ? ` (${snapshot.rhythm.streakRangeLabel})` : ''}
          </div>
          {snapshot.yearActivity.firstActivityDate && (
            <div className="sp-font-mono rounded-lg bg-[#1b1a18]/12 px-3 py-1.5 text-[9.5px] font-bold tracking-[0.06em] text-[#1b1a18]">
              FIRST STAMP: {snapshot.yearActivity.firstActivityDate} (IST)
            </div>
          )}
        </div>
      </div>

      {/* Restrained folded-out preview strip + crisp action button */}
      <div className="mt-3">
        {!wallOpen && (
          <div className="mb-3 rounded-lg border border-[#1b1a18]/18 bg-[#fcfaf4]/78 px-3 py-2.5 backdrop-blur-[1px]">
            <div className="flex items-center justify-between">
              <span className="sp-font-sans flex items-center gap-1.5 text-[9.5px] font-bold uppercase tracking-[0.1em] text-[#1b1a18]/78">
                <Grid3X3 className="h-3 w-3 text-[#1b1a18]/75" /> Fold-Out Year Grid
              </span>
              <span className="sp-font-mono text-[8.5px] font-semibold text-[#1b1a18]/60">
                12M · IST
              </span>
            </div>
            {/* Authentic miniature 12-month density teaser sourced directly from dailyHeatmap */}
            <div className="mt-2 space-y-[1.5px]" aria-hidden="true">
              {byMonth.map((days, mIdx) => (
                <div key={monthNames[mIdx]} className="grid grid-cols-[repeat(31,minmax(0,1fr))] gap-[1.5px]">
                  {days.slice(0, 31).map((d) => (
                    <span
                      key={d.date}
                      className="h-[3.5px] rounded-[0.8px]"
                      style={{
                        backgroundColor:
                          d.level === 0
                            ? 'rgba(27,26,24,0.12)'
                            : ['#e6e0d2', '#9fb1ee', '#627ee2', '#344ed4', '#17264b'][d.level],
                      }}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onToggleWall}
          className="sp-font-sans inline-flex w-full items-center justify-between rounded-lg bg-[#1b1a18] px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#fcfaf4] transition hover:bg-black focus:outline-none focus:ring-2 focus:ring-white/60"
        >
          <span>{wallOpen ? 'Close The Wall' : `Unfold ${snapshot.year} Study Wall`}</span>
          {wallOpen ? <ArrowLeft className="h-3.5 w-3.5" /> : <ArrowRight className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  );

  const wallPanel = (
    <div className={`sp-paper-cream relative flex flex-col justify-between p-5 text-[#181a20] sm:p-6 ${compact ? 'rounded-2xl border border-[#17264b]/10 sp-book-shadow' : 'h-[530px] w-[360px] rounded-r-[14px] border-l border-[#17264b]/15 shadow-2xl'}`}>
      <div>
        <h3 className="sp-font-display text-[26px] uppercase leading-none text-[#181a20]">
          {snapshot.year} Study Wall
        </h3>
        <p className="sp-font-mono mt-1 text-[8.5px] font-semibold tracking-[0.12em] text-[#181a20]/60">
          EVERY SQUARE IS ONE DAY · IST
        </p>

        <div className="mt-3.5 space-y-2">
          {byMonth.map((days, m) => (
            <div key={monthNames[m]} className="flex items-center gap-2">
              <span className="sp-font-mono w-7 shrink-0 text-[8.5px] font-bold text-[#181a20]/70">
                {monthNames[m]}
              </span>
              <div className="grid flex-1 grid-cols-[repeat(16,minmax(0,1fr))] gap-[2.5px] sm:grid-cols-[repeat(31,minmax(0,1fr))]">
                {days.map((d) => (
                  <div
                    key={d.date}
                    title={`${d.date}: level ${d.level}`}
                    className="aspect-square rounded-[2px]"
                    style={{ backgroundColor: levelColors[d.level] }}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-[#17264b]/12 pt-2.5">
        <div className="flex items-center gap-1">
          <span className="sp-font-mono mr-1 text-[8px] font-semibold text-[#181a20]/60">LESS</span>
          {levelColors.map((col) => (
            <span key={col} className="h-2.5 w-2.5 rounded-[2px]" style={{ backgroundColor: col }} />
          ))}
          <span className="sp-font-mono ml-1 text-[8px] font-semibold text-[#181a20]/60">MORE</span>
        </div>
        <span className="sp-font-mono text-[8.5px] font-bold text-[#17264b]">
          {snapshot.yearActivity.activeDays} DAYS
        </span>
      </div>
    </div>
  );

  if (compact) {
    return (
      <div className="flex w-full max-w-[440px] flex-col gap-4">
        {leftPage}
        {rightPage}
        <AnimatePresence>
          {wallOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              {wallPanel}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div className="sp-book-shadow sp-preserve-3d relative flex rounded-[14px] border-2 border-[#1f3278]">
      {/* Subtle layered deckled paper stack edges */}
      <div className="sp-paper-stack-edge-left pointer-events-none absolute inset-y-0 left-0 z-20 w-[4px] rounded-l-[12px]" />
      {/* Stitched linen binding thread loops along spine */}
      <SpineStitching leftStyle="412px" />
      {leftPage}
      {rightPage}
      <AnimatePresence initial={false}>
        {wallOpen && (
          <motion.div
            key="gatefold"
            style={{ transformOrigin: 'left center' }}
            initial={{ width: 0, opacity: 0, rotateY: -72 }}
            animate={{ width: 360, opacity: 1, rotateY: 0 }}
            exit={{ width: 0, opacity: 0, rotateY: -72 }}
            transition={{ duration: 0.62, ease: [0.22, 1, 0.36, 1] }}
            className="relative overflow-hidden rounded-r-[12px]"
          >
            {/* Dynamic hinge crease shadow across newly unfolded daily wall */}
            <div className="sp-gatefold-crease pointer-events-none absolute inset-y-0 left-0 z-10 w-10" />
            {wallPanel}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
