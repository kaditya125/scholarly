import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import {
  User, BookOpen, Brain, MessageSquare, Compass,
  CheckCircle2, ChevronRight, Sparkles, ArrowRight,
} from 'lucide-react';
import { useAuth } from '../../lib/AuthContext';
import { useProfile } from '../../hooks/api/useProfile';
import { useUserStats } from '../../hooks/api/useUserStats';
import { notebooksApi } from '../../lib/api/notebooks';
import { api } from '../../lib/api/client';
import { isOnboardingComplete } from '../../lib/authFlow';
import { profileCompletion, goalHeadline } from '../../lib/onboardingOptions';
import { cn } from '../../lib/utils';
import { PassportPromoCard } from '../passport/PassportPromoCard';

// ─── Checklist step definitions ────────────────────────────────────────────────

interface ChecklistStep {
  id: string;
  label: string;
  description: string;
  time: string;
  icon: React.ElementType;
  path: string;
  image: string;
  imageAlt: string;
  backdrop: string;
}

const STEPS: ChecklistStep[] = [
  {
    id: 'profile',
    label: 'Set up your profile',
    description: 'Build your AI learning profile so the tutor is personalized to your goal',
    time: '2 MIN',
    icon: User,
    path: '/onboarding?edit=1',
    image: '/images/dashboard/onboarding-profile.webp',
    imageAlt: 'Colorful 3D peach-coral academic profile card with frosted avatar disc and slider toggle',
    backdrop: '#fce0da',
  },
  {
    id: 'notebook',
    label: 'Create first notebook',
    description: 'Upload a PDF and turn it into an AI study workspace',
    time: '5 MIN',
    icon: BookOpen,
    path: '/notebooks',
    image: '/images/dashboard/onboarding-notebook.webp',
    imageAlt: 'Colorful 3D cobalt-periwinkle study notebook with golden ribbon, pen, and aqua plus disc',
    backdrop: '#d6e3ff',
  },
  {
    id: 'assessment',
    label: 'Baseline Assessment',
    description: 'Discover your current academic level for a calibrated study plan',
    time: '20 MIN',
    icon: Brain,
    path: '/baseline-assessment',
    image: '/images/dashboard/onboarding-assessment.webp',
    imageAlt: 'Colorful 3D mint-citrus calibration dial gauge beside a frosted-glass checkmark cube',
    backdrop: '#d8f4e4',
  },
  {
    id: 'chat',
    label: 'Chat with AI Tutor',
    description: 'Ask any question and get step-by-step concept explanations',
    time: '3 MIN',
    icon: MessageSquare,
    path: '/chat',
    image: '/images/dashboard/onboarding-chat.webp',
    imageAlt: 'Colorful 3D indigo and pink speech bubbles with a golden crystal sparkle star',
    backdrop: '#e2dbfc',
  },
  {
    id: 'explore',
    label: 'Explore study tools',
    description: 'Discover flashcards, mind maps, podcasts, and mock tests',
    time: '2 MIN',
    icon: Compass,
    path: '/explore',
    image: '/images/dashboard/onboarding-explore.webp',
    imageAlt: 'Colorful 3D apricot flashcards, crimson-tipped compass dial, and lavender glass mind-map spheres',
    backdrop: '#fde8d7',
  },
];

// ─── Completion signals ─────────────────────────────────────────────────────────

function useChecklistCompletion() {
  const { user } = useAuth();
  const { profile, isLoading: profileLoading } = useProfile();
  const { stats, isLoading: statsLoading } = useUserStats();

  const notebooksQuery = useQuery({
    queryKey: ['onboardingChecklistNotebooks', user?.uid],
    queryFn: () => notebooksApi.getNotebooks(),
    enabled: !!user?.uid,
    staleTime: 1000 * 60 * 5,
  });

  const chatSessionsQuery = useQuery({
    queryKey: ['onboardingChecklistChats', user?.uid],
    queryFn: async () => {
      const res = await api.get(`/chat/sessions?userId=${user!.uid}`);
      return Array.isArray(res.data) ? res.data : [];
    },
    enabled: !!user?.uid,
    staleTime: 1000 * 60 * 5,
  });

  const completedSteps = useMemo<Record<string, boolean>>(() => {
    const profileDone = isOnboardingComplete(profile);
    const notebookDone = (notebooksQuery.data?.length ?? 0) > 0;
    const assessmentDone =
      Boolean((profile as any)?.baselineCompleted) ||
      Boolean((profile as any)?.baselineSummary?.completedAt) ||
      Boolean((stats as any)?.baselineCompleted) ||
      (typeof stats?.examReadiness === 'number' && stats.examReadiness > 0) ||
      (profile?.weakAreas?.length ?? 0) > 0;
    const chatDone = (chatSessionsQuery.data?.length ?? 0) > 0;
    const exploreDone = (() => {
      if (!user?.uid || typeof window === 'undefined') return false;
      try {
        return localStorage.getItem(`sadhya_explored_${user.uid}`) === 'true';
      } catch {
        return false;
      }
    })();

    return {
      profile: profileDone,
      notebook: notebookDone,
      assessment: assessmentDone,
      chat: chatDone,
      explore: exploreDone,
    };
  }, [profile, stats, notebooksQuery.data, chatSessionsQuery.data, user?.uid]);

  const completedCount = Object.values(completedSteps).filter(Boolean).length;
  const allDone = completedCount === STEPS.length;

  return {
    completedSteps,
    completedCount,
    allDone,
    isLoading: profileLoading || statsLoading,
  };
}

// ─── Main component ─────────────────────────────────────────────────────────────

export interface OnboardingChecklistProps {
  /** Called when the student points at or focuses a step card. */
  onStepHint?: (step: { id: string; done: boolean; card: HTMLElement }) => void;
}

export function OnboardingChecklist({ onStepHint }: OnboardingChecklistProps = {}) {
  const { user } = useAuth();
  const { profile } = useProfile();
  const navigate = useNavigate();
  const { completedSteps, completedCount, allDone, isLoading } = useChecklistCompletion();

  if (isLoading) return null;

  if (allDone) {
    return (
      <div className="font-sans">
        <PassportPromoCard variant="compact" to="/passport" />
      </div>
    );
  }

  const profilePct = profileCompletion(profile);
  const isProfileIncomplete = !profile?.isComplete;

  return (
    <div className="space-y-3.5 font-sans">
      {/* ── Profile Setup Banner ───────────────────────────────────── */}
      {isProfileIncomplete && (
        <div className="pt-0">
          <div 
            onClick={() => navigate('/onboarding')}
            className="inline-flex items-center gap-3 bg-white dark:bg-[#1a1a1e] border border-slate-200/90 dark:border-white/[0.08] rounded-2xl px-3.5 py-2 cursor-pointer hover:border-slate-300 dark:hover:border-white/20 shadow-2xs transition-all group"
          >
            <div className="w-7 h-7 rounded-lg bg-slate-900 dark:bg-white/10 flex items-center justify-center shrink-0 text-[#c8e558]">
              <Sparkles className="w-3.5 h-3.5" />
            </div>
            <div>
              <div className="text-[12.5px] font-semibold text-slate-900 dark:text-white">Complete your AI profile</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Personalize your tutor &amp; unlock adaptive planning</div>
            </div>
            <div className="ml-3 flex items-center gap-2">
              <div className="w-16 h-1.5 bg-slate-100 dark:bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#8ba32b] dark:bg-[#c8e558] rounded-full transition-all duration-700"
                  style={{ width: `${profilePct}%` }}
                />
              </div>
              <span className="text-[11px] font-medium text-slate-400">{profilePct}%</span>
            </div>
            <span className="ml-1 text-[11.5px] font-semibold text-[#8ba32b] dark:text-[#c8e558] group-hover:underline transition-colors flex items-center gap-0.5 shrink-0">
              Customize <ArrowRight className="w-3 h-3" />
            </span>
          </div>
        </div>
      )}

      {/* ── Step Cards ───────────────────────────────────────────────────── */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <span className="text-[13px] font-semibold text-slate-900 dark:text-white tracking-tight min-w-0">
            Complete these steps to get the most out of Sadhya
          </span>
          <span className="shrink-0 whitespace-nowrap text-[11px] font-semibold px-2.5 py-0.5 bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 rounded-full border border-slate-200/80 dark:border-white/10">
            {completedCount}/{STEPS.length} done
          </span>
        </div>

        {/* 5 step cards + 6th animated Student Passport 2026 card side-by-side on desktop */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-[repeat(5,minmax(0,1fr))_minmax(214px,1.28fr)] gap-2.5 sm:gap-3">
          {STEPS.map((step, i) => {
            const done = completedSteps[step.id];
            const Icon = step.icon;
            return (
              <motion.div
                key={step.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04, duration: 0.25 }}
                className="flex"
              >
                <Link
                  to={step.path}
                  data-guide={`step-${step.id}`}
                  onMouseEnter={(e) => onStepHint?.({ id: step.id, done, card: e.currentTarget })}
                  onFocus={(e) => onStepHint?.({ id: step.id, done, card: e.currentTarget })}
                  className={cn(
                    'flex flex-row items-center gap-3 sm:flex-col sm:items-stretch sm:justify-between sm:gap-0 w-full h-full rounded-xl sm:rounded-2xl p-2.5 border transition-all duration-200 group cursor-pointer relative shadow-2xs overflow-hidden',
                    done
                      ? 'bg-slate-50/70 dark:bg-white/[0.02] border-slate-200/70 dark:border-white/[0.06] opacity-85 hover:opacity-100'
                      : 'bg-white dark:bg-[#161619] border-slate-200/90 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-[#c8e558]/35 hover:shadow-xs'
                  )}
                >
                  <div className="flex flex-row items-center gap-3 min-w-0 flex-1 sm:flex-col sm:items-stretch sm:gap-0">
                    {/* Matching 16:10 3D visual bay (compact thumbnail on mobile rows, full top bay on desktop) */}
                    <div
                      className="relative h-12 w-16 shrink-0 sm:h-auto sm:w-full sm:aspect-[16/10] overflow-hidden rounded-lg sm:rounded-xl border border-slate-200/60 dark:border-white/[0.06]"
                      style={{ backgroundColor: step.backdrop }}
                    >
                      <img
                        src={step.image}
                        alt={step.imageAlt}
                        width={640}
                        height={400}
                        loading="lazy"
                        decoding="async"
                        className={cn(
                          'h-full w-full object-cover object-center select-none transition-all duration-500 ease-out group-hover:scale-[1.07] dark:brightness-[0.86] dark:contrast-[1.05] motion-reduce:transition-none',
                          done && 'grayscale-[30%] group-hover:grayscale-0'
                        )}
                      />

                      {/* Subtle dark-mode edge vignette matching QuickLaunchCards */}
                      <div
                        className="pointer-events-none absolute inset-0 hidden dark:block bg-gradient-to-t from-[#161619]/65 via-transparent to-transparent"
                        aria-hidden="true"
                      />

                      {/* Desktop frosted status pill tucked top-left */}
                      <span
                        className={cn(
                          'hidden sm:inline-flex items-center gap-1 absolute left-1.5 top-1.5 text-[9.5px] font-semibold tracking-wider uppercase px-1.5 py-0.5 rounded-md border backdrop-blur-md shadow-2xs',
                          done
                            ? 'bg-white/85 dark:bg-[#141417]/75 text-[#528c3d] dark:text-[#c8e558] border-[#6ca855]/30 dark:border-[#c8e558]/40'
                            : 'bg-white/80 dark:bg-[#141417]/75 text-slate-700 dark:text-slate-200 border-white/90 dark:border-white/15'
                        )}
                      >
                        {done ? 'DONE ✓' : step.time}
                      </span>

                      {/* Subtle bottom-right icon glyph badge on desktop */}
                      <span
                        className={cn(
                          'hidden sm:flex absolute right-1.5 bottom-1.5 h-6 w-6 items-center justify-center rounded-lg border backdrop-blur-md transition-colors',
                          done
                            ? 'bg-white/85 dark:bg-[#141417]/75 border-[#6ca855]/30 dark:border-[#c8e558]/40 text-[#528c3d] dark:text-[#c8e558]'
                            : 'bg-white/80 dark:bg-[#141417]/75 border-white/90 dark:border-white/15 text-slate-700 dark:text-slate-200 group-hover:text-[#5b9144] dark:group-hover:text-[#c8e558]'
                        )}
                        aria-hidden="true"
                      >
                        {done ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Icon className="w-3.5 h-3.5" />}
                      </span>
                    </div>

                    {/* Text */}
                    <div className="min-w-0 flex-1 flex flex-col sm:px-1.5 sm:pt-3">
                      <div className="font-semibold text-[13px] sm:text-[13.5px] text-slate-900 dark:text-white mb-0.5 tracking-tight leading-snug">
                        {step.label}
                      </div>
                      <div className="text-[11.5px] text-slate-500 dark:text-gray-400 leading-snug flex-1">
                        {step.description}
                      </div>
                    </div>
                  </div>

                  {/* Mobile status pill */}
                  <span
                    className={cn(
                      'sm:hidden shrink-0 whitespace-nowrap text-[9.5px] font-semibold tracking-wider uppercase px-2 py-0.5 rounded-md border',
                      done
                        ? 'bg-[#6ca855]/15 text-[#6ca855] dark:bg-[#c8e558]/15 dark:text-[#c8e558] border-[#6ca855]/30 dark:border-[#c8e558]/30'
                        : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-white/10'
                    )}
                  >
                    {done ? 'DONE ✓' : step.time}
                  </span>

                  {/* Desktop footer aligned with Student Passport card */}
                  <div className="hidden sm:flex mt-3 items-center justify-between px-1.5 pb-0.5 text-[11.5px] font-medium transition-colors">
                    <span
                      className={cn(
                        done
                          ? 'text-[#5b9144] dark:text-[#c8e558]'
                          : 'text-slate-600 dark:text-slate-300 group-hover:text-slate-950 dark:group-hover:text-[#c8e558]'
                      )}
                    >
                      {done ? 'Completed' : 'Start'}
                    </span>
                    <ChevronRight
                      className={cn(
                        'w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5',
                        done
                          ? 'text-[#6ca855]/70 dark:text-[#c8e558]/70'
                          : 'text-slate-400 dark:text-gray-500 group-hover:text-slate-900 dark:group-hover:text-[#c8e558]'
                      )}
                    />
                  </div>
                </Link>
              </motion.div>
            );
          })}

          {/* Animated Sadhya Student Passport 2026 promo card alongside the 5 step cards */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.22, duration: 0.28 }}
            className="sm:col-span-2 md:col-span-1"
          >
            <PassportPromoCard variant="card" to="/passport" />
          </motion.div>
        </div>
      </div>
    </div>
  );
}
