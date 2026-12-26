import React, { useState } from 'react';
import { Trophy, Flame, Zap } from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '../../lib/utils';
import { useUserStats } from '../../hooks/api/useUserStats';
import { useProfile } from '../../hooks/api/useProfile';
import { useTheme } from '../../lib/ThemeContext';

interface AwardCardDef {
  id: string;
  title: string;
  desc: string;
  progress: number;
  rightLabel: string;
  unlocked: boolean;
  active: boolean;
  image: string;
  imageAlt: string;
  backdrop: string;
  barLight: string;
  barDark: string;
  stripeColor: string;
  accentLight: string;
  accentDark: string;
  pillBgLight: string;
  pillBgDark: string;
  icon: React.ComponentType<{ className?: string }>;
}

function SlimAwardStripeCard({ card, isDarkMode }: { card: AwardCardDef; isDarkMode: boolean }) {
  const [hovered, setHovered] = useState(false);
  const Icon = card.icon;

  return (
    <motion.div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      whileHover={{ y: -2 }}
      transition={{ type: 'spring', stiffness: 320, damping: 24 }}
      className={cn(
        'group relative flex items-center gap-3 overflow-hidden rounded-xl sm:rounded-2xl border p-2.5 sm:px-3 sm:py-2.5 transition-[border-color,box-shadow,background-color] duration-200 shadow-2xs hover:shadow-sm',
        isDarkMode
          ? 'bg-[#161619] border-white/[0.08] hover:border-white/20 hover:bg-[#1a1a1f]'
          : 'bg-white border-slate-200/90 hover:border-slate-300'
      )}
    >
      {/* Thin left colorful accent bar */}
      <span
        aria-hidden="true"
        className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full opacity-90"
        style={{ background: isDarkMode ? card.barDark : card.barLight }}
      />

      {/* Compact colorful pastel 3D thumbnail */}
      <div
        className={cn(
          'relative ml-1 h-[58px] w-[78px] sm:h-[60px] sm:w-[82px] shrink-0 overflow-hidden rounded-lg sm:rounded-xl border border-black/[0.06] dark:border-white/[0.08]',
          !card.active && !card.unlocked && 'saturate-[0.55] opacity-80'
        )}
        style={{ background: card.backdrop }}
      >
        <img
          src={card.image}
          alt={card.imageAlt}
          width={1024}
          height={576}
          loading="eager"
          decoding="async"
          className={cn(
            'h-full w-full object-cover object-center select-none transition-transform duration-500 ease-out motion-reduce:transition-none',
            isDarkMode ? 'brightness-[0.88] contrast-[1.06]' : ''
          )}
          style={{ transform: hovered ? 'scale(1.09)' : 'scale(1.01)' }}
        />

        {/* Whisper-light specular sheen sweeping on hover */}
        <div
          className={cn(
            'pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/35 to-transparent transition-transform duration-700 ease-out motion-reduce:hidden',
            hovered ? 'translate-x-[120%]' : '-translate-x-[120%]'
          )}
          aria-hidden="true"
        />

        {/* Tiny bottom-left frosted icon dot */}
        <div
          className={cn(
            'absolute left-1 bottom-1 flex h-5 w-5 items-center justify-center rounded-md border backdrop-blur-md',
            isDarkMode
              ? 'bg-[#141417]/75 border-white/15'
              : 'bg-white/85 border-white/95 shadow-2xs'
          )}
          style={{ color: isDarkMode ? card.accentDark : card.accentLight }}
        >
          <Icon className="h-2.5 w-2.5" />
        </div>
      </div>

      {/* Compact single-stripe details */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <h4
            className={cn(
              'font-semibold text-[13px] sm:text-[13.5px] leading-tight tracking-tight truncate',
              isDarkMode ? 'text-white' : 'text-slate-900'
            )}
          >
            {card.title}
          </h4>

          <span
            className="shrink-0 inline-flex items-center gap-1 rounded-full px-2 py-[2px] text-[9.5px] font-semibold tabular-nums"
            style={{
              backgroundColor: card.unlocked
                ? isDarkMode
                  ? 'rgba(200,229,88,0.14)'
                  : 'rgba(108,168,85,0.12)'
                : isDarkMode
                ? card.pillBgDark
                : card.pillBgLight,
              color: card.unlocked
                ? isDarkMode
                  ? '#c8e558'
                  : '#3f6f2b'
                : isDarkMode
                ? card.accentDark
                : card.accentLight,
            }}
          >
            {card.unlocked && (
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            )}
            <span>{card.rightLabel}</span>
          </span>
        </div>

        <p
          className={cn(
            'mt-0.5 text-[11px] sm:text-[11.5px] leading-snug truncate',
            isDarkMode ? 'text-gray-400' : 'text-slate-500'
          )}
        >
          {card.desc}
        </p>

        <div className="mt-2 flex items-center gap-2">
          <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-white/[0.08] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${Math.max(card.progress, card.active ? 5 : 0)}%`,
                background: isDarkMode ? card.barDark : card.barLight,
              }}
            />
          </div>
          <span
            className="text-[10px] font-semibold tabular-nums shrink-0"
            style={{
              color: card.unlocked
                ? isDarkMode
                  ? '#c8e558'
                  : '#3f6f2b'
                : isDarkMode
                ? card.accentDark
                : card.accentLight,
            }}
          >
            {card.progress}%
          </span>
        </div>
      </div>
    </motion.div>
  );
}

export function AchievementsMilestones() {
  const { theme } = useTheme();
  const isDarkMode = theme === 'dark';
  const { stats } = useUserStats();
  const { profile } = useProfile();

  const targetExam = profile?.goal || profile?.targetExam || 'Competitive Exams';

  // 1. Live Streak calculation
  const streak = stats?.gamification?.studyStreakDays ?? (stats?.totalTestsAttempted && stats.totalTestsAttempted > 0 ? 1 : 0);
  const streakProgress = Math.min(100, Math.round((streak / 7) * 100));
  const isStreakUnlocked = streak >= 7;

  // 2. Live Accuracy calculation
  const avgAccuracy = typeof stats?.averageAccuracy === 'number' && stats.averageAccuracy > 0
    ? Math.round(stats.averageAccuracy)
    : 0;
  const isAccuracyUnlocked = avgAccuracy >= 90;

  // 3. Live Tests Practiced calculation
  const totalTests = stats?.totalTestsAttempted ?? 0;
  const testsProgress = Math.min(100, Math.round((totalTests / 5) * 100));
  const isTestsUnlocked = totalTests >= 5;

  const cards: AwardCardDef[] = [
    {
      id: 'accuracy',
      title: 'Top Accuracy',
      desc: avgAccuracy > 0
        ? `Scored ${avgAccuracy}% average across ${totalTests} test${totalTests === 1 ? '' : 's'}.`
        : 'Score 90%+ in tests to unlock mastery.',
      progress: Math.min(100, avgAccuracy),
      rightLabel: isAccuracyUnlocked ? 'Unlocked!' : `${avgAccuracy}% / 90%`,
      unlocked: isAccuracyUnlocked,
      active: avgAccuracy > 0,
      image: '/images/dashboard/award-accuracy.webp?v=pastel2',
      imageAlt: 'Pastel butter-gold 3D concentric precision award trophy with optical crystal dome core',
      backdrop: 'linear-gradient(180deg, #d9b77b 0%, #e5cb9b 48%, #f3e4c5 100%)',
      barLight: 'linear-gradient(90deg, #f59e0b, #d97706)',
      barDark: 'linear-gradient(90deg, #fbbf24, #fde68a)',
      stripeColor: '#f59e0b',
      accentLight: '#b45309',
      accentDark: '#fcd34d',
      pillBgLight: 'rgba(245,158,11,0.12)',
      pillBgDark: 'rgba(251,191,36,0.14)',
      icon: Trophy,
    },
    {
      id: 'streak',
      title: streak > 0 ? `${streak}-Day Streak` : '7-Day Streak',
      desc: streak > 0
        ? `Active ${streak} consecutive day${streak === 1 ? '' : 's'}.`
        : 'Practice daily to unlock your 7-day streak.',
      progress: streakProgress,
      rightLabel: isStreakUnlocked ? 'Unlocked!' : `${streak}/7 Days`,
      unlocked: isStreakUnlocked,
      active: streak > 0,
      image: '/images/dashboard/award-streak.webp?v=pastel2',
      imageAlt: 'Pastel peach-coral 3D handcrafted amber blown-glass flame sculpture on a brushed-gold base',
      backdrop: 'linear-gradient(180deg, #cd8b70 0%, #deac95 48%, #eecebd 100%)',
      barLight: 'linear-gradient(90deg, #fb7185, #ea580c)',
      barDark: 'linear-gradient(90deg, #fdba74, #fb923c)',
      stripeColor: '#ea580c',
      accentLight: '#c2410c',
      accentDark: '#fdba74',
      pillBgLight: 'rgba(234,88,12,0.11)',
      pillBgDark: 'rgba(253,186,116,0.14)',
      icon: Flame,
    },
    {
      id: 'master',
      title: 'Practice Master',
      desc: totalTests > 0
        ? `Completed ${totalTests} test drill${totalTests === 1 ? '' : 's'} on ${targetExam}.`
        : `Complete 5 practice tests in ${targetExam}.`,
      progress: testsProgress,
      rightLabel: isTestsUnlocked ? 'Unlocked!' : `${Math.min(totalTests, 5)}/5 Tests`,
      unlocked: isTestsUnlocked,
      active: totalTests > 0,
      image: '/images/dashboard/award-master.webp?v=pastel2',
      imageAlt: 'Pastel periwinkle-cobalt 3D royal-blue enameled hexagonal medallion with silver rim and gold lightning relief',
      backdrop: 'linear-gradient(180deg, #dee9fa 0%, #cbdcf9 50%, #b7cdf7 100%)',
      barLight: 'linear-gradient(90deg, #60a5fa, #2563eb)',
      barDark: 'linear-gradient(90deg, #93c5fd, #60a5fa)',
      stripeColor: '#2563eb',
      accentLight: '#1d4ed8',
      accentDark: '#93c5fd',
      pillBgLight: 'rgba(37,99,235,0.11)',
      pillBgDark: 'rgba(147,197,253,0.14)',
      icon: Zap,
    },
  ];

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <h2 className="text-[14px] sm:text-[15px] font-semibold tracking-[-0.02em] text-slate-900 dark:text-white flex items-center gap-2">
          <Trophy className="w-4 h-4 text-amber-500" />
          <span>Achievements &amp; Milestones</span>
          <span className="text-[11px] font-normal text-slate-400">· Real-time tracking</span>
        </h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 sm:gap-3">
        {cards.map((card) => (
          <SlimAwardStripeCard key={card.id} card={card} isDarkMode={isDarkMode} />
        ))}
      </div>
    </div>
  );
}
