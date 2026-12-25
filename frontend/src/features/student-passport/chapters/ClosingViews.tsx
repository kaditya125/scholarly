import React from 'react';
import { ArrowRight, Share2 } from 'lucide-react';
import { StudentPassportSnapshot } from '../types/studentPassport.types';
import { SadhyaDotMatrixEmblem } from '../../../components/passport/PassportAssets';

/**
 * Minimalist Pebbled Cobalt Leather Back Cover matching the AI Studio reference.
 */
export const GateBackCover: React.FC<{ snapshot: StudentPassportSnapshot }> = ({ snapshot }) => {
  return (
    <div className="relative flex items-center justify-center">
      {/* Matching matte vinyl sticker backs (exact mirrored silhouettes of the 3 passport stickers) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-[34px] left-[22%] h-[68px] w-[142px] rotate-[2deg] rounded-t-[12px] border-[3.5px] border-[#fcfbf7] bg-gradient-to-b from-[#f3efe3] to-[#e4ddcc]"
        style={{ boxShadow: '4px 8px 16px rgba(8,22,16,0.32)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-[36px] top-[27%] h-[138px] w-[54px] -rotate-[2.8deg] rounded-l-[18px] border-[3.5px] border-[#fcfbf7] bg-gradient-to-r from-[#f3efe3] to-[#e4ddcc]"
        style={{ boxShadow: '4px 8px 16px rgba(8,22,16,0.32)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-[30px] bottom-[9%] h-[112px] w-[52px] -rotate-[5.5deg] rounded-l-[14px] border-[3.5px] border-[#fcfbf7] bg-gradient-to-r from-[#efe9da] to-[#dfd7c5]"
        style={{ boxShadow: '4px 7px 14px rgba(8,22,16,0.30)' }}
      />

      <div className="sp-leather-cover relative z-10 flex h-[452px] w-[320px] flex-col items-center justify-between overflow-hidden rounded-l-[18px] rounded-r-[6px] px-7 py-8 text-white sm:h-[500px] sm:w-[366px]">
        {/* Vertical dark spine groove on RIGHT edge */}
        <div
          className="pointer-events-none absolute inset-y-0 right-[9%] w-3"
          style={{
            background:
              'linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(8,12,32,0.58) 50%, rgba(255,255,255,0.12) 65%, rgba(0,0,0,0) 100%)',
          }}
        />
        <div className="h-4" />
        <div className="my-auto pr-5">
          <SadhyaDotMatrixEmblem variant="debossed" className="w-[140px] h-auto opacity-85" />
        </div>
        <div className="pr-5 text-center">
          <p className="sp-font-serif text-[21px] italic text-[#e8eeff]/90">
            Best wishes for {snapshot.year + 1}, {snapshot.identity.firstName}.
          </p>
          <p className="sp-font-mono mt-1.5 text-[8.5px] font-semibold tracking-[0.2em] text-[#dde5ff]/60">
            SADHYA STUDENT PASSPORT
          </p>
        </div>
      </div>
    </div>
  );
};

/**
 * Sharp-cornered warm cream/tan Closing Next-Step Card beside the closed Back Cover
 * — matches uploaded reference `media_1798182498266_79a6e286.jpg` directly!
 */
export const ClosingNextStepCard: React.FC<{
  snapshot: StudentPassportSnapshot;
  onShare: () => void;
  onOpenPlan: () => void;
  compact?: boolean;
}> = ({ snapshot, onShare, onOpenPlan, compact = false }) => {
  // 25x15 dot-matrix gift silhouette (crisp black dots on warm cream card)
  const cols = 25;
  const rows = 15;
  const isGiftDot = (c: number, r: number) => {
    const inBow =
      (r >= 1 && r <= 3 && ((c >= 8 && c <= 11) || (c >= 13 && c <= 16))) ||
      (r === 3 && c === 12);
    const inLid = r >= 4 && r <= 6 && c >= 6 && c <= 18 && c !== 12;
    const inBox = r >= 7 && r <= 13 && c >= 7 && c <= 17 && c !== 12;
    return inBow || inLid || inBox;
  };

  const card = (
    <div className="flex w-full max-w-[388px] flex-col justify-between bg-[#eee3ce] p-7 text-[#181715] shadow-2xl sm:h-[500px] sm:w-[392px]">
      {/* Two-column header */}
      <div className="flex items-start justify-between gap-4">
        <h2 className="sp-font-sans text-[22px] font-semibold leading-[1.12] tracking-tight text-[#181715]">
          What Will You
          <br />
          Learn Next?
        </h2>
        <div className="sp-font-sans text-right text-[20px] font-semibold leading-[1.1] text-[#181715]">
          Sadhya
          <br />
          {snapshot.year + 1}
        </div>
      </div>

      {/* Dot-matrix gift field */}
      <div className="my-7 grid gap-[5px]" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }} aria-hidden="true">
        {Array.from({ length: rows * cols }, (_, idx) => {
          const r = Math.floor(idx / cols);
          const c = idx % cols;
          const bold = isGiftDot(c, r);
          return (
            <div key={idx} className="flex aspect-square items-center justify-center">
              <span
                className="rounded-full bg-[#181715]"
                style={{
                  width: bold ? '8.5px' : '2.2px',
                  height: bold ? '8.5px' : '2.2px',
                  opacity: bold ? 0.96 : 0.45,
                }}
              />
            </div>
          );
        })}
      </div>

      {/* Crisp action buttons matching AI Studio closing card */}
      <div>
        <button
          type="button"
          onClick={onShare}
          className="flex w-full items-center justify-between border-t border-[#181715]/18 py-3 text-left transition hover:opacity-75"
        >
          <span>
            <span className="sp-font-mono block text-[8.5px] uppercase tracking-[0.1em] text-[#181715]/55">
              {snapshot.year} Annual Report
            </span>
            <span className="sp-font-sans text-[14px] font-semibold text-[#181715]">
              Share your {snapshot.year} Passport
            </span>
          </span>
          <Share2 className="h-4 w-4 text-[#181715]" />
        </button>

        <button
          type="button"
          onClick={onOpenPlan}
          className="mt-1 flex w-full items-center justify-between bg-[#141413] px-4 py-3.5 text-left text-white transition hover:bg-black"
        >
          <span className="sp-font-sans text-[13.5px] font-semibold">
            Open your {snapshot.year + 1} Study Plan
          </span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );

  if (compact) {
    return (
      <div className="flex w-full max-w-[440px] flex-col items-center gap-6">
        <GateBackCover snapshot={snapshot} />
        {card}
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center gap-8">
      <GateBackCover snapshot={snapshot} />
      {card}
    </div>
  );
};
