import { LogoMark } from './Logo';
import { cn } from '../../lib/utils';

interface BrandedLoaderProps {
  /** Short message displayed below the brand lockup. */
  label?: string;
  /** `page` fills the viewport with subtle skeleton structure; `compact` fits inside a layout slot. */
  variant?: 'page' | 'compact';
  className?: string;
}

/**
 * Branded loading shell used for route-chunk Suspense boundaries and auth/claim gates
 * so transitions never flash a blank dark/black screen.
 */
export function BrandedLoader({
  label = 'Loading…',
  variant = 'page',
  className,
}: BrandedLoaderProps) {
  const isCompact = variant === 'compact';

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'relative flex flex-col items-center justify-center overflow-hidden bg-[#faf9f5] dark:bg-[#131314] text-slate-900 dark:text-white px-6',
        isCompact ? 'min-h-[60vh] rounded-2xl' : 'min-h-screen w-full',
        className,
      )}
    >
      {/* Subtle brand glow so dark mode never reads as a dead black screen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <div className="h-72 w-72 rounded-full bg-[#c8e558]/[0.08] blur-3xl" />
      </div>

      {/* Subtle page-level skeleton chrome behind the centered lockup */}
      {!isCompact && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 mx-auto flex max-w-[1160px] items-center justify-between px-6 py-5 opacity-60"
        >
          <div className="h-5 w-24 rounded-md bg-slate-200/80 dark:bg-white/[0.06] motion-safe:animate-pulse" />
          <div className="hidden sm:flex items-center gap-3">
            <div className="h-4 w-16 rounded-md bg-slate-200/70 dark:bg-white/[0.05] motion-safe:animate-pulse" />
            <div className="h-4 w-16 rounded-md bg-slate-200/70 dark:bg-white/[0.05] motion-safe:animate-pulse" />
            <div className="h-8 w-24 rounded-lg bg-slate-200/80 dark:bg-white/[0.06] motion-safe:animate-pulse" />
          </div>
        </div>
      )}

      <div className="relative z-10 flex flex-col items-center gap-4">
        <div className="flex items-center gap-2.5">
          <LogoMark className="h-8 w-8 motion-safe:animate-pulse" />
          <span className="text-[20px] font-semibold tracking-[-0.02em] text-slate-900 dark:text-white">
            Sadhya<span className="text-[#c8e558]">.</span>
          </span>
        </div>

        {/* Slim lime loading rail */}
        <div className="h-1 w-40 overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
          <div className="h-full w-1/2 rounded-full bg-[#c8e558] motion-safe:animate-pulse mx-auto" />
        </div>

        <p className="text-[13px] font-medium text-slate-500 dark:text-gray-400">
          {label}
        </p>

        {!isCompact && (
          <div aria-hidden="true" className="mt-3 w-full max-w-[260px] space-y-2 opacity-60">
            <div className="h-2.5 w-full rounded-full bg-slate-200/70 dark:bg-white/[0.06] motion-safe:animate-pulse" />
            <div className="h-2.5 w-4/5 mx-auto rounded-full bg-slate-200/60 dark:bg-white/[0.05] motion-safe:animate-pulse" />
          </div>
        )}
      </div>
    </div>
  );
}

export default BrandedLoader;
