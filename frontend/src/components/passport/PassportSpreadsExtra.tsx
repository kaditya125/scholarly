import React from 'react';
import {
  CheckCircle2,
  Circle,
  Headphones,
  GraduationCap,
  TrendingUp,
  TrendingDown,
  Minus,
  ClipboardCheck,
  ArrowUpRight,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import type { StudentPassportData } from '../../types/passport.types';
import {
  CenterBindingStitches,
  SpreadPageTag,
  VerticalEdgeWatermark,
} from './PassportAssets';

function SpreadShellSimple({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex items-center select-none">
      <div className="absolute -top-6 left-[446px] w-[116px] h-[40px] rounded-t-[6px] bg-gradient-to-b from-[#a7cce0] via-[#e2f0ed] to-[#f4efe5] shadow-md -rotate-[1.5deg] px-2.5 pt-1 z-0 pointer-events-none">
        <div className="passport-font-serif italic text-[12px] text-[#173342] leading-none">
          Greetings from
        </div>
      </div>
      <div className="absolute bottom-[36px] -left-4 w-[24px] h-[92px] rounded-l-[10px] bg-[#ebe8e1] shadow-md -rotate-[4deg] z-0 pointer-events-none" />

      <div className="relative z-10 w-[780px] h-[520px] rounded-[16px] p-[5px] passport-book-shell">
        <div className="relative w-full h-full rounded-[12px] overflow-hidden grid grid-cols-2">
          {children}
          <CenterBindingStitches />
        </div>
      </div>
    </div>
  );
}

/* ── SPREAD 04 — TESTS TAKEN, DOUBTS SOLVED & PODCASTS CREATED ────────────── */
export function Spread04TestsDoubtsPodcasts({
  data,
  onOpenRoute,
}: {
  data: StudentPassportData;
  onOpenRoute?: (href: string) => void;
}) {
  const { studyEffort, creations, records } = data;
  const totalTests = creations.quizzesCompleted;
  const testKindLabel: Record<string, string> = {
    'mock-test': 'MOCK',
    'pyq-paper': 'PYQ',
    topic: 'TOPIC',
    'weak-areas': 'DRILL',
    notebook: 'NOTES',
    quiz: 'QUIZ',
  };

  return (
    <SpreadShellSimple>
      {/* Left Cream Page: Tests Taken Scorecard */}
      <div className="relative passport-paper-cream passport-gutter-left px-7 py-6 flex flex-col justify-between overflow-hidden">
        <SpreadPageTag num="04" label="TESTS & SCORES" />

        <div className="mt-3">
          <div className="flex items-end justify-between gap-2">
            <div>
              <div className="passport-font-display text-[68px] leading-[0.86] text-[#1c1b18] tabular-nums">
                {totalTests}
              </div>
              <div className="passport-font-serif text-[20px] text-[#282722] leading-tight mt-1">
                {totalTests === 1 ? 'test completed.' : 'tests completed.'}
              </div>
            </div>
            {studyEffort.bestAccuracy != null && (
              <div className="rounded-[6px] bg-[#1e1f24] text-[#c8e558] px-3 py-2 text-right">
                <div className="passport-font-mono text-[6px] tracking-[0.14em] text-white/65 uppercase">
                  BEST SCORE
                </div>
                <div className="passport-font-display text-[26px] leading-none mt-0.5 tabular-nums">
                  {studyEffort.bestAccuracy}%
                </div>
              </div>
            )}
          </div>

          {/* Breakdown pills */}
          <div className="flex flex-wrap gap-1.5 mt-3 passport-font-mono text-[7.5px] font-bold uppercase tracking-[0.08em]">
            <span className="px-2 py-0.5 rounded-[3px] bg-[#3a57db]/12 text-[#263fa8]">
              {studyEffort.mockTestsCount} MOCKS
            </span>
            <span className="px-2 py-0.5 rounded-[3px] bg-[#f26c69]/18 text-[#962926]">
              {studyEffort.pyqPapersCount} PYQs
            </span>
            <span className="px-2 py-0.5 rounded-[3px] bg-[#e4b730]/22 text-[#6f5008]">
              {studyEffort.topicQuizzesCount} QUIZZES
            </span>
            {studyEffort.totalQuizMinutes > 0 && (
              <span className="px-2 py-0.5 rounded-[3px] bg-[#4c9e78]/18 text-[#1c593e]">
                {studyEffort.totalQuizMinutes} MIN
              </span>
            )}
          </div>
        </div>

        {/* Stamped Test Ledger */}
        <div className="flex-1 mt-4 flex flex-col">
          <div className="flex items-center justify-between passport-font-mono text-[7px] font-bold tracking-[0.14em] text-[#6d695f] uppercase border-b border-[#ccc6b8] pb-1">
            <span>RECENT TEST LEDGER</span>
            <span>ACCURACY</span>
          </div>

          {records.recentTests.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-3">
              <ClipboardCheck className="w-7 h-7 text-[#3a57db]/45 mb-2" />
              <div className="passport-font-serif text-[15px] text-[#4c4942]">
                No tests recorded yet in {data.year}.
              </div>
              <div className="passport-font-mono text-[7px] text-[#7a766d] uppercase tracking-[0.1em] mt-1">
                TAKE A MOCK TO STAMP THIS LEDGER
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[#d8d2c5]">
              {records.recentTests.slice(0, 4).map((t, idx) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => !data.isDemo && onOpenRoute?.(t.href)}
                  style={{ animationDelay: `${(idx * 0.08 + 0.1).toFixed(2)}s` }}
                  className={cn(
                    'anim-rise w-full text-left py-2.5 flex items-center justify-between gap-2 group',
                    !data.isDemo && 'cursor-pointer hover:bg-black/[0.03] -mx-1 px-1 rounded',
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="px-1.5 py-[1px] rounded-[2px] bg-[#24252b] text-[#f3efe6] passport-font-mono text-[5.5px] font-bold tracking-[0.06em] shrink-0">
                        {testKindLabel[t.kind] || 'TEST'}
                      </span>
                      <span className="passport-font-serif text-[14.5px] text-[#1d1c19] truncate leading-tight">
                        {t.title}
                      </span>
                    </div>
                    <div className="passport-font-mono text-[6.5px] text-[#6d695f] tracking-[0.06em] mt-0.5 uppercase">
                      {t.dateLabel} · {t.totalQuestions} Qs
                      {t.score != null && t.maxMarks != null ? ` · ${t.score}/${t.maxMarks}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className={cn(
                        'passport-font-display text-[19px] leading-none tabular-nums',
                        t.accuracy != null && t.accuracy >= 75
                          ? 'text-[#287051]'
                          : t.accuracy != null && t.accuracy >= 50
                            ? 'text-[#3a57db]'
                            : 'text-[#c04844]',
                      )}
                    >
                      {t.accuracy != null ? `${t.accuracy}%` : '—'}
                    </span>
                    {!data.isDemo && <ArrowUpRight className="w-3 h-3 text-[#6d695f] opacity-0 group-hover:opacity-100 transition-opacity" />}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="pt-2 border-t border-[#d8d2c5] passport-font-mono text-[6.5px] tracking-[0.1em] text-[#6a665d] uppercase flex justify-between">
          <span>{studyEffort.questionsCorrect} CORRECT</span>
          <span>
            {studyEffort.averageAccuracy != null ? `AVG ${studyEffort.averageAccuracy}%` : 'UNGRADED'}
          </span>
        </div>
      </div>

      {/* Right Cream Page: Doubts Solved + Podcasts Created */}
      <div className="relative passport-paper-cream passport-gutter-right px-7 py-6 flex flex-col justify-between overflow-hidden">
        <VerticalEdgeWatermark />

        {/* Section A: Doubts Solved */}
        <div className="mt-2">
          <div className="flex items-baseline justify-between">
            <h3 className="passport-font-serif text-[23px] leading-none text-[#1c1c1e]">
              Doubts solved
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-[#4c9e78]/18 text-[#1d5e42] passport-font-mono text-[7px] font-bold tracking-[0.06em]">
              {creations.doubtsSolved}/{creations.doubtsSaved} REVIEWED
            </span>
          </div>

          {records.solvedDoubts.length === 0 ? (
            <div className="mt-2.5 rounded-[5px] border border-dashed border-[#c7c1b3] px-3 py-4 text-center passport-font-serif text-[13.5px] text-[#6a665c]">
              Save or scan a tricky question to build your doubt-resolution log.
            </div>
          ) : (
            <div className="mt-2.5 space-y-2 pr-2">
              {records.solvedDoubts.slice(0, 3).map((d, idx) => (
                <div
                  key={d.id}
                  style={{ animationDelay: `${(idx * 0.08 + 0.12).toFixed(2)}s` }}
                  className="anim-rise rounded-[5px] bg-[#ebe6da]/85 border border-[#d6d0c2] px-2.5 py-2 flex items-start gap-2"
                >
                  {d.status === 'reviewed' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#2d7a58] shrink-0 mt-0.5" />
                  ) : (
                    <Circle className="w-3.5 h-3.5 text-[#c08a1f] shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="passport-font-serif text-[12.5px] leading-[1.2] text-[#22211d] line-clamp-2">
                      {d.question}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1 passport-font-mono text-[6px] tracking-[0.08em] uppercase text-[#6e6a60]">
                      <span>{d.subject}</span>
                      <span>·</span>
                      <span className={d.status === 'reviewed' ? 'text-[#287051] font-bold' : 'text-[#9e6e11] font-bold'}>
                        {d.status === 'reviewed' ? 'SOLVED' : 'OPEN'}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Divider */}
        <div className="h-[1px] bg-[#ccc6b8] my-2.5" />

        {/* Section B: Podcasts Created */}
        <div className="flex-1 flex flex-col justify-start">
          <div className="flex items-baseline justify-between">
            <div className="flex items-center gap-1.5">
              <Headphones className="w-4 h-4 text-[#3a57db]" />
              <h3 className="passport-font-serif text-[21px] leading-none text-[#1c1c1e]">
                Podcasts created
              </h3>
            </div>
            <span className="passport-font-mono text-[7px] font-bold text-[#3a57db] tracking-[0.08em] uppercase">
              {creations.podcastsCount} EP
              {records.totalPodcastMinutes > 0 ? ` · ${records.totalPodcastMinutes}M` : ''}
            </span>
          </div>

          {records.podcasts.length === 0 ? (
            <div className="mt-2.5 rounded-[5px] border border-dashed border-[#c7c1b3] px-3 py-4 text-center passport-font-serif text-[13.5px] text-[#6a665c]">
              Turn notes or weak topics into audio revision episodes in Studio.
            </div>
          ) : (
            <div className="mt-2.5 space-y-1.5 pr-2">
              {records.podcasts.slice(0, 3).map((p, idx) => (
                <div
                  key={p.id}
                  style={{ animationDelay: `${(idx * 0.09 + 0.24).toFixed(2)}s` }}
                  className="anim-rise rounded-[4px] bg-[#1e1f24] text-[#f4f1ea] px-3 py-2 flex items-center justify-between gap-2 shadow-2xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-5 h-5 rounded-full bg-[#c8e558] text-[#172113] passport-font-mono text-[8px] font-bold flex items-center justify-center shrink-0">
                      0{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="passport-font-serif text-[13px] leading-tight truncate text-white">
                        {p.title}
                      </div>
                      <div className="passport-font-mono text-[5.5px] tracking-[0.1em] text-white/55 uppercase">
                        {p.language} · {p.dateLabel}
                      </div>
                    </div>
                  </div>
                  <span className="passport-font-mono text-[7.5px] font-bold text-[#c8e558] shrink-0">
                    {p.durationMin ? `${p.durationMin} MIN` : p.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </SpreadShellSimple>
  );
}

/* ── SPREAD 06 — COURSES COMPLETED & WHAT YOU LEARNED ─────────────────────── */
export function Spread06CoursesAndLearned({ data }: { data: StudentPassportData }) {
  const { learning } = data;

  return (
    <SpreadShellSimple>
      {/* Left Sage Archival Page: Courses / Classes Completed */}
      <div className="relative passport-paper-sage passport-gutter-left px-7 py-6 flex flex-col justify-between overflow-hidden">
        <SpreadPageTag num="06" label="COURSES & MASTERY" />

        <div className="mt-3">
          <div className="flex items-end gap-3">
            <div className="passport-font-display text-[76px] leading-[0.84] text-[#1d3f2e] tabular-nums">
              {learning.coursesCompletedCount}
            </div>
            <div className="pb-1">
              <div className="passport-font-serif text-[21px] leading-[1.08] text-[#1e3529]">
                {learning.coursesCompletedCount === 1 ? 'course completed.' : 'courses completed.'}
              </div>
              <div className="passport-font-mono text-[7.5px] font-bold tracking-[0.1em] text-[#35634b] uppercase mt-1">
                {learning.coursesActiveCount} IN PROGRESS
              </div>
            </div>
          </div>
        </div>

        <div className="flex-1 mt-5 flex flex-col">
          <div className="passport-font-mono text-[7px] font-bold tracking-[0.14em] text-[#3f5e4d] uppercase border-b border-[#b9c7b8] pb-1 mb-2">
            ENROLLED CLASSES &amp; BATCHES
          </div>

          {learning.courses.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-3">
              <GraduationCap className="w-8 h-8 text-[#2c5933]/40 mb-2" />
              <div className="passport-font-serif text-[16px] text-[#354c3c]">
                No courses enrolled yet.
              </div>
              <p className="passport-font-mono text-[7px] text-[#556d5c] uppercase tracking-[0.08em] mt-1 leading-relaxed">
                JOIN A TEACHER&apos;S CLASS WITH AN INVITE CODE TO TRACK COMPLETIONS
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {learning.courses.slice(0, 5).map((c, idx) => {
                const isDone = c.state === 'completed';
                return (
                  <div
                    key={c.classId}
                    style={{ animationDelay: `${(idx * 0.08 + 0.1).toFixed(2)}s` }}
                    className="anim-rise rounded-[6px] bg-white/75 border border-[#c3d0c0] px-3 py-2.5 flex items-center justify-between gap-2 shadow-2xs"
                  >
                    <div className="min-w-0">
                      <div className="passport-font-serif text-[15px] leading-tight text-[#1a291f] truncate">
                        {c.title}
                      </div>
                      <div className="passport-font-mono text-[6.5px] text-[#536c5b] uppercase tracking-[0.08em] mt-0.5">
                        {c.subject || 'Guided Batch'}
                      </div>
                    </div>
                    <span
                      className={cn(
                        'px-2 py-0.5 rounded-full passport-font-mono text-[6px] font-bold tracking-[0.08em] shrink-0 uppercase',
                        isDone
                          ? 'bg-[#1f5e3e] text-[#dcf8b8]'
                          : 'bg-[#e4b730]/25 text-[#6e5008]',
                      )}
                    >
                      {isDone ? 'COMPLETED ✓' : c.statusLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="pt-2 border-t border-[#bac8b7] passport-font-mono text-[6.5px] tracking-[0.1em] text-[#456350] uppercase">
          {data.creations.plannerTasksCompleted > 0
            ? `${data.creations.plannerTasksCompleted} STUDY PLAN TASKS CHECKED OFF`
            : 'SYNCED WITH SADHYA CLASSROOMS'}
        </div>
      </div>

      {/* Right Cream Page: What You Learned (Concepts & Topic Mastery) */}
      <div className="relative passport-paper-cream passport-gutter-right px-7 py-6 flex flex-col justify-between overflow-hidden">
        <VerticalEdgeWatermark />

        <div className="mt-3">
          <h3 className="passport-font-serif text-[27px] leading-[1.06] text-[#1c1c1e]">
            What you learned.
          </h3>
          <div className="passport-font-mono text-[7px] font-semibold tracking-[0.14em] text-[#6d6a62] uppercase mt-1">
            {learning.topicsLearnedCount > 0
              ? `${learning.topicsLearnedCount} TOPICS & CONCEPTS TRACKED`
              : 'TOPICS MASTERED ACROSS QUIZZES & STUDY'}
          </div>
        </div>

        {learning.learnedTopics.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-3">
            <div className="passport-font-serif italic text-[17px] text-[#5e5b52] leading-snug">
              Complete a graded quiz or assessment to stamp the concepts you&apos;ve mastered here.
            </div>
          </div>
        ) : (
          <div className="flex-1 mt-5 space-y-3.5 pr-3">
            {learning.learnedTopics.slice(0, 5).map((topic) => {
              const TrendIcon =
                topic.trend === 'improving'
                  ? TrendingUp
                  : topic.trend === 'declining'
                    ? TrendingDown
                    : Minus;
              const barColor =
                topic.masteryPercent >= 80
                  ? '#2e7d58'
                  : topic.masteryPercent >= 60
                    ? '#3a57db'
                    : '#e4a328';
              return (
                <div key={topic.id}>
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="min-w-0 flex items-center gap-1.5">
                      <span className="passport-font-serif text-[15.5px] leading-tight text-[#1e1d1a] truncate">
                        {topic.title}
                      </span>
                      {topic.trend && (
                        <TrendIcon
                          className={cn(
                            'w-3 h-3 shrink-0',
                            topic.trend === 'improving'
                              ? 'text-[#2e7d58]'
                              : topic.trend === 'declining'
                                ? 'text-[#c44d49]'
                                : 'text-[#7c786e]',
                          )}
                        />
                      )}
                    </div>
                    <span className="passport-font-mono text-[8.5px] font-bold text-[#1e1d1a] tabular-nums shrink-0">
                      {topic.masteryPercent}%
                    </span>
                  </div>
                  <div className="h-[7px] rounded-full bg-[#ded8cb] overflow-hidden mt-1">
                    <div
                      className="anim-bar-x h-full rounded-full"
                      style={{
                        width: `${Math.max(6, topic.masteryPercent)}%`,
                        backgroundColor: barColor,
                        animationDelay: `${(topic.masteryPercent % 4) * 0.07 + 0.15}s`,
                      }}
                    />
                  </div>
                  <div className="passport-font-mono text-[6px] tracking-[0.08em] text-[#736f65] uppercase mt-0.5">
                    {topic.subject ? `${topic.subject} · ` : ''}
                    {topic.attempts} {topic.attempts === 1 ? 'ATTEMPT' : 'ATTEMPTS'}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="pt-2.5 border-t border-[#d4cfc3] flex items-center justify-between gap-2 passport-font-mono text-[6.5px] tracking-[0.08em] uppercase text-[#5c5950]">
          <span>
            TOP STRENGTH:{' '}
            <strong className="text-[#215c41]">
              {data.summary.topStrength || 'TBD'}
            </strong>
          </span>
          {data.summary.nextFocus && (
            <span>
              NEXT:{' '}
              <strong className="text-[#a83b38]">{data.summary.nextFocus}</strong>
            </span>
          )}
        </div>
      </div>
    </SpreadShellSimple>
  );
}
