import React from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Bookmark,
  Check,
  Headphones,
  MessageCircle,
  Moon,
  Repeat,
  Sun,
  Sunrise,
  Sunset,
  TrendingUp,
} from 'lucide-react';
import { StudentPassportSnapshot } from '../types/studentPassport.types';
import { ChapterTag, SpreadFrame } from './Chapters03to07';
import { FounderSeal } from '../components/FounderSeal';
import { FounderSignature } from '../components/FounderSignature';
import founderSignaturePng from '../assets/founder-signature.png';

/* ── CHAPTER 08 — LEARNING BEYOND THE SCREEN (AUDIO & PODCASTS) ───────────── */
export const Ch08BeyondScreen: React.FC<{ snapshot: StudentPassportSnapshot; compact?: boolean }> = ({
  snapshot,
  compact,
}) => {
  const { records, creations, studyEffort } = snapshot;
  const generated = records.podcastsReadyCount ?? creations.podcastsCount;
  const played = records.podcastsPlayedCount ?? 0;
  const completed = records.podcastsCompletedCount ?? 0;

  return (
    <SpreadFrame
      compact={compact}
      leftClass="bg-[#181a22] text-white"
      rightClass="sp-paper-cream text-[#181a20]"
      left={
        <>
          <div>
            <ChapterTag code="P 08" label="Beyond the Screen" light />
            <div className="mt-5 flex items-baseline gap-3">
              <span className="sp-font-display text-[84px] leading-[0.84] text-[#c8e558]">
                {records.totalPodcastMinutes}
              </span>
              <span className="sp-font-serif text-[26px] italic text-white/90">min audio</span>
            </div>
            <p className="sp-font-serif mt-2 text-[19px] leading-snug text-white/84">
              {generated} {generated === 1 ? 'episode' : 'episodes'} generated on Sadhya
              {studyEffort.voiceMinutes ? `, plus ${studyEffort.voiceMinutes} min of metered voice tutoring.` : '.'}
            </p>
            <p className="sp-font-mono mt-1 text-[8.5px] uppercase tracking-[0.08em] text-white/62">
              Generated runtime · not verified playback duration
            </p>

            {/* Generated vs Consumed honest split */}
            <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-white/12 bg-white/[0.05] p-3">
              <div>
                <div className="sp-font-mono text-[8px] uppercase tracking-[0.08em] text-white/55">Generated</div>
                <div className="sp-font-display mt-0.5 text-[28px] leading-none text-white">{generated}</div>
              </div>
              <div>
                <div className="sp-font-mono text-[8px] uppercase tracking-[0.08em] text-white/55">Played</div>
                <div className="sp-font-display mt-0.5 text-[28px] leading-none text-[#65b99b]">{played}</div>
              </div>
              <div>
                <div className="sp-font-mono text-[8px] uppercase tracking-[0.08em] text-white/55">Completed</div>
                <div className="sp-font-display mt-0.5 text-[28px] leading-none text-[#c8e558]">{completed}</div>
              </div>
            </div>

            {/* Decorative waveform bars */}
            <div className="mt-6 flex h-12 items-end gap-[5px]" aria-hidden="true">
              {[22, 40, 28, 48, 34, 44, 20, 42, 36, 46, 26, 38, 18, 44, 30, 40, 24, 34].map((h, i) => (
                <span
                  key={i}
                  className="flex-1 rounded-full bg-[#c8e558]"
                  style={{ height: `${h}px`, opacity: i % 3 === 0 ? 0.9 : 0.45 }}
                />
              ))}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-3 sp-font-mono text-[8.5px] font-semibold uppercase tracking-[0.08em] text-white/70">
            <span className="inline-flex items-center gap-1"><Repeat className="h-3 w-3 text-[#c8e558]" /> {records.podcastsReplayedCount ?? 0} Replays</span>
            <span className="inline-flex items-center gap-1"><Bookmark className="h-3 w-3 text-[#c8e558]" /> {records.podcastBookmarksCount ?? 0} Bookmarks</span>
            <span className="inline-flex items-center gap-1"><MessageCircle className="h-3 w-3 text-[#c8e558]" /> {records.podcastLiveQuestionsCount ?? 0} Live Q&As</span>
          </div>
        </>
      }
      right={
        <>
          <div>
            <div className="flex items-center gap-2 text-[#17264b]">
              <Headphones className="h-4 w-4" />
              <span className="sp-font-mono text-[9.5px] font-bold uppercase tracking-[0.12em]">
                Episode Shelf · {snapshot.year}
              </span>
            </div>
            <h3 className="sp-font-serif mt-2 text-[28px] leading-tight text-[#181a20]">
              Podcasts created
            </h3>

            <div className="mt-4 space-y-2.5">
              {records.podcasts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#17264b]/22 p-6 text-center">
                  <p className="sp-font-serif text-[19px] text-[#181a20]/70">No audio episodes yet</p>
                  <p className="mt-1 text-[11px] text-[#181a20]/55">
                    Convert any notebook or chapter into a revision podcast in Studio.
                  </p>
                </div>
              ) : (
                records.podcasts.slice(0, 4).map((p, i) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 rounded-xl bg-[#181a22] px-4 py-3 text-white shadow-md"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="sp-font-mono flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#c8e558] text-[9.5px] font-bold text-[#181a22]">
                        0{i + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="sp-font-serif truncate text-[16px] leading-tight text-white">
                          {p.title}
                        </div>
                        <div className="sp-font-mono text-[8px] uppercase tracking-[0.08em] text-white/55">
                          {p.language} · {p.dateLabel}
                          {p.completed ? ' · LISTENED' : ''}
                        </div>
                      </div>
                    </div>
                    <span className="sp-font-mono shrink-0 text-[9.5px] font-bold text-[#c8e558]">
                      {p.durationMin ? `${p.durationMin}M` : 'AUDIO'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <p className="sp-font-mono mt-4 text-[8.5px] uppercase tracking-[0.06em] text-[#17264b]/66">
            Playback counts from podcasts/*/events (generated ≠ completed)
          </p>
        </>
      }
    />
  );
};

/* ── CHAPTER 09 — YOUR LEARNING RHYTHM ────────────────────────────────────── */
export const Ch09LearningRhythm: React.FC<{ snapshot: StudentPassportSnapshot; compact?: boolean }> = ({
  snapshot,
  compact,
}) => {
  const { rhythm } = snapshot;
  const maxHr = Math.max(1, ...rhythm.hourlyCounts);
  const maxWk = Math.max(1, ...rhythm.weekdayCounts);
  const wkLabels = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

  return (
    <SpreadFrame
      compact={compact}
      leftClass="bg-[#3952d6] text-white"
      rightClass="sp-paper-cream text-[#181a20]"
      overlay={
        !compact ? (
          <motion.div
            initial={{ x: -50, y: 36, rotate: -3, scale: 0.9, opacity: 0 }}
            animate={{ x: 0, y: 0, rotate: 7, scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 160, damping: 16, delay: 0.56 }}
            className="sp-pop-sticker pointer-events-none absolute -right-12 -top-5 z-30 w-[132px] overflow-hidden rounded-xl border-[3px] border-[#fcfaf4] bg-[#9ec5e6] p-1.5 shadow-[0_18px_36px_rgba(8,18,14,0.42)]"
          >
            <div className="sp-font-serif text-[10px] italic text-[#17264b]">Greetings from</div>
            <div className="mt-1 rounded-md bg-[#1d345e] px-1.5 py-2.5 text-center text-white">
              <div className="sp-font-display text-[13.5px] leading-none text-[#ebcb62]">
                {rhythm.peakWindowLabel}
              </div>
              <div className="sp-font-mono mt-1 text-[7px] uppercase tracking-wider text-white/85">
                {rhythm.postcardTitle}
              </div>
            </div>
          </motion.div>
        ) : undefined
      }
      left={
        <>
          <div>
            <ChapterTag code="P 09" label="Your Rhythm" light />
            <p className="sp-font-serif mt-4 text-[22px] text-white/85">You study best on</p>
            <h2 className="sp-font-serif text-[44px] italic leading-[0.98] text-[#ebcb62]">
              {rhythm.headline}
            </h2>
          </div>

          {/* 24-hour radial bar clock */}
          <div className="relative mx-auto my-2 flex h-[230px] w-[230px] items-center justify-center">
            <Moon className="absolute -top-1 left-1/2 h-4 w-4 -translate-x-1/2 text-white/80" />
            <Sun className="absolute -bottom-1 left-1/2 h-4 w-4 -translate-x-1/2 text-white/80" />
            <Sunrise className="absolute left-0 top-1/2 h-4 w-4 -translate-y-1/2 text-white/75" />
            <Sunset className="absolute right-0 top-1/2 h-4 w-4 -translate-y-1/2 text-white/75" />

            <svg viewBox="0 0 200 200" className="h-[196px] w-[196px]">
              {rhythm.hourlyCounts.map((count, h) => {
                const angle = (h / 24) * Math.PI * 2 - Math.PI / 2;
                const inner = 44;
                const len = 10 + (count / maxHr) * 40;
                const x1 = 100 + Math.cos(angle) * inner;
                const y1 = 100 + Math.sin(angle) * inner;
                const x2 = 100 + Math.cos(angle) * (inner + len);
                const y2 = 100 + Math.sin(angle) * (inner + len);
                const isPeak = rhythm.peakHours.includes(h);
                return (
                  <line
                    key={h}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={isPeak ? '#ebcb62' : 'rgba(255,255,255,0.28)'}
                    strokeWidth={isPeak ? '7' : '5.5'}
                    strokeLinecap="round"
                  />
                );
              })}
            </svg>
            <div className="pointer-events-none absolute text-center">
              <div className="sp-font-mono text-[8px] font-semibold uppercase tracking-[0.12em] text-white/75">
                Your Peak
              </div>
              <div className="sp-font-display text-[17px] leading-tight text-[#ebcb62]">
                {rhythm.peakWindowLabel}
              </div>
            </div>
          </div>

          <p className="sp-font-mono text-center text-[8.5px] uppercase tracking-[0.08em] text-white/75">
            Timestamped events · IST (planner excluded)
          </p>
        </>
      }
      right={
        <>
          <div className="relative">
            {/* Compact inline postcard fallback (desktop renders animated pop-out sticker via SpreadFrame overlay) */}
            {compact && (
              <motion.div
                initial={{ x: -24, y: 12, rotate: -1, opacity: 0 }}
                animate={{ x: 0, y: 0, rotate: 6, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 165, damping: 16, delay: 0.34 }}
                className="absolute -right-2 -top-2 w-[108px] overflow-hidden rounded-lg border-2 border-white bg-[#9ec5e6] p-1 shadow-lg"
              >
                <div className="sp-font-serif text-[8.5px] italic text-[#17264b]">Greetings from</div>
                <div className="mt-1 rounded bg-[#1d345e] px-1 py-2 text-center text-white">
                  <div className="sp-font-display text-[11px] leading-none text-[#ebcb62]">
                    {rhythm.peakWindowLabel}
                  </div>
                  <div className="sp-font-mono mt-0.5 text-[6px] uppercase tracking-wider opacity-80">
                    Peak Window
                  </div>
                </div>
              </motion.div>
            )}

            <p className="sp-font-serif text-[22px] text-[#181a20]">Your longest streak</p>
            <div className="sp-font-display mt-1 text-[86px] leading-[0.84] text-[#3b54d8]">
              {rhythm.longestStreak}
            </div>
            <p className="sp-font-serif text-[22px] text-[#181a20]">days in a row.</p>

            {rhythm.streakRangeLabel && (
              <div className="mt-3">
                <div className="sp-font-mono text-[8.5px] font-semibold uppercase tracking-[0.1em] text-[#17264b]/55">
                  {rhythm.streakRangeLabel}
                </div>
                <div className="mt-1.5 flex gap-1.5">
                  {rhythm.streakCalendarDays.map((day, idx) => (
                    <div
                      key={`${day}-${idx}`}
                      className="relative flex h-9 w-9 items-center justify-center overflow-hidden rounded border border-[#17264b]/30 bg-[#ebcb62] sp-font-mono text-[10px] font-bold text-[#17264b]"
                    >
                      <svg
                        viewBox="0 0 36 36"
                        className="pointer-events-none absolute inset-0 h-full w-full"
                        aria-hidden="true"
                      >
                        <line x1="5" y1="5" x2="31" y2="31" stroke="rgba(59,84,216,0.42)" strokeWidth="2.2" strokeLinecap="round" />
                        <line x1="31" y1="5" x2="5" y2="31" stroke="rgba(59,84,216,0.42)" strokeWidth="2.2" strokeLinecap="round" />
                      </svg>
                      <span className="relative z-10 rounded-[2px] bg-[#ebcb62]/80 px-0.5 leading-none">{day}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="mt-5">
            <div className="sp-font-mono text-[8.5px] font-semibold uppercase tracking-[0.1em] text-[#17264b]/55">
              What your typical week looks like
            </div>
            <div className="mt-2.5 flex h-[112px] items-end justify-between gap-2 border-b border-[#17264b]/20 pb-1">
              {rhythm.weekdayCounts.map((c, idx) => {
                const isPeak = idx === rhythm.peakWeekdayIndex && c > 0;
                const h = c > 0 ? Math.max(10, Math.round((c / maxWk) * 92)) : 3;
                return (
                  <div key={wkLabels[idx]} className="flex flex-1 flex-col items-center justify-end gap-1">
                    <div
                      className="w-full rounded-t-[3px]"
                      style={{
                        height: `${h}px`,
                        backgroundColor: isPeak ? '#3b54d8' : 'rgba(59,84,216,0.28)',
                      }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-1 flex justify-between sp-font-mono text-[8px] font-bold text-[#17264b]/60">
              {wkLabels.map((w, i) => (
                <span key={w} className={i === rhythm.peakWeekdayIndex ? 'text-[#3b54d8]' : ''}>
                  {w}
                </span>
              ))}
            </div>
          </div>
        </>
      }
    />
  );
};

/* ── CHAPTER 10 — YOUR ACHIEVEMENTS (RULE-BASED MEDALS) ───────────────────── */
export const Ch10Achievements: React.FC<{ snapshot: StudentPassportSnapshot; compact?: boolean }> = ({
  snapshot,
  compact,
}) => {
  const { yearActivity, creations, studyEffort, rhythm, learning } = snapshot;

  // Transparent rule-based 2026 Passport Medals (zero fabricated platform badges!)
  const medals = [
    {
      id: 'first-stamp',
      title: 'Opening Stamp',
      rule: '1+ active study day',
      earned: yearActivity.activeDays >= 1,
      accent: '#3b54d8',
    },
    {
      id: 'streak-7',
      title: '7-Day Rhythm',
      rule: '7 consecutive days',
      earned: rhythm.longestStreak >= 7,
      accent: '#d99a1e',
    },
    {
      id: 'century-q',
      title: 'Century Solver',
      rule: '100+ questions tried',
      earned: studyEffort.questionsAttempted >= 100,
      accent: '#ed6b76',
    },
    {
      id: 'mock-ready',
      title: 'Mock Veteran',
      rule: '5+ tests completed',
      earned: creations.quizzesCompleted >= 5,
      accent: '#4c9e78',
    },
    {
      id: 'audio-scholar',
      title: 'Audio Learner',
      rule: '1+ podcast created',
      earned: creations.podcastsCount >= 1,
      accent: '#7a68b8',
    },
    {
      id: 'library-builder',
      title: 'Archivist',
      rule: '3+ notebooks built',
      earned: creations.notebooksCount >= 3,
      accent: '#17264b',
    },
  ];
  const earnedCount = medals.filter((m) => m.earned).length;

  return (
    <SpreadFrame
      compact={compact}
      leftClass="sp-paper-cream text-[#181a20]"
      rightClass="sp-paper-cream text-[#181a20]"
      left={
        <>
          <div>
            <ChapterTag code="P 10" label="Achievements" />
            <h2 className="sp-font-display mt-4 text-[44px] uppercase leading-[0.92] text-[#181a20]">
              {earnedCount} of {medals.length}
              <br />
              <span className="text-[#3b54d8]">Medals Earned.</span>
            </h2>
            <p className="sp-font-serif mt-2.5 text-[16.5px] leading-snug text-[#181a20]/78">
              Every medal below carries a transparent earning condition calculated directly from your {snapshot.year} records.
            </p>

            <div className="mt-5 rounded-xl bg-[#17264b] p-4 text-white">
              <div className="flex items-center justify-between">
                <div>
                  <div className="sp-font-mono text-[8.5px] uppercase tracking-[0.12em] text-white/60">XP Standing</div>
                  <div className="sp-font-display mt-0.5 text-[32px] leading-none text-[#ebcb62]">
                    {rhythm.rank} · Lv {rhythm.level}
                  </div>
                </div>
                <div className="text-right">
                  <div className="sp-font-mono text-[8.5px] uppercase tracking-[0.12em] text-white/60">Total XP</div>
                  <div className="sp-font-display mt-0.5 text-[28px] leading-none text-white">
                    {rhythm.xp.toLocaleString()}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap justify-between gap-2 border-t border-[#17264b]/12 pt-3 sp-font-mono text-[8.5px] font-semibold uppercase tracking-[0.08em] text-[#17264b]/60">
            <span>Teacher-Done Classes: {learning.coursesCompletedCount}</span>
            <span>No fake certificates</span>
          </div>
        </>
      }
      right={
        <div className="grid grid-cols-2 gap-3">
          {medals.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col items-center rounded-xl border p-3 text-center ${
                m.earned
                  ? 'border-[#17264b]/15 bg-[#fcfaf4] shadow-sm'
                  : 'border-dashed border-[#17264b]/18 bg-[#f4f0e6]/45 opacity-55'
              }`}
            >
              {/* Bespoke SVG medal */}
              <svg viewBox="0 0 64 64" className="h-12 w-12" aria-hidden="true">
                <circle
                  cx="32"
                  cy="32"
                  r="26"
                  fill={m.earned ? m.accent : '#d8d2c4'}
                  stroke="#fcfaf4"
                  strokeWidth="2.5"
                />
                <circle cx="32" cy="32" r="20" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="1" />
                {m.earned ? (
                  <path
                    d="M23 32l6 6 12-13"
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ) : (
                  <circle cx="32" cy="32" r="5" fill="none" stroke="rgba(23,38,75,0.35)" strokeWidth="2" />
                )}
              </svg>
              <div className="sp-font-sans mt-1.5 text-[11px] font-bold text-[#17264b]">{m.title}</div>
              <div className="sp-font-mono mt-0.5 text-[8px] uppercase tracking-[0.04em] text-[#17264b]/68">
                {m.rule}
              </div>
            </div>
          ))}
        </div>
      }
    />
  );
};

/* ── CHAPTER 11 — THE PROGRESS YOU MADE ───────────────────────────────────── */
export const Ch11Progress: React.FC<{ snapshot: StudentPassportSnapshot; compact?: boolean }> = ({
  snapshot,
  compact,
}) => {
  const { records, learning, studyEffort, summary } = snapshot;
  const testsChrono = [...records.recentTests]
    .filter((t) => t.accuracy != null)
    .reverse();
  const hasComparable = testsChrono.length >= 2;
  const firstAcc = hasComparable ? testsChrono[0].accuracy! : null;
  const lastAcc = hasComparable ? testsChrono[testsChrono.length - 1].accuracy! : null;
  const delta = firstAcc != null && lastAcc != null ? lastAcc - firstAcc : null;

  return (
    <SpreadFrame
      compact={compact}
      leftClass="sp-paper-cream text-[#181a20]"
      rightClass="sp-paper-cream text-[#181a20]"
      left={
        <>
          <div>
            <ChapterTag code="P 11" label="The Progress You Made" />
            <h2 className="sp-font-display mt-4 text-[42px] uppercase leading-[0.94] text-[#181a20]">
              Before &amp;
              <br />
              After.
            </h2>

            {hasComparable && delta != null ? (
              <div className="mt-5">
                <div className="flex items-center gap-2 text-[#288463]">
                  <TrendingUp className="h-5 w-5" />
                  <span className="sp-font-mono text-[10px] font-bold uppercase tracking-[0.12em]">
                    Comparable Quiz Trend
                  </span>
                </div>
                <div className="mt-2 flex items-baseline gap-3">
                  <span className="sp-font-display text-[72px] leading-none text-[#288463]">
                    {delta >= 0 ? `+${delta}` : delta}%
                  </span>
                  <span className="sp-font-serif text-[20px] italic text-[#181a20]/75">
                    accuracy shift
                  </span>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-[#17264b]/12 bg-[#fcfaf4] p-3">
                    <div className="sp-font-mono text-[8px] uppercase text-[#17264b]/68">Earliest Test</div>
                    <div className="sp-font-display text-[30px] text-[#181a20]">{firstAcc}%</div>
                    <div className="sp-font-mono truncate text-[8px] text-[#17264b]/62">{testsChrono[0].dateLabel}</div>
                  </div>
                  <div className="rounded-xl border border-[#4c9e78]/35 bg-[#65b99b]/14 p-3">
                    <div className="sp-font-mono text-[8px] uppercase text-[#185942]">Latest Test</div>
                    <div className="sp-font-display text-[30px] text-[#185942]">{lastAcc}%</div>
                    <div className="sp-font-mono truncate text-[8px] text-[#185942]/80">
                      {testsChrono[testsChrono.length - 1].dateLabel}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-6 rounded-xl border border-dashed border-[#17264b]/22 p-5">
                <p className="sp-font-serif text-[20px] text-[#17264b]">Insufficient comparable attempts</p>
                <p className="mt-1.5 text-[11.5px] text-[#181a20]/65">
                  We never claim improvement without at least two graded assessments in the same year.
                </p>
              </div>
            )}
          </div>

          {learning.baselineReadinessScore != null && (
            <div className="mt-3 rounded-lg border border-[#17264b]/12 bg-[#fcfaf4]/85 px-3 py-2">
              <div className="sp-font-mono text-[8.5px] font-bold uppercase tracking-[0.08em] text-[#17264b]/78">
                Diagnostic Baseline: {learning.baselineReadinessScore}%
              </div>
              <p className="sp-font-sans mt-0.5 text-[10px] leading-snug text-[#17264b]/68">
                Initial onboarding diagnostic estimate — separate from the Earliest Assessment above, which is your first graded quiz among the recent tests plotted.
              </p>
            </div>
          )}
        </>
      }
      right={
        <>
          <div>
            <span className="sp-font-mono text-[9px] font-semibold uppercase tracking-[0.12em] text-[#17264b]/68">
              Assessment Trajectory · Up to 6 Recent Tests
            </span>

            {testsChrono.length >= 2 ? (
              <svg viewBox="0 0 320 180" className="mt-4 w-full" aria-label="Score progression line chart">
                {[25, 50, 75, 100].map((v) => {
                  const y = 152 - (v / 100) * 124;
                  return (
                    <g key={v}>
                      <line x1="28" y1={y} x2="306" y2={y} stroke="rgba(23,38,75,0.12)" strokeDasharray="3 3" />
                      <text x="0" y={y + 3} fontSize="8" fill="rgba(23,38,75,0.45)" fontFamily="IBM Plex Mono, monospace">
                        {v}%
                      </text>
                    </g>
                  );
                })}
                <polyline
                  fill="none"
                  stroke="#3b54d8"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={testsChrono
                    .map((t, i) => {
                      const x = 36 + (i / Math.max(1, testsChrono.length - 1)) * 260;
                      const y = 152 - ((t.accuracy || 0) / 100) * 124;
                      return `${x},${y}`;
                    })
                    .join(' ')}
                />
                {testsChrono.map((t, i) => {
                  const x = 36 + (i / Math.max(1, testsChrono.length - 1)) * 260;
                  const y = 152 - ((t.accuracy || 0) / 100) * 124;
                  return (
                    <g key={t.id}>
                      <circle cx={x} cy={y} r="5" fill="#3b54d8" stroke="#fcfaf4" strokeWidth="2" />
                      <text x={x} y="170" textAnchor="middle" fontSize="8" fill="rgba(23,38,75,0.6)" fontFamily="IBM Plex Mono, monospace">
                        {t.dateLabel}
                      </text>
                    </g>
                  );
                })}
              </svg>
            ) : (
              <div className="mt-8 rounded-xl border border-dashed border-[#17264b]/20 p-6 text-center sp-font-serif text-[17px] text-[#181a20]/60">
                Complete 2+ tests to plot your accuracy curve.
              </div>
            )}

            {/* Honest per-feature summary */}
            <div className="mt-5 rounded-xl bg-[#a8a1e6]/20 p-4">
              <div className="sp-font-mono text-[8.5px] font-bold uppercase tracking-[0.1em] text-[#3f3585]">
                Learning State Honesty
              </div>
              <p className="sp-font-sans mt-1 text-[11px] leading-relaxed text-[#181a20]/75">
                Stage: <strong>{summary.progressLabel}</strong> · Avg accuracy:{' '}
                <strong>{studyEffort.averageAccuracy != null ? `${studyEffort.averageAccuracy}%` : '—'}</strong>.
                Composite exam readiness stays withheld until ≥ 3/6 dimensions are verified
                ({summary.measuredDimensionsCount ?? 0}/6 measured).
              </p>
            </div>
          </div>
        </>
      }
    />
  );
};

/* ── CHAPTER 12 — YOUR NEXT CHAPTER (EXIT 2026 + PERSISTED PLEDGE) ────────── */
export const Ch12NextChapter: React.FC<{
  snapshot: StudentPassportSnapshot;
  pledgeStamped: boolean;
  pledgeLoading: boolean;
  onStampPledge: () => void;
  compact?: boolean;
}> = ({ snapshot, pledgeStamped, pledgeLoading, onStampPledge, compact }) => {
  const { summary } = snapshot;

  return (
    <SpreadFrame
      compact={compact}
      leftClass="sp-paper-cream text-[#181a20]"
      rightClass="sp-paper-cream text-[#181a20]"
      left={
        <>
          <div>
            <ChapterTag code="P 12" label={`Exit ${snapshot.year}`} />
            <h2 className="sp-font-serif mt-4 text-[30px] leading-tight text-[#181a20]">
              Your year, by the numbers.
            </h2>

            <div className="mt-4 divide-y divide-[#17264b]/15 border-y border-[#17264b]/15">
              {summary.interactions.slice(0, 4).map((slice) => (
                <div key={slice.id} className="flex items-center justify-between py-2.5">
                  <span className="sp-font-display text-[30px] leading-none text-[#181a20]">
                    {slice.count.toLocaleString()}
                  </span>
                  <span
                    className="sp-font-mono rounded-full px-3 py-1 text-[9px] font-bold uppercase tracking-[0.06em] text-white"
                    style={{ backgroundColor: slice.color }}
                  >
                    {slice.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-[#17264b]/12 bg-[#fcfaf4] p-3">
            <div className="sp-font-mono text-[8px] font-bold uppercase tracking-[0.12em] text-[#17264b]/55">
              Sadhya Modes Used
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {summary.toolsUsed.map((t) => (
                <span
                  key={t.id}
                  className="sp-font-mono rounded px-2 py-0.5 text-[8px] font-bold text-white"
                  style={{ backgroundColor: t.color }}
                >
                  {t.label}
                </span>
              ))}
            </div>
          </div>
        </>
      }
      right={
        <>
          <div>
            <h2 className="sp-font-display whitespace-pre-line text-[48px] uppercase leading-[0.9] text-[#d64857]">
              {summary.nextYearCta}
            </h2>

            <div className="mt-5 space-y-2 border-t border-[#17264b]/15 pt-4 text-[13px] sp-font-serif text-[#181a20]">
              {summary.targetGoalNote && <div>{summary.targetGoalNote}</div>}
              <div>
                Strongest area:{' '}
                <strong className="font-semibold text-[#3b54d8]">{summary.topStrength || 'Keep building'}</strong>
              </div>
              <div>
                Priority next:{' '}
                <strong className="font-semibold text-[#d64857]">{summary.nextFocus || 'Full syllabus mock'}</strong>
              </div>
            </div>

            <button
              type="button"
              onClick={onStampPledge}
              disabled={pledgeStamped || pledgeLoading}
              className={`sp-font-mono mt-5 inline-flex items-center gap-2 rounded-full border px-4 py-2 text-[10px] font-bold uppercase tracking-[0.12em] transition ${
                pledgeStamped
                  ? 'border-[#4c9e78] bg-[#4c9e78]/15 text-[#185942]'
                  : 'border-[#17264b]/35 bg-[#fcfaf4] text-[#17264b] hover:bg-[#17264b] hover:text-white'
              }`}
            >
              {pledgeStamped ? (
                <>
                  <Check className="h-3.5 w-3.5" /> {snapshot.year + 1} Pledge Stamped
                </>
              ) : pledgeLoading ? (
                'Stamping…'
              ) : (
                <>
                  Stamp {snapshot.year + 1} Pledge <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>

          <div className="mt-6 flex items-end justify-between">
            {/* Tilted EXIT ink stamp */}
            <div className="-rotate-6 rounded border-2 border-[#181a20] px-4 py-2 text-center opacity-90">
              <div className="sp-font-mono text-[6.5px] font-semibold tracking-[0.16em] text-[#181a20]/65">
                SADHYA.APP · VERIFIED
              </div>
              <div className="sp-font-display text-[24px] leading-none text-[#181a20]">
                EXIT {snapshot.year}
              </div>
              <div className="sp-font-mono text-[6.5px] font-bold tracking-[0.16em] text-[#181a20]/70">
                ONWARD
              </div>
            </div>

            {/* Scalloped gold renewal seal */}
            <div className="relative flex h-[92px] w-[92px] items-center justify-center drop-shadow-lg">
              <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden="true">
                <defs>
                  <linearGradient id="sp-renew-gold" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#f8e3a1" />
                    <stop offset="48%" stopColor="#d8a73d" />
                    <stop offset="100%" stopColor="#9f6c13" />
                  </linearGradient>
                </defs>
                <polygon
                  fill="url(#sp-renew-gold)"
                  stroke="#9a6b15"
                  strokeWidth="1.2"
                  points={Array.from({ length: 48 }, (_, i) => {
                    const ang = (i / 48) * Math.PI * 2;
                    const r = i % 2 === 0 ? 47 : 43;
                    return `${(50 + Math.cos(ang) * r).toFixed(1)},${(50 + Math.sin(ang) * r).toFixed(1)}`;
                  }).join(' ')}
                />
                <circle cx="50" cy="50" r="36" fill="none" stroke="rgba(75,52,6,0.38)" strokeWidth="1" strokeDasharray="2 2" />
              </svg>
              <div className="relative z-10 flex flex-col items-center justify-center text-center">
                <span className="sp-font-mono text-[6.5px] font-bold uppercase tracking-[0.12em] text-[#4b3406]">
                  Renewed
                </span>
                <span className="sp-font-display text-[22px] leading-none text-[#3d2904]">
                  {snapshot.year + 1}
                </span>
                <span className="sp-font-mono text-[5.5px] font-bold tracking-[0.14em] text-[#4b3406]">
                  SADHYA
                </span>
              </div>
            </div>
          </div>
        </>
      }
    />
  );
};

/* ── CHAPTER 13 — A NOTE FROM THE FOUNDER ─────────────────────────────────── */
export const Ch13FounderNote: React.FC<{ snapshot: StudentPassportSnapshot; compact?: boolean }> = ({
  snapshot,
  compact,
}) => {
  return (
    <SpreadFrame
      compact={compact}
      leftClass="sp-paper-cream text-[#181a20]"
      rightClass="sp-paper-cream text-[#181a20]"
      left={
        <>
          <div>
            <ChapterTag code="P 13" label="A Note From the Founder" />
            <h2 className="sp-font-serif mt-6 text-[36px] italic leading-[1.06] text-[#17264b]">
              Keep questioning.
              <br />
              Keep growing.
            </h2>

            <div className="sp-font-serif mt-5 space-y-3.5 text-[16.5px] leading-relaxed text-[#181a20]/85">
              <p>
                A year is not defined only by the scores you achieve, but by the effort you put into every lesson, every question and every new concept you explore.
              </p>
              <p>
                Thank you for making Sadhya a part of your learning journey, {snapshot.identity.firstName}.
              </p>
              <p>Keep questioning. Keep exploring. Keep growing.</p>
              <p className="italic text-[#17264b]">Your next chapter starts now.</p>
            </div>
          </div>

          <div className="mt-6 sp-font-mono text-[8.5px] uppercase tracking-[0.12em] text-[#17264b]/62">
            First Edition · {snapshot.year} Annual Student Passport
          </div>
        </>
      }
      right={
        <>
          <div className="flex flex-1 flex-col justify-center">
            <span className="sp-font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-[#17264b]/55">
              Signed &amp; Sealed
            </span>

            {/* Authentic uploaded handwritten signature inside fixed replaceable slot */}
            <div className="mt-4">
              <FounderSignature src={founderSignaturePng} />
            </div>

            <div className="mt-2 h-[1px] w-56 bg-[#17264b]/25" />

            <div className="mt-3">
              <div className="sp-font-sans text-[15px] font-bold text-[#17264b]">Aditya Kumar</div>
              <div className="sp-font-mono text-[9px] font-semibold uppercase tracking-[0.1em] text-[#17264b]/65">
                Founder &amp; Product Engineer · Sadhya
              </div>
            </div>

            <div className="mt-6 flex items-center gap-4">
              <FounderSeal establishedYear={2026} variant="embossed-gold" size={118} />
              <div className="sp-font-mono text-[8.5px] leading-relaxed text-[#17264b]/70">
                <div className="font-bold text-[#17264b]">SADHYA FOUNDER&apos;S SEAL</div>
                <div>Product Founded: 2026</div>
                <div>Brand sign-off only</div>
              </div>
            </div>
          </div>

          {/* Kept strictly separate per User Decision #1 */}
          <div className="mt-4 border-t border-[#17264b]/14 pt-3 sp-font-mono text-[8px] leading-relaxed text-[#17264b]/65">
            Published by Sadhya (sadhya.app) · Parent brand Srijya
            <br />
            Legal entity: TechLoom Innovations · Udyam registered 30 June 2024
          </div>
        </>
      }
    />
  );
};
