import React from 'react';

export interface FounderSignatureProps {
  /**
   * Authentic handwritten signature PNG/SVG URL.
   * When omitted or null, renders a clearly marked placeholder box — NEVER a fake cursive font.
   * Fixed container aspect ratio guarantees swapping the asset will never shift page layout.
   */
  src?: string | null;
  alt?: string;
  className?: string;
}

export const FounderSignature: React.FC<FounderSignatureProps> = ({
  src = null,
  alt = 'Authentic handwritten signature of Aditya Kumar, Founder & Product Engineer, Sadhya',
  className = '',
}) => {
  return (
    <div
      className={`relative flex items-center justify-start h-[72px] w-[248px] select-none ${className}`}
      data-signature-state={src ? 'asset-loaded' : 'placeholder'}
    >
      {src ? (
        <img
          src={src}
          alt={alt}
          className="max-h-full max-w-full object-contain object-left -rotate-1 mix-blend-multiply opacity-95"
          draggable={false}
        />
      ) : (
        <div
          className="flex h-full w-full flex-col items-start justify-center border border-dashed border-[#17264b]/35 bg-[#17264b]/[0.03] px-3 py-2"
          aria-label="Founder signature placeholder awaiting authentic asset"
        >
          <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-[#17264b]/60">
            [Founder Signature Placeholder]
          </span>
          <span className="mt-1 font-mono text-[8px] uppercase tracking-[0.08em] text-[#17264b]/45">
            Transparent PNG / SVG slot · Fixed 248×72
          </span>
        </div>
      )}
    </div>
  );
};
