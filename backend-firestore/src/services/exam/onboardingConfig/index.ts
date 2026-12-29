import { EXAM_CATEGORIES, EXAM_CONFIGURATIONS } from './catalog';
import type { ExamConfiguration, ExamSelections, ResolvedSubject, StructureField, When } from './types';

export * from './types';
export { EXAM_CATEGORIES, EXAM_CONFIGURATIONS };

const norm = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const BY_NAME = new Map<string, ExamConfiguration>();
for (const c of EXAM_CONFIGURATIONS) for (const n of [c.examId, c.goal, c.shortName, c.examName, ...c.aliases]) BY_NAME.set(norm(n), c);

/** The configuration an exam id, or a stored goal from any earlier version of onboarding, refers to. */
export function getExamConfig(idOrGoal: unknown): ExamConfiguration | null {
  return BY_NAME.get(norm(idOrGoal)) ?? null;
}

type ProfileLike = {
  examId?: string; goal?: string; targetExam?: string; classLevel?: string; board?: string; stream?: string;
  examSelections?: ExamSelections; subjects?: string[];
};

export function configForProfile(p: ProfileLike | null | undefined): ExamConfiguration | null {
  return getExamConfig(p?.examId) ?? getExamConfig(p?.goal) ?? getExamConfig(p?.targetExam);
}

export function matches(when: When | undefined, sel: ExamSelections): boolean {
  return !when || Object.entries(when).every(([k, allowed]) => allowed.includes(sel[k]));
}

/** The structure questions that apply, given the answers so far. */
export function activeFields(config: ExamConfiguration, sel: ExamSelections): StructureField[] {
  return config.structure.fields.filter((f) => matches(f.when, sel));
}

/** Drops answers that no longer apply or aren't valid options. */
export function cleanSelections(config: ExamConfiguration, raw: unknown): ExamSelections {
  const out: ExamSelections = {};
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  // Fields are listed so that a field only depends on earlier ones, so one pass settles it.
  for (const f of config.structure.fields) {
    if (!matches(f.when, out)) continue;
    const v = input[f.key];
    if (typeof v === 'string' && f.options.some((o) => o.id === v && matches(o.when, out))) out[f.key] = v;
  }
  return out;
}

export function missingFields(config: ExamConfiguration, sel: ExamSelections): StructureField[] {
  return activeFields(config, sel).filter((f) => !sel[f.key]);
}

export function resolveSubjects(config: ExamConfiguration, sel: ExamSelections): ResolvedSubject[] {
  return config.subjects.filter((s) => matches(s.when, sel)).map((s) => ({
    id: s.id, name: s.name, description: s.description, topics: s.topics, topicCount: s.topics.length,
    role: s.role ?? 'scored', preselect: s.preselect !== false, assessable: config.assessment.enabled && !s.notAssessed && s.topics.length > 0,
    ...(s.notAssessed ? { notAssessed: s.notAssessed } : {}),
  }));
}

/** Subject names from the older generic list, by what they mean in an exam's own list. */
const OLD_NAMES: Array<[RegExp, RegExp]> = [
  [/^(quantitative aptitude|mathematics|maths)$/, /quantitative|mathematic/], [/^reasoning$/, /reasoning|mental ability/],
  [/^(general knowledge|general awareness)$/, /awareness/], [/^english$/, /english/], [/^political science$/, /polity/], [/^economics$/, /econom/],
  [/^general studies (prelims|mains)$/, /^general studies$/], // Bihar TRE before its Prelims was dropped
  [/^history$/, /history/], [/^geography$/, /geography/], [/^computer science$/, /computer/], [/^biology$/, /biology/],
];

/** Matches stored subject names to this exam's own, dropping any the exam doesn't have. */
export function matchSubjects(config: ExamConfiguration, sel: ExamSelections, names: unknown): { kept: string[]; dropped: string[] } {
  const available = resolveSubjects(config, sel);
  const kept = new Set<string>();
  const dropped: string[] = [];
  for (const raw of Array.isArray(names) ? names : []) {
    const n = norm(raw);
    if (!n) continue;
    const exact = available.find((s) => norm(s.name) === n);
    const old = exact ? undefined : OLD_NAMES.find(([from]) => from.test(n));
    const hit = exact ?? (old && available.find((s) => old[1].test(norm(s.name))));
    if (hit) kept.add(hit.name);
    else dropped.push(String(raw));
  }
  return { kept: available.map((s) => s.name).filter((n) => kept.has(n)), dropped };
}

/** Structure answers for a profile, reading the older flat fields when the new map is absent. */
export function selectionsForProfile(config: ExamConfiguration, p: ProfileLike): ExamSelections {
  const legacy: Record<string, string> = {};
  const classMatch = /class\s*(\d+)/i.exec(`${p.classLevel ?? ''} ${p.goal ?? ''}`);
  if (classMatch) legacy.classLevel = `class-${classMatch[1]}`;
  const board = norm(p.board) || (/^(cbse|icse|state board)$/i.test(p.goal ?? '') ? norm(p.goal) : '');
  if (board) legacy.board = board.startsWith('icse') ? 'icse-isc' : board.replace(/ /g, '-');
  const stream = String(p.stream ?? '');
  if (/^PCB/.test(stream)) legacy.stream = 'pcb';
  else if (/^PCM/.test(stream)) legacy.stream = 'pcm';
  else if (/^science$/i.test(stream)) legacy.stream = 'pcmb';
  else if (/^commerce$/i.test(stream)) legacy.stream = 'commerce';
  else if (/^(arts|humanities)$/i.test(stream)) legacy.stream = 'humanities';
  return cleanSelections(config, { ...legacy, ...(p.examSelections ?? {}) });
}

/** Human labels for the answers, for prompts and summaries: "Tier II · Most posts". */
export function selectionLabels(config: ExamConfiguration, sel: ExamSelections): string[] {
  return activeFields(config, sel).map((f) => f.options.find((o) => o.id === sel[f.key])?.label).filter((l): l is string => Boolean(l));
}

/** The list the exam picker shows. */
export function examCatalogue() {
  return {
    categories: EXAM_CATEGORIES,
    exams: EXAM_CONFIGURATIONS.map((c) => ({
      examId: c.examId, goal: c.goal, examName: c.examName, shortName: c.shortName, aliases: c.aliases, category: c.category,
      conductingAuthority: c.conductingAuthority, educationLevel: c.educationLevel, assessmentEnabled: c.assessment.enabled,
    })),
  };
}

/** What the browser may see: everything but the question-sourcing details. */
export function publicConfig(c: ExamConfiguration) {
  const { bank: _bank, bankExamId: _id, style: _style, ...assessment } = c.assessment;
  return { ...c, assessment, subjects: c.subjects.map(({ bankSubjects: _b, dropped: _d, ...s }) => ({ ...s, topicCount: s.topics.length })) };
}

/** Fills unanswered structure questions that have a default, so older profiles still resolve. */
export function withDefaults(config: ExamConfiguration, sel: ExamSelections): ExamSelections {
  const out: ExamSelections = {};
  for (const f of config.structure.fields) {
    if (!matches(f.when, out)) continue;
    const v = sel[f.key] ?? f.defaultOption;
    if (v) out[f.key] = v;
  }
  return out;
}

/** The subjects a student is preparing: their own picks that this exam has, else its preselected ones. */
export function chosenSubjects(config: ExamConfiguration, sel: ExamSelections, names: unknown): ResolvedSubject[] {
  const all = resolveSubjects(config, sel);
  const { kept } = matchSubjects(config, sel, names);
  return kept.length ? all.filter((s) => kept.includes(s.name)) : all.filter((s) => s.preselect);
}
