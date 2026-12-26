import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ChevronRight, RotateCw, BookOpen } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../../lib/utils';
import { useProfile } from '../../hooks/api/useProfile';
import { useUserStats } from '../../hooks/api/useUserStats';
import { useAdaptiveAssessment } from '../../hooks/api/useAdaptiveAssessment';
import { useLaunchTest } from '../../hooks/ai/useLaunchTest';
import { useTheme } from '../../lib/ThemeContext';
import { quizApi, DrillTopicsResponse } from '../../lib/api/quiz';

function resolveDrillImage(subject: string, topic: string): { src: string; alt: string; bg: string } {
  const s = `${subject} ${topic}`.toLowerCase();
  if (/algebra|equat|poly|quadrat|linear/.test(s)) {
    return {
      src: '/images/dashboard/drill-algebra.webp',
      alt: 'Studio photograph of a transparent purple glass cube, brushed-brass compass, frosted cylinder, chrome spheres, and blue pencil on graph paper',
      bg: '#d6d3cc',
    };
  }
  if (/quant|math|arith|geom|trig|mensur|percent|ratio|profit|interest|number|calcul|stat|data interp|di\b|speed|work/.test(s)) {
    return {
      src: '/images/dashboard/drill-quant.webp',
      alt: 'Studio photograph of a precision steel compass, stainless ruler, acrylic geometric solids, protractor, and pencil on graph paper',
      bg: '#d6d3cc',
    };
  }
  if (/english|vocab|grammar|word|idiom|synonym|antonym|comprehension|reading|cloze|spelling|hindi|language|verbal/.test(s)) {
    return {
      src: '/images/dashboard/drill-english.webp',
      alt: 'Studio photograph of a leather hardcover dictionary, navy notebook, gold bookmark ring, silk ribbon, and fountain pen on walnut',
      bg: '#d6d3cc',
    };
  }
  if (/intellig|reason|series|alpha|numeric|coding|decoding|puzzle|blood|direction|syllog|analog|mirror|matrix|logic|non.?verbal/.test(s)) {
    return {
      src: '/images/dashboard/drill-reasoning.webp',
      alt: 'Studio photograph of stepped ceramic, walnut, slate, and steel blocks with brass-inlaid sequence tiles, glass spheres, and interlocking chrome rings',
      bg: '#d6d3cc',
    };
  }
  return {
    src: '/images/dashboard/drill-gk.webp',
    alt: '3D emerald-teal desk globe with brass meridian gimbal and optical crystal prism',
    bg: '#c5e6d9',
  };
}

/**
 * Dashboard drill cards, built ONLY from real data:
 *   - "Weak Area Fix": the student's measured weak topics (quiz results / diagnostics), matched to a
 *     topic or subject that actually exists in the exam's corpus. Free-text weak labels that match
 *     nothing are dropped rather than turned into an ungrounded drill.
 *   - "High Yield" / "PYQ Focus": the exam's topics ranked by how many genuine previous-year
 *     questions carry them (GET /quiz/drill-topics) — not a hand-typed syllabus list.
 * Each card launches with subject and topic sent separately, so the backend's QuestionMixer can
 * retrieve real PYQs and indexed reference-book questions for exactly that topic.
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
  /** Subject-level drill (the weak area is a whole subject, not one topic). */
  subjectLevel?: boolean;
  accuracyNote?: string;
  accuracyPct?: number;
  pyqCount?: number;
  syllabusNodeId?: string;
  examId?: string;
}

/** Loose comparison key for subject/topic names ("General Intelligence & Reasoning" ≈ "general intelligence and reasoning"). */
const norm = (s: unknown) => String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const looselyEqual = (a: string, b: string) => {
  const x = norm(a), y = norm(b);
  return !!x && !!y && (x === y || x.includes(y) || y.includes(x));
};

type Subjects = DrillTopicsResponse['subjects'];

/** Map a free-text weak label to something the corpus actually has: a whole subject, or a topic. */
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

  // The exam's real topics, ranked by genuine PYQ frequency. The backend resolves the free-text
  // goal through the same exam registry retrieval uses — no client-side catalog matching.
  const { data: drillTopics, isLoading } = useQuery({
    queryKey: ['drillTopics', targetExam],
    queryFn: () => quizApi.getDrillTopics(targetExam),
    enabled: !!targetExam,
    staleTime: 1000 * 60 * 30,
  });
  const subjects: Subjects = drillTopics?.subjects || [];
  const examId = drillTopics?.examId || undefined;
  // The exam the drills actually come from ("SSC_CGL" → "SSC CGL"), which can be more specific
  // than the profile's goal (the "SSC" family option drills from SSC CGL).
  const examLabel = examId ? examId.replace(/_/g, ' ') : targetExam;

  // Measured, exam-scoped weak topics (carry syllabus identity when known).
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

    // 1. Structured weak topics from real quiz results.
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

    // 2. Diagnostic / profile weak labels — kept only when they match the exam's real corpus.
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

    // High-yield topics, round-robin across subjects so one subject doesn't fill every slot.
    // "Refresh" advances each subject to its next most-asked topic.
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
          // Top 3 by real PYQ frequency within the subject earn "High Yield"; the rest are real
          // but less frequent, so they say so.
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
      // Subject-level weak drills send the subject as the topic: the backend treats a subject name
      // as "mixed practice across this subject".
      topic: drill.subjectLevel ? drill.subject : drill.topic,
      subject: drill.subject,
      count: drill.questionCount,
      mode: 'exam',
      syllabusNodeId: drill.syllabusNodeId,
      examId: drill.examId,
      isWeakAreaDrill: drill.isWeakArea,
      // PYQ-heavy mix for topic drills: 40% real PYQs, 30% PYQ-pattern, 20% reference book, 10%
      // generated. Weak-area drills use WEAK_AREA_DRILL's own mix via isWeakAreaDrill.
      testMode: drill.isWeakArea ? undefined : 'SMART_MIXED',
    });
  };

  const getBadgeStyle = (badge: DrillCard['badge']) => {
    switch (badge) {
      case 'Weak Area Fix':
        return {
          cls: isDarkMode
            ? 'bg-white text-slate-950 border-transparent'
            : 'bg-slate-900 text-white border-transparent',
          bar: isDarkMode ? 'rgba(255,255,255,0.88)' : '#0f172a',
        };
      case 'High Yield':
        return {
          cls: isDarkMode
            ? 'bg-white/[0.09] text-slate-200 border-white/[0.12]'
            : 'bg-slate-100 text-slate-700 border-slate-200/80',
          bar: isDarkMode ? 'rgba(255,255,255,0.68)' : '#334155',
        };
      case 'PYQ Focus':
      default:
        return {
          cls: isDarkMode
            ? 'bg-transparent text-slate-300 border-white/[0.14]'
            : 'bg-transparent text-slate-600 border-slate-200',
          bar: isDarkMode ? 'rgba(255,255,255,0.58)' : '#475569',
        };
    }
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

      {/* Modern Studio Photo Drill Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <AnimatePresence mode="popLayout">
          {drills.map((drill, idx) => {
            const st = getBadgeStyle(drill.badge);
            const img = resolveDrillImage(drill.subject, drill.topic);
            const accVal = typeof drill.accuracyPct === 'number' ? Math.max(0, Math.min(100, drill.accuracyPct)) : null;
            const pyqRatio = drill.pyqCount ? Math.max(10, Math.round((drill.pyqCount / maxPyqCount) * 100)) : 0;

            return (
              <motion.div
                key={drill.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97 }}
                transition={{ delay: idx * 0.04, duration: 0.22 }}
                onClick={() => handleStartDrill(drill)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleStartDrill(drill);
                  }
                }}
                className={cn(
                  'group relative rounded-2xl border overflow-hidden flex flex-col sm:flex-row items-stretch cursor-pointer transition-all duration-200 shadow-2xs hover:shadow-md hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/25 dark:focus-visible:ring-white/30',
                  isDarkMode
                    ? 'bg-[#161619] border-white/[0.08] hover:border-white/20'
                    : 'bg-white border-slate-200/90 hover:border-slate-300'
                )}
              >
                {/* Edge-to-edge Blender Cycles studio macro render */}
                <div
                  className="relative shrink-0 w-full h-[152px] sm:w-[164px] sm:h-auto overflow-hidden border-b sm:border-b-0 sm:border-r border-black/[0.05] dark:border-white/[0.06]"
                  style={{ backgroundColor: img.bg }}
                >
                  <img
                    src={img.src}
                    alt={img.alt}
                    width={1200}
                    height={900}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover object-center select-none transition-transform duration-500 ease-out group-hover:scale-[1.06] motion-reduce:transition-none"
                  />
                </div>

                {/* Right crisp modern content */}
                <div className="flex-1 min-w-0 p-3.5 sm:p-4 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
                        {drill.subject}
                      </span>
                      <span
                        className={cn(
                          'shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full border',
                          st.cls
                        )}
                      >
                        {drill.badge}
                      </span>
                    </div>

                    <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-slate-900 dark:text-white leading-snug mb-1 truncate">
                      {drill.topic}
                    </h3>

                    <p className="text-[11.5px] text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2 mb-3">
                      {drill.description}
                    </p>

                    {/* Clean real-data micro bar */}
                    {drill.isWeakArea && accVal != null ? (
                      <div className="flex items-center gap-2.5 mb-3">
                        <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-white/[0.07] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${Math.max(accVal, 3)}%`, backgroundColor: st.bar }}
                          />
                        </div>
                        <span className="text-[10.5px] font-semibold tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
                          {accVal}% acc
                        </span>
                      </div>
                    ) : drill.pyqCount ? (
                      <div className="flex items-center gap-2.5 mb-3">
                        <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-white/[0.07] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${pyqRatio}%`, backgroundColor: st.bar }}
                          />
                        </div>
                        <span className="text-[10.5px] font-semibold tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
                          {drill.pyqCount.toLocaleString()} PYQs
                        </span>
                      </div>
                    ) : null}
                  </div>

                  {/* Clean footer row */}
                  <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-white/[0.07]">
                    <span className="text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
                      {drill.durationMins} min · {drill.questionCount} Qs
                    </span>

                    <span
                      className={cn(
                        'inline-flex items-center gap-1 px-3 py-1 rounded-xl text-[11.5px] font-semibold transition-all',
                        drill.isWeakArea
                          ? isDarkMode
                            ? 'bg-white text-slate-950 group-hover:bg-slate-200'
                            : 'bg-slate-900 text-white group-hover:bg-slate-800'
                          : isDarkMode
                          ? 'bg-white/[0.08] text-slate-100 group-hover:bg-white group-hover:text-slate-950'
                          : 'bg-slate-100 text-slate-900 group-hover:bg-slate-900 group-hover:text-white'
                      )}
                    >
                      <span>Start</span>
                      <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
