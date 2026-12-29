import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { AlertCircle, ArrowLeft, ArrowRight, Check, Loader2 } from 'lucide-react';
import { useFormSignal } from '../hooks/companion/useFormSignal';
import { emitCompanion } from '../lib/companion/events';
import { useAuth } from '../lib/AuthContext';
import { useProfile } from '../hooks/api/useProfile';
import { useExamDraft } from '../hooks/useExamDraft';
import { BrandMark } from '../components/auth/AuthShell';
import { ExamPattern, ExamPicker, LevelPicker, PreferenceFields, StructureFields, SubjectPicker, TargetFields } from '../components/onboarding/ExamFields';
import { sendRealNotification } from '../lib/api/realtimeNotifications';
import { studentGoalApi } from '../lib/api/studentGoal';
import { clearOnboardingSkipped, isOnboardingComplete, markOnboardingSkipped, ONBOARDING_COMPLETED_KEY } from '../lib/authFlow';
import { selectionSummary, structureProblem, subjectProblem, targetProblem, targetText, type ExamConfig, type ExamSummary } from '../lib/examConfig';
import { LEARNING_STYLES, LEVELS, STUDY_TIMES, type LearningProfile } from '../lib/onboardingOptions';
import { cn } from '../lib/utils';

/**
 * Student onboarding: the exam, then only the questions that exam needs. Every exam-specific question
 * comes from the server's exam configuration through useExamDraft and ExamFields.
 *
 * The look is the landing page's and AuthShell's: lime #c8e558 is the only accent, labels on it are
 * slate-900 (white on it is about 1.7:1), hairline borders, one easing curve.
 */

const ACCENT = '#c8e558';
const EASE = [0.16, 1, 0.3, 1] as const;

type StepKey = 'exam' | 'details' | 'subjects' | 'level' | 'target' | 'preferences';
const STEP_NAMES: Record<StepKey, string> = { exam: 'Exam', details: 'Your paper', subjects: 'Subjects', level: 'Level', target: 'Target', preferences: 'Preferences' };

/** The steps an exam needs. Before one is chosen, the usual ones, so the outline doesn't jump about. */
function stepsFor(config: ExamConfig | undefined): StepKey[] {
  if (!config) return ['exam', 'subjects', 'level', 'target', 'preferences'];
  const steps: StepKey[] = ['exam'];
  if (config.structure.fields.length) steps.push('details');
  if (config.subjects.length) steps.push('subjects');
  steps.push('level');
  if (config.onboarding.showTargetSelection && config.target.kinds.length) steps.push('target');
  steps.push('preferences');
  return steps;
}

const stepMemory = (uid?: string) => `sadhya_onboarding_step_${uid ?? 'anon'}`;
const messageOf = (e: any) => e?.response?.data?.error || 'We couldn’t save that. Check your connection and try again.';

export default function Onboarding() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isEditMode = searchParams.get('edit') === '1';
  const { user } = useAuth();
  const { profile: saved, isError: profileFailed, refetch, updateProfile } = useProfile();
  const reduced = useReducedMotion();
  const exam = useExamDraft(saved);
  const { draft, config } = exam;

  const [step, setStep] = useState<StepKey>('exam');
  const [furthest, setFurthest] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const [busy, setBusy] = useState(false);
  useFormSignal(error);
  const heading = useRef<HTMLHeadingElement>(null);
  const restored = useRef(false);
  /** Saves run one after another, so an older answer can never land on top of a newer one. */
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const steps = stepsFor(config);
  const index = Math.max(0, steps.indexOf(step));
  const firstName = (user?.displayName || '').trim().split(' ')[0];

  // Finished students belong on the dashboard; others return to the step they left.
  useEffect(() => {
    if (!exam.ready || restored.current) return;
    if (isOnboardingComplete(saved) && !isEditMode) {
      restored.current = true;
      navigate('/dashboard', { replace: true });
      return;
    }
    if (draft.examId && !config) return;
    restored.current = true;
    const left = isEditMode ? null : (localStorage.getItem(stepMemory(user?.uid)) as StepKey | null);
    if (isEditMode) setFurthest(steps.length - 1);
    else if (left && config && steps.includes(left)) {
      setStep(left);
      setFurthest(steps.indexOf(left));
    }
  }, [exam.ready, config, draft.examId, saved, isEditMode, navigate, steps, user?.uid]);

  const goTo = (key: StepKey, from: StepKey[] = steps, picked?: string) => {
    setStep(key);
    emitCompanion(picked ? { type: 'exam_chosen', exam: picked, step: key } : { type: 'setup_step', step: key });
    setFurthest((f) => Math.max(f, from.indexOf(key)));
    if (!isEditMode) localStorage.setItem(stepMemory(user?.uid), key);
    window.scrollTo({ top: 0 });
    // Announces the new question to a screen reader and puts the keyboard at its start.
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
  };

  const payload = (d: LearningProfile): Partial<LearningProfile> => ({
    examId: d.examId, examSelections: d.examSelections, subjects: d.subjects, preparationLevel: d.preparationLevel, dailyStudyHours: d.dailyStudyHours,
    preferredLanguage: d.preferredLanguage, learningStyles: (d.learningStyles ?? []).filter((s) => LEARNING_STYLES.includes(s)),
    target: d.target ?? '', targetKind: d.targetKind ?? '', targetYear: d.targetYear ?? '',
  });

  const save = (d: LearningProfile, markComplete = false) => {
    setSaveState('saving');
    const run = queue.current.catch(() => {}).then(() => updateProfile({ ...payload(d), ...(markComplete ? { markComplete } : {}) }));
    queue.current = run;
    run.then(
      () => { if (queue.current === run) setSaveState('saved'); },
      () => { if (queue.current === run) setSaveState('failed'); },
    );
    return run;
  };

  const pickExam = async (picked: ExamSummary) => {
    setError(null);
    try {
      const { config: c, next } = await exam.pickExam(picked);
      save(next).catch(() => {});
      const now = stepsFor(c);
      setFurthest(1);
      goTo(now[1], now, picked.shortName);
    } catch {
      setError(`We couldn’t load ${picked.shortName}. Check your connection and try again.`);
    }
  };

  /** What stops the student from moving on, if anything. */
  const problem = (): string | null => {
    if (!config) return 'Choose what you are preparing for.';
    if (step === 'details') return structureProblem(config, draft.examSelections ?? {});
    if (step === 'subjects') return subjectProblem(config, draft.subjects ?? []);
    if (step === 'level') return draft.preparationLevel ? null : 'Choose the one that sounds most like you.';
    if (step === 'target') return targetProblem(config, exam.target);
    return null;
  };

  const next = async (d: LearningProfile = draft, checked = false) => {
    const wrong = checked ? null : problem();
    setError(wrong);
    if (wrong || !config || busy) return;
    let current = d;

    if (step === 'target') {
      const { kind, value } = exam.target;
      // Text typed into an earlier version of this form is kept unless a new target replaces it.
      const text = targetText(config, exam.target);
      current = { ...d, target: text || (draft.targetKind ? '' : draft.target ?? ''), targetKind: kind };
      exam.patch({ target: current.target, targetKind: current.targetKind });
      if (kind && kind !== 'qualify' && user?.uid) {
        setBusy(true);
        try {
          await save(current);
          await studentGoalApi.saveGoal(user.uid, {
            kind, value: Number(value), scoreUnit: kind === 'score' ? (config.target.maxMarks ? 'MARKS' : 'PERCENT') : undefined,
            examId: config.goal, examCycle: draft.targetYear || undefined,
          });
        } catch (e) {
          setSaveState('failed');
          setError(messageOf(e));
          setBusy(false);
          return;
        }
        setBusy(false);
        goTo(steps[index + 1]);
        return;
      }
    }

    if (index < steps.length - 1) {
      save(current).catch(() => {});
      goTo(steps[index + 1]);
      return;
    }

    setBusy(true);
    try {
      const updated = await save(current, true);
      if (!isOnboardingComplete(updated as LearningProfile)) throw new Error('not complete');
      clearOnboardingSkipped(user?.uid);
      localStorage.removeItem(stepMemory(user?.uid));
      if (user?.uid && !isEditMode) {
        sendRealNotification({
          userId: user.uid, type: 'welcome', dedupeKey: 'welcome', category: 'system', title: `Welcome to Sadhya${firstName ? `, ${firstName}` : ''}`,
          body: config.assessment.enabled ? `You’re set up for ${config.shortName}. Take the short starting check when you’re ready.` : `You’re set up for ${config.shortName}.`,
          actionUrl: config.assessment.enabled ? '/baseline-assessment' : '/dashboard', priority: 'high',
        }).catch(() => {});
      }
      sessionStorage.setItem(ONBOARDING_COMPLETED_KEY, 'true');
      if (!isEditMode) emitCompanion({ type: 'setup_finished', check: config.assessment.enabled });
      navigate(isEditMode ? '/dashboard' : '/baseline-assessment', { replace: true });
    } catch (e: any) {
      // Never leave the page on a failed save: the student would think they were set up.
      setError(messageOf(e));
      const field: string = e?.response?.data?.field ?? '';
      if (field.startsWith('examSelections') && steps.includes('details')) goTo('details');
      else if (field === 'subjects' && steps.includes('subjects')) goTo('subjects');
      setBusy(false);
    }
  };

  const skipAll = () => {
    markOnboardingSkipped(user?.uid);
    navigate('/dashboard', { replace: true });
  };

  if (profileFailed || exam.catalogue.isError) {
    return (
      <Centered>
        <h1 className="text-[22px] font-semibold tracking-[-0.02em]">We couldn&rsquo;t load your setup</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-slate-500 dark:text-gray-400">Check your connection and try again. Anything you already saved is safe.</p>
        <div className="mt-6"><PrimaryButton onClick={() => { void refetch(); void exam.catalogue.refetch(); }}>Try again</PrimaryButton></div>
      </Centered>
    );
  }
  if (!exam.ready || !exam.catalogue.data) {
    return <Centered><p role="status" className="inline-flex items-center gap-2.5 text-[15px] text-slate-500 dark:text-gray-400"><Loader2 className="w-4 h-4 animate-spin" aria-hidden />Loading your setup</p></Centered>;
  }

  const answers: Partial<Record<StepKey, string>> = {
    exam: config?.shortName,
    details: config && selectionSummary(config, draft.examSelections ?? {}),
    subjects: draft.subjects?.length ? (draft.subjects.length > 2 ? `${draft.subjects.length} subjects` : draft.subjects.join(', ')) : undefined,
    level: LEVELS.find((l) => l.value === draft.preparationLevel)?.label,
    target: [draft.targetYear, draft.target].filter(Boolean).join(', ') || 'Not set',
    preferences: STUDY_TIMES.find((t) => t.value === draft.dailyStudyHours)?.label,
  };
  const isLast = index === steps.length - 1;

  return (
    <div className="min-h-screen w-full bg-white dark:bg-[#0b0b0c] text-slate-900 dark:text-white antialiased flex flex-col">
      <header className="border-b border-slate-100 dark:border-white/[0.07]">
        <div className="w-full max-w-[1000px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <BrandMark size={24} />
          <div className="flex items-center gap-5 text-[13px]">
            <SaveNote state={saveState} onRetry={() => void save(draft).catch(() => {})} />
            {!isEditMode && <button type="button" onClick={skipAll} className="font-medium text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white transition-colors">Finish later</button>}
          </div>
        </div>
        {/* On a phone the outline becomes one line. */}
        <div className="md:hidden px-5 pb-3">
          <div className="flex gap-1" role="progressbar" aria-label="Setup progress" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={index + 1}>
            {steps.map((s, i) => <span key={s} className={cn('h-1 flex-1 rounded-full', i > index && 'bg-slate-200 dark:bg-white/10')} style={i <= index ? { backgroundColor: ACCENT } : undefined} />)}
          </div>
          <p className="mt-2 text-[12.5px] text-slate-500 dark:text-gray-400">{STEP_NAMES[step]}, {index + 1} of {steps.length}</p>
        </div>
      </header>

      <div className="flex-1 w-full max-w-[1000px] mx-auto px-5 sm:px-8 grid md:grid-cols-[208px_minmax(0,1fr)] md:gap-14">
        <nav aria-label="Setup steps" className="hidden md:block pt-12">
          <ol className="sticky top-12">
            {steps.map((s, i) => {
              const done = i < index || (i <= furthest && i !== index);
              return (
                <li key={s} className="relative pb-6 pl-8 last:pb-0">
                  {i < steps.length - 1 && <span aria-hidden className="absolute left-[9px] top-5 bottom-0 w-px bg-slate-200 dark:bg-white/10" />}
                  <span
                    aria-hidden
                    className={cn('absolute left-0 top-0.5 w-[19px] h-[19px] rounded-full border flex items-center justify-center', i === index ? 'border-slate-900 dark:border-[#c8e558]' : done ? 'border-[#c8e558] bg-[#c8e558]' : 'border-slate-300 dark:border-white/20')}
                  >
                    {done ? <Check className="w-3 h-3 text-slate-900" strokeWidth={3} /> : i === index ? <span className="w-[7px] h-[7px] rounded-full bg-slate-900 dark:bg-[#c8e558]" /> : null}
                  </span>
                  <button
                    type="button" disabled={i > furthest || i === index || busy} onClick={() => { setError(null); goTo(s); }} aria-current={i === index ? 'step' : undefined}
                    className={cn('block text-left text-[14px] leading-6 disabled:cursor-default', i === index ? 'font-semibold' : done ? 'font-medium text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white' : 'text-slate-400 dark:text-gray-500')}
                  >
                    {STEP_NAMES[s]}
                  </button>
                  {done && answers[s] && <p className="text-[12.5px] leading-snug text-slate-500 dark:text-gray-400 break-words">{answers[s]}</p>}
                </li>
              );
            })}
          </ol>
        </nav>

        <main className="pt-7 md:pt-12 flex flex-col min-w-0">
          <motion.div key={step} initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE }} className="flex-1">
            {StepBody()}
          </motion.div>

          {error && (
            <div role="alert" className="mt-6 flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-2.5 text-[14px] text-rose-700 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden />
              <span>{error}</span>
            </div>
          )}

          {(step !== 'exam' || config) && (
            <div className="sticky bottom-0 mt-8 -mx-5 sm:mx-0 px-5 sm:px-0 py-4 bg-white/95 dark:bg-[#0b0b0c]/95 border-t border-slate-100 dark:border-white/[0.07] flex items-center justify-between gap-4">
              {index > 0 ? (
                <button type="button" disabled={busy} onClick={() => { setError(null); goTo(steps[index - 1]); }} className="inline-flex items-center gap-1.5 h-11 pr-3 text-[14px] font-medium text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white transition-colors">
                  <ArrowLeft className="w-4 h-4" aria-hidden />Back
                </button>
              ) : <span />}
              <PrimaryButton onClick={() => void next()} busy={busy}>
                {busy ? 'Saving' : isLast ? (isEditMode ? 'Save changes' : 'Finish setup') : 'Continue'}
              </PrimaryButton>
            </div>
          )}
        </main>
      </div>
    </div>
  );

  // A plain function call, not a component, so typing in a field never remounts it.
  function StepBody() {
    if (step === 'exam') {
      return (
        <Question ref={heading} title={isEditMode || !firstName ? 'What are you preparing for?' : <><Underline>Welcome, {firstName}.</Underline><br />What are you preparing for?</>} help="Your subjects, questions and plan all follow from this.">
          <ExamPicker catalogue={exam.catalogue.data!} selectedId={draft.examId} busyId={exam.busyExam} onPick={(e) => void pickExam(e)} />
        </Question>
      );
    }
    if (!config) {
      return exam.configFailed
        ? <Question ref={heading} title="We couldn’t load this exam" help="Check your connection and try again."><PrimaryButton onClick={exam.retryConfig}>Try again</PrimaryButton></Question>
        : <p role="status" className="inline-flex items-center gap-2.5 text-[15px] text-slate-500"><Loader2 className="w-4 h-4 animate-spin" aria-hidden />Loading your exam</p>;
    }
    const sel = draft.examSelections ?? {};
    switch (step) {
      case 'details':
        return (
          <Question ref={heading} title={config.examId === 'SCHOOL' ? 'Tell us about your class' : `Which part of ${config.shortName}?`} help="So you only see what is in your own paper." notice={exam.notice}>
            <StructureFields config={config} selections={sel} onChange={(k, v) => { setError(null); exam.answer(k, v); }} />
            <ExamPattern config={config} selections={sel} />
          </Question>
        );
      case 'subjects':
        return (
          <Question
            ref={heading} title={`Your ${config.shortName} subjects`} notice={exam.notice}
            help={config.assessment.enabled ? 'The starting check asks only about the subjects ticked here. Untick any you don’t want to prepare.' : 'Your practice and plan follow the subjects ticked here.'}
          >
            <SubjectPicker config={config} selections={sel} picked={draft.subjects ?? []} onToggle={(n) => { setError(null); exam.toggleSubject(n); }} />
            {!config.structure.fields.length && <ExamPattern config={config} selections={sel} />}
          </Question>
        );
      case 'level':
        return (
          <Question ref={heading} title="Where would you say you are?" help={config.assessment.enabled ? 'Your own view, not a score. It only sets how hard the first question is. After that your answers decide.' : 'Your own view. The tutor starts its explanations here.'}>
            <LevelPicker value={draft.preparationLevel} onPick={(v) => { setError(null); exam.patch({ preparationLevel: v }); void next({ ...draft, preparationLevel: v }, true); }} />
          </Question>
        );
      case 'target':
        return (
          <Question ref={heading} title="Do you have a target?" help="Optional. Leave it empty if you are not sure, and add it later in Settings.">
            <TargetFields config={config} draft={exam.target} year={draft.targetYear} error={error} onDraft={(t) => { setError(null); exam.setTarget(t); }} onYear={(y) => exam.patch({ targetYear: y })} />
          </Question>
        );
      default:
        return (
          <Question ref={heading} title="How do you like to study?" help="All optional, and you can change any of it in Settings.">
            <PreferenceFields profile={draft} onChange={exam.patch} />
          </Question>
        );
    }
  }
}

function Question({ title, help, notice, children, ref }: { title: ReactNode; help: string; notice?: string | null; children: ReactNode; ref?: React.Ref<HTMLHeadingElement> }) {
  return (
    <section>
      <h1 ref={ref} tabIndex={-1} className="text-[27px] sm:text-[32px] leading-[1.18] font-semibold tracking-[-0.03em] outline-none">{title}</h1>
      <p className="mt-3 max-w-[34rem] text-[15.5px] leading-relaxed text-slate-500 dark:text-gray-400">{help}</p>
      {notice && <p role="status" className="mt-5 border-l-2 pl-3.5 text-[14px] leading-relaxed text-slate-700 dark:text-gray-200" style={{ borderColor: ACCENT }}>{notice}</p>}
      <div className="mt-7">{children}</div>
    </section>
  );
}

function SaveNote({ state, onRetry }: { state: 'idle' | 'saving' | 'saved' | 'failed'; onRetry: () => void }) {
  if (state === 'idle') return null;
  if (state === 'failed') return <button type="button" onClick={onRetry} className="font-medium text-rose-600 dark:text-rose-400 underline underline-offset-2">Not saved. Retry</button>;
  return <span role="status" className="text-slate-400 dark:text-gray-500">{state === 'saving' ? 'Saving' : 'Saved'}</span>;
}

const Centered = ({ children }: { children: ReactNode }) => (
  <div className="min-h-screen bg-white dark:bg-[#0b0b0c] text-slate-900 dark:text-white flex items-center justify-center px-6"><div className="max-w-[26rem]">{children}</div></div>
);

/** The hand-drawn arc from the landing hero. */
function Underline({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  return (
    <span className="relative inline-block">
      {children}
      <svg className="absolute -bottom-1 left-0 w-full overflow-visible pointer-events-none" height="9" viewBox="0 0 100 11" preserveAspectRatio="none" fill="none" aria-hidden>
        <motion.path d="M1.5 5C18 8.8 44 9.6 98.5 2.6" stroke={ACCENT} strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: reduced ? 0 : 0.7, ease: EASE, delay: reduced ? 0 : 0.3 }} />
      </svg>
    </span>
  );
}

function PrimaryButton({ children, onClick, busy }: { children: ReactNode; onClick: () => void; busy?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={busy} className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-[#c8e558] hover:bg-[#bcd94c] active:bg-[#b0cd40] disabled:opacity-70 text-slate-900 text-[14.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#8FAE2B] dark:focus-visible:ring-offset-[#0b0b0c]">
      {children}
      {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <ArrowRight className="w-4 h-4" strokeWidth={2.25} aria-hidden />}
    </button>
  );
}
