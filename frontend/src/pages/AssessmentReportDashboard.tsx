import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Check, Loader2, Minus, X } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../lib/AuthContext';
import { useSeo } from '../lib/useSeo';
import { useBaselineReport } from '../hooks/api/useBaseline';
import { baselineAssessmentApi, type Band, type BaselineAnalysis, type BaselineReport, type Evidence } from '../lib/api/studentDigitalTwin';
import { QuestionText } from '../components/assessment/QuestionText';
import { ONBOARDING_COMPLETED_KEY } from '../lib/authFlow';
import { LEVELS } from '../lib/onboardingOptions';
import { cn } from '../lib/utils';

/**
 * The starting check's result. Every number is counted from the student's own answers. What they said
 * about themselves, what the answers suggest, and how sure we are stay three separate things.
 */

const BAND: Record<Band, { name: string; sentence: string }> = {
  foundation: { name: 'Building foundations', sentence: 'Start with the basics. The easier questions still need work.' },
  developing: { name: 'Developing', sentence: 'The basics are coming together. Harder questions need practice.' },
  strong: { name: 'Strong', sentence: 'You handled the hard questions. Keep them sharp and look for gaps.' },
};
const SURE: Record<Evidence, string> = { low: 'an early hint', moderate: 'a fair indication', high: 'a good indication' };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export default function AssessmentReportDashboard() {
  const { data, isLoading, isError, refetch } = useBaselineReport();
  useSeo({ title: 'Your starting point | Sadhya', description: 'What your starting check showed and what to do first.' });

  if (isLoading) return <Page><p role="status" className="inline-flex items-center gap-2.5 text-[15px] text-slate-500 dark:text-gray-400"><Loader2 className="w-4 h-4 animate-spin" aria-hidden />Loading your report</p></Page>;
  if (isError) return <Page><Title>We couldn&rsquo;t load your report</Title><Lead>Your result is saved. Check your connection and try again.</Lead><div className="mt-6"><button type="button" onClick={() => void refetch()} className={PRIMARY}>Try again</button></div></Page>;
  if (!data) {
    return (
      <Page>
        <Title>No starting check yet</Title>
        <Lead>Take the short check and this page will show where to begin, subject by subject.</Lead>
        <div className="mt-6 flex flex-wrap items-center gap-5"><Link to="/baseline-assessment" className={PRIMARY}>Take the check<ArrowRight className="w-4 h-4" aria-hidden /></Link><Link to="/dashboard" className={QUIET}>Go to dashboard</Link></div>
      </Page>
    );
  }
  if (!data.analysis) {
    return (
      <Page>
        <Title>Your earlier check</Title>
        <Lead>You finished this before we changed how the check works. It asked every student the same kind of questions, so it can&rsquo;t tell us your level by topic. A new one can.</Lead>
        <Finish retakeLabel="Take the new check" />
      </Page>
    );
  }
  return <Result report={data} a={data.analysis} />;
}

function Result({ report, a }: { report: BaselineReport; a: BaselineAnalysis }) {
  const said = LEVELS.find((l) => l.value === a.selfReportedLevel)?.label;
  const by = (status: string) => a.topics.filter((t) => t.status === status);
  const untested = by('untested');
  const single = by('one_answer');

  return (
    <Page>
      <p className="text-[14px] text-slate-500 dark:text-gray-400">{report.examName}{report.examDetail && `, ${report.examDetail}`}</p>
      <Title>{a.assessedLevel ? BAND[a.assessedLevel].name : 'Not enough answers to say yet'}</Title>
      <Lead>
        {a.assessedLevel ? `${BAND[a.assessedLevel].sentence} This is ${SURE[a.evidence]}, from ${plural(a.asked, 'question')}.` : `You answered ${plural(a.asked, 'question')}. That is too few to judge a level.`}
      </Lead>

      <dl className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-y-6 border-y border-slate-200 dark:border-white/10 py-5">
        <Fact term="Right" value={`${a.correct} of ${a.attempted}`} />
        <Fact term="Wrong" value={String(a.incorrect)} />
        <Fact term="Didn’t know yet" value={String(a.dontKnow)} />
        <Fact term="You said" value={said ?? 'Not given'} />
      </dl>
      {said && a.assessedLevel && <p className="mt-3 text-[13.5px] leading-relaxed text-slate-500 dark:text-gray-400">&ldquo;{said}&rdquo; is your own view and stays in your profile. The result above comes only from your answers.</p>}

      <Section title="What to do first">
        {a.priorities.length ? (
          <ol className="divide-y divide-slate-200 dark:divide-white/10">
            {a.priorities.slice(0, 5).map((p, i) => (
              <li key={`${p.subject}-${p.topic}`} className="py-3.5 flex flex-wrap items-center gap-x-4 gap-y-2">
                <span className="w-5 text-[15px] font-semibold tabular-nums text-slate-400 dark:text-gray-500">{i + 1}</span>
                <div className="min-w-0 flex-1 basis-[220px]">
                  <p className="text-[15.5px] font-semibold">{p.topic}</p>
                  <p className="text-[13.5px] text-slate-500 dark:text-gray-400">{p.subject}. {p.reason}{p.kind === 'check' ? ', so check it once more' : ''}.</p>
                </div>
                <Link to={`/chat?prompt=${encodeURIComponent(`Teach me ${p.topic} (${p.subject}) for ${report.examName}, then give me two practice questions.`)}`} className={cn(QUIET, 'ml-9 sm:ml-0 inline-flex items-center gap-1.5')}>
                  Learn this<ArrowRight className="w-3.5 h-3.5" aria-hidden />
                </Link>
              </li>
            ))}
          </ol>
        ) : <p className="text-[15px] leading-relaxed text-slate-600 dark:text-gray-300">You missed nothing in this check. The topics it didn&rsquo;t reach, below, are the best place to look next.</p>}
      </Section>

      <Section title="By subject">
        <ul className="space-y-5">
          {a.subjects.map((s) => (
            <li key={s.subjectId}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-6">
                <h3 className="text-[15.5px] font-semibold">{s.subject}</h3>
                <p className="text-[14px] text-slate-600 dark:text-gray-300">{s.band ? BAND[s.band].name : s.asked ? 'Too few answers to say' : 'Not tested'}</p>
              </div>
              {s.asked > 0 && (
                <>
                  <div className="mt-2 flex gap-1" role="img" aria-label={`${s.correct} right, ${s.incorrect} wrong, ${s.dontKnow} not known`}>
                    {[...Array(s.correct).fill('r'), ...Array(s.incorrect).fill('w'), ...Array(s.dontKnow).fill('d')].map((k, i) => (
                      <span key={i} className={cn('h-2 flex-1 max-w-10 rounded-sm', k === 'r' ? 'bg-[#a9c53d] dark:bg-[#c8e558]' : k === 'w' ? 'bg-slate-400 dark:bg-white/35' : 'border border-slate-300 dark:border-white/25')} />
                    ))}
                  </div>
                  <p className="mt-1.5 text-[13px] text-slate-500 dark:text-gray-400">{s.correct} right, {s.incorrect} wrong{s.dontKnow ? `, ${s.dontKnow} not known yet` : ''}. {s.band ? `This is ${SURE[s.evidence]}.` : ''}</p>
                </>
              )}
            </li>
          ))}
        </ul>
        {report.notCovered?.map((n) => <p key={n.name} className="mt-4 text-[13.5px] leading-relaxed text-slate-500 dark:text-gray-400">{n.name} was not tested. {n.reason}</p>)}
      </Section>

      <Section title="By difficulty">
        <dl className="grid grid-cols-3">
          {a.difficulty.map((d) => <Fact key={d.level} term={d.level} value={d.attempted ? `${d.correct} of ${d.attempted}` : 'None'} />)}
        </dl>
        <p className="mt-3 text-[13.5px] leading-relaxed text-slate-500 dark:text-gray-400">Questions got harder after right answers, so your total right is not a mark to compare with anyone else&rsquo;s.</p>
      </Section>

      <Section title="By topic">
        <div className="space-y-5">
          <TopicLine label="Strong" topics={by('strong')} empty="None yet. A topic needs two right answers, and not only easy ones." />
          <TopicLine label="Developing" topics={by('developing')} />
          <TopicLine label="Needs work" topics={by('weak')} />
          <TopicLine label="Asked once" topics={single} note="One answer can’t show whether you know a topic." mark />
          {untested.length > 0 && (
            <details className="group">
              <summary className="cursor-pointer text-[14px] font-medium text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white">{plural(untested.length, 'topic')} not tested</summary>
              <p className="mt-2 text-[14px] leading-relaxed text-slate-500 dark:text-gray-400">{untested.map((t) => t.topic).join(', ')}</p>
            </details>
          )}
        </div>
      </Section>

      {Boolean(report.review?.length) && <Section title="Your answers"><Review review={report.review!} /></Section>}
      <Finish retakeLabel="Take it again" />
    </Page>
  );
}

function TopicLine({ label, topics, empty, note, mark }: { label: string; topics: BaselineAnalysis['topics']; empty?: string; note?: string; mark?: boolean }) {
  if (!topics.length && !empty) return null;
  return (
    <div>
      <h3 className="text-[14px] font-semibold">{label}</h3>
      {topics.length ? (
        <ul className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1.5 text-[14.5px] text-slate-700 dark:text-gray-200">
          {topics.map((t) => (
            <li key={`${t.subjectId}-${t.topic}`} className="inline-flex items-center gap-1.5">
              {mark && (t.lastCorrect ? <Check className="w-3.5 h-3.5 text-[#7f9a24] dark:text-[#c8e558]" aria-label="Right:" /> : <X className="w-3.5 h-3.5 text-slate-400" aria-label="Missed:" />)}
              {t.topic}
            </li>
          ))}
        </ul>
      ) : <p className="mt-1 text-[14px] text-slate-500 dark:text-gray-400">{empty}</p>}
      {note && topics.length > 0 && <p className="mt-1.5 text-[13px] text-slate-500 dark:text-gray-400">{note}</p>}
    </div>
  );
}

function Review({ review }: { review: NonNullable<BaselineReport['review']> }) {
  const [missedOnly, setMissedOnly] = useState(false);
  const missed = review.filter((r) => !r.correct).length;
  return (
    <>
      {missed > 0 && missed < review.length && (
        <label className="mb-3 inline-flex items-center gap-2.5 text-[14px] text-slate-600 dark:text-gray-300 cursor-pointer">
          <input type="checkbox" checked={missedOnly} onChange={(e) => setMissedOnly(e.target.checked)} className="w-4 h-4 accent-[#8FAE2B]" />Show only the {missed} I missed
        </label>
      )}
      <ol className="border-t border-slate-200 dark:border-white/10 divide-y divide-slate-200 dark:divide-white/10">
        {review.map((r, i) => (missedOnly && r.correct ? null : (
          <li key={r.id}>
            <details className="group py-3.5">
              <summary className="list-none cursor-pointer flex items-start gap-3">
                <span className="mt-1 shrink-0">
                  {r.correct ? <Check className="w-4 h-4 text-[#7f9a24] dark:text-[#c8e558]" aria-label="Right" /> : r.dontKnow ? <Minus className="w-4 h-4 text-slate-400" aria-label="Not known" /> : <X className="w-4 h-4 text-slate-500 dark:text-gray-400" aria-label="Wrong" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] leading-relaxed line-clamp-2 group-open:line-clamp-none"><span className="tabular-nums text-slate-400 dark:text-gray-500">{i + 1}. </span><QuestionText text={r.question} /></span>
                  <span className="block mt-0.5 text-[13px] text-slate-500 dark:text-gray-400">{r.topic}, {r.difficulty.toLowerCase()}</span>
                </span>
              </summary>
              <div className="mt-3 pl-7 space-y-2 text-[14.5px] leading-relaxed">
                {!r.correct && <p className="text-slate-600 dark:text-gray-300">Your answer: {r.dontKnow || r.yourAnswer == null ? 'you didn’t know this yet' : <QuestionText text={r.yourAnswer} />}</p>}
                <p className="font-medium">Correct answer: <QuestionText text={r.correctAnswer} /></p>
                {r.explanation && <p className="text-slate-600 dark:text-gray-300"><QuestionText text={r.explanation} /></p>}
                <p className="text-[12.5px] text-slate-500 dark:text-gray-400">{r.sourceLabel}</p>
              </div>
            </details>
          </li>
        )))}
      </ol>
    </>
  );
}

function Finish({ retakeLabel }: { retakeLabel: string }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [state, setState] = useState<{ busy?: boolean; error?: string }>({});
  const retake = async () => {
    if (!user) return;
    setState({ busy: true });
    try {
      await baselineAssessmentApi.reset(user.uid);
      queryClient.removeQueries({ queryKey: ['baselineReport', user.uid] });
      queryClient.removeQueries({ queryKey: ['baselinePlan', user.uid] });
      navigate('/baseline-assessment');
    } catch (e) { setState({ error: e instanceof Error ? e.message : 'That didn’t work. Please try again.' }); }
  };
  return (
    <div className="mt-12 border-t border-slate-200 dark:border-white/10 pt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
      <button type="button" onClick={() => { sessionStorage.setItem(ONBOARDING_COMPLETED_KEY, 'true'); navigate('/dashboard'); }} className={PRIMARY}>Go to dashboard<ArrowRight className="w-4 h-4" aria-hidden /></button>
      <button type="button" disabled={state.busy} onClick={() => void retake()} className={QUIET}>{state.busy ? 'Setting up' : retakeLabel}</button>
      {state.error && <p role="alert" className="text-[14px] text-rose-600 dark:text-rose-400">{state.error}</p>}
    </div>
  );
}

const PRIMARY = 'inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-[#c8e558] hover:bg-[#bcd94c] active:bg-[#b0cd40] text-slate-900 text-[14.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#8FAE2B]';
const QUIET = 'text-[14.5px] font-medium text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white underline underline-offset-4 decoration-slate-300 dark:decoration-white/25 transition-colors';
const Title = ({ children }: { children: ReactNode }) => <h1 className="mt-1.5 text-[30px] sm:text-[40px] leading-[1.12] font-semibold tracking-[-0.035em]">{children}</h1>;
const Lead = ({ children }: { children: ReactNode }) => <p className="mt-3 max-w-[36rem] text-[16px] leading-relaxed text-slate-600 dark:text-gray-300">{children}</p>;
const Fact = ({ term, value }: { term: string; value: string }) => <div><dt className="text-[13px] text-slate-500 dark:text-gray-400">{term}</dt><dd className="mt-0.5 text-[19px] font-semibold tracking-[-0.02em] tabular-nums">{value}</dd></div>;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="mt-12"><h2 className="text-[20px] font-semibold tracking-[-0.02em]">{title}</h2><div className="mt-4">{children}</div></section>;
}

function Page({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen w-full bg-white dark:bg-[#0b0b0c] text-slate-900 dark:text-white antialiased">
      <main className="max-w-[760px] mx-auto px-5 sm:px-8 py-10 sm:py-16">{children}</main>
    </div>
  );
}
