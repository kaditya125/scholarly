import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ChevronRight,
  RotateCw,
  BookOpen,
  Sigma,
  Calculator,
  BookText,
  Puzzle,
  Globe,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../../lib/utils';
import { useProfile } from '../../hooks/api/useProfile';
import { useUserStats } from '../../hooks/api/useUserStats';
import { useAdaptiveAssessment } from '../../hooks/api/useAdaptiveAssessment';
import { useLaunchTest } from '../../hooks/ai/useLaunchTest';
import { useTheme } from '../../lib/ThemeContext';
import { quizApi, DrillTopicsResponse } from '../../lib/api/quiz';

interface DrillTheme {
  src: string;
  alt: string;
  backdrop: string;
  accentLight: string;
  accentDark: string;
  barLight: string;
  barDark: string;
  icon: React.ComponentType<{ className?: string }>;
}

function resolveDrillTheme(subject: string, topic: string): DrillTheme {
  const s = `${subject} ${topic}`.toLowerCase();
  if (/algebra|equat|poly|quadrat|linear/.test(s)) {
    return {
      src: '/images/dashboard/drill-algebra.webp?v=pastel2',
      alt: 'Pastel royal-violet 3D scene with optical purple glass cube, brushed brass compass, frosted cylinder, and drafting pencil',
      backdrop: '#e6d8fb',
      accentLight: '#6d28d9',
      accentDark: '#c4b5fd',
      barLight: 'linear-gradient(90deg, #8b5cf6, #6d28d9)',
      barDark: 'linear-gradient(90deg, #a78bfa, #c4b5fd)',
      icon: Sigma,
    };
  }
  if (/quant|math|arith|geom|trig|mensur|percent|ratio|profit|interest|number|calcul|stat|data interp|di\b|speed|work/.test(s)) {
    return {
      src: '/images/dashboard/drill-quant.webp?v=pastel2',
      alt: 'Pastel sky-blue 3D scene with stainless precision compass, cerulean prism, protractor, and chrome sphere',
      backdrop: '#cfe8fc',
      accentLight: '#0369a1',
      accentDark: '#7dd3fc',
      barLight: 'linear-gradient(90deg, #38bdf8, #0284c7)',
      barDark: 'linear-gradient(90deg, #38bdf8, #7dd3fc)',
      icon: Calculator,
    };
  }
  if (/english|vocab|grammar|word|idiom|synonym|antonym|comprehension|reading|cloze|spelling|hindi|language|verbal/.test(s)) {
    return {
      src: '/images/dashboard/drill-english.webp?v=pastel2',
      alt: 'Pastel peach-coral 3D scene with coral hardcover dictionary, rose-gold fountain pen, silk ribbon, and gold ring',
      backdrop: '#fce0da',
      accentLight: '#c2410c',
      accentDark: '#fdba74',
      barLight: 'linear-gradient(90deg, #fb7185, #ea580c)',
      barDark: 'linear-gradient(90deg, #fda4af, #fdba74)',
      icon: BookText,
    };
  }
  if (/intellig|reason|series|alpha|numeric|coding|decoding|puzzle|blood|direction|syllog|analog|mirror|matrix|logic|non.?verbal/.test(s)) {
    return {
      src: '/images/dashboard/drill-reasoning.webp?v=pastel2',
      alt: 'Pastel butter-amber 3D scene with stepped geometric sequence blocks, optical cube, glossy spheres, and chrome rings',
      backdrop: '#fcecc3',
      accentLight: '#b45309',
      accentDark: '#fcd34d',
      barLight: 'linear-gradient(90deg, #f59e0b, #d97706)',
      barDark: 'linear-gradient(90deg, #fbbf24, #fde68a)',
      icon: Puzzle,
    };
  }
  return {
    src: '/images/dashboard/drill-gk.webp?v=pastel2',
    alt: 'Pastel mint-emerald 3D desk globe with brushed-gold gimbal ring and aqua optical prism',
    backdrop: '#c9f0e2',
    accentLight: '#047857',
    accentDark: '#6ee7b7',
    barLight: 'linear-gradient(90deg, #34d399, #059669)',
    barDark: 'linear-gradient(90deg, #6ee7b7, #c8e558)',
    icon: Globe,
  };
}

/**
 * Dashboard drill cards, built ONLY from real data:
 *   - "Weak Area Fix": the student's measured weak topics (quiz results / diagnostics), matched to a
 *     topic or subject that actually exists in the exam's corpus.
 *   - "High Yield" / "PYQ Focus": the exam's topics ranked by how many genuine previous-year
 *     questions carry them (GET /quiz/drill-topics).
 */

interface DrillCard {
  id: string;
  subject: string;
  topic: string;
  badge: 'Weak Area Fix' | 'High Yield' | 'PYQ Focus';
  description: string;
  durationMins: number;
  questionCount: number;
  isWeakArea: boolean;
  subjectLevel?: boolean;
  accuracyNote?: string;
  accuracyPct?: number;
  pyqCount?: number;
  syllabusNodeId?: string;
  examId?: string;
}

const norm = (s: unknown) => String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const looselyEqual = (a: string, b: string) => {
  const x = norm(a), y = norm(b);
  return !!x && !!y && (x === y || x.includes(y) || y.includes(x));
};

type Subjects = DrillTopicsResponse['subjects'];

function groundWeakLabel(label: string, subjects: Subjects, subjectHint?: string):
  | { kind: 'subject'; subject: string }
  | { kind: 'topic'; subject: string; topic: string }
  | null {
  const subj = subjects.find((s) => looselyEqual(s.subject, label));
  if (subj) return { kind: 'subject', subject: subj.subject };
  const pool = subjectHint ? subjects.filter((s) => looselyEqual(s.subject, subjectHint)) : subjects;
  for (const s of pool.length ? pool : subjects) {
    const t = s.topics.find((t) => looselyEqual(t.topic, label));
    if (t) return { kind: 'topic', subject: s.subject, topic: t.topic };
  }
  return null;
}

function InteractiveDrillCard({
  drill,
  index,
  maxPyqCount,
  isDarkMode,
  onStart,
}: {
  drill: DrillCard;
  index: number;
  maxPyqCount: number;
  isDarkMode: boolean;
  onStart: () => void;
}) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, px: 0, py: 0, hovered: false });
  const theme = resolveDrillTheme(drill.subject, drill.topic);
  const Icon = theme.icon;
  const accVal = typeof drill.accuracyPct === 'number' ? Math.max(0, Math.min(100, drill.accuracyPct)) : null;
  const pyqRatio = drill.pyqCount ? Math.max(12, Math.round((drill.pyqCount / maxPyqCount) * 100)) : 0;

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - r.left) / r.width - 0.5;
    const ny = (e.clientY - r.top) / r.height - 0.5;
    setTilt({ rx: -ny * 4.5, ry: nx * 5.5, px: -nx * 7, py: -ny * 5, hovered: true });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, px: 0, py: 0, hovered: false });
  };

  const badgeDotColor =
    drill.badge === 'Weak Area Fix'
      ? 'bg-rose-500 animate-pulse'
      : drill.badge === 'High Yield'
      ? 'bg-emerald-500'
      : 'bg-sky-500';

  const badgeTextClass =
    drill.badge === 'Weak Area Fix'
      ? isDarkMode
        ? 'text-rose-300'
        : 'text-rose-700'
      : drill.badge === 'High Yield'
      ? isDarkMode
        ? 'text-[#c8e558]'
        : 'text-[#3f6f2b]'
      : isDarkMode
      ? 'text-sky-300'
      : 'text-sky-700';

  const progressWidth = drill.isWeakArea && accVal != null ? Math.max(accVal, 6) : pyqRatio;
  const progressBarBg = drill.isWeakArea
    ? isDarkMode
      ? 'linear-gradient(90deg, #fb7185, #f43f5e)'
      : 'linear-gradient(90deg, #fb7185, #e11d48)'
    : isDarkMode
    ? theme.barDark
    : theme.barLight;

  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0, rotateX: tilt.rx, rotateY: tilt.ry }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{
        opacity: { delay: index * 0.04, duration: 0.22 },
        y: { delay: index * 0.04, duration: 0.22 },
        rotateX: { type: 'spring', stiffness: 260, damping: 24 },
        rotateY: { type: 'spring', stiffness: 260, damping: 24 },
      }}
      style={{ transformPerspective: 900 }}
      onClick={onStart}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={cn(
        'group relative flex w-full flex-col overflow-hidden rounded-xl sm:rounded-2xl border text-left transition-[border-color,box-shadow,background-color] duration-200 cursor-pointer shadow-2xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6ca855]/60 dark:focus-visible:ring-[#c8e558]/60',
        isDarkMode
          ? 'bg-[#161619] border-white/[0.08] hover:border-[#c8e558]/35 hover:bg-[#19191d]'
          : 'bg-white border-slate-200/90 hover:border-slate-300 hover:shadow-sm'
      )}
    >
      {/* Top colorful pastel 3D visual bay — exact QuickLaunchCards anatomy */}
      <div
        className={cn(
          'relative h-[132px] sm:h-[118px] w-full overflow-hidden border-b',
          isDarkMode ? 'border-white/[0.06]' : 'border-slate-100'
        )}
        style={{ backgroundColor: theme.backdrop }}
      >
        <img
          src={theme.src}
          alt={theme.alt}
          width={1024}
          height={576}
          loading="eager"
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

        {/* Top-right frosted badge pill */}
        <span
          className={cn(
            'absolute right-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold backdrop-blur-md shadow-2xs',
            isDarkMode
              ? 'bg-[#141417]/75 border-white/15'
              : 'bg-white/85 border-white/95',
            badgeTextClass
          )}
        >
          <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', badgeDotColor)} aria-hidden="true" />
          <span>{drill.badge}</span>
        </span>
      </div>

      {/* Bottom crisp content matching QuickLaunchCards typography */}
      <div className="flex flex-1 flex-col justify-between gap-2.5 px-3.5 py-3 sm:px-4 sm:py-3.5">
        <div className="min-w-0">
          <div
            className="text-[10.5px] font-semibold tracking-tight truncate"
            style={{ color: isDarkMode ? theme.accentDark : theme.accentLight }}
          >
            {drill.subject}
          </div>
          <h3
            className={cn(
              'mt-0.5 font-semibold text-[13.5px] sm:text-[14.5px] leading-tight tracking-tight truncate',
              isDarkMode ? 'text-white' : 'text-slate-900'
            )}
          >
            {drill.topic}
          </h3>
          <p
            className={cn(
              'mt-1 text-[11.5px] sm:text-[12px] leading-snug line-clamp-2',
              isDarkMode ? 'text-gray-400' : 'text-slate-500'
            )}
          >
            {drill.description}
          </p>
        </div>

        <div className="space-y-2.5">
          {/* Colorful real-data micro progress bar */}
          {(drill.isWeakArea && accVal != null) || drill.pyqCount ? (
            <div className="flex items-center gap-2">
              <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${progressWidth}%`, background: progressBarBg }}
                />
              </div>
              <span
                className={cn(
                  'text-[10px] font-semibold tabular-nums shrink-0',
                  drill.isWeakArea
                    ? isDarkMode
                      ? 'text-rose-300'
                      : 'text-rose-600'
                    : isDarkMode
                    ? 'text-slate-300'
                    : 'text-slate-600'
                )}
              >
                {drill.isWeakArea && accVal != null
                  ? `${accVal}% acc`
                  : `${drill.pyqCount?.toLocaleString()} PYQs`}
              </span>
            </div>
          ) : null}

          {/* Clean footer row matching QuickLaunchCards rhythm */}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-white/[0.07]">
            <span className="text-[11px] font-medium tabular-nums text-slate-500 dark:text-gray-400">
              {drill.durationMins} min · {drill.questionCount} Qs
            </span>
            <span
              className="inline-flex items-center gap-0.5 text-[11.5px] font-semibold transition-all duration-200 group-hover:translate-x-0.5"
              style={{ color: isDarkMode ? theme.accentDark : theme.accentLight }}
            >
              <span>Start</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </div>
      </div>
    </motion.button>
  );
}

export function AiRecommendedDrills() {
  const navigate = useNavigate();
  const { theme } = useTheme();
  const isDarkMode = theme === 'dark';
  const { profile } = useProfile();
  const { stats } = useUserStats();
  const { digitalTwin } = useAdaptiveAssessment();
  const launch = useLaunchTest();

  const [selectedSubject, setSelectedSubject] = useState<string>('All');
  const [shuffleIndex, setShuffleIndex] = useState(0);

  const targetExam = profile?.targetExam || profile?.goal || '';

  const { data: drillTopics, isLoading } = useQuery({
    queryKey: ['drillTopics', targetExam],
    queryFn: () => quizApi.getDrillTopics(targetExam),
    enabled: !!targetExam,
    staleTime: 1000 * 60 * 30,
  });
  const subjects: Subjects = drillTopics?.subjects || [];
  const examId = drillTopics?.examId || undefined;
  const examLabel = examId ? examId.replace(/_/g, ' ') : targetExam;

  const { data: structuredWeak } = useQuery({
    queryKey: ['weakAreas', targetExam],
    queryFn: () => quizApi.getWeakAreas(targetExam).then((r) => r.weakAreas),
    enabled: !!targetExam,
    staleTime: 1000 * 30,
  });

  const subjectNames = useMemo(() => subjects.filter((s) => s.topics.length > 0).map((s) => s.subject), [subjects]);

  const weakCards = useMemo(() => {
    if (subjects.length === 0) return [] as DrillCard[];
    const cards: DrillCard[] = [];
    const seen = new Set<string>();
    const push = (c: DrillCard) => {
      const k = `${norm(c.subject)}::${norm(c.topic)}`;
      if (seen.has(k)) return;
      seen.add(k);
      cards.push(c);
    };

    for (const w of structuredWeak || []) {
      const grounded = groundWeakLabel(w.topicName, subjects, w.subjectId);
      if (!grounded && !w.syllabusNodeId) continue;
      const subject = grounded?.subject || subjects.find((s) => looselyEqual(s.subject, w.subjectId || ''))?.subject || 'Weak area';
      const topic = grounded?.kind === 'topic' ? grounded.topic : w.topicName;
      const acc = Math.round(w.accuracy);
      push({
        id: `weak-${subject}-${topic}`, subject, topic, badge: 'Weak Area Fix',
        description: `You scored ${acc}% on ${topic} across ${w.total} attempted question${w.total === 1 ? '' : 's'}. Targets real previous-year questions.`,
        durationMins: 15, questionCount: 10, isWeakArea: true, subjectLevel: grounded?.kind === 'subject',
        accuracyNote: `${acc}% accuracy`, accuracyPct: acc, syllabusNodeId: w.syllabusNodeId, examId: w.examId || examId,
      });
    }

    const labels: { label: string; accuracy?: number; subjectHint?: string }[] = [];
    Object.values(digitalTwin?.knowledgeGraph || {}).forEach((c: any) => {
      if (c.status === 'weak' || (typeof c.masteryScore === 'number' && c.masteryScore < 60)) {
        labels.push({ label: c.conceptName || c.topic, accuracy: c.masteryScore, subjectHint: c.subject });
      }
    });
    (stats?.weakTopics || []).forEach((t: string) => labels.push({ label: t }));
    (profile?.weakAreas || []).forEach((t: string) => labels.push({ label: t }));

    for (const l of labels) {
      const g = groundWeakLabel(l.label, subjects, l.subjectHint);
      if (!g) continue;
      const topic = g.kind === 'topic' ? g.topic : `Mixed ${g.subject}`;
      const acc = typeof l.accuracy === 'number' ? Math.round(l.accuracy) : null;
      push({
        id: `weak-${g.subject}-${topic}`, subject: g.subject, topic, badge: 'Weak Area Fix',
        description: g.kind === 'subject'
          ? `Diagnostics flagged ${g.subject} as weak. Mixed drill across its most-asked previous-year questions.`
          : `Flagged in your diagnostics${acc != null ? ` at ${acc}% mastery` : ''}. Real previous-year practice.`,
        durationMins: 15, questionCount: 10, isWeakArea: true, subjectLevel: g.kind === 'subject',
        accuracyNote: acc != null ? `${acc}% mastery` : undefined, accuracyPct: acc ?? undefined, examId,
      });
    }
    return cards;
  }, [subjects, structuredWeak, digitalTwin?.knowledgeGraph, stats?.weakTopics, profile?.weakAreas, examId]);

  const drills = useMemo(() => {
    const inScope = (c: DrillCard) => selectedSubject === 'All' || c.subject === selectedSubject;
    const list: DrillCard[] = weakCards.filter(inScope).slice(0, 2);
    const taken = new Set(list.map((c) => `${norm(c.subject)}::${norm(c.topic)}`));

    const pool = subjects.filter((s) => s.topics.length > 0 && (selectedSubject === 'All' || s.subject === selectedSubject));
    const perSubject = pool.map((s) => {
      const n = s.topics.length;
      return Array.from({ length: n }, (_, i) => ({ s, t: s.topics[(i + shuffleIndex) % n], rank: (i + shuffleIndex) % n }));
    });
    for (let round = 0; list.length < 4 && perSubject.some((q) => q.length > round); round++) {
      for (const queue of perSubject) {
        if (list.length >= 4) break;
        const item = queue[round];
        if (!item) continue;
        const k = `${norm(item.s.subject)}::${norm(item.t.topic)}`;
        if (taken.has(k)) continue;
        taken.add(k);
        list.push({
          id: `hy-${item.s.subject}-${item.t.topic}`,
          subject: item.s.subject,
          topic: item.t.topic,
          badge: item.rank < 3 ? 'High Yield' : 'PYQ Focus',
          description: `${item.t.pyqCount.toLocaleString()} previous-year ${examLabel} questions in our bank are on ${item.t.topic}. `
            + (item.t.referenceCount > 0
              ? 'This drill mixes real PYQs with reference-book practice.'
              : 'This drill mixes real PYQs with questions in the same pattern.'),
          durationMins: 15, questionCount: 10, isWeakArea: false, pyqCount: item.t.pyqCount, examId,
        });
      }
    }
    return list;
  }, [weakCards, subjects, selectedSubject, shuffleIndex, examLabel, examId]);

  const handleStartDrill = (drill: DrillCard) => {
    launch({
      topic: drill.subjectLevel ? drill.subject : drill.topic,
      subject: drill.subject,
      count: drill.questionCount,
      mode: 'exam',
      syllabusNodeId: drill.syllabusNodeId,
      examId: drill.examId,
      isWeakAreaDrill: drill.isWeakArea,
      testMode: drill.isWeakArea ? undefined : 'SMART_MIXED',
    });
  };

  const maxPyqCount = useMemo(
    () => Math.max(1, ...drills.map((d) => d.pyqCount || 0)),
    [drills]
  );

  const showEmpty = !isLoading && drills.length === 0;

  return (
    <div className="space-y-3.5">
      {/* Header matching StudentDashboard modern visual system */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[14px] sm:text-[15px] font-semibold tracking-[-0.02em] text-slate-900 dark:text-white">
            Recommended Practice Drills
          </h2>
          {examLabel && (
            <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-white/[0.07] text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-white/[0.1]">
              {examLabel}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShuffleIndex((prev) => prev + 1)}
            title="Show the next most-asked topics"
            className="text-[12px] font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>

          <button
            onClick={() => navigate('/tests')}
            className="text-[12px] font-medium text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white cursor-pointer flex items-center gap-0.5 transition-colors"
          >
            <span>All Tests</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Subject filter pills */}
      {subjectNames.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          {['All', ...subjectNames].map((subj) => {
            const active = selectedSubject === subj;
            return (
              <button
                key={subj}
                onClick={() => setSelectedSubject(subj)}
                className={cn(
                  'text-[11.5px] px-3 py-1 rounded-full border transition-all cursor-pointer whitespace-nowrap',
                  active
                    ? isDarkMode
                      ? 'bg-white text-slate-950 border-transparent font-semibold'
                      : 'bg-slate-900 text-white border-transparent font-semibold'
                    : isDarkMode
                    ? 'font-medium bg-[#161619] text-slate-400 border-white/[0.08] hover:text-white hover:border-white/20'
                    : 'font-medium bg-white text-slate-600 border-slate-200/90 hover:text-slate-900 hover:border-slate-300'
                )}
              >
                {subj === 'All' ? `All Subjects (${subjectNames.length})` : subj}
              </button>
            );
          })}
        </div>
      )}

      {/* Empty state */}
      {showEmpty && (
        <div
          className={cn(
            'rounded-2xl border p-6 text-center',
            isDarkMode ? 'bg-[#161619] border-white/[0.08]' : 'bg-white border-slate-200/90'
          )}
        >
          <BookOpen className="w-5 h-5 mx-auto mb-2 text-slate-400" />
          <p className="text-[12.5px] font-medium text-slate-600 dark:text-slate-300">
            {targetExam
              ? `Drills for ${targetExam} appear once its previous-year question bank is available.`
              : 'Set your target exam in your profile to see drills built from its previous-year questions.'}
          </p>
        </div>
      )}

      {/* 4-column vertical colorful pastel 3D cards — exact QuickLaunchCards grid & style */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-3.5">
        <AnimatePresence mode="popLayout">
          {drills.map((drill, idx) => (
            <InteractiveDrillCard
              key={drill.id}
              drill={drill}
              index={idx}
              maxPyqCount={maxPyqCount}
              isDarkMode={isDarkMode}
              onStart={() => handleStartDrill(drill)}
            />
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
