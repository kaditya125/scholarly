import React from 'react';
import { SadhyaDotMatrixEmblem } from '../../../components/passport/PassportAssets';
import {
  HARDCOVER_OPEN_H,
  HARDCOVER_OPEN_W,
  HARDCOVER_PAD_X,
  HARDCOVER_PAD_Y,
  SPREAD_PAGE_H,
  SPREAD_PAGE_W,
} from '../chapters/HardcoverShell';
import { StudentPassportSnapshot } from '../types/studentPassport.types';

export interface BookCoverTransitionProps {
  mode: 'open' | 'close';
  snapshot: StudentPassportSnapshot;
  /** Live inner spread shown inside the opening/closing hardcover (Ch.01 when opening, Ch.13 when closing) */
  innerSpread: React.ReactNode;
}

/**
 * Physical hinge transition for opening the front cover (`cover -> ch01`)
 * and naturally closing the hardcover diary into the minimalist back cover (`ch13 -> back`).
 */
export const BookCoverTransition: React.FC<BookCoverTransitionProps> = ({
  mode,
  snapshot,
  innerSpread,
}) => {
  const halfCoverW = HARDCOVER_OPEN_W / 2; // 423px

  if (mode === 'open') {
    return (
      <div
        data-cover-anim="open"
        className="sp-preserve-3d sp-book-open-shift relative flex items-center justify-center"
        style={{ width: HARDCOVER_OPEN_W, height: HARDCOVER_OPEN_H }}
        aria-hidden="true"
      >
        {/* Inner Ch.01 spread: right half crisp underneath; left half appears cleanly behind sweeping cover */}
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
          style={{ clipPath: 'inset(0 50% 0 0)', animation: 'sp-book-close-left-fade 0.92s ease-out reverse forwards' }}
          data-flipping="true"
        >
          {innerSpread}
        </div>
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
          style={{ clipPath: 'inset(0 0 0 50%)' }}
          data-flipping="true"
        >
          {innerSpread}
        </div>

        {/* Midday directional shadow sweeping across pages as front cover swings left */}
        <div
          className="sp-cover-cast-shadow pointer-events-none absolute rounded-[10px]"
          style={{
            left: HARDCOVER_PAD_X,
            top: HARDCOVER_PAD_Y,
            width: SPREAD_PAGE_W * 2,
            height: SPREAD_PAGE_H,
            zIndex: 35,
            background:
              'linear-gradient(90deg, rgba(8,18,16,0.44) 0%, rgba(8,18,16,0.18) 38%, rgba(8,18,16,0) 72%)',
          }}
        />

        {/* Hinged front pebbled cobalt leather cover rotating open around central spine */}
        <div
          className="sp-preserve-3d sp-cover-open-hinge absolute"
          style={{
            left: halfCoverW,
            top: 0,
            width: halfCoverW,
            height: HARDCOVER_OPEN_H,
            zIndex: 45,
          }}
        >
          {/* Outer front cover (visible 0deg -> -90deg) */}
          <div
            className="sp-leather-cover absolute inset-0 flex flex-col justify-between overflow-hidden rounded-r-[18px] rounded-l-[4px] px-7 py-7 text-white"
            style={{ backfaceVisibility: 'hidden' }}
          >
            <div
              className="pointer-events-none absolute inset-y-0 left-[8%] w-3.5"
              style={{
                background:
                  'linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(8,12,32,0.72) 48%, rgba(205,220,255,0.22) 66%, rgba(0,0,0,0) 100%)',
              }}
            />
            <div className="relative z-10 flex items-start justify-between pl-6">
              <span className="sp-font-sans text-[11px] font-bold tracking-[0.14em] text-[#eef2ff]/90">
                SADHYA
              </span>
              <div className="flex flex-col items-center text-center leading-[0.88]">
                <span className="sp-font-display text-[40px] text-[#f0f3ff]">STUDENT</span>
                <span className="sp-font-display text-[40px] text-[#f0f3ff]">PASSPORT</span>
              </div>
              <span className="sp-font-sans text-[11px] font-bold tracking-[0.06em] text-[#eef2ff]/90">
                {snapshot.year}
              </span>
            </div>
            <div className="relative z-10 my-auto flex items-center justify-center pl-6">
              <SadhyaDotMatrixEmblem variant="foil" className="w-[228px] h-auto" />
            </div>
            <div className="relative z-10 flex flex-col items-center pl-6 text-center">
              <span className="sp-font-mono text-[9px] font-semibold tracking-[0.2em] text-[#e2eaff]/70">
                {snapshot.year} EDITION
              </span>
              <span className="sp-font-sans mt-1 text-[13px] font-bold uppercase tracking-[0.16em] text-[#f5f8ff]">
                {snapshot.identity.displayName}
              </span>
            </div>
          </div>

          {/* Inner front endpaper (visible -90deg -> -180deg as cover lays left) */}
          <div
            className="absolute inset-0 rounded-l-[17px] border border-[#1a2654]/60 bg-[#253673]"
            style={{
              transform: 'rotateY(180deg)',
              backfaceVisibility: 'hidden',
              backgroundImage:
                'linear-gradient(270deg, rgba(8,12,30,0.42) 0%, rgba(255,255,255,0.06) 22%, rgba(8,12,30,0.18) 100%)',
            }}
          />
        </div>
      </div>
    );
  }

  // Closing sequence (`ch13 -> back`): right hardcover lifts inward around spine hinge
  // and settles down as the minimalist pebbled cobalt leather back cover!
  return (
    <div
      data-cover-anim="close"
      className="sp-preserve-3d sp-book-close-shift relative flex items-center justify-center"
      style={{ width: HARDCOVER_OPEN_W, height: HARDCOVER_OPEN_H }}
      aria-hidden="true"
    >
      {/* Left half fades beneath as the right hardcover folds inward to center the closed book */}
      <div
        className="sp-book-close-left-fade pointer-events-none absolute inset-0 flex items-center justify-center"
        style={{ clipPath: 'inset(0 50% 0 0)' }}
      >
        <div className="sp-pages-close-compress" data-flipping="true">
          {innerSpread}
        </div>
      </div>

      {/* Stationary RIGHT half (visible under rising right hardcover during initial inward fold) */}
      <div
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
        style={{ clipPath: 'inset(0 0 0 50%)' }}
      >
        <div className="sp-pages-close-compress" data-flipping="true">
          {innerSpread}
        </div>
      </div>

      {/* Moving lower-right midday shadow as hardcover closes over the cream pages */}
      <div
        className="sp-cover-cast-shadow pointer-events-none absolute rounded-[10px]"
        style={{
          left: HARDCOVER_PAD_X,
          top: HARDCOVER_PAD_Y,
          width: SPREAD_PAGE_W * 2,
          height: SPREAD_PAGE_H,
          zIndex: 35,
          background:
            'linear-gradient(270deg, rgba(8,18,16,0.48) 0%, rgba(8,18,16,0.22) 40%, rgba(8,18,16,0) 76%)',
        }}
      />

      {/* Hinged right hardcover rotating inward over spine to land as minimalist back cover */}
      <div
        className="sp-preserve-3d sp-cover-close-hinge absolute"
        style={{
          left: halfCoverW,
          top: 0,
          width: halfCoverW,
          height: HARDCOVER_OPEN_H,
          zIndex: 45,
        }}
      >
        {/* Inner face (0deg -> -90deg): navy endpaper lip + closing Founder's right edge */}
        <div
          className="absolute inset-0 rounded-r-[17px] border border-[#1a2654]/60 bg-[#253673]"
          style={{
            backfaceVisibility: 'hidden',
            backgroundImage:
              'linear-gradient(90deg, rgba(8,12,30,0.42) 0%, rgba(255,255,255,0.06) 24%, rgba(8,12,30,0.22) 100%)',
          }}
        >
          {/* Thin white cream page-block edge compressing beneath closing board */}
          <div className="absolute inset-y-[10px] right-[10px] w-[6px] rounded-r-[3px] bg-[#ede7d9]/90 shadow-inner" />
        </div>

        {/* Outer face (-90deg -> -180deg): minimalist pebbled cobalt leather Back Cover */}
        <div
          className="sp-leather-cover absolute inset-0 flex flex-col items-center justify-between overflow-hidden rounded-l-[18px] rounded-r-[6px] px-7 py-8 text-white"
          style={{
            transform: 'rotateY(180deg)',
            backfaceVisibility: 'hidden',
          }}
        >
          <div
            className="pointer-events-none absolute inset-y-0 right-[9%] w-3.5"
            style={{
              background:
                'linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(8,12,32,0.62) 50%, rgba(205,220,255,0.18) 65%, rgba(0,0,0,0) 100%)',
            }}
          />
          <div className="h-4" />
          <div className="my-auto pr-5">
            <SadhyaDotMatrixEmblem variant="debossed" className="w-[144px] h-auto opacity-85" />
          </div>
          <div className="pr-5 text-center">
            <p className="sp-font-serif text-[21px] italic text-[#e8eeff]/92">
              Best wishes for {snapshot.year + 1}, {snapshot.identity.firstName}.
            </p>
            <p className="sp-font-mono mt-1.5 text-[8.5px] font-semibold tracking-[0.2em] text-[#dde5ff]/62">
              SADHYA STUDENT PASSPORT
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
