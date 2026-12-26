import React from 'react';
import { Trophy } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useUserStats } from '../../hooks/api/useUserStats';
import { useProfile } from '../../hooks/api/useProfile';
import { useTheme } from '../../lib/ThemeContext';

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

  const cards = [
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
      imageAlt: 'Studio photograph of a brushed-gold and dark-bronze concentric precision award trophy with convex optical glass dome',
      imageBg: '#d6d3cc',
      barClass: 'bg-slate-900 dark:bg-white/85',
      labelClass: isAccuracyUnlocked
        ? 'text-slate-900 dark:text-white'
        : 'text-slate-500 dark:text-slate-400',
      hoverBorder: isDarkMode ? 'hover:border-white/25' : 'hover:border-slate-300',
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
      imageAlt: 'Studio photograph of a handcrafted amber blown-glass flame sculpture on a brushed-gold and emerald metal pedestal',
      imageBg: '#d6d3cc',
      barClass: 'bg-slate-900 dark:bg-white/85',
      labelClass: isStreakUnlocked
        ? 'text-slate-900 dark:text-white'
        : 'text-slate-500 dark:text-slate-400',
      hoverBorder: isDarkMode ? 'hover:border-white/25' : 'hover:border-slate-300',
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
      imageAlt: 'Studio photograph of a brushed-silver hexagonal medallion with deep royal-blue enamel and sculpted gold lightning relief',
      imageBg: '#d6d3cc',
      barClass: 'bg-slate-900 dark:bg-white/85',
      labelClass: isTestsUnlocked
        ? 'text-slate-900 dark:text-white'
        : 'text-slate-500 dark:text-slate-400',
      hoverBorder: isDarkMode ? 'hover:border-white/25' : 'hover:border-slate-300',
    },
  ];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-[14px] sm:text-[15px] font-semibold tracking-[-0.02em] text-slate-900 dark:text-white flex items-center gap-2">
          <Trophy className="w-4 h-4 text-slate-700 dark:text-slate-300" />
          <span>Achievements &amp; Milestones</span>
          <span className="text-[11px] font-normal text-slate-400">· Real-time tracking</span>
        </h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {cards.map((card) => (
          <div
            key={card.id}
            className={cn(
              'group p-3 rounded-2xl border transition-all duration-200 flex items-center gap-3.5 shadow-2xs hover:shadow-sm hover:-translate-y-0.5',
              isDarkMode
                ? 'bg-[#161619] border-white/[0.08]'
                : 'bg-white border-slate-200/90',
              card.hoverBorder
            )}
          >
            {/* Apple-Watch-Award-style real 3D metallic/glass sculpture */}
            <div
              className={cn(
                'relative h-[74px] w-[74px] sm:h-[80px] sm:w-[80px] shrink-0 rounded-xl overflow-hidden shadow-xs ring-1 ring-black/10 dark:ring-white/10',
                !card.active && !card.unlocked && 'saturate-[0.45] opacity-75'
              )}
              style={{ backgroundColor: card.imageBg }}
            >
              <img
                src={card.image}
                alt={card.imageAlt}
                width={1200}
                height={900}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover select-none transition-transform duration-500 ease-out group-hover:scale-[1.09] motion-reduce:transition-none"
              />
            </div>

            <div className="flex-1 min-w-0">
              <h4 className="text-[13.5px] font-semibold tracking-[-0.015em] text-slate-900 dark:text-white truncate">
                {card.title}
              </h4>
              <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug line-clamp-2">
                {card.desc}
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                <div className="flex-1 h-1.5 bg-slate-100 dark:bg-white/[0.07] rounded-full overflow-hidden">
                  <div
                    className={cn('h-full rounded-full transition-all duration-500', card.barClass)}
                    style={{ width: `${card.progress}%` }}
                  />
                </div>
                <span className={cn('text-[10px] font-semibold tabular-nums shrink-0', card.labelClass)}>
                  {card.rightLabel}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
