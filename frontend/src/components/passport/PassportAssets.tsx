import React, { useEffect, useRef, useState } from 'react';
import { cn } from '../../lib/utils';
import type { PassportBookEquivalent } from '../../types/passport.types';

/* ── 1B. Full-Bleed Responsive Architectural Cutting Mat (All 4 Sides Uncropped) ── */
export function StudyDeskBackground({
  className,
}: {
  year?: number;
  targetExam?: string;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>(() =>
    typeof window !== 'undefined'
      ? { w: window.innerWidth, h: window.innerHeight }
      : { w: 1440, h: 900 },
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ w: Math.round(rect.width), h: Math.round(rect.height) });
      }
    };
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const w = Math.max(320, size.w);
  const h = Math.max(400, size.h);
  const isNarrow = w < 700;

  // Keep every border, tick mark, and label comfortably inside the visible viewport
  // and clear of the floating top toolbar and bottom scrubber pill bar.
  const marginLeft = isNarrow ? 22 : 44;
  const marginRight = isNarrow ? 22 : 44;
  const marginTop = isNarrow ? 58 : 66;
  const marginBottom = isNarrow ? 60 : 62;

  const fullW = Math.max(120, w - marginLeft - marginRight);
  const fullH = Math.max(120, h - marginTop - marginBottom);

  // Choose clean integer cell counts so all 4 edges terminate on exact major marks
  const targetCell = isNarrow ? 48 : w >= 1600 ? 64 : 54;
  const cols = Math.max(isNarrow ? 6 : 12, Math.round(fullW / targetCell));
  const rows = Math.max(isNarrow ? 6 : 8, Math.round(fullH / targetCell));
  const cellX = fullW / cols;
  const cellY = fullH / rows;
  const labelEveryCol = isNarrow && cols > 8 ? 2 : cols > 28 ? 2 : 1;
  const labelEveryRow = isNarrow && rows > 10 ? 2 : 1;
  // Dense precision millimeter subdivisions (10 per cell with taller half-cm marks) matching reference
  const tickSubdivisions = 10;

  return (
    <div
      ref={containerRef}
      className={cn('fixed inset-0 overflow-hidden pointer-events-none select-none', className)}
    >
      <div className="absolute inset-0 sp-cutting-mat" />

      <svg
        className="absolute inset-0 w-full h-full"
        viewBox={`0 0 ${w} ${h}`}
        aria-hidden="true"
      >
        <defs>
          <pattern
            id="exact-mat-cells"
            width={cellX}
            height={cellY}
            patternUnits="userSpaceOnUse"
            x={marginLeft}
            y={marginTop}
          >
            {/* Primary unit grid lines */}
            <path
              d={`M ${cellX} 0 L 0 0 0 ${cellY}`}
              fill="none"
              stroke="rgba(248,255,246,0.32)"
              strokeWidth="0.95"
            />
            {/* Signature delicate center crosshair (+) registration mark matching reference mat */}
            <path
              d={`M ${cellX / 2 - 3.5} ${cellY / 2} H ${cellX / 2 + 3.5} M ${cellX / 2} ${cellY / 2 - 3.5} V ${cellY / 2 + 3.5}`}
              fill="none"
              stroke="rgba(248,255,246,0.28)"
              strokeWidth="0.75"
              strokeLinecap="round"
            />
          </pattern>
        </defs>

        {/* Internal grid + crisp bright double outer hairline frame */}
        <rect
          x={marginLeft}
          y={marginTop}
          width={fullW}
          height={fullH}
          fill="url(#exact-mat-cells)"
          stroke="rgba(246,255,249,0.82)"
          strokeWidth="1.25"
        />
        <rect
          x={marginLeft - 3.5}
          y={marginTop - 3.5}
          width={fullW + 7}
          height={fullH + 7}
          fill="none"
          stroke="rgba(246,255,249,0.36)"
          strokeWidth="0.7"
        />

        {/* Dense precision millimeter ticks across top and bottom borders */}
        {Array.from({ length: cols * tickSubdivisions + 1 }, (_, i) => {
          const x = marginLeft + i * (cellX / tickSubdivisions);
          const isMajor = i % tickSubdivisions === 0;
          const isHalf = !isMajor && i % (tickSubdivisions / 2) === 0;
          const len = isMajor ? 9.5 : isHalf ? 6.5 : 3.5;
          return (
            <g
              key={`x-${i}`}
              stroke={isMajor ? 'rgba(248,255,250,0.84)' : 'rgba(244,255,248,0.58)'}
              strokeWidth={isMajor ? 1.1 : isHalf ? 0.8 : 0.55}
            >
              <line x1={x} y1={marginTop - len} x2={x} y2={marginTop} />
              <line x1={x} y1={marginTop + fullH} x2={x} y2={marginTop + fullH + len} />
            </g>
          );
        })}

        {/* Dense precision millimeter ticks down left and right borders */}
        {Array.from({ length: rows * tickSubdivisions + 1 }, (_, i) => {
          const y = marginTop + i * (cellY / tickSubdivisions);
          const isMajor = i % tickSubdivisions === 0;
          const isHalf = !isMajor && i % (tickSubdivisions / 2) === 0;
          const len = isMajor ? 9.5 : isHalf ? 6.5 : 3.5;
          return (
            <g
              key={`y-${i}`}
              stroke={isMajor ? 'rgba(248,255,250,0.84)' : 'rgba(244,255,248,0.58)'}
              strokeWidth={isMajor ? 1.1 : isHalf ? 0.8 : 0.55}
            >
              <line x1={marginLeft - len} y1={y} x2={marginLeft} y2={y} />
              <line x1={marginLeft + fullW} y1={y} x2={marginLeft + fullW + len} y2={y} />
            </g>
          );
        })}

        {/* Column numbers 1..cols on BOTH top & bottom */}
        {Array.from({ length: cols }, (_, idx) => {
          if ((idx + 1) % labelEveryCol !== 0 && idx !== 0 && idx !== cols - 1) return null;
          const cx = marginLeft + cellX * (idx + 0.5);
          return (
            <g
              key={`cn-${idx}`}
              fill="rgba(238,252,243,0.82)"
              fontSize={isNarrow ? '8.5' : '10'}
              fontFamily="IBM Plex Mono, monospace"
              textAnchor="middle"
            >
              <text x={cx} y={marginTop - 12}>{idx + 1}</text>
              <text x={cx} y={marginTop + fullH + 19}>{idx + 1}</text>
            </g>
          );
        })}

        {/* Row numbers 1..rows on BOTH left & right */}
        {Array.from({ length: rows }, (_, idx) => {
          if ((idx + 1) % labelEveryRow !== 0 && idx !== 0 && idx !== rows - 1) return null;
          const cy = marginTop + cellY * (idx + 0.5);
          return (
            <g
              key={`rn-${idx}`}
              fill="rgba(238,252,243,0.82)"
              fontSize={isNarrow ? '8.5' : '10'}
              fontFamily="IBM Plex Mono, monospace"
              textAnchor="middle"
              dominantBaseline="middle"
            >
              <text x={marginLeft - (isNarrow ? 14 : 22)} y={cy}>{idx + 1}</text>
              <text x={marginLeft + fullW + (isNarrow ? 14 : 22)} y={cy}>{idx + 1}</text>
            </g>
          );
        })}

        {/* Quiet cutting-mat corner imprint cleanly tucked inside lower-left frame */}
        {!isNarrow && (
          <text
            x={marginLeft + 12}
            y={marginTop + fullH - 12}
            fill="rgba(236,252,242,0.44)"
            fontSize="9"
            fontFamily="IBM Plex Mono, monospace"
            letterSpacing="0.16em"
          >
            SADHYA.APP · MM
          </text>
        )}
      </svg>
    </div>
  );
}

/* ── 1C. Bright Midday Tree-Branch Canopy Shadow Overlay (neutral daylight, readable ink) ── */
export function CanopyShadowOverlay() {
  return (
    <div className="fixed inset-0 overflow-hidden pointer-events-none select-none z-30">
      <svg
        className="w-full h-full dappled-shadow-layer opacity-[0.34] mix-blend-multiply"
        viewBox="0 0 1440 810"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <filter id="branch-leaf-blur" x="-15%" y="-15%" width="130%" height="130%">
            {/* Natural directional midday shadow softness */}
            <feGaussianBlur stdDeviation="8" />
          </filter>
        </defs>
        <g className="sp-canopy-sway-a" filter="url(#branch-leaf-blur)" fill="#0a2018">
          {/* Left overhanging branch + serrated leaf clusters */}
          <path d="M -30 340 Q 95 280 215 160" stroke="#0c1c11" strokeWidth="10" fill="none" />
          <ellipse cx="38" cy="140" rx="74" ry="38" transform="rotate(-38 38 140)" />
          <ellipse cx="145" cy="92" rx="64" ry="32" transform="rotate(-22 145 92)" />
          <ellipse cx="110" cy="195" rx="60" ry="28" transform="rotate(28 110 195)" />
          <ellipse cx="220" cy="128" rx="52" ry="24" transform="rotate(-48 220 128)" />
          <ellipse cx="52" cy="272" rx="78" ry="34" transform="rotate(-14 52 272)" />
          <ellipse cx="132" cy="318" rx="62" ry="28" transform="rotate(34 132 318)" />
          <ellipse cx="48" cy="430" rx="84" ry="42" transform="rotate(-28 48 430)" />
          <ellipse cx="122" cy="540" rx="92" ry="46" transform="rotate(-42 122 540)" />
          <ellipse cx="64" cy="660" rx="108" ry="52" transform="rotate(18 64 660)" />
          <ellipse cx="195" cy="690" rx="76" ry="36" transform="rotate(-24 195 690)" />
          <ellipse cx="315" cy="765" rx="92" ry="40" transform="rotate(14 315 765)" />
          <ellipse cx="430" cy="690" rx="54" ry="24" transform="rotate(-30 430 690)" />
        </g>

        <g className="sp-canopy-sway-b" filter="url(#branch-leaf-blur)" fill="#0a2018">
          {/* Sweeping delicate leaf cluster brushing right across the upper-right of the passport */}
          <ellipse cx="792" cy="148" rx="68" ry="32" transform="rotate(-28 792 148)" />
          <ellipse cx="868" cy="222" rx="58" ry="26" transform="rotate(22 868 222)" />
          <ellipse cx="748" cy="245" rx="44" ry="20" transform="rotate(-18 748 245)" />
          <ellipse cx="842" cy="312" rx="52" ry="22" transform="rotate(-38 842 312)" />

          {/* Right dense canopy casting organic dappled pockets */}
          <path d="M 1460 120 Q 1240 220 1050 380" stroke="#0c1c11" strokeWidth="12" fill="none" />
          <ellipse cx="1010" cy="80" rx="98" ry="44" transform="rotate(-24 1010 80)" />
          <ellipse cx="1145" cy="128" rx="82" ry="36" transform="rotate(26 1145 128)" />
          <ellipse cx="1290" cy="72" rx="115" ry="52" transform="rotate(-16 1290 72)" />
          <ellipse cx="1410" cy="175" rx="120" ry="56" transform="rotate(24 1410 175)" />
          <ellipse cx="1088" cy="248" rx="62" ry="28" transform="rotate(-32 1088 248)" />
          <ellipse cx="1210" cy="285" rx="76" ry="34" transform="rotate(18 1210 285)" />
          <ellipse cx="1340" cy="340" rx="102" ry="46" transform="rotate(-22 1340 340)" />
          <ellipse cx="1125" cy="400" rx="66" ry="30" transform="rotate(30 1125 400)" />
          <ellipse cx="1265" cy="520" rx="110" ry="48" transform="rotate(-28 1265 520)" />
          <ellipse cx="1395" cy="605" rx="125" ry="54" transform="rotate(16 1395 605)" />
          <ellipse cx="1145" cy="655" rx="86" ry="38" transform="rotate(-18 1145 655)" />
          <ellipse cx="1290" cy="755" rx="118" ry="50" transform="rotate(20 1290 755)" />
          <ellipse cx="1008" cy="755" rx="74" ry="32" transform="rotate(-14 1008 755)" />
        </g>
      </svg>

      {/* Neutral crisp midday diagonal daylight coming from upper-left */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 62% 56% at 30% 22%, rgba(250, 255, 252, 0.20) 0%, rgba(242, 252, 246, 0.06) 44%, rgba(242, 252, 246, 0) 74%)',
        }}
      />
    </div>
  );
}

/* ── 1. Cutting Mat Background (Numbered 1..21 × 1..11 + Dappled Leaf Shadows) ── */
export function CuttingMatBackground({ className }: { className?: string }) {
  const cols = Array.from({ length: 21 }, (_, i) => i + 1);
  const rows = Array.from({ length: 11 }, (_, i) => i + 1);

  return (
    <div className={cn('fixed inset-0 overflow-hidden pointer-events-none select-none', className)}>
      <div className="absolute inset-0 cutting-mat-surface" />

      {/* Precision cutting-mat coordinate grid */}
      <svg
        className="absolute inset-0 w-full h-full opacity-[0.46]"
        viewBox="0 0 1440 810"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <pattern id="mat-subgrid" width="60" height="60" patternUnits="userSpaceOnUse">
            <path d="M 15 0 V 60 M 30 0 V 60 M 45 0 V 60 M 0 15 H 60 M 0 30 H 60 M 0 45 H 60" stroke="rgba(220,255,232,0.16)" strokeWidth="0.6" />
            <path d="M 60 0 L 0 0 0 60" fill="none" stroke="rgba(232,255,240,0.42)" strokeWidth="1" />
          </pattern>
        </defs>

        <rect x="90" y="60" width="1260" height="660" fill="url(#mat-subgrid)" stroke="rgba(236,255,243,0.62)" strokeWidth="1.2" />

        {/* Horizontal ruler ticks along top & bottom */}
        {Array.from({ length: 127 }, (_, i) => {
          const x = 90 + i * 10;
          const isMajor = i % 6 === 0;
          const len = isMajor ? 8 : 4;
          return (
            <g key={`ht-${i}`} stroke="rgba(236,255,243,0.55)" strokeWidth={isMajor ? 1 : 0.6}>
              <line x1={x} y1={60 - len} x2={x} y2={60} />
              <line x1={x} y1={720} x2={x} y2={720 + len} />
            </g>
          );
        })}

        {/* Vertical ruler ticks along left & right */}
        {Array.from({ length: 67 }, (_, i) => {
          const y = 60 + i * 10;
          const isMajor = i % 6 === 0;
          const len = isMajor ? 8 : 4;
          return (
            <g key={`vt-${i}`} stroke="rgba(236,255,243,0.55)" strokeWidth={isMajor ? 1 : 0.6}>
              <line x1={90 - len} y1={y} x2={90} y2={y} />
              <line x1={1350} y1={y} x2={1350 + len} y2={y} />
            </g>
          );
        })}

        {/* Column numbers 1..21 */}
        {cols.map((c, idx) => (
          <g key={`c-${c}`} fill="rgba(236,255,243,0.72)" fontSize="11" fontFamily="IBM Plex Mono, monospace" textAnchor="middle">
            <text x={120 + idx * 60} y={46}>{c}</text>
            <text x={120 + idx * 60} y={744}>{c}</text>
          </g>
        ))}

        {/* Row numbers 1..11 */}
        {rows.map((r, idx) => (
          <g key={`r-${r}`} fill="rgba(236,255,243,0.72)" fontSize="11" fontFamily="IBM Plex Mono, monospace" textAnchor="middle" dominantBaseline="middle">
            <text x={72} y={90 + idx * 60}>{r}</text>
            <text x={1368} y={90 + idx * 60}>{r}</text>
          </g>
        ))}
      </svg>

      {/* Dappled sunlit tree-leaf shadow canopy */}
      <svg
        className="absolute -inset-10 w-[calc(100%+80px)] h-[calc(100%+80px)] dappled-shadow-layer opacity-[0.42] mix-blend-multiply"
        viewBox="0 0 1600 960"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <filter id="leaf-blur" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="22" />
          </filter>
        </defs>
        <g filter="url(#leaf-blur)" fill="#0c2618">
          {/* Upper left branch cluster */}
          <ellipse cx="140" cy="110" rx="190" ry="95" transform="rotate(-24 140 110)" />
          <ellipse cx="320" cy="60" rx="130" ry="70" transform="rotate(18 320 60)" />
          <ellipse cx="90" cy="310" rx="150" ry="85" transform="rotate(32 90 310)" />
          <ellipse cx="260" cy="240" rx="95" ry="60" transform="rotate(-14 260 240)" />
          <ellipse cx="180" cy="660" rx="220" ry="110" transform="rotate(-35 180 660)" />
          <ellipse cx="370" cy="790" rx="150" ry="90" transform="rotate(20 370 790)" />

          {/* Sweeping diagonal foliage across center-bottom */}
          <ellipse cx="640" cy="610" rx="125" ry="62" transform="rotate(-22 640 610)" />
          <ellipse cx="770" cy="490" rx="105" ry="52" transform="rotate(28 770 490)" />

          {/* Upper right & right edge canopy */}
          <ellipse cx="1290" cy="110" rx="210" ry="105" transform="rotate(22 1290 110)" />
          <ellipse cx="1460" cy="290" rx="185" ry="95" transform="rotate(-20 1460 290)" />
          <ellipse cx="1160" cy="190" rx="115" ry="55" transform="rotate(-30 1160 190)" />
          <ellipse cx="1380" cy="650" rx="240" ry="115" transform="rotate(18 1380 650)" />
          <ellipse cx="1210" cy="800" rx="170" ry="80" transform="rotate(-15 1210 800)" />
          <ellipse cx="1510" cy="840" rx="190" ry="90" transform="rotate(12 1510 840)" />
        </g>
      </svg>

      {/* Warm afternoon sunlit highlight across top-center */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 60% 52% at 52% 40%, rgba(255, 248, 214, 0.14) 0%, rgba(255, 248, 214, 0) 70%)',
        }}
      />
    </div>
  );
}

/* ── 2. Sadhya Dot-Matrix Foil Emblem (Front Cover Foil + Back Cover Debossed) ── */
export function SadhyaDotMatrixEmblem({
  variant = 'foil',
  className,
}: {
  variant?: 'foil' | 'debossed';
  className?: string;
}) {
  // Dense sculptural 30x28 dot-matrix rasterization of Sadhya's twin-ridge peak + circular goal dot.
  const cols = 30;
  const rows = 28;
  const dots: { x: number; y: number; r: number; isGoal: boolean; opacity: number }[] = [];

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const dxGoal = col - 21.8;
      const dyGoal = row - 5.4;
      const distGoal = Math.hypot(dxGoal, dyGoal);
      if (distGoal <= 3.1) {
        dots.push({ x: col, y: row, r: 0.41, isGoal: true, opacity: 0.96 });
        continue;
      }

      // Bold near mountain ridge (apex col=10.8, row=7.2 -> base row=24.5)
      const peak1Y = 7.2 + Math.abs(col - 10.8) * 1.62;
      const inNearRidge = row >= peak1Y && row <= 24.5 && col >= 0.5 && col <= 21;

      // Sculpted right secondary ridge (apex col=21.2, row=12.4 -> base row=24.5)
      const peak2Y = 12.4 + Math.abs(col - 21.2) * 1.68;
      const inFarRidge = row >= peak2Y && row <= 24.5 && col >= 13.5 && col <= 28.8;

      // Clean architectural base notch inside the near ridge
      const nearRidgeHollow = row > 16.5 && Math.abs(col - 10.8) < (row - 16.5) * 0.44;

      if (inNearRidge && !nearRidgeHollow) {
        dots.push({ x: col, y: row, r: 0.4, isGoal: false, opacity: 0.96 });
      } else if (inFarRidge) {
        dots.push({ x: col, y: row, r: 0.37, isGoal: false, opacity: 0.7 });
      }
    }
  }

  return (
    <svg viewBox={`-1 -1 ${cols + 1} ${rows + 1}`} className={cn('w-full h-full', className)} aria-hidden="true">
      <defs>
        <linearGradient id="sadhya-foil-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#d4ddf2" />
          <stop offset="35%" stopColor="#f8faff" />
          <stop offset="65%" stopColor="#8d9ab8" />
          <stop offset="100%" stopColor="#dde4f7" />
        </linearGradient>
        <linearGradient id="sadhya-lime-foil" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#eff4ff" />
          <stop offset="50%" stopColor="#d8e7a8" />
          <stop offset="100%" stopColor="#a7b7d4" />
        </linearGradient>
      </defs>
      {dots.map((d, i) => (
        <circle
          key={i}
          cx={d.x}
          cy={d.y}
          r={d.r}
          fill={
            variant === 'foil'
              ? d.isGoal
                ? 'url(#sadhya-lime-foil)'
                : 'url(#sadhya-foil-grad)'
              : '#131d47'
          }
          opacity={variant === 'foil' ? d.opacity : d.isGoal ? 0.92 : d.opacity * 0.88}
          style={
            variant === 'debossed'
              ? { filter: 'drop-shadow(0px 0.08px 0px rgba(210,224,255,0.42))' }
              : undefined
          }
        />
      ))}
    </svg>
  );
}

/* ── 3. Cobalt Halftone Dot-Matrix Portrait (Real Photo → Dots, Fallback AK Bust) ── */
export function HalftonePortrait({
  photoURL,
  initials,
  className,
}: {
  photoURL?: string | null;
  initials: string;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [renderedPhoto, setRenderedPhoto] = useState(false);

  useEffect(() => {
    setRenderedPhoto(false);
    if (!photoURL) return;
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled || !canvasRef.current) return;
      try {
        const w = 192;
        const h = 232;
        const off = document.createElement('canvas');
        off.width = 28;
        off.height = 34;
        const octx = off.getContext('2d');
        if (!octx) return;

        // Cover crop into offscreen luminance grid
        const ratio = Math.max(off.width / img.width, off.height / img.height);
        const dw = img.width * ratio;
        const dh = img.height * ratio;
        octx.drawImage(img, (off.width - dw) / 2, (off.height - dh) / 2, dw, dh);
        const pixels = octx.getImageData(0, 0, off.width, off.height).data;

        const canvas = canvasRef.current;
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.fillStyle = '#f8f6f0';
        ctx.fillRect(0, 0, w, h);

        const cellW = w / off.width;
        const cellH = h / off.height;
        ctx.fillStyle = '#3852d8';

        for (let y = 0; y < off.height; y += 1) {
          for (let x = 0; x < off.width; x += 1) {
            const idx = (y * off.width + x) * 4;
            const lum = (0.299 * pixels[idx] + 0.587 * pixels[idx + 1] + 0.114 * pixels[idx + 2]) / 255;
            const darkness = Math.max(0, Math.min(1, 1 - lum));
            const r = darkness * Math.min(cellW, cellH) * 0.52;
            if (r > 0.55) {
              ctx.beginPath();
              ctx.arc(x * cellW + cellW / 2, y * cellH + cellH / 2, r, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
        setRenderedPhoto(true);
      } catch {
        setRenderedPhoto(false);
      }
    };
    img.onerror = () => {
      if (!cancelled) setRenderedPhoto(false);
    };
    img.src = photoURL;
    return () => {
      cancelled = true;
    };
  }, [photoURL]);

  // Deterministic scattered halftone dots matching the reference AK portrait card
  const bgDots = React.useMemo(() => {
    const arr: { x: number; y: number; r: number }[] = [];
    let s = 1337;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
    for (let y = 4; y < 228; y += 6) {
      for (let x = 4; x < 188; x += 6) {
        const edgeFade = Math.hypot((x - 96) / 100, (y - 108) / 120);
        const prob = edgeFade > 0.7 ? 0.28 : 0.12;
        if (rand() < prob) {
          arr.push({ x, y, r: 1.0 + rand() * 1.15 });
        }
      }
    }
    return arr;
  }, []);

  return (
    <div className={cn('relative select-none', className)}>
      {/* Coral/salmon offset shadow frame matching reference */}
      <div className="absolute -bottom-1.5 -right-1.5 w-full h-full bg-[#f06e6b] rounded-[2px]" />

      <div className="relative w-full h-full bg-[#f7f5f0] border border-[#3a57db]/15 overflow-hidden">
        {/* Real photo halftone canvas (visible when CORS readback succeeds) */}
        <canvas
          ref={canvasRef}
          className={cn('w-full h-full object-cover block', renderedPhoto ? 'opacity-100' : 'opacity-0 absolute inset-0')}
        />

        {/* Crisp Cobalt Halftone Bust Fallback with Initials Circle */}
        {!renderedPhoto && (
          <svg viewBox="0 0 192 232" className="w-full h-full block" aria-hidden="true">
            <rect width="192" height="232" fill="#f7f5f0" />
            {bgDots.map((d, i) => (
              <circle key={i} cx={d.x} cy={d.y} r={d.r} fill="#3c56db" opacity="0.65" />
            ))}

            {/* Halftone pixel shoulder bust */}
            <defs>
              <pattern id="cobalt-halftone-bust" width="4" height="4" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="1.75" fill="#3a57db" />
              </pattern>
            </defs>
            <path d="M 18 232 C 20 165, 55 142, 96 142 C 137 142, 172 165, 174 232 Z" fill="url(#cobalt-halftone-bust)" />
            <path d="M 28 232 C 30 172, 60 150, 96 150 C 132 150, 162 172, 164 232 Z" fill="#3d59df" opacity="0.92" />

            {/* Subtle Sadhya peak spark on chest */}
            <path d="M 122 198 l4-7 3 4 3-3 3 6" stroke="#f7f5f0" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" opacity="0.88" />

            {/* Outer ring around head */}
            <circle cx="96" cy="86" r="45" fill="#f7f5f0" />
            <circle cx="96" cy="86" r="42" fill="#3d59df" />
            <circle cx="96" cy="86" r="36" fill="none" stroke="#f7f5f0" strokeWidth="2.5" strokeDasharray="3 3" />

            <text
              x="96"
              y="98"
              textAnchor="middle"
              fill="#f7f5f0"
              fontSize="38"
              fontWeight="900"
              className="passport-font-display"
              letterSpacing="1"
            >
              {initials}
            </text>
          </svg>
        )}

        {/* Targeting viewfinder corner brackets */}
        <div className="pointer-events-none absolute top-2 left-2 w-3.5 h-3.5 border-t-2 border-l-2 border-[#3a57db]" />
        <div className="pointer-events-none absolute top-2 right-2 w-3.5 h-3.5 border-t-2 border-r-2 border-[#3a57db]" />
        <div className="pointer-events-none absolute bottom-2 left-2 w-3.5 h-3.5 border-b-2 border-l-2 border-[#3a57db]" />
        <div className="pointer-events-none absolute bottom-2 right-2 w-3.5 h-3.5 border-b-2 border-r-2 border-[#3a57db]" />
      </div>
    </div>
  );
}

/* ── 4. "HELLO my name is" Red/White Sticker ── */
export function HelloNameSticker({
  firstName,
  subtitle = 'SCHOLAR · CLASS OF 2026',
  className,
}: {
  firstName: string;
  subtitle?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'w-[164px] rounded-[8px] bg-[#df5250] p-[3px] shadow-[0_14px_26px_-8px_rgba(15,23,42,0.38)] select-none',
        className,
      )}
    >
      <div className="text-center pt-1.5 pb-1 text-white leading-none">
        <div className="text-[14px] font-black tracking-[0.06em] passport-font-display">HELLO</div>
        <div className="text-[7px] font-medium tracking-[0.04em] opacity-90 mt-0.5">my name is</div>
      </div>
      <div className="bg-[#fbfaf6] mx-0.5 py-2 px-2 flex items-center justify-center min-h-[40px]">
        <span className="passport-font-script text-[24px] font-bold text-[#19191c] leading-none truncate max-w-full">
          {firstName}
        </span>
      </div>
      <div className="text-center py-1 text-[5.5px] font-mono uppercase tracking-[0.14em] text-white/90">
        {subtitle}
      </div>
    </div>
  );
}

/* ── 5. Vintage Postage Stamp Tile ── */
export function PostageStamp({
  label,
  dateLabel,
  color = 'cobalt',
  icon = 'spark',
  className,
}: {
  label: string;
  dateLabel: string;
  color?: 'terracotta' | 'cobalt' | 'mustard' | 'sage' | 'plum' | 'coral';
  icon?: 'chat' | 'quiz' | 'book' | 'mic' | 'scan' | 'spark';
  className?: string;
}) {
  const palette = {
    terracotta: { bg: '#d9a48c', accent: '#3d2219', ink: '#1e1613' },
    cobalt: { bg: '#7391e0', accent: '#1e3282', ink: '#131d47' },
    mustard: { bg: '#e8c456', accent: '#7c4514', ink: '#2c1c0b' },
    sage: { bg: '#84b99d', accent: '#1e4a35', ink: '#12291f' },
    plum: { bg: '#aa9ad6', accent: '#3c296b', ink: '#1d1436' },
    coral: { bg: '#ef998c', accent: '#7f2420', ink: '#3a1412' },
  }[color];

  return (
    <div
      className={cn(
        'relative w-[70px] h-[72px] shrink-0 shadow-[0_6px_14px_-6px_rgba(0,0,0,0.28)] select-none',
        className,
      )}
      style={{ backgroundColor: palette.bg }}
    >
      {/* Subtle scalloped perforation notches */}
      <div className="absolute inset-0 border-[2px] border-dashed border-[#f3efe6]/85 pointer-events-none" />
      <div className="h-full w-full flex flex-col justify-between p-1.5">
        <div className="flex items-center justify-between text-[5.5px] passport-font-mono font-semibold uppercase tracking-[0.05em]" style={{ color: palette.ink }}>
          <span>{dateLabel}</span>
          <span>✦</span>
        </div>

        {/* Center graphic emblem */}
        <div className="flex-1 flex items-center justify-center">
          <svg viewBox="0 0 40 30" className="w-8 h-6" aria-hidden="true">
            {icon === 'chat' && (
              <>
                <circle cx="20" cy="15" r="11" fill={palette.accent} opacity="0.92" />
                <path d="M14 13h12M14 17h8" stroke="#f7f5f0" strokeWidth="2.2" strokeLinecap="round" />
              </>
            )}
            {icon === 'quiz' && (
              <>
                <rect x="8" y="4" width="24" height="22" rx="3" fill={palette.accent} opacity="0.92" />
                <path d="M14 15l4 4 8-9" stroke="#f7f5f0" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              </>
            )}
            {icon === 'book' && (
              <>
                <path d="M6 8c5-2 10-2 14 1 4-3 9-3 14-1v16c-5-2-10-2-14 1-4-3-9-3-14-1V8z" fill={palette.accent} opacity="0.92" />
                <line x1="20" y1="9" x2="20" y2="25" stroke="#f7f5f0" strokeWidth="1.5" />
              </>
            )}
            {icon === 'mic' && (
              <>
                <rect x="15" y="4" width="10" height="14" rx="5" fill={palette.accent} opacity="0.92" />
                <path d="M10 14a10 10 0 0020 0M20 24v3M15 27h10" stroke={palette.accent} strokeWidth="2" strokeLinecap="round" fill="none" />
              </>
            )}
            {icon === 'scan' && (
              <>
                <circle cx="20" cy="15" r="9" fill={palette.accent} opacity="0.92" />
                <path d="M20 9v6l4 2" stroke="#f7f5f0" strokeWidth="2" strokeLinecap="round" fill="none" />
              </>
            )}
            {icon === 'spark' && (
              <path d="M20 3l4 8 9 1.5-6.5 6.5 1.5 9L20 23.5 12 28l1.5-9L7 12.5 16 11z" fill={palette.accent} opacity="0.92" />
            )}
          </svg>
        </div>

        <div
          className="text-[7px] passport-font-display uppercase tracking-[0.06em] leading-none text-center truncate"
          style={{ color: palette.ink }}
        >
          {label}
        </div>
      </div>
    </div>
  );
}

/* ── 6. Die-Cut Glossy Vinyl Book Sticker (Right edge of Spread 04) ── */
export function DieCutBookSticker({
  book,
  tokensShort,
  className,
}: {
  book: PassportBookEquivalent;
  tokensShort: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'w-[126px] select-none drop-shadow-[0_14px_20px_rgba(12,24,18,0.42)]',
        className,
      )}
    >
      <div className="relative bg-[#faf8f2] rounded-[18px] p-1.5 border-[3px] border-white">
        {/* Top ribbon label */}
        <div className="bg-[#23252c] text-white text-[6.5px] passport-font-mono font-semibold uppercase tracking-[0.05em] text-center py-0.5 px-1.5 rounded-[4px] truncate -mt-3 mx-1 shadow-xs">
          {book.badgeLabel}
        </div>

        {/* Rich illustrated open book + brass nib + Sadhya peak emblem */}
        <svg viewBox="0 0 110 88" className="w-full h-[78px] mt-1" aria-hidden="true">
          <defs>
            <linearGradient id="cup-grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#657edb" />
              <stop offset="100%" stopColor="#2f43a8" />
            </linearGradient>
          </defs>
          {/* Decorative sunburst behind */}
          <circle cx="55" cy="46" r="36" fill="#f3cd55" opacity="0.32" />
          {/* Open stacked books */}
          <rect x="14" y="54" width="82" height="16" rx="4" fill="#d9584a" stroke="#1e1b18" strokeWidth="2.4" />
          <rect x="20" y="59" width="70" height="6" rx="1.5" fill="#f7f2e4" />
          {/* Ceramic cup / inkwell */}
          <path d="M32 30h46l-5 27a6 6 0 01-6 5H43a6 6 0 01-6-5l-5-27z" fill="url(#cup-grad)" stroke="#1e1b18" strokeWidth="2.4" />
          <path d="M77 35c7 0 10 4 9 9-1 5-6 7-11 7" fill="none" stroke="#1e1b18" strokeWidth="2.4" />
          {/* Quill & folded paper peeking out */}
          <rect x="38" y="13" width="22" height="19" rx="2" transform="rotate(-10 38 13)" fill="#faf8f2" stroke="#1e1b18" strokeWidth="2" />
          <path d="M62 29c4-14 14-21 22-21-2 10-9 20-20 24" fill="#c8e558" stroke="#1e1b18" strokeWidth="2" />
          <line x1="60" y1="30" x2="80" y2="10" stroke="#1e1b18" strokeWidth="1.8" />
          {/* Tiny star + leaf accents */}
          <circle cx="24" cy="28" r="5" fill="#f1907f" stroke="#1e1b18" strokeWidth="1.8" />
          <circle cx="25" cy="41" r="3" fill="#c8e558" />
          <path d="M48 44l4-7 3 4 3-3 3 6" stroke="#f7f5f0" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </svg>

        {/* Bottom token ribbon */}
        <div className="bg-[#23252c] text-[#f4d86b] text-[8.5px] passport-font-display tracking-[0.06em] text-center py-1 rounded-[4px] -mb-2.5 mx-1 shadow-xs">
          {tokensShort} TOKENS
        </div>
      </div>
    </div>
  );
}

/* ── 7. Vintage Travel Postcard Sticker (Spread 05 top-right) ── */
export function VintagePostcardSticker({
  title,
  windowLabel,
  className,
}: {
  title: string;
  windowLabel: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'w-[126px] rounded-[6px] overflow-hidden bg-[#f8f5ed] p-[3px] shadow-[0_14px_26px_-8px_rgba(12,24,18,0.42)] select-none',
        className,
      )}
    >
      <div className="relative h-[138px] rounded-[3px] overflow-hidden flex flex-col justify-between bg-gradient-to-b from-[#7cb3cc] via-[#cbe2dc] to-[#e8b878]">
        {/* Distant hills & sunrise lighthouse / peak scene */}
        <svg viewBox="0 0 120 140" className="absolute inset-0 w-full h-full" aria-hidden="true">
          {/* Warm sun */}
          <circle cx="88" cy="58" r="22" fill="#f7e3a2" opacity="0.88" />
          {/* Clouds */}
          <path d="M12 46c8-6 20-5 28 2 7-4 18-3 22 4H12z" fill="#faf7f0" opacity="0.65" />
          {/* Sea / mist horizon */}
          <rect x="0" y="76" width="120" height="64" fill="#3b7f92" opacity="0.88" />
          <path d="M0 84q30-4 60 0t60 0" stroke="#a6d6de" strokeWidth="1.5" fill="none" opacity="0.6" />
          {/* Mountain cliff silhouette */}
          <path d="M0 140V68l22-14 26 22 24-12 22 18 26-8v66z" fill="#23384a" />
          {/* Sadhya study lamp lighthouse on ridge */}
          <rect x="85" y="42" width="7" height="22" fill="#f7f4eb" />
          <polygon points="84,42 93,42 88.5,35" fill="#d9584a" />
          <circle cx="88.5" cy="41" r="2.2" fill="#f5d25c" />
          {/* Pine ridge */}
          <path d="M0 112l16-12 18 10 22-8 24 10 40-12v40H0z" fill="#172734" />
        </svg>

        <div className="relative z-10 px-2 pt-1.5 text-[#142d3a]">
          <div className="passport-font-serif italic text-[13px] leading-none">Greetings from</div>
        </div>

        <div className="relative z-10 px-2 pb-2 text-center bg-gradient-to-t from-[#101c28]/90 via-[#101c28]/55 to-transparent pt-6">
          <div className="passport-font-display text-[14px] leading-[0.95] text-[#f4d259] tracking-[0.03em] uppercase">
            {title}
          </div>
          <div className="passport-font-mono text-[6px] tracking-[0.14em] text-white/85 uppercase mt-1">
            {windowLabel} · IST
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── 8. Row of Mini Book Spine Icons (Spread 04 left page) ── */
export function BookSpineRow({ copies }: { copies: number }) {
  const clamped = Math.max(0, Math.min(8, Math.round(copies)));
  const count = clamped === 0 ? 1 : clamped;

  return (
    <div className="flex items-end gap-[3px] h-7" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => {
        const isLast = i === count - 1 && count > 1;
        return (
          <div
            key={i}
            className={cn(
              'w-[5px] h-6 rounded-[1px] bg-[#1e1d19] relative',
              isLast && 'origin-bottom rotate-[18deg] ml-1',
              copies === 0 && 'opacity-25',
            )}
          >
            <span className="absolute top-1 left-0 right-0 h-[1.5px] bg-[#f1cb4d]" />
            <span className="absolute bottom-1.5 left-0 right-0 h-[1.5px] bg-[#f1cb4d]" />
          </div>
        );
      })}
    </div>
  );
}

/* ── 9. Tilted Distressed Black Ink Exit Stamp (Spread 06) ── */
export function ExitInkStamp({
  year,
  stamped,
  className,
}: {
  year: number;
  stamped?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'ink-stamp-text inline-block border-[2.5px] border-[#1f1f22] px-4 py-2 rounded-[3px] -rotate-[5deg] select-none transition-transform duration-300',
        stamped && 'scale-105',
        className,
      )}
    >
      <div className="text-[5.5px] passport-font-mono font-bold tracking-[0.22em] text-center text-[#1f1f22]/80 border-b border-[#1f1f22]/40 pb-0.5 uppercase">
        SADHYA.APP · VERIFIED
      </div>
      <div className="passport-font-display text-[22px] leading-[1.05] text-[#1f1f22] tracking-[0.04em] text-center my-0.5">
        EXIT {year}
      </div>
      <div className="text-[5.5px] passport-font-mono font-bold tracking-[0.26em] text-center text-[#1f1f22]/80 border-t border-[#1f1f22]/40 pt-0.5 uppercase">
        ONWARD
      </div>
    </div>
  );
}

/* ── 10. 3D Embossed Metallic Gold Scalloped Seal (Spread 06) ── */
export function GoldRenewalSeal({ nextYear, className }: { nextYear: number; className?: string }) {
  // 28-tooth scalloped rosette path
  const points = 28;
  const cx = 50;
  const cy = 50;
  const outer = 49;
  const inner = 44.5;
  const pathParts: string[] = [];
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? outer : inner;
    const angle = (Math.PI * i) / points;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    pathParts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`);
  }
  pathParts.push('Z');

  return (
    <div
      className={cn(
        'relative w-[86px] h-[86px] flex items-center justify-center select-none',
        className,
      )}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-[0_6px_12px_rgba(74,52,6,0.42)]" aria-hidden="true">
        <defs>
          <linearGradient id="gold-seal-metal" x1="15%" y1="10%" x2="88%" y2="92%">
            <stop offset="0%" stopColor="#d9b44a" />
            <stop offset="28%" stopColor="#faea9e" />
            <stop offset="52%" stopColor="#9f7719" />
            <stop offset="76%" stopColor="#f3d879" />
            <stop offset="100%" stopColor="#8a6510" />
          </linearGradient>
          <radialGradient id="gold-seal-center" cx="42%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#fff3bc" />
            <stop offset="55%" stopColor="#d8af3f" />
            <stop offset="100%" stopColor="#9b7214" />
          </radialGradient>
        </defs>
        <path d={pathParts.join(' ')} fill="url(#gold-seal-metal)" stroke="#7c5a0e" strokeWidth="0.8" />
        <circle cx="50" cy="50" r="35" fill="url(#gold-seal-center)" stroke="#886411" strokeWidth="1" />
        <circle cx="50" cy="50" r="30.5" fill="none" stroke="rgba(255,248,210,0.68)" strokeWidth="0.9" strokeDasharray="2 1.8" />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-[#5c4106] leading-none pointer-events-none">
        <span className="text-[6.5px] passport-font-mono font-bold tracking-[0.14em] uppercase">
          RENEWED
        </span>
        <span className="passport-font-display text-[20px] tracking-[0.02em] mt-0.5 drop-shadow-[0_0.6px_0_rgba(255,245,190,0.75)]">
          {nextYear}
        </span>
        <span className="text-[5px] passport-font-mono font-semibold tracking-[0.1em] uppercase mt-0.5 opacity-80">
          SADHYA
        </span>
      </div>
    </div>
  );
}

/* ── 11. Subtle Center Binding Stitches (Open Spread Gutter) ── */
export function CenterBindingStitches() {
  return (
    <div className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[3px] z-30 flex flex-col justify-evenly items-center">
      {[0, 1, 2, 3].map((i) => (
        <span
          key={i}
          className="w-[1.5px] h-7 rounded-full bg-white/80 shadow-[0_0_2px_rgba(0,0,0,0.35)]"
        />
      ))}
    </div>
  );
}

/* ── 12. Subtle Perforated Vertical Watermark ── */
export function VerticalEdgeWatermark({ light = false }: { light?: boolean }) {
  return (
    <div
      className={cn(
        'pointer-events-none select-none absolute right-2 top-1/2 -translate-y-1/2 passport-watermark-vertical text-[11px] font-bold opacity-20',
        light ? 'text-white' : 'text-[#20232b]',
      )}
      aria-hidden="true"
    >
      SADHYA
    </div>
  );
}

/* ── 13. Spread Badge Pill (`P 01 · YOUR YEAR`) ── */
export function SpreadPageTag({
  num,
  label,
  light = false,
}: {
  num: string;
  label: string;
  light?: boolean;
}) {
  return (
    <div className="inline-flex items-center gap-2 select-none">
      <span className="px-2 py-0.5 rounded-full bg-[#1e1e22] text-[#f4f1ea] passport-font-mono text-[8.5px] font-semibold tracking-[0.06em]">
        P {num}
      </span>
      <span
        className={cn(
          'passport-font-mono text-[8.5px] font-semibold tracking-[0.14em] uppercase',
          light ? 'text-white/85' : 'text-[#242320]/75',
        )}
      >
        {label}
      </span>
    </div>
  );
}
