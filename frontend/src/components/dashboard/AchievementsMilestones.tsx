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
  accentLight: string;
  accentDark: string;
  icon: React.ComponentType<{ className?: string }>;
}

function InteractiveAwardCard({ card, isDarkMode }: { card: AwardCardDef; isDarkMode: boolean }) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, px: 0, py: 0, hovered: false });
  const Icon = card.icon;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - r.left) / r.width - 0.5;
    const ny = (e.clientY - r.top) / r.height - 0.5;
    setTilt({ rx: -ny * 4.5, ry: nx * 5.5, px: -nx * 7, py: -ny * 5, hovered: true });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, px: 0, py: 0, hovered: false });
  };

  return (
    <motion.div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      animate={{ rotateX: tilt.rx, rotateY: tilt.ry }}
      transition={{ type: 'spring', stiffness: 260, damping: 24 }}
      style={{ transformPerspective: 900 }}
      className={cn(
        'group relative flex w-full flex-col overflow-hidden rounded-xl sm:rounded-2xl border text-left transition-[border-color,box-shadow,background-color] duration-200 shadow-2xs',
        isDarkMode
          ? 'bg-[#161619] border-white/[0.08] hover:border-[#c8e558]/35 hover:bg-[#19191d]'
          : 'bg-white border-slate-200/90 hover:border-slate-300 hover:shadow-sm'
      )}
    >
      {/* Top pastel 3D visual bay — exact QuickLaunchCards anatomy */}
      <div
        className={cn(
          'relative h-[126px] sm:h-[144px] w-full overflow-hidden border-b',
          isDarkMode ? 'border-white/[0.06]' : 'border-slate-100',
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
            'h-full w-full object-contain select-none transition-transform duration-500 ease-out motion-reduce:transition-none',
            isDarkMode ? 'brightness-[0.88] contrast-[1.06]' : ''
          )}
          style={{
            transform: tilt.hovered
              ? `translate3d(${tilt.px}px, ${tilt.py}px, 0) scale(1.09)`
              : 'translate3d(0, 0, 0) scale(1.01)',
          }}
        />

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
              : 'bg-white/82 border-white/95 text-slate-700 shadow-2xs group-hover:border-[#6ca855]/35'
          )}
        >
          <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4 transition-transform duration-300 group-hover:scale-110" />
        </div>

        {/* Top-right frosted status pill */}
        <span
          className={cn(
            'absolute right-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold tabular-nums backdrop-blur-md shadow-2xs',
            isDarkMode ? 'bg-[#141417]/75 border-white/15' : 'bg-white/85 border-white/95'
          )}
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
          {card.unlocked && (
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
          )}
          <span>{card.rightLabel}</span>
        </span>
      </div>

      {/* Bottom crisp content matching QuickLaunchCards typography */}
      <div className="flex flex-1 flex-col justify-between gap-2.5 px-3.5 py-3 sm:px-4 sm:py-3.5">
        <div className="min-w-0">
          <h4
            className={cn(
              'font-semibold text-[13.5px] sm:text-[14.5px] leading-tight tracking-tight truncate',
              isDarkMode ? 'text-white' : 'text-slate-900'
            )}
          >
            {card.title}
          </h4>
          <p
            className={cn(
              'mt-0.5 text-[11.5px] sm:text-[12px] leading-snug line-clamp-2',
              isDarkMode ? 'text-gray-400' : 'text-slate-500'
            )}
          >
            {card.desc}
          </p>
        </div>

        <div className="flex items-center gap-2 pt-1">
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
            className="text-[10.5px] font-semibold tabular-nums shrink-0"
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
      image: '/images/dashboard/award-accuracy.webp',
      imageAlt: 'Pastel butter-gold 3D concentric precision award trophy with optical crystal dome core',
      backdrop: 'linear-gradient(180deg, #d9b77b 0%, #e5cb9b 48%, #f3e4c5 100%)',
      barLight: 'linear-gradient(90deg, #f59e0b, #d97706)',
      barDark: 'linear-gradient(90deg, #fbbf24, #fde68a)',
      accentLight: '#b45309',
      accentDark: '#fcd34d',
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
      image: '/images/dashboard/award-streak.webp',
      imageAlt: 'Pastel peach-coral 3D handcrafted amber blown-glass flame sculpture on a brushed-gold base',
      backdrop: 'linear-gradient(180deg, #cd8b70 0%, #deac95 48%, #eecebd 100%)',
      barLight: 'linear-gradient(90deg, #fb7185, #ea580c)',
      barDark: 'linear-gradient(90deg, #fdba74, #fb923c)',
      accentLight: '#c2410c',
      accentDark: '#fdba74',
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
      image: '/images/dashboard/award-master.webp',
      imageAlt: 'Pastel periwinkle-cobalt 3D royal-blue enameled hexagonal medallion with silver rim and gold lightning relief',
      backdrop: 'linear-gradient(180deg, #dee9fa 0%, #cbdcf9 50%, #b7cdf7 100%)',
      barLight: 'linear-gradient(90deg, #60a5fa, #2563eb)',
      barDark: 'linear-gradient(90deg, #93c5fd, #60a5fa)',
      accentLight: '#1d4ed8',
      accentDark: '#93c5fd',
      icon: Zap,
    },
  ];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-[14px] sm:text-[15px] font-semibold tracking-[-0.02em] text-slate-900 dark:text-white flex items-center gap-2">
          <Trophy className="w-4 h-4 text-amber-500" />
          <span>Achievements &amp; Milestones</span>
          <span className="text-[11px] font-normal text-slate-400">· Real-time tracking</span>
        </h2>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-3.5">
        {cards.map((card) => (
          <InteractiveAwardCard key={card.id} card={card} isDarkMode={isDarkMode} />
        ))}
      </div>
    </div>
  );
}
