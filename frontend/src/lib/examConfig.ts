/**
 * The exam configuration as the browser uses it. The facts live on the server
 * (backend-firestore/src/services/exam/onboardingConfig) and arrive through /exam-config; this file
 * only works out which questions and subjects apply. tests/unit/examConfig.test.ts holds these rules
 * to the server's for every exam.
 */
import type { LearningProfile } from './onboardingOptions';

export type ExamSelections = Record<string, string>;
export type When = Record<string, readonly string[]>;
export type TargetKind = 'qualify' | 'score' | 'rank' | 'percentile';

export interface ExamSummary {
  examId: string;
  goal: string;
  examName: string;
  shortName: string;
  aliases: string[];
  category: string;
  conductingAuthority: string;
  educationLevel: string;
  assessmentEnabled: boolean;
}

export interface ExamCatalogue {
  categories: Array<{ id: string; label: string }>;
  exams: ExamSummary[];
}

export interface StructureField {
  key: string;
  label: string;
  help?: string;
  options: Array<{ id: string; label: string; description?: string; when?: When }>;
  defaultOption?: string;
  when?: When;
}

export interface ExamStage {
  id: string;
  name: string;
  note?: string;
  components: Array<{ name: string; role: 'scored' | 'qualifying' | 'screening' | 'interview' | 'skill'; detail?: string; when?: When }>;
  when?: When;
}

export interface ExamSubject {
  id: string;
  name: string;
  description: string;
  topics: string[];
  topicCount: number;
  role?: 'scored' | 'qualifying';
  when?: When;
  preselect?: boolean;
  notAssessed?: string;
}

export interface ExamConfig {
  examId: string;
  goal: string;
  examName: string;
  shortName: string;
  category: string;
  conductingAuthority: string;
  syllabus: { version: string; status: 'official' | 'secondary' | 'broad'; source: string; checkedOn: string; note?: string };
  structure: { fields: StructureField[]; stages: ExamStage[] };
  subjects: ExamSubject[];
  maxSubjects?: number;
  onboarding: { showTargetSelection: boolean; showLearningPreferences: boolean };
  target: { kinds: TargetKind[]; maxMarks?: number; cycleLabel: string };
  assessment: { enabled: boolean; reason?: string };
}

const norm = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export const matches = (when: When | undefined, sel: ExamSelections) =>
  !when || Object.entries(when).every(([k, allowed]) => allowed.includes(sel[k]));

/** Structure questions that apply, each with only the options that apply. */
export function activeFields(config: ExamConfig, sel: ExamSelections): StructureField[] {
  return config.structure.fields.filter((f) => matches(f.when, sel)).map((f) => ({ ...f, options: f.options.filter((o) => matches(o.when, sel)) }));
}

/** Keeps valid answers, drops ones that no longer apply, and fills in defaults. */
export function settle(config: ExamConfig, raw: ExamSelections | undefined): ExamSelections {
  const out: ExamSelections = {};
  for (const f of config.structure.fields) {
    if (!matches(f.when, out)) continue;
    const valid = (id?: string) => id && f.options.some((o) => o.id === id && matches(o.when, out));
    const v = raw?.[f.key];
    if (valid(v)) out[f.key] = v!;
    else if (valid(f.defaultOption)) out[f.key] = f.defaultOption!;
  }
  return out;
}

/** What still has to be answered, in the student's words, or null. */
export function structureProblem(config: ExamConfig, sel: ExamSelections): string | null {
  const missing = activeFields(config, sel).find((f) => !sel[f.key]);
  if (missing) return `${missing.label} Please choose one to continue.`;
  if (sel.language1 && sel.language1 === sel.language2) return 'Language I and Language II must be different.';
  return null;
}

export const subjectsFor = (config: ExamConfig, sel: ExamSelections) => config.subjects.filter((s) => matches(s.when, sel));

/**
 * Subject picks after the exam or its stage changed: picks that still exist stay, the rest go. With
 * nothing left, the exam's own subjects are chosen.
 */
export function settleSubjects(config: ExamConfig, sel: ExamSelections, picked: string[] | undefined): { subjects: string[]; dropped: string[] } {
  const available = subjectsFor(config, sel);
  const kept = available.filter((s) => picked?.some((p) => norm(p) === norm(s.name))).map((s) => s.name);
  const dropped = (picked ?? []).filter((p) => !available.some((s) => norm(s.name) === norm(p)));
  return { subjects: kept.length ? kept : available.filter((s) => s.preselect !== false).map((s) => s.name), dropped };
}

export function subjectProblem(config: ExamConfig, picked: string[]): string | null {
  if (!config.subjects.length) return null;
  if (!picked.length) return 'Choose at least one subject.';
  if (config.maxSubjects && picked.length > config.maxSubjects) return `${config.shortName} allows up to ${config.maxSubjects} subjects.`;
  return null;
}

/** "Tier II · Most posts" */
export const selectionSummary = (config: ExamConfig, sel: ExamSelections) =>
  activeFields(config, sel).map((f) => f.options.find((o) => o.id === sel[f.key])?.label).filter(Boolean).join(' · ');

export function findExam(catalogue: ExamCatalogue | undefined, profile: LearningProfile | null | undefined): ExamSummary | null {
  for (const name of [profile?.examId, profile?.goal, profile?.targetExam]) {
    const n = norm(name);
    const hit = n && catalogue?.exams.find((e) => [e.examId, e.goal, e.shortName, e.examName, ...e.aliases].some((x) => norm(x) === n));
    if (hit) return hit;
  }
  return null;
}

/** Every word typed must start a word of the exam's names. "banking po" finds IBPS PO through its category. */
export function searchExams(catalogue: ExamCatalogue, query: string): ExamSummary[] {
  const words = norm(query).split(' ').filter(Boolean);
  if (!words.length) return catalogue.exams;
  return catalogue.exams.filter((e) => {
    const category = catalogue.categories.find((c) => c.id === e.category)?.label;
    const text = [e.examName, e.shortName, e.goal, ...e.aliases, category, e.conductingAuthority].map(norm).join(' ').split(' ');
    return words.every((w) => text.some((t) => t.startsWith(w)));
  });
}

// ─── Target ──────────────────────────────────────────────────────────────────

export interface TargetDraft { kind: TargetKind | ''; value: string }

export const TARGET_LABELS: Record<TargetKind, string> = { qualify: 'Qualify', score: 'Score', rank: 'Rank', percentile: 'Percentile' };

export function targetProblem(config: ExamConfig, d: TargetDraft): string | null {
  if (!d.kind || d.kind === 'qualify') return null;
  const raw = d.value.trim();
  if (!raw) return 'Enter a number, or skip this step.';
  if (!/^\d+(\.\d+)?$/.test(raw)) return 'Use digits only, for example 90.';
  const n = Number(raw);
  if (d.kind === 'rank' && (!Number.isInteger(n) || n < 1)) return 'Rank must be a whole number, 1 or higher.';
  if (d.kind === 'percentile' && n > 100) return 'Percentile can’t be above 100.';
  if (d.kind === 'score') {
    const max = config.target.maxMarks ?? 100;
    if (n <= 0) return 'Enter a score above 0.';
    if (n > max) return config.target.maxMarks ? `This paper is out of ${max}.` : 'A percentage can’t be above 100.';
  }
  return null;
}

/** The target as words, which is how the tutor and dashboard read it. */
export function targetText(config: ExamConfig, d: TargetDraft): string {
  const v = d.value.trim();
  if (d.kind === 'qualify') return 'Qualify';
  if (!d.kind || !v) return '';
  if (d.kind === 'rank') return `Rank ${v} or better`;
  if (d.kind === 'percentile') return `${v} percentile`;
  return config.target.maxMarks ? `${v} out of ${config.target.maxMarks} marks` : `${v}%`;
}

export function targetDraft(profile: LearningProfile): TargetDraft {
  const kind = (profile.targetKind || '') as TargetKind | '';
  return { kind, value: kind && kind !== 'qualify' ? /\d+(\.\d+)?/.exec(profile.target ?? '')?.[0] ?? '' : '' };
}
