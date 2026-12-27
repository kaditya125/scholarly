import React from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Target,
  Clock,
  BookOpen,
  TrendingUp,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useAdaptiveAssessment } from '../hooks/api/useAdaptiveAssessment';
import { useProfile } from '../hooks/api/useProfile';
import { useUserStats } from '../hooks/api/useUserStats';
import { useAuth } from '../lib/AuthContext';
import { useSeo } from '../lib/useSeo';

export default function AssessmentReportDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { profile } = useProfile();
  const { stats } = useUserStats();
  const { digitalTwin } = useAdaptiveAssessment();

  useSeo({
    title: 'Diagnostic Report — Sadhya',
    description: 'Your personalized baseline assessment report and syllabus roadmap.',
  });

  const targetExam = profile?.targetExam || profile?.goal || 'Your Target Exam';
  const studentName = user?.displayName || 'Student';
  const summary = (profile as any)?.baselineSummary;
  const latest = digitalTwin?.latestAssessmentSummary;

  const measuredAccuracy =
    typeof summary?.accuracyPct === 'number'
      ? summary.accuracyPct
      : typeof latest?.accuracyPercentage === 'number'
        ? latest.accuracyPercentage
        : typeof digitalTwin?.overallReadinessScore === 'number'
          ? digitalTwin.overallReadinessScore
          : typeof (stats as any)?.baselineAccuracyPct === 'number'
            ? (stats as any).baselineAccuracyPct
            : null;

  const hasResult = measuredAccuracy !== null;
  const accuracyText = hasResult ? `${Number(measuredAccuracy).toFixed(1)}%` : '—';
  const attempted = summary?.attempted ?? latest?.totalQuestions ?? null;
  const correctCount = summary?.correctCount ?? latest?.correctAnswers ?? null;
  const skipped = summary?.skipped ?? 0;

  const prepLevel =
    summary?.preparationLevel ||
    (stats as any)?.baselinePreparationLevel ||
    (hasResult
      ? measuredAccuracy! >= 75
        ? 'Advanced Mastery'
        : measuredAccuracy! >= 45
          ? 'Intermediate'
          : 'Foundation'
      : 'Not established');

  const avgSpeedSec =
    typeof latest?.avgTimePerQuestionSec === 'number' && latest.avgTimePerQuestionSec > 0
      ? latest.avgTimePerQuestionSec
      : typeof digitalTwin?.behavioralProfile?.avgThinkingTimeSeconds === 'number' &&
          digitalTwin.behavioralProfile.avgThinkingTimeSeconds > 0
        ? digitalTwin.behavioralProfile.avgThinkingTimeSeconds
        : null;
  const speedDisplay = avgSpeedSec !== null ? `${Math.round(avgSpeedSec)}s` : '—';

  const subjectBreakdown: { subject: string; total: number; attempted: number; correct: number; accuracyPct: number | null }[] =
    Array.isArray(summary?.subjectBreakdown) ? summary.subjectBreakdown : [];
  const weakTopics: string[] = Array.isArray(summary?.weakTopics)
    ? summary.weakTopics
    : Array.isArray((stats as any)?.weakTopics)
      ? (stats as any).weakTopics
      : [];
  const strongTopics: string[] = Array.isArray(summary?.strongTopics)
    ? summary.strongTopics
    : Array.isArray((stats as any)?.strongTopics)
      ? (stats as any).strongTopics
      : [];

  const subjectsCount =
    subjectBreakdown.length > 0
      ? subjectBreakdown.length
      : Object.keys(digitalTwin?.subjectMastery || {}).length;

  const handleProceed = () => {
    sessionStorage.setItem('onboarding_completed', 'true');
    navigate('/dashboard');
  };

  return (
    <div className="min-h-screen w-full bg-[#faf9f5] dark:bg-[#131314] text-slate-900 dark:text-white font-sans flex flex-col justify-center items-center p-5 sm:p-8 lg:p-12 antialiased selection:bg-[#c8e558]/30">
      <main className="max-w-[860px] w-full mx-auto space-y-8 my-auto py-6">
        <div className="text-center space-y-3">
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#6ca855]/10 dark:bg-[#c8e558]/10 border border-[#6ca855]/20 dark:border-[#c8e558]/20 text-[#6ca855] dark:text-[#c8e558] text-[12px] font-semibold tracking-wide mb-3">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{targetExam} &bull; Diagnostic Baseline</span>
            </div>

            <h1 className="text-[30px] sm:text-[40px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
              Diagnostic Performance Summary
            </h1>

            <p className="text-[14.5px] sm:text-[15.5px] text-slate-600 dark:text-gray-400 font-normal leading-relaxed max-w-xl mx-auto mt-2">
              {hasResult
                ? 'Calculated strictly from your server-graded baseline answers. No estimated or placeholder numbers are shown.'
                : 'No completed baseline result is stored yet. Complete the diagnostic test to populate your real accuracy, level, and weak areas.'}
            </p>
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.1 }}
          className="grid grid-cols-1 sm:grid-cols-3 gap-4"
        >
          <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#18181b] p-6 shadow-xs space-y-3 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-slate-500 dark:text-gray-400">Baseline Accuracy</span>
              <span className="w-8 h-8 rounded-lg bg-[#6ca855]/10 dark:bg-[#c8e558]/10 text-[#6ca855] dark:text-[#c8e558] flex items-center justify-center">
                <Target className="w-4 h-4" />
              </span>
            </div>
            <div>
              <div className="text-[36px] font-bold tracking-tight text-slate-900 dark:text-white leading-none tabular-nums">
                {accuracyText}
              </div>
              <p className="text-[12px] text-slate-500 dark:text-gray-400 mt-1.5">
                {correctCount !== null && attempted !== null
                  ? `${correctCount}/${attempted} correct${skipped ? ` · ${skipped} skipped` : ''}`
                  : 'Complete baseline to measure'}
              </p>
            </div>
            <div className="pt-2 border-t border-slate-100 dark:border-white/5 flex items-center gap-1.5 text-[12px] font-medium text-emerald-700 dark:text-[#c8e558]">
              {hasResult ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5 text-slate-400" />}
              <span>Level: {prepLevel}</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#18181b] p-6 shadow-xs space-y-3 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-slate-500 dark:text-gray-400">Avg. Solving Pace</span>
              <span className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </span>
            </div>
            <div>
              <div className="text-[36px] font-bold tracking-tight text-slate-900 dark:text-white leading-none tabular-nums">
                {speedDisplay}
              </div>
              <p className="text-[12px] text-slate-500 dark:text-gray-400 mt-1.5">
                Average time per attempted question
              </p>
            </div>
            <div className="pt-2 border-t border-slate-100 dark:border-white/5 flex items-center gap-1.5 text-[12px] font-medium text-slate-600 dark:text-gray-300">
              <TrendingUp className="w-3.5 h-3.5 text-[#6ca855] dark:text-[#c8e558]" />
              <span>{avgSpeedSec !== null ? 'Measured from session clock' : 'Not yet recorded'}</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#18181b] p-6 shadow-xs space-y-3 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-slate-500 dark:text-gray-400">Subjects Evaluated</span>
              <span className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <BookOpen className="w-4 h-4" />
              </span>
            </div>
            <div>
              <div className="text-[36px] font-bold tracking-tight text-slate-900 dark:text-white leading-none tabular-nums">
                {subjectsCount > 0 ? subjectsCount : '—'}
              </div>
              <p className="text-[12px] text-slate-500 dark:text-gray-400 mt-1.5">
                {subjectsCount > 0 ? 'Evaluated in this diagnostic' : 'Pending diagnostic attempt'}
              </p>
            </div>
            <div className="pt-2 border-t border-slate-100 dark:border-white/5 flex items-center gap-1.5 text-[12px] font-medium text-slate-600 dark:text-gray-300">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
              <span>{weakTopics.length > 0 ? `${weakTopics.length} weak topic(s) saved` : 'Server-graded verdicts'}</span>
            </div>
          </div>
        </motion.div>

        {subjectBreakdown.length > 0 && (
          <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#18181b] p-6 space-y-4">
            <h2 className="text-[15px] font-semibold">Subject-wise Breakdown</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {subjectBreakdown.map((s) => (
                <div key={s.subject} className="rounded-xl border border-slate-200/70 dark:border-white/10 p-4">
                  <div className="flex items-center justify-between text-sm font-semibold">
                    <span>{s.subject}</span>
                    <span className="tabular-nums text-[#6ca855] dark:text-[#c8e558]">
                      {s.accuracyPct !== null ? `${s.accuracyPct}%` : '—'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {s.correct}/{s.attempted} correct ({s.total} served)
                  </p>
                  <div className="mt-2 h-1.5 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#8FAE2B] dark:bg-[#c8e558]"
                      style={{ width: `${Math.max(0, Math.min(100, s.accuracyPct ?? 0))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {(weakTopics.length > 0 || strongTopics.length > 0) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#18181b] p-5">
              <h3 className="text-sm font-semibold mb-2">Focus / Weak Topics</h3>
              {weakTopics.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {weakTopics.map((t) => (
                    <span key={t} className="px-2.5 py-1 rounded-full text-xs font-medium bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                      {t}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">No weak topics flagged from this attempt.</p>
              )}
            </div>
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#18181b] p-5">
              <h3 className="text-sm font-semibold mb-2">Strong Topics</h3>
              {strongTopics.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {strongTopics.map((t) => (
                    <span key={t} className="px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                      {t}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">Keep practicing to establish strong topics.</p>
              )}
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#18181b] p-6 sm:p-7 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1 max-w-lg">
            <h3 className="text-[16px] font-bold text-slate-900 dark:text-white">
              {hasResult ? 'Profile & Study Context Updated' : 'Ready to start your baseline?'}
            </h3>
            <p className="text-[13.5px] text-slate-600 dark:text-gray-400 leading-relaxed">
              {hasResult
                ? `Your baseline level and weak topics are saved for ${studentName} across your dashboard, planner, and AI tutor.`
                : 'Take the diagnostic whenever you are ready, or jump to your dashboard.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {!hasResult && (
              <Link
                to="/baseline-assessment"
                className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
              >
                Start baseline
              </Link>
            )}
            <button
              onClick={handleProceed}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#c8e558] hover:bg-[#b8d448] text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
            >
              <span>Go to Dashboard</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
