import React from 'react';

export interface FounderSealProps {
  /** Sadhya founding year — confirmed 2026 (kept strictly separate from TechLoom Innovations 2024). */
  establishedYear?: number;
  variant?: 'embossed-gold' | 'navy-ink';
  size?: number;
  className?: string;
}

/**
 * Official Sadhya Founder's Seal (vector SVG).
 * Brand sign-off ONLY — not a student performance certification.
 * Uses double circular borders, the twin-ridge Sadhya peak emblem, and subtle ink/foil relief.
 */
export const FounderSeal: React.FC<FounderSealProps> = ({
  establishedYear = 2026,
  variant = 'embossed-gold',
  size = 136,
  className = '',
}) => {
  const isGold = variant === 'embossed-gold';
  const ink = isGold ? '#5a410b' : '#17264b';
  const uid = React.useId().replace(/:/g, '');
  const gradId = `seal-grad-${uid}`;
  const pathTopId = `seal-top-${uid}`;
  const pathBotId = `seal-bot-${uid}`;
  const grainId = `seal-grain-${uid}`;

  // Build scalloped foil edge only for embossed-gold variant
  const scallops = 32;
  const scallopPath = React.useMemo(() => {
    const cx = 100;
    const cy = 100;
    const outerR = 96;
    const innerR = 90;
    let d = '';
    for (let i = 0; i < scallops * 2; i += 1) {
      const angle = (i * Math.PI) / scallops - Math.PI / 2;
      const r = i % 2 === 0 ? outerR : innerR;
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      d += `${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`;
    }
    return `${d}Z`;
  }, []);

  return (
    <svg
      viewBox="0 0 200 200"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label={`Sadhya Founder's Seal, Established ${establishedYear}, Annual Student Passport`}
    >
      <defs>
        <linearGradient id={gradId} x1="15%" y1="10%" x2="85%" y2="90%">
          <stop offset="0%" stopColor="#f6df96" />
          <stop offset="28%" stopColor="#d9aa3f" />
          <stop offset="52%" stopColor="#fff0b8" />
          <stop offset="76%" stopColor="#be8923" />
          <stop offset="100%" stopColor="#8d6112" />
        </linearGradient>
        <filter id={grainId} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="noise" />
          <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.14 0" in="noise" result="alpha" />
          <feComposite in="alpha" in2="SourceGraphic" operator="in" result="clipped" />
          <feBlend in="SourceGraphic" in2="clipped" mode="multiply" />
        </filter>
        <path id={pathTopId} d="M 28,100 A 72,72 0 1,1 172,100" />
        <path id={pathBotId} d="M 172,100 A 72,72 0 0,1 28,100" />
      </defs>

      <g filter={isGold ? `url(#${grainId})` : undefined}>
        {isGold ? (
          <path
            d={scallopPath}
            fill={`url(#${gradId})`}
            stroke="#9a6b15"
            strokeWidth="1.2"
          />
        ) : (
          <circle cx="100" cy="100" r="92" fill="none" stroke={ink} strokeWidth="2.8" strokeDasharray="3 0" opacity="0.92" />
        )}

        {/* Double circular borders */}
        <circle cx="100" cy="100" r="82" fill="none" stroke={ink} strokeWidth={isGold ? '1.3' : '1.4'} opacity="0.86" />
        <circle cx="100" cy="100" r="59" fill="none" stroke={ink} strokeWidth={isGold ? '1' : '1.1'} opacity="0.72" />
        {!isGold && (
          <circle cx="100" cy="100" r="86" fill="none" stroke={ink} strokeWidth="0.8" opacity="0.55" />
        )}

        {/* Curved perimeter inscriptions */}
        <text
          fill={ink}
          fontSize="10.2"
          fontWeight="700"
          letterSpacing="2.3"
          fontFamily="'IBM Plex Mono', monospace"
        >
          <textPath href={`#${pathTopId}`} startOffset="50%" textAnchor="middle">
            SADHYA · FOUNDER&apos;S SEAL
          </textPath>
        </text>
        <text
          fill={ink}
          fontSize="8.8"
          fontWeight="600"
          letterSpacing="1.8"
          fontFamily="'IBM Plex Mono', monospace"
        >
          <textPath href={`#${pathBotId}`} startOffset="50%" textAnchor="middle">
            ANNUAL STUDENT PASSPORT
          </textPath>
        </text>

        {/* Twin-ridge Sadhya peak emblem inside seal */}
        <g transform="translate(66, 67) scale(0.68)">
          <path
            d="M 10,66 L 38,16 L 56,50 L 72,29 L 92,66 Z"
            fill="none"
            stroke={ink}
            strokeWidth="5.2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <circle cx="76" cy="14" r="7.5" fill={isGold ? '#4d3507' : '#17264b'} />
        </g>

        <text
          x="100"
          y="130"
          textAnchor="middle"
          fill={ink}
          fontSize="9.5"
          fontWeight="700"
          letterSpacing="1.6"
          fontFamily="'IBM Plex Mono', monospace"
        >
          EST. {establishedYear}
        </text>

        {/* Side registration stars */}
        <circle cx="29" cy="100" r="2.2" fill={ink} opacity="0.8" />
        <circle cx="171" cy="100" r="2.2" fill={ink} opacity="0.8" />
      </g>
    </svg>
  );
};
