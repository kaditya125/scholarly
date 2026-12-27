import { cn } from '../../lib/utils';

interface AvatarStackProps {
  className?: string;
  avatars?: string[];
}

/**
 * Renders verified student/teacher avatars only when real URLs are provided by the backend.
 * Returns null when empty so the UI never displays hardcoded/stock profile photos or broken icons.
 */
export default function AvatarStack({ className, avatars }: AvatarStackProps) {
  const displayAvatars = (avatars || []).filter(Boolean).slice(0, 3);
  if (displayAvatars.length === 0) return null;

  return (
    <div className={cn('flex -space-x-1 shrink-0 items-center', className)}>
      {displayAvatars.map((src, i) => (
        <img
          key={src}
          src={src}
          alt=""
          aria-hidden="true"
          width={16}
          height={16}
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          className="w-4 h-4 rounded-full border border-white dark:border-[#131314] object-cover shadow-2xs bg-slate-200 dark:bg-slate-700 shrink-0"
          style={{ zIndex: displayAvatars.length - i }}
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = 'none';
          }}
        />
      ))}
    </div>
  );
}
