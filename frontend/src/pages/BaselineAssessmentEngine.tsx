import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Loader2 } from 'lucide-react';
import { useCompanionPlace } from '../lib/companion/pair/place';
import { useAuth } from '../lib/AuthContext';
import { useSeo } from '../lib/useSeo';
import { useBaselinePlan } from '../hooks/api/useBaseline';
import { BaselineError, baselineAssessmentApi, type AnswerConfidence, type BaselineAnswer, type BaselinePlan, type BaselineTurn } from '../lib/api/studentDigitalTwin';
import { sendRealNotification } from '../lib/api/realtimeNotifications';
import { markOnboardingSkipped } from '../lib/authFlow';
import { BrandMark } from '../components/auth/AuthShell';
import { QuestionText } from '../components/assessment/QuestionText';
import { LEVELS } from '../lib/onboardingOptions';
import { cn } from '../lib/utils';

/**
 * The starting check: an introduction, then one question at a time, then the report.
 *
 * The server holds the answers, picks each question from the ones before it and saves every answer as
 * it arrives. This page only shows the current question, so closing the tab loses nothing.
 */

const CONFIDENCE: Array<{ value: AnswerConfidence; label: string }> = [
  { value: 'very_confident', label: 'Certain' }, { value: 'confident', label: 'Fairly sure' }, { value: 'not_sure', label: 'Not sure' }, { value: 'guess', label: 'Guessing' },
];

type Failure = { message: string; retry: () => void };

export default function BaselineAssessmentEngine() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const plan = useBaselinePlan();
  const [turn, setTurn] = useState<BaselineTurn | null>(null);
  const [waiting, setWaiting] = useState<'question' | 'marking' | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const uid = user?.uid;
  useSeo({ title: 'Starting check | Sadhya', description: 'A short check that finds where to begin.' });

  const take = (t: BaselineTurn) => {
    setTurn(t);
    setWaiting(null);
    if (t.status === 'finished') void finish();
    else if (t.status === 'completed') navigate('/baseline-assessment/report', { replace: true });
  };

  const fail = (e: unknown, again: () => void) => {
    setWaiting(null);
    // With a code, the server answered: ask it where things stand. Without one, the request was lost, so send it again.
    const known = e instanceof BaselineError && e.code;
    setFailure({ message: e instanceof Error ? e.message : 'Something went wrong. Please try again.', retry: known && known !== 'PROCESSING' ? () => void start() : again });
  };

  const start = async () => {
    if (!uid) return;
    setFailure(null);
    setWaiting('question');
    try { take(await baselineAssessmentApi.startOrResume(uid)); } catch (e) { fail(e, () => void start()); }
  };

  const answer = async (a: BaselineAnswer) => {
    if (!uid) return;
    setFailure(null);
    setWaiting('question');
    try { take(await baselineAssessmentApi.answer(uid, a)); } catch (e) { fail(e, () => void answer(a)); }
  };

  const finish = async () => {
    if (!uid) return;
    setFailure(null);
    setWaiting('marking');
    try {
      const report = await baselineAssessmentApi.submit(uid);
      queryClient.setQueryData(['baselineReport', uid], report);
      // Everything that reads the result: profile, stats, dashboard, plan.
      void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'baselineReport' && q.queryKey.includes(uid) });
      sendRealNotification({
        userId: uid, type: 'assessment', category: 'ai',
        // One per result, so a retake is announced too.
        dedupeKey: `baseline-${report.completedAt ?? 'complete'}`, title: 'Your starting check is marked', body: 'See what to work on first.',
        actionUrl: '/baseline-assessment/report', actions: ['See the report'], priority: 'high',
      }).catch(() => {});
      navigate('/baseline-assessment/report', { replace: true });
    } catch (e) { fail(e, () => void finish()); }
  };

  const later = () => {
    markOnboardingSkipped(uid);
    navigate('/dashboard', { replace: true });
  };

  if (failure) {
    return (
      <Page>
        <h1 className={TITLE}>That didn&rsquo;t go through</h1>
        <p className={LEAD} role="alert">{failure.message}</p>
        <p className={cn(LEAD, 'mt-2')}>{turn?.answered ? `Your ${turn.answered} earlier ${turn.answered === 1 ? 'answer is' : 'answers are'} saved.` : 'We don’t fill the gap with general questions, because the result would tell you nothing about your exam.'}</p>
        <Actions><Primary onClick={failure.retry}>Try again</Primary><Quiet onClick={later}>Come back later</Quiet></Actions>
      </Page>
    );
  }
  if (waiting === 'marking') return <Page><Waiting>Marking your answers</Waiting></Page>;
  if (turn?.question) return <Asking key={turn.question.id} turn={turn} loading={waiting === 'question'} onAnswer={(a) => void answer(a)} onLater={later} />;
  if (waiting === 'question' || turn) {
    return (
      <Page>
        <Waiting>Preparing your questions</Waiting>
        <p className={LEAD}>The first one usually takes under a minute. Every question is solved a second time, without seeing its answer key, before it reaches you.</p>
      </Page>
    );
  }
  if (plan.isError) {
    return (
      <Page>
        <h1 className={TITLE}>We couldn&rsquo;t load your check</h1>
        <p className={LEAD}>Check your connection and try again.</p>
        <Actions><Primary onClick={() => void plan.refetch()}>Try again</Primary><Quiet onClick={later}>Go to dashboard</Quiet></Actions>
      </Page>
    );
  }
  if (!plan.data || (plan.isFetching && plan.data.status === 'completed')) return <Page><Waiting>Loading</Waiting></Page>;
  if (plan.data.status === 'completed') return <Navigate to="/baseline-assessment/report" replace />;
  if (plan.data.status === 'needs_details') {
    return (
      <Page>
        <h1 className={TITLE}>One thing before we start</h1>
        <p className={LEAD}>{plan.data.reason}</p>
        <Actions><PrimaryLink to="/onboarding?edit=1">Complete your setup</PrimaryLink><Quiet onClick={later}>Go to dashboard</Quiet></Actions>
      </Page>
    );
  }
  if (plan.data.status === 'unavailable') {
    return (
      <Page>
        <h1 className={TITLE}>You&rsquo;re all set</h1>
        <p className={LEAD}>There is no starting check for {plan.data.examName ?? 'this goal'}. {plan.data.reason}</p>
        <Actions><PrimaryLink to="/dashboard">Go to dashboard</PrimaryLink></Actions>
      </Page>
    );
  }
  return <Intro plan={plan.data as Extract<BaselinePlan, { status: 'ready' | 'in_progress' }>} onStart={() => void start()} onLater={later} />;
}

// ─── Before it starts ────────────────────────────────────────────────────────

function Intro({ plan, onStart, onLater }: { plan: Extract<BaselinePlan, { status: 'ready' | 'in_progress' }>; onStart: () => void; onLater: () => void }) {
  const level = LEVELS.find((l) => l.value === plan.selfReportedLevel)?.label.toLowerCase();
  const left = plan.totalQuestions - plan.answered;
  const facts: Array<[string, ReactNode]> = [
    ['What it is for', 'It finds where to begin, so your plan starts with what you need. It is not an exam. There are no marks to pass and no rank.'],
    ['What it covers', <>
      <ul className="space-y-1">{plan.subjects.map((s) => <li key={s.id} className="flex justify-between gap-6"><span>{s.name}</span><span className="tabular-nums text-slate-500 dark:text-gray-400">{s.count} questions</span></li>)}</ul>
      {plan.notCovered.map((n) => <p key={n.name} className="mt-2 text-slate-500 dark:text-gray-400">{n.name} is left out. {n.reason}</p>)}
    </>],
    ['Where questions come from', `${plan.usesPastPapers ? 'Past papers where we have ones we trust, and AI-written questions for the rest.' : 'They are written by AI for this syllabus, because we have no past papers for it that we trust enough.'} Each one is solved twice to check its answer, and labelled with its source.`],
    ['How it adapts', `${level ? `You said you are ${/^[aeiou]/.test(level) ? 'an' : 'a'} ${level === 'intermediate' ? 'intermediate learner' : level === 'advanced' ? 'advanced learner' : level}, so it starts there.` : 'It starts in the middle.'} A right answer brings a harder question, a wrong one an easier question.`],
    ['Time', 'There is no limit. Each answer is saved as you go, so you can stop and come back.'],
    ['What happens next', `You get a report by subject and topic, and your tutor, practice and plan use it. ${plan.totalQuestions} questions can’t cover a whole syllabus, so the report says how sure it is.`],
  ];
  return (
    <Page wide>
      <h1 className={TITLE}>{plan.answered ? 'Pick up where you left off' : 'A short check to find your starting point'}</h1>
      <p className={LEAD}>
        {plan.examName}{plan.examDetail && `, ${plan.examDetail}`}. {plan.answered ? `${plan.answered} of ${plan.totalQuestions} answered, ${left} to go.` : `${plan.totalQuestions} questions, one at a time.`}
      </p>
      <Actions><Primary onClick={onStart}>{plan.answered ? 'Continue' : 'Start'}</Primary><Quiet onClick={onLater}>Do it later</Quiet></Actions>
      <dl className="mt-11 border-t border-slate-200 dark:border-white/10 divide-y divide-slate-200 dark:divide-white/10">
        {facts.map(([term, text]) => (
          <div key={term} className="py-4 grid sm:grid-cols-[190px_minmax(0,1fr)] gap-x-8 gap-y-1">
            <dt className="text-[14.5px] font-semibold">{term}</dt>
            <dd className="text-[14.5px] leading-relaxed text-slate-700 dark:text-gray-300">{text}</dd>
          </div>
        ))}
      </dl>
      {plan.syllabusNote && <p className="mt-4 text-[13px] leading-relaxed text-slate-500 dark:text-gray-400">{plan.syllabusNote}</p>}
    </Page>
  );
}

// ─── One question ────────────────────────────────────────────────────────────

function Asking({ turn, loading, onAnswer, onLater }: { turn: BaselineTurn; loading: boolean; onAnswer: (a: BaselineAnswer) => void; onLater: () => void }) {
  const q = turn.question!;
  useCompanionPlace('baseline_question');
  const [picked, setPicked] = useState<string | null>(null);
  const [confidence, setConfidence] = useState<AnswerConfidence | null>(null);
  const shownAt = useRef(Date.now());
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); window.scrollTo({ top: 0 }); }, []);

  const send = (a: Partial<BaselineAnswer>) => onAnswer({ questionId: q.id, timeTakenSeconds: Math.max(1, Math.round((Date.now() - shownAt.current) / 1000)), ...a });

  return (
    <div className="min-h-screen bg-white dark:bg-[#0b0b0c] text-slate-900 dark:text-white antialiased flex flex-col">
      <header className="border-b border-slate-100 dark:border-white/[0.07]">
        <div className="max-w-[760px] mx-auto px-5 sm:px-8 h-14 flex items-center justify-between gap-4 text-[13.5px]">
          <span className="font-semibold truncate">{turn.examName} starting check</span>
          <button type="button" onClick={onLater} className="shrink-0 font-medium text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white transition-colors">Save and leave</button>
        </div>
        <div className="h-[3px] bg-slate-100 dark:bg-white/[0.07]" role="progressbar" aria-label="Questions answered" aria-valuemin={0} aria-valuemax={turn.total} aria-valuenow={turn.answered}>
          <div className="h-full bg-[#c8e558] transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${(turn.answered / Math.max(1, turn.total)) * 100}%` }} />
        </div>
      </header>

      <main className="flex-1 w-full max-w-[760px] mx-auto px-5 sm:px-8 pt-8 sm:pt-12 flex flex-col">
        <p className="text-[13.5px] text-slate-500 dark:text-gray-400">
          <span className="font-semibold text-slate-900 dark:text-white tabular-nums">Question {turn.answered + 1} of {turn.total}</span>
          <span className="mx-2" aria-hidden>·</span>{q.subject}<span className="mx-2" aria-hidden>·</span>{q.difficulty}
        </p>
        <h1 ref={heading} tabIndex={-1} className="mt-4 text-[18px] sm:text-[20px] leading-[1.6] font-medium outline-none select-text"><QuestionText text={q.question} /></h1>

        <fieldset className="mt-7" disabled={loading}>
          <legend className="sr-only">Choose one answer</legend>
          <div className="space-y-2.5">
            {q.options.map((opt, i) => (
              <label
                key={i}
                className={cn(
                  'flex items-start gap-3.5 px-4 py-3.5 rounded-xl border cursor-pointer transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#8FAE2B] dark:has-[:focus-visible]:ring-[#c8e558]',
                  picked === opt ? 'border-[#a9c53d] dark:border-[#c8e558] bg-[#c8e558]/[0.16] dark:bg-[#c8e558]/[0.09]' : 'border-slate-200 dark:border-white/10 hover:border-slate-400 dark:hover:border-white/25',
                )}
              >
                <input type="radio" name="answer" className="sr-only" checked={picked === opt} onChange={() => setPicked(opt)} />
                <span aria-hidden className={cn('w-5 text-[15px] leading-relaxed font-semibold', picked === opt ? 'text-slate-900 dark:text-[#c8e558]' : 'text-slate-400 dark:text-gray-500')}>{String.fromCharCode(65 + i)}</span>
                <span className="min-w-0 flex-1 text-[15.5px] leading-relaxed text-slate-800 dark:text-gray-100"><QuestionText text={opt} /></span>
              </label>
            ))}
          </div>
        </fieldset>

        {picked !== null && (
          <fieldset className="mt-7" disabled={loading}>
            <legend className="text-[14px] text-slate-600 dark:text-gray-300">How sure are you? <span className="text-slate-500 dark:text-gray-400">Optional. A lucky guess then counts for less.</span></legend>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {CONFIDENCE.map((c) => (
                <button
                  key={c.value} type="button" aria-pressed={confidence === c.value} onClick={() => setConfidence(confidence === c.value ? null : c.value)}
                  className={cn('h-10 px-3.5 rounded-xl border text-[13.5px] font-medium transition-colors', confidence === c.value ? 'border-[#a9c53d] dark:border-[#c8e558] bg-[#c8e558]/[0.16] dark:bg-[#c8e558]/[0.09]' : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-gray-300 hover:border-slate-400 dark:hover:border-white/25')}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <p className="mt-7 text-[12.5px] text-slate-500 dark:text-gray-400">{q.sourceLabel}</p>

        <div className="sticky bottom-0 mt-auto -mx-5 sm:mx-0 px-5 sm:px-0 py-4 bg-white/95 dark:bg-[#0b0b0c]/95 border-t border-slate-100 dark:border-white/[0.07] flex items-center justify-between gap-3">
          <button type="button" disabled={loading} onClick={() => send({ dontKnow: true })} className="h-11 pr-3 text-[14px] font-medium text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-50 transition-colors">I don&rsquo;t know this yet</button>
          <Primary busy={loading} disabled={picked === null || loading} onClick={() => send({ userAnswer: picked!, confidence: confidence ?? undefined })}>{loading ? 'Next question' : 'Save and continue'}</Primary>
        </div>
      </main>
    </div>
  );
}

// ─── Pieces ──────────────────────────────────────────────────────────────────

const TITLE = 'text-[27px] sm:text-[34px] leading-[1.16] font-semibold tracking-[-0.03em]';
const LEAD = 'mt-3 text-[15.5px] leading-relaxed text-slate-600 dark:text-gray-400 max-w-[36rem]';
const PRIMARY = 'inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-[#c8e558] hover:bg-[#bcd94c] active:bg-[#b0cd40] disabled:opacity-45 text-slate-900 text-[14.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#8FAE2B] dark:focus-visible:ring-offset-[#0b0b0c]';

function Page({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className="min-h-screen bg-white dark:bg-[#0b0b0c] text-slate-900 dark:text-white antialiased">
      <div className="max-w-[760px] mx-auto px-5 sm:px-8 pt-6 pb-16">
        <BrandMark size={24} />
        <main className={wide ? 'pt-12 sm:pt-16' : 'pt-[16vh]'}>{children}</main>
      </div>
    </div>
  );
}

const Actions = ({ children }: { children: ReactNode }) => <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">{children}</div>;
const Waiting = ({ children }: { children: ReactNode }) => <h1 role="status" className="inline-flex items-center gap-3 text-[20px] font-semibold tracking-[-0.02em]"><Loader2 className="w-5 h-5 animate-spin text-slate-400" aria-hidden />{children}</h1>;
const PrimaryLink = ({ to, children }: { to: string; children: ReactNode }) => <Link to={to} className={PRIMARY}>{children}<ArrowRight className="w-4 h-4" strokeWidth={2.25} aria-hidden /></Link>;
const Quiet = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => <button type="button" onClick={onClick} className="h-11 text-[14.5px] font-medium text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white transition-colors">{children}</button>;

function Primary({ onClick, children, disabled, busy }: { onClick: () => void; children: ReactNode; disabled?: boolean; busy?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={PRIMARY}>
      {children}
      {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <ArrowRight className="w-4 h-4" strokeWidth={2.25} aria-hidden />}
    </button>
  );
}
