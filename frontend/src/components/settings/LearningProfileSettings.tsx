import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../../lib/AuthContext';
import { useProfile } from '../../hooks/api/useProfile';
import { useExamDraft } from '../../hooks/useExamDraft';
import { studentGoalApi } from '../../lib/api/studentGoal';
import { structureProblem, subjectProblem, targetProblem, targetText } from '../../lib/examConfig';
import { LEARNING_STYLES } from '../../lib/onboardingOptions';
import { Group, inputCls, LevelPicker, PreferenceFields, StructureFields, SubjectPicker, TargetFields } from '../onboarding/ExamFields';

/**
 * The learning profile on one page, in Settings and on the Profile page. The questions and rules are
 * onboarding's own (ExamFields, useExamDraft), so an exam never shows fields that don't belong to it.
 */
export function LearningProfileSettings() {
  const { user } = useAuth();
  const { profile, isError, refetch, updateProfile, isUpdating } = useProfile();
  const exam = useExamDraft(profile);
  const { draft, config, catalogue } = exam;
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  if (isError || catalogue.isError || exam.configFailed) {
    return (
      <Card>
        <p className="text-[14.5px] text-slate-600 dark:text-gray-300">We couldn&rsquo;t load your learning profile.</p>
        <button type="button" onClick={() => { void refetch(); void catalogue.refetch(); exam.retryConfig(); }} className="mt-3 h-10 px-4 rounded-xl border border-slate-300 dark:border-white/15 text-[14px] font-semibold">Try again</button>
      </Card>
    );
  }
  if (!exam.ready || !catalogue.data || (draft.examId && (!config || !draft.examSelections))) {
    return <Card><p role="status" className="inline-flex items-center gap-2 text-[14.5px] text-slate-500 dark:text-gray-400"><Loader2 className="w-4 h-4 animate-spin" aria-hidden />Loading your learning profile</p></Card>;
  }

  const pick = async (examId: string) => {
    const chosen = catalogue.data.exams.find((e) => e.examId === examId);
    if (!chosen) return;
    setMessage(null);
    await exam.pickExam(chosen).catch(() => setMessage({ ok: false, text: `We couldn’t load ${chosen.shortName}. Please try again.` }));
  };

  const save = async () => {
    if (!config || !user) return;
    const problem = structureProblem(config, draft.examSelections ?? {}) ?? subjectProblem(config, draft.subjects ?? []) ?? targetProblem(config, exam.target);
    if (problem) return setMessage({ ok: false, text: problem });
    setMessage(null);
    const { kind, value } = exam.target;
    try {
      const saved = await updateProfile({
        examId: config.examId, examSelections: draft.examSelections, subjects: draft.subjects, preparationLevel: draft.preparationLevel, dailyStudyHours: draft.dailyStudyHours,
        preferredLanguage: draft.preferredLanguage, learningStyles: (draft.learningStyles ?? []).filter((s) => LEARNING_STYLES.includes(s)),
        target: targetText(config, exam.target) || (draft.targetKind ? '' : draft.target ?? ''), targetKind: kind, targetYear: draft.targetYear ?? '', markComplete: true,
      });
      if (kind && kind !== 'qualify') {
        await studentGoalApi.saveGoal(user.uid, {
          kind, value: Number(value), scoreUnit: kind === 'score' ? (config.target.maxMarks ? 'MARKS' : 'PERCENT') : undefined, examId: config.goal, examCycle: draft.targetYear || undefined,
        });
      }
      exam.patch({ target: saved.target, targetKind: saved.targetKind });
      setMessage({ ok: true, text: 'Saved. The tutor uses this from your next message.' });
    } catch (e: any) {
      setMessage({ ok: false, text: e?.response?.data?.error || 'We couldn’t save that. Please try again.' });
    }
  };

  const sel = draft.examSelections ?? {};
  return (
    <Card>
      <h2 className="text-[17px] font-semibold text-slate-900 dark:text-white">Learning profile</h2>
      <p className="mt-1 text-[14px] leading-relaxed text-slate-500 dark:text-gray-400">Your tutor, practice and plan are built from this.</p>

      <div className="mt-7 space-y-9">
        <Group label="Preparing for">
          <select value={draft.examId ?? ''} onChange={(e) => void pick(e.target.value)} disabled={Boolean(exam.busyExam)} aria-label="Preparing for" className={`${inputCls} cursor-pointer dark:[&_option]:bg-[#18181a] dark:[&_optgroup]:bg-[#18181a]`}>
            <option value="" disabled>{profile?.goal || profile?.targetExam ? `${profile.goal || profile.targetExam} (choose from the list)` : 'Choose your exam'}</option>
            {catalogue.data.categories.map((c) => (
              <optgroup key={c.id} label={c.label}>
                {catalogue.data.exams.filter((e) => e.category === c.id).map((e) => <option key={e.examId} value={e.examId}>{e.shortName}</option>)}
              </optgroup>
            ))}
          </select>
          {exam.notice && <p role="status" className="mt-3 border-l-2 border-[#c8e558] pl-3 text-[13.5px] leading-relaxed text-slate-600 dark:text-gray-300">{exam.notice}</p>}
        </Group>

        {config && (
          <>
            {config.structure.fields.length > 0 && <StructureFields config={config} selections={sel} onChange={exam.answer} />}
            {config.subjects.length > 0 && <Group label="Subjects"><SubjectPicker config={config} selections={sel} picked={draft.subjects ?? []} onToggle={exam.toggleSubject} /></Group>}
            <Group label="Your own view of your level" help="Results from the starting check and practice are kept separately."><LevelPicker value={draft.preparationLevel} onPick={(v) => exam.patch({ preparationLevel: v })} /></Group>
            {config.onboarding.showTargetSelection && config.target.kinds.length > 0 && <TargetFields config={config} draft={exam.target} year={draft.targetYear} onDraft={exam.setTarget} onYear={(y) => exam.patch({ targetYear: y })} />}
            <PreferenceFields profile={draft} onChange={exam.patch} />
          </>
        )}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button type="button" onClick={() => void save()} disabled={isUpdating || !config} className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-[#c8e558] hover:bg-[#bcd94c] disabled:opacity-60 text-slate-900 text-[14.5px] font-semibold transition-colors">
            {isUpdating && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
            {isUpdating ? 'Saving' : 'Save profile'}
          </button>
          {message && <p role={message.ok ? 'status' : 'alert'} className={`text-[14px] ${message.ok ? 'text-slate-600 dark:text-gray-300' : 'text-rose-600 dark:text-rose-400'}`}>{message.text}</p>}
        </div>
      </div>
    </Card>
  );
}

const Card = ({ children }: { children: React.ReactNode }) => (
  <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1a1a1b] p-5 sm:p-7">{children}</div>
);
