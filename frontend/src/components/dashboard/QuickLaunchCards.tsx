import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { ChevronRight, Headphones, Radio, UploadCloud, Zap } from 'lucide-react';
import { cn } from '../../lib/utils';

interface QuickLaunchCardsProps {
  isDarkMode: boolean;
}

interface QuickCardDef {
  id: 'upload' | 'podcasts' | 'tests' | 'classes';
  title: string;
  subtitle: string;
  path: string;
  image: string;
  imageAlt: string;
  lightBackdrop: string;
  icon: React.ComponentType<{ className?: string }>;
  hoverLabel: string;
}

const CARDS: QuickCardDef[] = [
  {
    id: 'upload',
    title: 'Upload & Analyze',
    subtitle: 'PDF, notes, syllabus & web',
    path: '/notebooks',
    image: '/images/dashboard/upload-analyze.webp',
    imageAlt: 'Colorful 3D mint-emerald floating study sheets with aqua upload disc and rainbow prism',
    lightBackdrop: '#c9f0e2',
    icon: UploadCloud,
    hoverLabel: 'Drop PDF',
  },
  {
    id: 'podcasts',
    title: 'AI Podcasts',
    subtitle: 'Audio overview & discussions',
    path: '/podcasts',
    image: '/images/dashboard/ai-podcasts.webp',
    imageAlt: 'Colorful 3D royal-violet studio headphones, microphone, and magenta-violet waveform',
    lightBackdrop: '#e6d8fb',
    icon: Headphones,
    hoverLabel: 'Listen',
  },
  {
    id: 'tests',
    title: 'Adaptive Tests',
    subtitle: 'Mock papers & AI diagnostics',
    path: '/tests',
    image: '/images/dashboard/adaptive-tests.webp',
    imageAlt: 'Colorful 3D butter-amber exam clipboard with emerald checkmarks and ascending progress bars',
    lightBackdrop: '#fcecc3',
    icon: Zap,
    hoverLabel: 'Practice',
  },
  {
    id: 'classes',
    title: 'Live Classes',
    subtitle: 'Interactive & recordings',
    path: '/my-classes',
    image: '/images/dashboard/live-classes.webp',
    imageAlt: 'Colorful 3D sky-blue floating tablet lecture board with sapphire lens and coral live pulse',
    lightBackdrop: '#cfe8fc',
    icon: Radio,
    hoverLabel: 'Join',
  },
];

function InteractiveQuickCard({
  card,
  isDarkMode,
  onOpen,
}: {
  card: QuickCardDef;
  isDarkMode: boolean;
  onOpen: () => void;
}) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, px: 0, py: 0, hovered: false });
  const Icon = card.icon;

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - r.left) / r.width - 0.5;
    const ny = (e.clientY - r.top) / r.height - 0.5;
    setTilt({ rx: -ny * 4.5, ry: nx * 5.5, px: -nx * 7, py: -ny * 5, hovered: true });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, px: 0, py: 0, hovered: false });
  };

  return (
    <motion.button
      type="button"
      onClick={onOpen}
      data-guide={card.path}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      animate={{ rotateX: tilt.rx, rotateY: tilt.ry }}
      transition={{ type: 'spring', stiffness: 260, damping: 24 }}
      style={{ transformPerspective: 900 }}
      className={cn(
        'group relative flex w-full flex-col overflow-hidden rounded-xl sm:rounded-2xl border text-left transition-[border-color,box-shadow,background-color] duration-200 cursor-pointer shadow-2xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6ca855]/60 dark:focus-visible:ring-[#c8e558]/60',
        isDarkMode
          ? 'bg-[#161619] border-white/[0.08] hover:border-[#c8e558]/35 hover:bg-[#19191d]'
          : 'bg-white border-slate-200/90 hover:border-slate-300 hover:shadow-sm'
      )}
    >
      {/* Top 3D visual bay */}
      <div
        className={cn(
          'relative h-[94px] sm:h-[112px] w-full overflow-hidden border-b',
          isDarkMode ? 'border-white/[0.06]' : 'border-slate-100'
        )}
        style={{ backgroundColor: card.lightBackdrop }}
      >
        <img
          src={card.image}
          alt={card.imageAlt}
          width={720}
          height={405}
          loading="lazy"
          decoding="async"
          className={cn(
            'h-full w-full object-cover object-center select-none transition-transform duration-500 ease-out motion-reduce:transition-none',
            isDarkMode ? 'brightness-[0.86] contrast-[1.06]' : ''
          )}
          style={{
            transform: tilt.hovered
              ? `translate3d(${tilt.px}px, ${tilt.py}px, 0) scale(1.09)`
              : 'translate3d(0, 0, 0) scale(1.01)',
          }}
        />

        {/* Soft bottom blend so dark cards integrate smoothly with studio lighting */}
        {isDarkMode && (
          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#161619]/75 via-[#161619]/10 to-transparent"
            aria-hidden="true"
          />
        )}

        {/* Whisper-light specular sheen sweeping on hover */}
        <div
          className={cn(
            'pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/30 to-transparent transition-transform duration-700 ease-out motion-reduce:hidden',
            tilt.hovered ? 'translate-x-[100%]' : '-translate-x-[110%]'
          )}
          aria-hidden="true"
        />

        {/* Top-left frosted icon pill */}
        <div
          className={cn(
            'absolute left-2.5 top-2.5 flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg border backdrop-blur-md transition-all duration-200',
            isDarkMode
              ? 'bg-[#141417]/75 border-white/15 text-slate-200 group-hover:text-[#c8e558] group-hover:border-[#c8e558]/40'
              : 'bg-white/80 border-white/90 text-slate-700 shadow-2xs group-hover:text-[#5b9144] group-hover:border-[#6ca855]/35'
          )}
        >
          <Icon
            className={cn(
              'h-3.5 w-3.5 sm:h-4 sm:w-4 transition-transform duration-300',
              card.id === 'upload' && 'group-hover:-translate-y-0.5',
              card.id === 'tests' && 'group-hover:scale-110'
            )}
          />
        </div>

        {/* Subtle bottom-right interactive micro-indicator (keeps all 3D hero objects unobstructed) */}
        <div className="absolute right-2 bottom-2 flex items-center gap-1.5">
          {card.id === 'podcasts' && (
            <span
              className={cn(
                'flex items-end gap-[2px] h-4 px-1.5 py-0.5 rounded-full border backdrop-blur-md transition-opacity duration-200',
                isDarkMode
                  ? 'bg-[#141417]/75 border-white/15'
                  : 'bg-white/80 border-white/90'
              )}
              aria-hidden="true"
            >
              {[0.55, 1, 0.7].map((base, idx) => (
                <span
                  key={idx}
                  className={cn(
                    'w-[2px] rounded-full transition-all duration-300',
                    isDarkMode ? 'bg-[#c8e558]' : 'bg-[#6ca855]',
                    tilt.hovered ? 'animate-pulse' : ''
                  )}
                  style={{
                    height: tilt.hovered ? `${base * 11}px` : `${base * 6}px`,
                    animationDelay: `${idx * 120}ms`,
                  }}
                />
              ))}
            </span>
          )}

          {card.id === 'classes' && (
            <span
              className={cn(
                'inline-flex items-center justify-center gap-1 rounded-full border backdrop-blur-md transition-opacity duration-200',
                'h-5 w-5 sm:h-auto sm:w-auto sm:px-2 sm:py-0.5 text-[10px] font-medium',
                isDarkMode
                  ? 'bg-[#141417]/75 border-white/15 text-slate-200'
                  : 'bg-white/85 border-white/90 text-slate-700'
              )}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#e35664] animate-pulse" aria-hidden="true" />
              <span className="hidden sm:inline">{card.hoverLabel}</span>
            </span>
          )}

          {(card.id === 'upload' || card.id === 'tests') && (
            <span
              className={cn(
                'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium backdrop-blur-md transition-all duration-200',
                tilt.hovered ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-0.5',
                isDarkMode
                  ? 'bg-[#141417]/75 border-white/15 text-[#c8e558]'
                  : 'bg-white/85 border-white/90 text-[#4f8039]'
              )}
            >
              {card.hoverLabel}
            </span>
          )}
        </div>
      </div>

      {/* Bottom text content matching StudentDashboard typography */}
      <div className="flex flex-1 items-center justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3.5">
        <div className="min-w-0">
          <h3
            className={cn(
              'font-semibold text-[13px] sm:text-[14px] leading-tight tracking-tight sm:truncate',
              isDarkMode ? 'text-white' : 'text-slate-900'
            )}
          >
            {card.title}
          </h3>
          <p
            className={cn(
              'mt-0.5 text-[11px] sm:text-[12.5px] leading-snug line-clamp-2 sm:line-clamp-1',
              isDarkMode ? 'text-gray-400' : 'text-slate-500'
            )}
          >
            {card.subtitle}
          </p>
        </div>
        <ChevronRight
          className={cn(
            'hidden sm:block h-4 w-4 shrink-0 transition-all duration-200 group-hover:translate-x-0.5',
            isDarkMode
              ? 'text-gray-600 group-hover:text-[#c8e558]'
              : 'text-slate-300 group-hover:text-[#6ca855]'
          )}
        />
      </div>
    </motion.button>
  );
}

export default function QuickLaunchCards({ isDarkMode }: QuickLaunchCardsProps) {
  const navigate = useNavigate();

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.1, duration: 0.3 }}
      className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5"
    >
      {CARDS.map((card) => (
        <InteractiveQuickCard
          key={card.id}
          card={card}
          isDarkMode={isDarkMode}
          onOpen={() => navigate(card.path)}
        />
      ))}
    </motion.div>
  );
}
