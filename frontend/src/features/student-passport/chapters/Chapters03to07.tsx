import React from 'react';
import { motion } from 'motion/react';
import { BookOpen, CheckCircle2, Compass, Flag, Layers, MessageSquare, Mic, Sparkles } from 'lucide-react';
import { StudentPassportSnapshot } from '../types/studentPassport.types';

/** Realistic hand-sewn waxed linen saddle-stitch binding down the center fold of every spread. */
export const SpineStitching: React.FC<{ leftStyle?: string }> = ({ leftStyle = '50%' }) => (
  <div
    className="pointer-events-none absolute inset-y-0 z-30 flex -translate-x-1/2 flex-col items-center justify-between py-10"
    style={{ left: leftStyle }}
    aria-hidden="true"
  >
    {/* Deep fold shadow crease running continuously down the spine */}
    <span className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-[#0f162c]/32" />
    {[0, 1, 2, 3, 4].map((i) => (
      <div key={i} className="relative z-10 flex flex-col items-center">
        {/* Top punched eyelet hole */}
        <span className="h-[4px] w-[4px] rounded-full bg-[#131a30]/80 shadow-[inset_0_1px_1px_rgba(0,0,0,0.75)]" />
        {/* Raised ivory waxed-linen stitch thread */}
        <span
          className="-my-[1px] h-[34px] w-[3.5px] rounded-full border-x border-[#7d735f]/65 shadow-[0_1px_2.5px_rgba(8,12,24,0.58),1px_0_0_rgba(255,255,255,0.28)]"
          style={{
            background:
              'linear-gradient(90deg, #b9ae97 0%, #fffdf6 38%, #efe7d5 70%, #9b917c 100%)',
          }}
        />
        {/* Bottom punched eyelet hole */}
        <span className="h-[4px] w-[4px] rounded-full bg-[#131a30]/80 shadow-[inset_0_1px_1px_rgba(0,0,0,0.75)]" />
      </div>
    ))}
  </div>
);

/** Shared editorial spread frame keeping all 13 chapters physically unified. */
export const SpreadFrame: React.FC<{
  left: React.ReactNode;
  right: React.ReactNode;
  overlay?: React.ReactNode;
  leftClass?: string;
  rightClass?: string;
  compact?: boolean;
}> = ({ left, right, overlay, leftClass = 'sp-paper-cream', rightClass = 'sp-paper-cream', compact = false }) => {
  if (compact) {
    return (
      <div className="flex w-full max-w-[440px] flex-col gap-4">
        <div className={`${leftClass} relative flex flex-col justify-between rounded-2xl border border-[#17264b]/10 p-6 sp-book-shadow`}>
          {left}
        </div>
        <div className={`${rightClass} relative flex flex-col justify-between rounded-2xl border border-[#17264b]/10 p-6 sp-book-shadow`}>
          {right}
        </div>
      </div>
    );
  }

  return (
    <div className="sp-book-shadow relative flex rounded-[14px] border-2 border-[#1f3278]">
      <div className="sp-paper-stack-edge-left pointer-events-none absolute inset-y-0 left-0 z-20 w-[4px] rounded-l-[12px]" />
      <div className="sp-paper-stack-edge-right pointer-events-none absolute inset-y-0 right-0 z-20 w-[4px] rounded-r-[12px]" />
      <SpineStitching />
      <div className={`${leftClass} sp-gutter-right relative flex h-[530px] w-[412px] flex-col justify-between rounded-l-[14px] p-7`}>
        {left}
      </div>
      <div className={`${rightClass} sp-gutter-left relative flex h-[530px] w-[412px] flex-col justify-between rounded-r-[14px] p-7`}>
        {right}
      </div>
      {overlay}
    </div>
  );
};

export const ChapterTag: React.FC<{ code: string; label: string; light?: boolean }> = ({
  code,
  label,
  light = false,
}) => (
  <div className="flex items-center gap-2.5">
    <span
      className={`sp-font-mono rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
        light ? 'bg-white text-[#17264b]' : 'bg-[#1a1b20] text-[#fcfaf4]'
      }`}
    >
      {code}
    </span>
    <span
      className={`sp-font-sans text-[10.5px] font-bold uppercase tracking-[0.12em] ${
        light ? 'text-white/90' : 'text-[#1a1b20]/78'
      }`}
    >
      {label}
    </span>
  </div>
);

const EdgeMark: React.FC<{ light?: boolean }> = ({ light = false }) => (
  <div
    className={`sp-font-mono pointer-events-none absolute right-2 top-[22%] hidden flex-col gap-3 text-[9px] font-semibold md:flex ${
      light ? 'text-white/25' : 'text-[#17264b]/22'
    }`}
  >
    {'SADHYA'.split('').map((ch, i) => (
      <span key={i}>{ch}</span>
    ))}
  </div>
);

/* ── CHAPTER 03 — YOUR SYLLABUS EXPEDITION ────────────────────────────────── */
export const Ch03Syllabus: React.FC<{ snapshot: StudentPassportSnapshot; compact?: boolean }> = ({
  snapshot,
  compact,
}) => {
  const subjects = snapshot.identity.subjects.length > 0 ? snapshot.identity.subjects.slice(0, 5) : ['Core Syllabus'];
  const coveragePending = snapshot.learning.syllabusCoverageStatus !== 'AVAILABLE';

  return (
    <SpreadFrame
      compact={compact}
      leftClass="sp-paper-cream text-[#181a20]"
      rightClass="sp-paper-cream text-[#181a20]"
      left={
        <>
          <div>
            <ChapterTag code="P 03" label="Syllabus Expedition" />
            <h2 className="sp-font-display mt-4 text-[40px] uppercase leading-[0.94] text-[#181a20]">
              Your Syllabus
              <br />
              Expedition
            </h2>
            <p className="sp-font-serif mt-3 text-[17px] leading-snug text-[#181a20]/80">
              Charting your route across <strong className="font-semibold text-[#17264b]">{snapshot.identity.targetExam}</strong>
              {snapshot.identity.targetYear ? ` (${snapshot.identity.targetYear})` : ''}.
            </p>

            {/* Honest availability notice aligned with LearningStateService */}
            <div className="mt-4 rounded-xl border border-[#17264b]/14 bg-[#65b99b]/14 p-3.5">
              <div className="flex items-center gap-2 text-[#185942]">
                <Compass className="h-4 w-4" />
                <span className="sp-font-mono text-[9.5px] font-bold uppercase tracking-[0.1em]">
                  {coveragePending ? 'Coverage Baseline Honesty' : 'Canonical Coverage Active'}
                </span>
              </div>
              <p className="sp-font-sans mt-1.5 text-[11px] leading-relaxed text-[#181a20]/75">
                {coveragePending
                  ? 'Full syllabus completion % is withheld until every node maps to canonical exam units — showing only verified practised topics and teacher-tracked classes below.'
                  : 'Verified progress linked directly to canonical exam syllabus nodes.'}
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-2.5 border-t border-[#17264b]/12 pt-4">
            <div>
              <span className="sp-font-mono text-[8.5px] font-semibold uppercase tracking-[0.1em] text-[#17264b]/55">Topics Seen</span>
              <div className="sp-font-display text-[32px] leading-tight text-[#3b54d8]">{snapshot.learning.topicsLearnedCount}</div>
            </div>
            <div>
              <span className="sp-font-mono text-[8.5px] font-semibold uppercase tracking-[0.1em] text-[#17264b]/55">Classes Done</span>
              <div className="sp-font-display text-[32px] leading-tight text-[#181a20]">{snapshot.learning.coursesCompletedCount}</div>
            </div>
            <div>
              <span className="sp-font-mono text-[8.5px] font-semibold uppercase tracking-[0.1em] text-[#17264b]/55">Active</span>
              <div className="sp-font-display text-[32px] leading-tight text-[#4c9e78]">{snapshot.learning.coursesActiveCount}</div>
            </div>
          </div>
        </>
      }
      right={
        <>
          <div className="relative flex flex-1 flex-col">
            <span className="sp-font-mono text-[9px] font-semibold uppercase tracking-[0.12em] text-[#17264b]/55">
              Subject Route · {subjects.length} {subjects.length === 1 ? 'Zone' : 'Zones'}
            </span>

            {/* Visual expedition trail */}
            <div className="relative mt-4 space-y-3 pl-5">
              <div className="absolute bottom-3 left-[7px] top-3 w-[2px] border-l-2 border-dashed border-[#3b54d8]/35" />
              {subjects.map((subj, idx) => {
                const tokens = subj
                  .toLowerCase()
                  .split(/\s+/)
                  .filter((w) => w.length >= 4 && !['indian', 'modern', 'general', 'studies', 'basic'].includes(w));
                const matched = snapshot.learning.learnedTopics.filter((t) => {
                  const hay = `${t.subject || ''} ${t.title || ''}`.toLowerCase();
                  return tokens.length > 0 ? tokens.some((tok) => hay.includes(tok)) : hay.includes(subj.toLowerCase());
                });
                const stateLabel =
                  matched.length > 0 ? `${matched.length} PRACTISED` : 'QUEUED';
                return (
                  <div
                    key={subj}
                    className="sp-ink-rise relative flex items-center justify-between rounded-xl border border-[#17264b]/12 bg-[#fcfaf4] px-3.5 py-2.5"
                    style={{ animationDelay: `${idx * 65}ms` }}
                  >
                    <span
                      className={`absolute -left-[20px] h-3.5 w-3.5 rounded-full border-2 border-[#fcfaf4] ${
                        matched.length > 0 ? 'bg-[#3b54d8]' : 'bg-[#65b99b]/60'
                      }`}
                    />
                    <div>
                      <div className="sp-font-sans text-[12px] font-semibold text-[#17264b]">{subj}</div>
                      <div className="sp-font-mono text-[8.5px] uppercase tracking-[0.08em] text-[#17264b]/55">
                        Checkpoint 0{idx + 1}
                      </div>
                    </div>
                    <span className="sp-font-mono rounded-full bg-[#17264b]/[0.06] px-2 py-0.5 text-[8.5px] font-bold text-[#17264b]/80">
                      {stateLabel}
                    </span>
                  </div>
                );
              })}
            </div>

            {snapshot.learning.courses.length > 0 && (
              <div className="mt-4 border-t border-[#17264b]/12 pt-3">
                <span className="sp-font-mono text-[8.5px] font-semibold uppercase tracking-[0.1em] text-[#17264b]/55">
                  Enrolled Classes
                </span>
                <div className="mt-2 space-y-1.5">
                  {snapshot.learning.courses.slice(0, 3).map((c) => (
                    <div key={c.classId} className="flex items-center justify-between text-[11px]">
                      <span className="sp-font-sans font-medium text-[#181a20] truncate pr-2">{c.title}</span>
                      <span className="sp-font-mono shrink-0 text-[8.5px] font-bold text-[#4c9e78]">
                        {c.state === 'completed' ? 'TEACHER DONE' : c.statusLabel}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          {!compact && <EdgeMark />}
        </>
      }
    />
  );
};

/* ── CHAPTER 04 — YOUR MASTERY MAP ────────────────────────────────────────── */
export const Ch04Mastery: React.FC<{ snapshot: StudentPassportSnapshot; compact?: boolean }> = ({
  snapshot,
  compact,
}) => {
  const topics = snapshot.learning.learnedTopics.slice(0, 6);
  const usingFallback = topics.some((t) => t.source === 'quiz_accuracy') || topics.length === 0;

  return (
    <SpreadFrame
      compact={compact}
      leftClass="bg-[#2c43a8] text-white"
      rightClass="sp-paper-cream text-[#181a20]"
      left={
        <>
          <div>
            <ChapterTag code="P 04" label="Mastery Map" light />
            <h2 className="sp-font-display mt-4 text-[42px] uppercase leading-[0.94] text-white">
              Your Mastery
              <br />
              <span className="text-[#ebcb62]">Map.</span>
            </h2>
            <p className="sp-font-serif mt-3 text-[17px] italic leading-snug text-white/85">
              {snapshot.knowledge.strongTopics[0]
                ? `Anchored by ${snapshot.knowledge.strongTopics[0]}, with focus turning toward ${snapshot.knowledge.weakTopics[0] || 'revision'}.`
                : 'Complete graded quizzes to illuminate your strongest concepts and priority gaps.'}
            </p>

            {/* Constellation knowledge map SVG */}
            <svg viewBox="0 0 320 200" className="mt-5 w-full" aria-label="Concept mastery constellation">
              <line x1="65" y1="62" x2="165" y2="48" stroke="rgba(255,255,255,0.28)" strokeWidth="1.5" strokeDasharray="4 4" />
              <line x1="165" y1="48" x2="258" y2="86" stroke="rgba(255,255,255,0.28)" strokeWidth="1.5" />
              <line x1="165" y1="48" x2="112" y2="142" stroke="rgba(255,255,255,0.28)" strokeWidth="1.5" />
              <line x1="112" y1="142" x2="225" y2="152" stroke="rgba(255,255,255,0.24)" strokeWidth="1.5" strokeDasharray="4 4" />
              <line x1="258" y1="86" x2="225" y2="152" stroke="rgba(255,255,255,0.24)" strokeWidth="1.5" />
              {[
                { cx: 65, cy: 62, r: 22, fill: '#65b99b', txt: topics[0]?.masteryPercent ?? '—' },
                { cx: 165, cy: 48, r: 28, fill: '#ebcb62', txt: topics[1]?.masteryPercent ?? '—', dark: true },
                { cx: 258, cy: 86, r: 21, fill: '#a8a1e6', txt: topics[2]?.masteryPercent ?? '—' },
                { cx: 112, cy: 142, r: 20, fill: '#fcfaf4', txt: topics[3]?.masteryPercent ?? '—', dark: true },
                { cx: 225, cy: 152, r: 19, fill: '#ed6b76', txt: topics[4]?.masteryPercent ?? '—' },
              ].map((n, i) => (
                <g key={i}>
                  <circle cx={n.cx} cy={n.cy} r={n.r + 6} fill="rgba(255,255,255,0.1)" />
                  <circle cx={n.cx} cy={n.cy} r={n.r} fill={n.fill} />
                  <text
                    x={n.cx}
                    y={n.cy + 4}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fontFamily="IBM Plex Mono, monospace"
                    fill={n.dark ? '#17264b' : '#ffffff'}
                  >
                    {typeof n.txt === 'number' ? `${n.txt}%` : n.txt}
                  </text>
                </g>
              ))}
            </svg>
          </div>

          <p className="sp-font-mono text-[8.5px] uppercase tracking-[0.08em] text-white/65">
            {usingFallback
              ? 'Source: Quiz topic accuracy (MasteryEngine flag-gated)'
              : 'Source: MasteryEngine EMA + confidence'}
          </p>
        </>
      }
      right={
        <>
          <div>
            <span className="sp-font-mono text-[9px] font-semibold uppercase tracking-[0.12em] text-[#17264b]/55">
              Top Measured Concepts
            </span>

            {topics.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed border-[#17264b]/25 p-5 text-center">
                <p className="sp-font-serif text-[20px] text-[#181a20]">No graded concepts yet</p>
                <p className="mt-1.5 text-[11.5px] text-[#181a20]/65">
                  Attempt topic quizzes or mock tests to populate your personal mastery bars.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-3.5">
                {topics.map((t, idx) => (
                  <div key={t.id} className="sp-ink-rise" style={{ animationDelay: `${idx * 55}ms` }}>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="sp-font-sans truncate text-[12px] font-semibold text-[#17264b]">
                        {t.title}
                      </span>
                      <span className="sp-font-mono shrink-0 text-[10px] font-bold text-[#181a20]">
                        {t.masteryPercent}%
                        <span className="ml-1 font-normal text-[#17264b]/45">· {t.attempts}Q</span>
                      </span>
                    </div>
                    <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#17264b]/10">
                      <div
                        className="h-full rounded-full transition-all duration-700"
                        style={{
                          width: `${t.masteryPercent}%`,
                          backgroundColor:
                            t.masteryPercent >= 80
                              ? '#4c9e78'
                              : t.masteryPercent >= 65
                                ? '#3b54d8'
                                : '#ed6b76',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#17264b]/12 pt-3">
            <div>
              <span className="sp-font-mono text-[8.5px] font-semibold uppercase tracking-[0.1em] text-[#4c9e78]">Strongest</span>
              <div className="sp-font-sans mt-0.5 truncate text-[12px] font-semibold text-[#17264b]">
                {snapshot.knowledge.strongTopics[0] || topics[0]?.title || '—'}
              </div>
            </div>
            <div>
              <span className="sp-font-mono text-[8.5px] font-semibold uppercase tracking-[0.1em] text-[#d14d58]">Focus Next</span>
              <div className="sp-font-sans mt-0.5 truncate text-[12px] font-semibold text-[#17264b]">
                {snapshot.summary.nextFocus || snapshot.knowledge.weakTopics[0] || '—'}
              </div>
            </div>
          </div>
          {!compact && <EdgeMark />}
        </>
      }
    />
  );
};

/* ── CHAPTER 05 — YOUR AI LEARNING JOURNEY ────────────────────────────────── */
export const Ch05AiJourney: React.FC<{ snapshot: StudentPassportSnapshot; compact?: boolean }> = ({
  snapshot,
  compact,
}) => {
  const { studyEffort, knowledge } = snapshot;
  const pct = Math.min(100, Math.round((studyEffort.distanceMiles / Math.max(0.1, studyEffort.finishLineMiles)) * 100));

  return (
    <SpreadFrame
      compact={compact}
      leftClass="sp-paper-cream text-[#181a20]"
      rightClass="sp-paper-cream text-[#181a20]"
      left={
        <>
          <div>
            <ChapterTag code="P 05" label="AI Learning Journey" />
            <div className="mt-5">
              <div className="sp-font-display text-[74px] leading-[0.86] text-[#3b54d8]">
                {studyEffort.promptsSent.toLocaleString()}
              </div>
              <p className="sp-font-serif mt-1 text-[23px] leading-tight text-[#181a20]">
                {studyEffort.promptsSource === 'sessions_fallback' ? 'AI sessions started.' : 'questions asked.'}
              </p>
            </div>

            <div className="mt-4 flex items-baseline gap-2.5">
              <span className="sp-font-display text-[42px] leading-none text-[#3b54d8]">
                {studyEffort.avgPromptsPerSession}
              </span>
              <span className="sp-font-serif text-[16px] leading-snug text-[#181a20]/82">
                {studyEffort.promptsSource === 'sessions_fallback'
                  ? 'session fallback (no per-message log).'
                  : 'prompts per session, on average.'}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <span className="sp-font-mono inline-flex items-center gap-1.5 rounded-full bg-[#17264b]/[0.06] px-2.5 py-1 text-[9px] font-semibold text-[#17264b]">
                <MessageSquare className="h-3 w-3" /> {studyEffort.aiSessionsCount} SESSIONS
              </span>
              <span className="sp-font-mono inline-flex items-center gap-1.5 rounded-full bg-[#65b99b]/20 px-2.5 py-1 text-[9px] font-semibold text-[#185942]">
                <Mic className="h-3 w-3" /> {studyEffort.voiceMinutes ?? 0} MIN VOICE
              </span>
              {studyEffort.bestModelUsed && (
                <span className="sp-font-mono inline-flex items-center gap-1.5 rounded-full bg-[#ebcb62]/30 px-2.5 py-1 text-[9px] font-semibold text-[#5a410b]">
                  <Sparkles className="h-3 w-3" /> {studyEffort.bestModelUsed}
                </span>
              )}
            </div>
          </div>

          {/* Spanning footstep marathon bar (playful stride analogy, not literal distance) */}
          <div className="mt-5">
            <div className="flex items-center justify-between sp-font-mono text-[8.5px] font-bold uppercase tracking-[0.08em] text-[#17264b]/68">
              <span>0 MI · STRIDE ANALOGY</span>
              <span className="inline-flex items-center gap-1 text-[#17264b]">
                <Flag className="h-3 w-3" /> {studyEffort.finishLineLabel}
              </span>
            </div>
            <div className="relative mt-1.5 h-8 w-full overflow-hidden rounded-full bg-[#65b99b]/35 p-1">
              <div
                className="h-full rounded-full bg-[#65b99b] transition-all duration-700"
                style={{ width: `${Math.max(12, pct)}%` }}
              />
              <span className="sp-font-serif pointer-events-none absolute inset-0 flex items-center px-3.5 text-[12.5px] italic text-[#0e2d22]">
                {studyEffort.distanceMiles.toFixed(1)} mi (~2.5 ft per student action)
              </span>
            </div>
          </div>
        </>
      }
      right={
        <>
          <div className="flex flex-col items-center">
            {/* Tilted Marathon Bib (exact AI Studio reference detail!) */}
            <div className="w-full -rotate-2 overflow-hidden rounded-xl border border-[#17264b]/15 bg-[#fcfaf4] shadow-md">
              <div className="bg-[#65b99b] px-4 py-1.5 text-center sp-font-mono text-[9.5px] font-bold uppercase tracking-[0.16em] text-[#0d2c21]">
                Sadhya Study Marathon · {snapshot.year}
              </div>
              <div className="px-4 py-5 text-center">
                <div className="sp-font-display text-[64px] leading-none text-[#181a20]">
                  {studyEffort.totalActions.toLocaleString()}
                </div>
                <div className="sp-font-mono mt-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-[#17264b]/65">
                  {studyEffort.totalActionsLabel} (INPUTS ONLY)
                </div>
              </div>
              <div className="border-t border-dashed border-[#17264b]/18 bg-[#f4f0e6]/70 px-4 py-2 text-center sp-font-mono text-[9.5px] font-bold text-[#3b54d8]">
                {knowledge.totalTokens > 0
                  ? `AI USAGE: ${(knowledge.totalTokens / 1_000_000).toFixed(1)}M TOKENS · ${knowledge.tokenSource.toUpperCase()}`
                  : 'AI TOKENS: UNAVAILABLE'}
              </div>
            </div>

            {/* Most active chat ticket (METADATA ONLY — zero private contents exposed) */}
            {studyEffort.topConversation && (
              <div className="mt-5 w-full rounded-xl border border-dashed border-[#17264b]/25 bg-[#fcfaf4] p-4">
                <div className="flex items-center justify-between sp-font-mono text-[8.5px] font-bold uppercase tracking-[0.12em] text-[#17264b]/65">
                  <span>Most Active Thread</span>
                  <span>{studyEffort.topConversation.dateLabel}</span>
                </div>
                <div className="sp-font-serif mt-1.5 text-[20px] leading-snug text-[#17264b]">
                  {studyEffort.topConversation.title}
                </div>
                <div className="mt-2 flex items-center gap-3 sp-font-mono text-[9px] font-semibold text-[#3b54d8]">
                  <span>{studyEffort.topConversation.messageCount} MESSAGES</span>
                  <span className="text-[#17264b]/40">·</span>
                  <span>{studyEffort.topConversation.userMessageCount} PROMPTS</span>
                </div>
              </div>
            )}
          </div>

          <p className="sp-font-mono mt-3 text-[8.5px] uppercase tracking-[0.06em] text-[#17264b]/62">
            Student actions &amp; AI tokens tracked separately · Private chats never shared
          </p>
          {!compact && <EdgeMark />}
        </>
      }
    />
  );
};

/* ── CHAPTER 06 — THE PRACTICE GROUND ─────────────────────────────────────── */
export const Ch06PracticeGround: React.FC<{ snapshot: StudentPassportSnapshot; compact?: boolean }> = ({
  snapshot,
  compact,
}) => {
  const { studyEffort, records, creations } = snapshot;

  return (
    <SpreadFrame
      compact={compact}
      leftClass="sp-paper-cream text-[#181a20]"
      rightClass="sp-paper-cream text-[#181a20]"
      left={
        <>
          <div>
            <ChapterTag code="P 06" label="The Practice Ground" />
            <div className="mt-4 flex items-start justify-between">
              <div>
                <div className="sp-font-display text-[76px] leading-[0.86] text-[#181a20]">
                  {creations.quizzesCompleted}
                </div>
                <p className="sp-font-serif text-[24px] leading-tight text-[#181a20]">tests completed.</p>
              </div>
              <div className="rounded-xl bg-[#181a20] px-4 py-3 text-center text-white shadow-md">
                <div className="sp-font-mono text-[8px] uppercase tracking-[0.12em] text-white/65">Best</div>
                <div className="sp-font-display text-[32px] leading-none text-[#c8e558]">
                  {studyEffort.bestAccuracy != null ? `${studyEffort.bestAccuracy}%` : '—'}
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-1.5">
              <span className="sp-font-mono rounded bg-[#3b54d8]/12 px-2 py-0.5 text-[9px] font-bold text-[#2b42b8]">
                {studyEffort.mockTestsCount} MOCKS
              </span>
              <span className="sp-font-mono rounded bg-[#ed6b76]/18 px-2 py-0.5 text-[9px] font-bold text-[#b8323e]">
                {studyEffort.pyqPapersCount} PYQS
              </span>
              <span className="sp-font-mono rounded bg-[#ebcb62]/30 px-2 py-0.5 text-[9px] font-bold text-[#6e500b]">
                {studyEffort.topicQuizzesCount} QUIZZES
              </span>
              <span className="sp-font-mono rounded bg-[#65b99b]/25 px-2 py-0.5 text-[9px] font-bold text-[#185942]">
                {studyEffort.totalQuizMinutes} MIN
              </span>
            </div>

            <div className="mt-4 divide-y divide-[#17264b]/12 border-y border-[#17264b]/12">
              {records.recentTests.length === 0 ? (
                <p className="py-5 text-center sp-font-serif text-[17px] text-[#181a20]/60">
                  No submitted assessments recorded yet.
                </p>
              ) : (
                records.recentTests.slice(0, 4).map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0">
                      <div className="sp-font-sans truncate text-[12px] font-semibold text-[#17264b]">{t.title}</div>
                      <div className="sp-font-mono text-[8.5px] uppercase tracking-[0.06em] text-[#17264b]/55">
                        {t.dateLabel} · {t.totalQuestions} QS
                        {t.score != null && t.maxMarks != null ? ` · ${t.score}/${t.maxMarks}` : ''}
                      </div>
                    </div>
                    <span className="sp-font-display shrink-0 text-[22px] text-[#288463]">
                      {t.accuracy != null ? `${t.accuracy}%` : '—'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between sp-font-mono text-[9px] font-bold uppercase tracking-[0.08em] text-[#17264b]/60">
            <span>{studyEffort.questionsCorrect.toLocaleString()} CORRECT</span>
            <span>AVG {studyEffort.averageAccuracy != null ? `${studyEffort.averageAccuracy}%` : '—'}</span>
          </div>
        </>
      }
      right={
        <>
          <div>
            <div className="flex items-center justify-between">
              <h3 className="sp-font-serif text-[30px] leading-none text-[#181a20]">Doubts cleared</h3>
              <span className="sp-font-mono rounded-full bg-[#65b99b]/25 px-2.5 py-0.5 text-[8.5px] font-bold text-[#185942]">
                {creations.doubtsSolved}/{creations.doubtsSaved} REVIEWED
              </span>
            </div>

            <div className="mt-4 space-y-2.5">
              {records.solvedDoubts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#17264b]/20 p-5 text-center sp-font-serif text-[17px] text-[#181a20]/60">
                  No saved doubts in {snapshot.year} yet.
                </div>
              ) : (
                records.solvedDoubts.slice(0, 4).map((d) => (
                  <div key={d.id} className="rounded-xl border border-[#17264b]/12 bg-[#fcfaf4] p-3">
                    <div className="flex items-start gap-2">
                      <CheckCircle2
                        className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                          d.status === 'reviewed' ? 'text-[#4c9e78]' : 'text-[#ebcb62]'
                        }`}
                      />
                      <div>
                        <p className="sp-font-serif text-[14.5px] leading-snug text-[#17264b]">{d.question}</p>
                        <span className="sp-font-mono mt-1 block text-[8.5px] font-semibold uppercase tracking-[0.06em] text-[#17264b]/64">
                          {d.subject} · {d.status === 'reviewed' ? 'SOLVED' : 'OPEN'} · {d.dateLabel}
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-[#17264b]/12 pt-3 sp-font-mono text-[8.5px] font-semibold text-[#17264b]/68">
            <span>{studyEffort.questionsAttempted.toLocaleString()} QS IN DONE TESTS</span>
            <span>{records.openDoubtsCount} OPEN</span>
          </div>
          {!compact && <EdgeMark />}
        </>
      }
    />
  );
};

/* ── CHAPTER 07 — YOUR PERSONAL KNOWLEDGE LIBRARY ─────────────────────────── */
export const Ch07KnowledgeLibrary: React.FC<{ snapshot: StudentPassportSnapshot; compact?: boolean }> = ({
  snapshot,
  compact,
}) => {
  const { creations, knowledge } = snapshot;
  const stampColors: Record<string, string> = {
    cobalt: '#3b54d8',
    terracotta: '#d96953',
    mustard: '#d9a825',
    sage: '#4c9e78',
    plum: '#7a68b8',
    coral: '#ed6b76',
  };
  const months = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

  return (
    <SpreadFrame
      compact={compact}
      leftClass="bg-[#ebcb62] text-[#1b1a18]"
      rightClass="sp-paper-cream text-[#181a20]"
      overlay={
        !compact ? (
          <motion.div
            initial={{ x: -72, y: 12, rotate: -4, scale: 0.88, opacity: 0 }}
            animate={{ x: 0, y: 0, rotate: 7, scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 165, damping: 16, delay: 0.56 }}
            className="sp-pop-sticker pointer-events-none absolute -right-14 bottom-20 z-30 w-[134px] overflow-hidden rounded-xl border-[3px] border-[#fcfaf4] bg-[#1e356e] text-white shadow-[0_18px_36px_rgba(8,18,14,0.42)]"
          >
            <div className="bg-[#ebcb62] px-2 py-1 text-center sp-font-mono text-[7.5px] font-bold uppercase tracking-[0.08em] text-[#1b1a18]">
              {knowledge.totalTokens > 0 ? knowledge.bookEquivalent.badgeLabel : `${creations.notebooksCount} NOTEBOOKS`}
            </div>
            <div className="flex flex-col items-center justify-center px-2 py-3 text-center">
              <div className="flex items-end gap-1 pb-1">
                <span className="h-5 w-2 rounded-t-[1px] bg-[#ed6b76]" />
                <span className="h-6 w-2 rounded-t-[1px] bg-[#ebcb62]" />
                <span className="h-4 w-2 rounded-t-[1px] bg-[#65b99b]" />
                <span className="h-5 w-2 rounded-t-[1px] bg-[#fcfaf4]" />
              </div>
              <div className="sp-font-display text-[17px] leading-none text-[#fcfaf4]">
                {knowledge.totalTokens > 0
                  ? knowledge.totalTokens >= 1_000_000
                    ? `${(knowledge.totalTokens / 1_000_000).toFixed(1)}M TOKENS`
                    : `${Math.round(knowledge.totalTokens / 1000)}K TOKENS`
                  : `${creations.sourcesCount} SOURCES`}
              </div>
            </div>
          </motion.div>
        ) : undefined
      }
      left={
        <>
          <div>
            <ChapterTag code="P 07" label="Knowledge Library" />
            <div className="sp-font-display mt-5 text-[76px] leading-[0.86] text-[#1b1a18]">
              {knowledge.totalTokens > 0
                ? knowledge.totalTokens >= 1_000_000
                  ? `${(knowledge.totalTokens / 1_000_000).toFixed(1)}M`
                  : `${Math.round(knowledge.totalTokens / 1000)}K`
                : creations.notebooksCount}
            </div>
            <p className="sp-font-serif mt-2 text-[22px] leading-snug text-[#1b1a18]">
              {knowledge.totalTokens > 0
                ? `AI tokens processed${
                    knowledge.tokenSource === 'estimated'
                      ? ' (est.)'
                      : knowledge.tokenSource === 'mixed'
                        ? ' (mixed)'
                        : ''
                  } — enough to fill ${knowledge.bookEquivalent.copies} copies of ${knowledge.bookEquivalent.title}.`
                : 'personal notebooks built in your Sadhya library.'}
            </p>

            {/* Stacked book spine illustration */}
            <div className="mt-5 flex items-end gap-1.5 border-b-2 border-[#1b1a18] pb-2">
              {[40, 50, 36, 46, 54].map((h, i) => (
                <div
                  key={i}
                  className="w-3.5 rounded-t-[2px] bg-[#1b1a18]"
                  style={{ height: `${h}px`, transform: i === 4 ? 'rotate(12deg) translateY(2px)' : undefined }}
                />
              ))}
              <span className="sp-font-mono ml-2 text-[8.5px] font-bold uppercase tracking-[0.08em] text-[#1b1a18]/75">
                {knowledge.bookEquivalent.badgeLabel}
              </span>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-[#1b1a18]/10 p-3">
              <div className="flex items-center gap-1.5 text-[#1b1a18]/70">
                <BookOpen className="h-3.5 w-3.5" />
                <span className="sp-font-mono text-[8px] font-bold uppercase tracking-[0.08em]">Notebooks</span>
              </div>
              <div className="sp-font-display mt-1 text-[34px] leading-none">{creations.notebooksCount}</div>
            </div>
            <div className="rounded-xl bg-[#1b1a18]/10 p-3">
              <div className="flex items-center gap-1.5 text-[#1b1a18]/70">
                <Layers className="h-3.5 w-3.5" />
                <span className="sp-font-mono text-[8px] font-bold uppercase tracking-[0.08em]">Sources</span>
              </div>
              <div className="sp-font-display mt-1 text-[34px] leading-none">{creations.sourcesCount}</div>
            </div>
          </div>
        </>
      }
      right={
        <>
          <div>
            <h3 className="sp-font-serif text-[28px] leading-tight text-[#181a20]">
              Tools you picked up.
            </h3>
            <p className="sp-font-mono mt-0.5 text-[8.5px] font-semibold uppercase tracking-[0.1em] text-[#17264b]/55">
              And when you first tried each one
            </p>

            <div className="mt-4 flex justify-between border-b border-[#17264b]/15 pb-1 sp-font-mono text-[8px] font-bold text-[#17264b]/55">
              {months.map((m, i) => (
                <span key={i}>{m}</span>
              ))}
            </div>

            <div className="mt-4 space-y-4">
              {knowledge.milestones.length === 0 ? (
                <p className="py-6 text-center sp-font-serif text-[17px] text-[#181a20]/60">
                  Start using notebooks, tests, and podcasts to fill your timeline.
                </p>
              ) : (
                knowledge.milestones.map((ms) => {
                  const leftPct = Math.round((ms.firstMonth / 12) * 76);
                  return (
                    <div key={ms.id} className="relative flex h-12 items-center">
                      <div
                        className="absolute h-4 rounded-r-full bg-[#ebcb62]/85"
                        style={{ left: `${leftPct}%`, right: 0 }}
                      />
                      <div
                        className="relative z-10 flex flex-col items-center justify-center rounded border-2 border-[#fcfaf4] px-2.5 py-1.5 text-white shadow-md"
                        style={{ marginLeft: `${leftPct}%`, backgroundColor: stampColors[ms.color] || '#3b54d8' }}
                      >
                        <span className="sp-font-mono text-[7px] font-semibold opacity-85">{ms.firstDateLabel}</span>
                        <span className="sp-font-mono text-[8.5px] font-bold leading-tight">{ms.shortLabel}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <p className="sp-font-mono mt-4 text-[8.5px] uppercase tracking-[0.06em] text-[#17264b]/66">
            AI Tokens: {knowledge.tokenSource === 'none' ? 'UNAVAILABLE' : knowledge.tokenSource.toUpperCase()}
            {knowledge.costRecordsTruncated ? ' (CAP 1,000)' : ''} · Created items only
          </p>
          {!compact && <EdgeMark />}
        </>
      }
    />
  );
};
