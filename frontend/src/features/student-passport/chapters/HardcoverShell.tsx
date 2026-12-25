import React from 'react';

/**
 * Shared physical anatomy of an open hardcover diary spread (824x530 inner page block
 * recessed cleanly inside an 846x548 pebbled cobalt leather hardcover board).
 *
 * Layers (back -> front):
 *   1. Continuous cobalt pebbled leather outer cover extending on all 4 sides
 *   2. Thicker top/bottom central spine binding cap + subtle hinge grooves
 *   3. Recessed page-block inner well shadow + layered ivory paper stack edges
 *   4. Gently arched left/right pages with realistic centre-fold ambient occlusion
 *   5. Hand-sewn waxed-linen saddle-stitch binding down the centre fold
 */

export const SPREAD_PAGE_W = 412;
export const SPREAD_PAGE_H = 530;
export const SPREAD_INNER_W = SPREAD_PAGE_W * 2; // 824
export const HARDCOVER_PAD_X = 11;
export const HARDCOVER_PAD_Y = 9;
export const HARDCOVER_OPEN_W = SPREAD_INNER_W + HARDCOVER_PAD_X * 2; // 846
export const HARDCOVER_OPEN_H = SPREAD_PAGE_H + HARDCOVER_PAD_Y * 2; // 548
export const GATEFOLD_PANEL_W = 336;
export const GATEFOLD_PANEL_H = 516;

/** Realistic hand-sewn waxed linen saddle-stitch binding down the center fold of every spread. */
export const SpineStitching: React.FC<{ leftStyle?: string }> = ({ leftStyle = '50%' }) => (
  <div
    className="pointer-events-none absolute inset-y-0 z-30 flex -translate-x-1/2 flex-col items-center justify-between py-10"
    style={{ left: leftStyle }}
    aria-hidden="true"
  >
    {/* Deep fold shadow crease running continuously down the spine */}
    <span className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-[#0d142a]/42" />
    {/* Soft optical spine ridge flanking the crease (subtle raised paper bump illusion) */}
    <span
      className="pointer-events-none absolute inset-y-0 left-1/2 w-[30px] -translate-x-1/2"
      style={{
        background:
          'linear-gradient(90deg, rgba(255,252,244,0) 0%, rgba(255,252,244,0.12) 22%, rgba(12,18,36,0.18) 46%, rgba(8,12,24,0.34) 50%, rgba(12,18,36,0.18) 54%, rgba(255,252,244,0.12) 78%, rgba(255,252,244,0) 100%)',
      }}
    />
    {[0, 1, 2, 3, 4].map((i) => (
      <div key={i} className="relative z-10 flex flex-col items-center">
        {/* Top punched eyelet hole */}
        <span className="h-[4px] w-[4px] rounded-full bg-[#131a30]/85 shadow-[inset_0_1px_1px_rgba(0,0,0,0.8)]" />
        {/* Raised ivory waxed-linen stitch thread */}
        <span
          className="-my-[1px] h-[34px] w-[3.5px] rounded-full border-x border-[#7d735f]/65 shadow-[0_1px_2.5px_rgba(8,12,24,0.6),1px_0_0_rgba(255,255,255,0.28)]"
          style={{
            background:
              'linear-gradient(90deg, #b9ae97 0%, #fffdf6 38%, #efe7d5 70%, #9b917c 100%)',
          }}
        />
        {/* Bottom punched eyelet hole */}
        <span className="h-[4px] w-[4px] rounded-full bg-[#131a30]/85 shadow-[inset_0_1px_1px_rgba(0,0,0,0.8)]" />
      </div>
    ))}
  </div>
);

export const HardcoverOpenShell: React.FC<{
  children: React.ReactNode;
  overlay?: React.ReactNode;
  stickers?: React.ReactNode;
  spineLeft?: string;
  hideRightStackEdge?: boolean;
  className?: string;
  /** Optional width of an unfolded right gatefold extension (Ch.02 Study Wall). */
  extraWidth?: number;
}> = ({
  children,
  overlay,
  stickers,
  spineLeft = '50%',
  hideRightStackEdge = false,
  className = '',
  extraWidth = 0,
}) => {
  const showOuterRightEdge = !hideRightStackEdge;

  return (
    <div className="relative flex items-center justify-center">
      {/* Persistent die-cut vinyl stickers positioned behind/over the exact outer hardcover edges */}
      {stickers}
      <div
        className={`sp-hardcover-open relative z-10 flex items-center justify-center rounded-[17px] ${className}`}
        style={{
          padding: `${HARDCOVER_PAD_Y}px ${HARDCOVER_PAD_X}px`,
          width: extraWidth > 0 ? HARDCOVER_OPEN_W + extraWidth : HARDCOVER_OPEN_W,
          height: HARDCOVER_OPEN_H,
          transition: 'width 0.62s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
      {/* Subtle cobalt outer spine cap & twin binding hinge grooves visible at top/bottom */}
      <div
        className="pointer-events-none absolute inset-y-0 w-[34px] -translate-x-1/2"
        style={{
          left: extraWidth > 0 ? `${HARDCOVER_PAD_X + SPREAD_PAGE_W}px` : '50%',
          background:
            'linear-gradient(90deg, rgba(8,12,32,0) 0%, rgba(8,12,32,0.34) 24%, rgba(164,184,250,0.18) 44%, rgba(8,12,32,0.44) 50%, rgba(164,184,250,0.14) 56%, rgba(8,12,32,0.34) 76%, rgba(8,12,32,0) 100%)',
        }}
        aria-hidden="true"
      />
      {/* Top & bottom leather turn-in rim bevel */}
      <div
        className="pointer-events-none absolute inset-[2px] rounded-[15px] border border-white/10"
        aria-hidden="true"
      />

      {/* Recessed page-block container resting slightly inside the hardcover boards */}
      <div
        className="sp-preserve-3d relative flex h-[530px] rounded-[10px]"
        style={{
          boxShadow:
            '0 2px 5px rgba(6,10,28,0.52), 0 0 0 1px rgba(10,16,42,0.55)',
        }}
      >
        {/* Layered deckled ivory paper stack thickness edges tucked inside cover overhang */}
        <div
          className="sp-paper-stack-edge-left pointer-events-none absolute inset-y-[1px] -left-[5px] z-20 w-[6px] rounded-l-[6px] border-l border-[#cfc6b2]/80 shadow-[inset_1px_0_2px_rgba(0,0,0,0.16),-2px_0_4px_rgba(8,14,34,0.32)]"
          aria-hidden="true"
        />
        {showOuterRightEdge && (
          <div
            className="sp-paper-stack-edge-right pointer-events-none absolute inset-y-[1px] -right-[5px] z-20 w-[6px] rounded-r-[6px] border-r border-[#cfc6b2]/80 shadow-[inset_-1px_0_2px_rgba(0,0,0,0.16),2px_0_4px_rgba(8,14,34,0.32)]"
            aria-hidden="true"
          />
        )}

        {/* Hand-sewn waxed linen stitches & subtle raised spine crease */}
        <SpineStitching leftStyle={spineLeft} />

        {children}

        {/* Subtle arched contact highlight along top & bottom edges of the recessed paper block */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[6px] rounded-t-[10px]"
          style={{
            background:
              'linear-gradient(180deg, rgba(16,22,42,0.10) 0%, rgba(16,22,42,0) 100%)',
          }}
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[8px] rounded-b-[10px]"
          style={{
            background:
              'linear-gradient(0deg, rgba(12,18,36,0.16) 0%, rgba(12,18,36,0) 100%)',
          }}
          aria-hidden="true"
        />
      </div>

      {overlay}
      </div>
    </div>
  );
};
