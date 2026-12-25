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

export type CoverTransitionMode = 'open-front' | 'close-front' | 'close-back' | 'open-back';

export interface BookCoverTransitionProps {
  mode: CoverTransitionMode;
  snapshot: StudentPassportSnapshot;
  /** Live inner spread shown inside the opening/closing hardcover (Ch.01 for front, Ch.13 for back) */
  innerSpread: React.ReactNode;
}

const FrontCoverFace: React.FC<{ snapshot: StudentPassportSnapshot }> = ({ snapshot }) => (
  <div
    className="sp-leather-cover absolute inset-0 flex flex-col justify-between overflow-hidden rounded-r-[18px] rounded-l-[6px] px-7 py-7 text-white"
    style={{ backfaceVisibility: 'hidden' }}
  >
    <div
      className="pointer-events-none absolute inset-y-0 left-[9%] w-3.5"
      style={{
        background:
          'linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(8,12,32,0.72) 48%, rgba(205,220,255,0.22) 66%, rgba(0,0,0,0) 100%)',
      }}
    />
    <div
      className="pointer-events-none absolute inset-0"
      style={{
        background:
          'linear-gradient(118deg, rgba(255,252,238,0.12) 0%, rgba(255,255,255,0) 36%, rgba(6,10,28,0.18) 100%)',
      }}
    />
    <div className="relative z-10 flex items-start justify-between pl-6">
      <span className="sp-font-sans text-[11px] font-bold tracking-[0.14em] text-[#eef2ff]/90">
        SADHYA
      </span>
      <div className="flex flex-col items-center text-center leading-[0.88]">
        <span className="sp-font-display text-[42px] text-[#f0f3ff]">STUDENT</span>
        <span className="sp-font-display text-[42px] text-[#f0f3ff]">PASSPORT</span>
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
);

const BackCoverFace: React.FC<{ snapshot: StudentPassportSnapshot }> = ({ snapshot }) => (
  <div
    className="sp-leather-cover absolute inset-0 flex flex-col items-center justify-between overflow-hidden rounded-l-[18px] rounded-r-[6px] px-7 py-8 text-white"
    style={{ transform: 'rotateY(180deg)', backfaceVisibility: 'hidden' }}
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
      <SadhyaDotMatrixEmblem variant="debossed" className="w-[154px] h-auto opacity-85" />
    </div>
    <div className="pr-5 text-center">
      <p className="sp-font-serif text-[22px] italic text-[#e8eeff]/92">
        Best wishes for {snapshot.year + 1}, {snapshot.identity.firstName}.
      </p>
      <p className="sp-font-mono mt-1.5 text-[8.5px] font-semibold tracking-[0.2em] text-[#dde5ff]/62">
        SADHYA STUDENT PASSPORT
      </p>
    </div>
  </div>
);

/**
 * Pixel-exact, silky bidirectional hardcover hinge transitions (423x548 <-> 846x548).
 *
 * Uses the ACTUAL inner spread pages (Ch.01 left page / Ch.13 right page) on the inside
 * face of the swinging cobalt leather board so there is zero size snap, zero endpaper
 * flash, and seamless continuity in all four directions:
 *   - `open-front`  (cover -> ch01)
 *   - `close-front` (ch01  -> cover)
 *   - `close-back`  (ch13  -> back)
 *   - `open-back`   (back  -> ch13)
 */
export const BookCoverTransition: React.FC<BookCoverTransitionProps> = ({
  mode,
  snapshot,
  innerSpread,
}) => {
  const halfW = HARDCOVER_OPEN_W / 2; // 423px exact match to GateFrontCover & GateBackCover
  const isFront = mode === 'open-front' || mode === 'close-front';

  if (isFront) {
    const isOpening = mode === 'open-front';
    return (
      <div
        data-cover-anim={mode}
        className={`sp-preserve-3d relative flex items-center justify-center ${
          isOpening ? 'sp-front-open-shift' : 'sp-front-close-shift'
        }`}
        style={{ width: HARDCOVER_OPEN_W, height: HARDCOVER_OPEN_H }}
        aria-hidden="true"
      >
        {/* Stationary RIGHT half (Ch.01 right page + right-edge stickers peeking calmly between pages) */}
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
          style={{ clipPath: 'inset(-80px -120px -80px 50%)' }}
          data-flipping="true"
        >
          {innerSpread}
        </div>

        {/* Soft directional midday shadow sweeping across the right page as the cover swings */}
        <div
          className={`pointer-events-none absolute rounded-[10px] ${
            isOpening ? 'sp-cover-shadow-open' : 'sp-cover-shadow-close'
          }`}
          style={{
            left: HARDCOVER_PAD_X + SPREAD_PAGE_W,
            top: HARDCOVER_PAD_Y,
            width: SPREAD_PAGE_W,
            height: SPREAD_PAGE_H,
            zIndex: 30,
            background:
              'linear-gradient(90deg, rgba(8,18,16,0.46) 0%, rgba(8,18,16,0.18) 38%, rgba(8,18,16,0) 80%)',
          }}
        />

        {/* Swinging front hardcover leaf anchored at exact central spine (x = 423) */}
        <div
          className={`sp-preserve-3d absolute ${
            isOpening ? 'sp-front-open-hinge' : 'sp-front-close-hinge'
          }`}
          style={{
            left: halfW,
            top: 0,
            width: halfW,
            height: HARDCOVER_OPEN_H,
            zIndex: 45,
          }}
        >
          {/* Outer face (0deg -> -90deg): exact resting GateFrontCover */}
          <FrontCoverFace snapshot={snapshot} />

          {/* Inside face (-90deg -> -180deg): exact Ch.01 LEFT page inside cobalt rim (zero flash!) */}
          <div
            className="absolute inset-0 overflow-hidden rounded-l-[17px]"
            style={{
              transform: 'rotateY(180deg)',
              backfaceVisibility: 'hidden',
              boxShadow: 'inset -6px 0 18px rgba(8, 12, 28, 0.24)',
            }}
            data-flipping="true"
          >
            <div
              className="pointer-events-none absolute left-0 top-0"
              style={{ width: HARDCOVER_OPEN_W, height: HARDCOVER_OPEN_H }}
            >
              {innerSpread}
            </div>
            {/* Thin cream paper-block edge visible along outer swinging rim */}
            <div className="pointer-events-none absolute inset-y-[10px] left-[9px] w-[4px] rounded-l-[3px] bg-[#ece5d5]/90" />
          </div>
        </div>
      </div>
    );
  }

  // Back cover transitions (`close-back`: ch13 -> back | `open-back`: back -> ch13)
  const isClosing = mode === 'close-back';
  return (
    <div
      data-cover-anim={mode}
      className={`sp-preserve-3d relative flex items-center justify-center ${
        isClosing ? 'sp-back-close-shift' : 'sp-back-open-shift'
      }`}
      style={{ width: HARDCOVER_OPEN_W, height: HARDCOVER_OPEN_H }}
      aria-hidden="true"
    >
      {/* Stationary LEFT half (Ch.13 Founder's Note clipped cleanly inside cobalt rim) */}
      <div
        className="pointer-events-none absolute inset-0 overflow-hidden rounded-l-[17px]"
        style={{ clipPath: 'inset(0 50% 0 0)' }}
        data-flipping="true"
      >
        {innerSpread}
      </div>

      {/* Moving directional shadow sweeping across the Founder's Letter as the right board folds over */}
      <div
        className={`pointer-events-none absolute rounded-l-[10px] ${
          isClosing ? 'sp-cover-shadow-close' : 'sp-cover-shadow-open'
        }`}
        style={{
          left: HARDCOVER_PAD_X,
          top: HARDCOVER_PAD_Y,
          width: SPREAD_PAGE_W,
          height: SPREAD_PAGE_H,
          zIndex: 30,
          background:
            'linear-gradient(270deg, rgba(8,18,16,0.46) 0%, rgba(8,18,16,0.18) 38%, rgba(8,18,16,0) 80%)',
        }}
      />

      {/* Swinging right hardcover leaf anchored at exact central spine (x = 423) */}
      <div
        className={`sp-preserve-3d absolute ${
          isClosing ? 'sp-back-close-hinge' : 'sp-back-open-hinge'
        }`}
        style={{
          left: halfW,
          top: 0,
          width: halfW,
          height: HARDCOVER_OPEN_H,
          zIndex: 45,
        }}
      >
        {/* Inner face (0deg -> -90deg): exact Ch.13 RIGHT page (Signature & Seal) inside cobalt rim */}
        <div
          className="absolute inset-0 overflow-hidden rounded-r-[17px]"
          style={{
            backfaceVisibility: 'hidden',
            boxShadow: 'inset 6px 0 18px rgba(8, 12, 28, 0.22)',
          }}
          data-flipping="true"
        >
          <div
            className="pointer-events-none absolute top-0"
            style={{ left: -halfW, width: HARDCOVER_OPEN_W, height: HARDCOVER_OPEN_H }}
          >
            {innerSpread}
          </div>
          <div className="pointer-events-none absolute inset-y-[10px] right-[9px] w-[4px] rounded-r-[3px] bg-[#ece5d5]/90" />
        </div>

        {/* Outer face (-90deg -> -180deg): exact minimalist GateBackCover (zero stickers behind it!) */}
        <BackCoverFace snapshot={snapshot} />
      </div>
    </div>
  );
};
