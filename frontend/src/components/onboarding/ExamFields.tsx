/**
 * The questions about a student's exam, drawn from the exam configuration. Onboarding shows them one
 * step at a time and Settings shows them together, so the two can't ask different things.
 */
import { useId, useMemo, useState, type ReactNode } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { cn } from '../../lib/utils';
import {
  activeFields, searchExams, subjectsFor, TARGET_LABELS,
  type ExamCatalogue, type ExamConfig, type ExamSelections, type ExamSummary, type TargetDraft,
} from '../../lib/examConfig';
import { LANGUAGES, LEARNING_STYLES, LEVELS, STUDY_TIMES, type LearningProfile, type PreparationLevel } from '../../lib/onboardingOptions';

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8FAE2B] dark:focus-visible:ring-[#c8e558]';
const ON = 'border-[#a9c53d] dark:border-[#c8e558] bg-[#c8e558]/[0.16] dark:bg-[#c8e558]/[0.09] text-slate-900 dark:text-white';
const OFF = 'border-slate-200 dark:border-white/10 text-slate-700 dark:text-gray-200 hover:border-slate-400 dark:hover:border-white/25';
export const inputCls =
  'w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-[15px] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-gray-500 outline-none transition-colors focus:border-[#8FAE2B] dark:focus:border-[#c8e558]';

export function Group({ label, help, children }: { label: string; help?: string; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id}>
      <h3 id={id} className="text-[15px] font-semibold text-slate-900 dark:text-white">{label}</h3>
      {help && <p className="mt-1 text-[13.5px] leading-relaxed text-slate-500 dark:text-gray-400">{help}</p>}
      <div className="mt-3">{children}</div>
    </div>
  );
}

export function Pill({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={selected} onClick={onClick} className={cn('min-h-11 px-4 py-2 rounded-xl border text-[14px] font-medium text-left transition-colors', FOCUS, selected ? ON : OFF)}>
      {children}
    </button>
  );
}

function Row({ selected, onClick, title, detail }: { selected: boolean; onClick: () => void; title: string; detail?: string }) {
  return (
    <button type="button" aria-pressed={selected} onClick={onClick} className={cn('w-full text-left px-4 py-3 rounded-xl border transition-colors', FOCUS, selected ? ON : OFF)}>
      <span className="block text-[15px] font-semibold text-slate-900 dark:text-white">{title}</span>
      {detail && <span className="block mt-0.5 text-[13.5px] leading-relaxed text-slate-500 dark:text-gray-400">{detail}</span>}
    </button>
  );
}

// ─── Exam ────────────────────────────────────────────────────────────────────

export function ExamPicker({ catalogue, selectedId, busyId, onPick }: { catalogue: ExamCatalogue; selectedId?: string; busyId?: string | null; onPick: (exam: ExamSummary) => void }) {
  const [query, setQuery] = useState('');
  const found = useMemo(() => searchExams(catalogue, query), [catalogue, query]);
  const fallback = catalogue.exams.find((e) => e.examId === 'OTHER');

  return (
    <div>
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" aria-hidden />
        <input
          type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search for your exam" aria-label="Search for your exam" autoComplete="off"
          onKeyDown={(e) => { if (e.key === 'Enter' && query.trim() && found.length === 1) onPick(found[0]); }}
          className={cn(inputCls, 'pl-10')}
        />
      </div>

      <p className="sr-only" role="status">{query.trim() ? `${found.length} found` : ''}</p>
      {!found.length && fallback && (
        <div className="mt-6">
          <p className="mb-3 text-[14px] text-slate-500 dark:text-gray-400">We don&rsquo;t have &ldquo;{query.trim()}&rdquo; yet. You can still use the tutor and your own notes.</p>
          <Row selected={selectedId === fallback.examId} onClick={() => onPick(fallback)} title="Another exam or goal" detail="Set up without exam-specific subjects." />
        </div>
      )}

      {catalogue.categories.map((cat) => {
        const exams = found.filter((e) => e.category === cat.id);
        if (!exams.length) return null;
        return (
          <section key={cat.id} className="mt-7" aria-label={cat.label}>
            <h3 className="text-[13px] font-medium text-slate-500 dark:text-gray-400">{cat.label}</h3>
            <div className="mt-2 grid sm:grid-cols-2 gap-2">
              {exams.map((e) => (
                <div key={e.examId} className={cn('transition-opacity', busyId && busyId !== e.examId && 'opacity-50')}>
                  <Row selected={busyId ? busyId === e.examId : selectedId === e.examId} onClick={() => onPick(e)} title={e.shortName} detail={e.examName === e.shortName ? e.educationLevel : e.examName} />
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

// ─── Structure ───────────────────────────────────────────────────────────────

const ROLE_WORDS = { scored: 'Counts for merit', qualifying: 'Only needs a pass', screening: 'Decides who goes on', interview: 'Interview', skill: 'Skill test' } as const;

export function StructureFields({ config, selections, onChange }: { config: ExamConfig; selections: ExamSelections; onChange: (key: string, value: string) => void }) {
  return (
    <div className="space-y-8">
      {activeFields(config, selections).map((f) => (
        <Group key={f.key} label={f.label} help={f.help}>
          {f.options.length > 9 ? (
            <div className="relative">
              <select value={selections[f.key] ?? ''} onChange={(e) => onChange(f.key, e.target.value)} aria-label={f.label} className={cn(inputCls, 'appearance-none pr-10 cursor-pointer dark:[&>option]:bg-[#18181a]')}>
                <option value="" disabled>Choose one</option>
                {f.options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
              <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" aria-hidden />
            </div>
          ) : f.options.some((o) => o.description) ? (
            <div className="grid gap-2">
              {f.options.map((o) => <Row key={o.id} selected={selections[f.key] === o.id} onClick={() => onChange(f.key, o.id)} title={o.label} detail={o.description} />)}
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {f.options.map((o) => <Pill key={o.id} selected={selections[f.key] === o.id} onClick={() => onChange(f.key, o.id)}>{o.label}</Pill>)}
            </div>
          )}
        </Group>
      ))}
    </div>
  );
}

/** The whole exam at a glance, folded away: which parts count and which only need a pass. */
export function ExamPattern({ config, selections }: { config: ExamConfig; selections: ExamSelections }) {
  const fits = (when?: Record<string, readonly string[]>) => !when || Object.entries(when).every(([k, v]) => v.includes(selections[k]));
  const stages = config.structure.stages.filter((s) => fits(s.when)).map((s) => ({ ...s, components: s.components.filter((c) => fits(c.when)) })).filter((s) => s.components.length);
  if (!stages.length) return null;
  return (
    <details className="group mt-8 border-t border-slate-200 dark:border-white/10 pt-4">
      <summary className={cn('flex items-center gap-2 cursor-pointer list-none rounded-lg text-[14px] font-medium text-slate-600 dark:text-gray-300 hover:text-slate-900 dark:hover:text-white', FOCUS)}>
        <ChevronDown className="w-4 h-4 transition-transform -rotate-90 group-open:rotate-0" aria-hidden />
        See how {config.shortName} is marked
      </summary>
      <div className="mt-4 space-y-5">
        {stages.map((s) => (
          <div key={s.id}>
            <h4 className="text-[14px] font-semibold">{s.name}</h4>
            {s.note && <p className="mt-0.5 text-[13px] text-slate-500 dark:text-gray-400">{s.note}</p>}
            <ul className="mt-2 divide-y divide-slate-100 dark:divide-white/[0.07]">
              {s.components.map((c) => (
                <li key={c.name} className="py-2 flex flex-wrap justify-between gap-x-6 gap-y-0.5 text-[13.5px]">
                  <span className="text-slate-800 dark:text-gray-200">{c.name}{c.detail && <span className="text-slate-500 dark:text-gray-400">, {c.detail}</span>}</span>
                  <span className="text-slate-500 dark:text-gray-400">{ROLE_WORDS[c.role]}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <p className="text-[12.5px] leading-relaxed text-slate-500 dark:text-gray-400">
          {config.syllabus.status === 'official' ? 'From' : 'Compiled from'} {config.syllabus.source}, checked {config.syllabus.checkedOn}.{config.syllabus.note ? ` ${config.syllabus.note}` : ''}
        </p>
      </div>
    </details>
  );
}

// ─── Subjects ────────────────────────────────────────────────────────────────

export function SubjectPicker({ config, selections, picked, onToggle }: { config: ExamConfig; selections: ExamSelections; picked: string[]; onToggle: (name: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const full = Boolean(config.maxSubjects && picked.length >= config.maxSubjects);
  const subjects = subjectsFor(config, selections);
  if (!subjects.length) return <p className="text-[14.5px] text-slate-500 dark:text-gray-400">There is no fixed subject list for this one. The tutor will work from what you ask.</p>;

  return (
    <>
      {config.maxSubjects && <p className="mb-3 text-[13.5px] text-slate-500 dark:text-gray-400" role="status">{picked.length} of up to {config.maxSubjects} chosen</p>}
      <ul className="border-y border-slate-200 dark:border-white/10 divide-y divide-slate-200 dark:divide-white/10">
        {subjects.map((s) => {
          const on = picked.includes(s.name);
          return (
            <li key={s.id} className="py-1">
              <div className="flex items-start">
                <label className={cn('flex-1 min-w-0 flex items-start gap-3.5 py-3 cursor-pointer', !on && full && 'opacity-50 cursor-not-allowed')}>
                  <input type="checkbox" checked={on} disabled={!on && full} onChange={() => onToggle(s.name)} className="peer sr-only" />
                  <span
                    aria-hidden
                    className={cn(
                      'mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-[#8FAE2B] dark:peer-focus-visible:ring-offset-[#0b0b0c]',
                      on ? 'bg-[#c8e558] border-[#a9c53d] dark:border-[#c8e558]' : 'border-slate-300 dark:border-white/25',
                    )}
                  >
                    {on && <Check className="w-3.5 h-3.5 text-slate-900" strokeWidth={3} />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[15px] font-semibold text-slate-900 dark:text-white">
                      {s.name}
                      {s.role === 'qualifying' && <span className="ml-2 text-[12.5px] font-normal text-slate-500 dark:text-gray-400">only needs a pass</span>}
                    </span>
                    <span className="block mt-0.5 text-[13.5px] leading-relaxed text-slate-500 dark:text-gray-400">{s.description}</span>
                    {s.notAssessed && config.assessment.enabled && <span className="block mt-0.5 text-[13px] leading-relaxed text-slate-500 dark:text-gray-400">Not in the starting check. {s.notAssessed}</span>}
                  </span>
                </label>
                {s.topicCount > 0 && (
                  <button
                    type="button" onClick={() => setOpen(open === s.id ? null : s.id)} aria-expanded={open === s.id}
                    aria-label={`${open === s.id ? 'Hide' : 'Show'} the ${s.topicCount} topics in ${s.name}`}
                    className={cn('shrink-0 mt-1.5 h-9 pl-3 pr-1.5 inline-flex items-center gap-1 rounded-lg text-[13px] text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white', FOCUS)}
                  >
                    {s.topicCount} topics
                    <ChevronDown className={cn('w-4 h-4 transition-transform', open === s.id && 'rotate-180')} aria-hidden />
                  </button>
                )}
              </div>
              {open === s.id && <p className="pl-[34px] pb-3 pr-2 text-[13.5px] leading-relaxed text-slate-600 dark:text-gray-300">{s.topics.join(', ')}</p>}
            </li>
          );
        })}
      </ul>
    </>
  );
}

// ─── Level, target, preferences ──────────────────────────────────────────────

export function LevelPicker({ value, onPick }: { value?: PreparationLevel; onPick: (v: PreparationLevel) => void }) {
  return (
    <div className="grid gap-2">
      {LEVELS.map((l) => <Row key={l.value} selected={value === l.value} onClick={() => onPick(l.value)} title={l.label} detail={l.hint} />)}
    </div>
  );
}

const TARGET_HELP: Record<string, string> = { rank: 'The rank you want, or better', percentile: 'The percentile you want' };

export function TargetFields({ config, draft, year, error, onDraft, onYear }: {
  config: ExamConfig; draft: TargetDraft; year?: string; error?: string | null; onDraft: (d: TargetDraft) => void; onYear: (y: string) => void;
}) {
  const id = useId();
  const thisYear = new Date().getFullYear();
  const years = [0, 1, 2, 3].map((n) => String(thisYear + n));
  if (year && !years.includes(year)) years.unshift(year);
  const max = config.target.maxMarks;
  return (
    <div className="space-y-8">
      <Group label={config.target.cycleLabel}>
        <div className="flex flex-wrap gap-2">
          {years.map((y) => <Pill key={y} selected={year === y} onClick={() => onYear(year === y ? '' : y)}>{y}</Pill>)}
        </div>
      </Group>
      <Group label="What you’re aiming for">
        <div className="flex flex-wrap gap-2">
          {config.target.kinds.map((k) => (
            <Pill key={k} selected={draft.kind === k} onClick={() => onDraft({ kind: draft.kind === k ? '' : k, value: '' })}>{TARGET_LABELS[k]}</Pill>
          ))}
        </div>
        {draft.kind && draft.kind !== 'qualify' && (
          <div className="mt-4">
            <label htmlFor={id} className="block text-[13.5px] text-slate-500 dark:text-gray-400">
              {draft.kind === 'score' ? (max ? `Marks out of ${max}` : 'Percentage') : TARGET_HELP[draft.kind]}
            </label>
            <input
              id={id} inputMode="decimal" autoComplete="off" value={draft.value} onChange={(e) => onDraft({ ...draft, value: e.target.value })}
              aria-invalid={Boolean(error)} className={cn(inputCls, 'mt-1.5 max-w-[180px] tabular-nums')}
            />
          </div>
        )}
      </Group>
    </div>
  );
}

export function PreferenceFields({ profile, onChange }: { profile: LearningProfile; onChange: (p: Partial<LearningProfile>) => void }) {
  const styles = (profile.learningStyles ?? []).filter((s) => LEARNING_STYLES.includes(s));
  return (
    <div className="space-y-8">
      <Group label="Time you can study on most days" help="Your daily plan is sized to this.">
        <div className="flex flex-wrap gap-2">
          {STUDY_TIMES.map((t) => <Pill key={t.value} selected={profile.dailyStudyHours === t.value} onClick={() => onChange({ dailyStudyHours: t.value })}>{t.label}</Pill>)}
        </div>
      </Group>
      <Group label="Language" help="For the tutor and for the questions it writes. English papers stay in English.">
        <div className="flex flex-wrap gap-2">
          {LANGUAGES.map((l) => <Pill key={l} selected={profile.preferredLanguage === l} onClick={() => onChange({ preferredLanguage: l })}>{l === 'Bilingual' ? 'Hindi and English' : l}</Pill>)}
        </div>
      </Group>
      <Group label="Explanations that work for you" help="Pick any that help. The tutor follows these when they suit the question.">
        <div className="flex flex-wrap gap-2">
          {LEARNING_STYLES.map((s) => (
            <Pill key={s} selected={styles.includes(s)} onClick={() => onChange({ learningStyles: styles.includes(s) ? styles.filter((x) => x !== s) : [...styles, s] })}>{s}</Pill>
          ))}
        </div>
      </Group>
    </div>
  );
}
