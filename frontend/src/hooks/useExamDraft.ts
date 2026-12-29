import { useEffect, useRef, useState } from 'react';
import { useExamCatalogue, useExamConfig, useFetchExamConfig } from './api/useExamConfig';
import { findExam, settle, settleSubjects, targetDraft, type ExamSummary, type TargetDraft } from '../lib/examConfig';
import type { LearningProfile } from '../lib/onboardingOptions';

const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]);

/**
 * The profile being edited, kept consistent with its exam: changing the exam or its stage keeps every
 * answer that still fits and drops the rest, and `notice` tells the student what was dropped.
 */
export function useExamDraft(saved: LearningProfile | undefined) {
  const catalogue = useExamCatalogue();
  const fetchConfig = useFetchExamConfig();
  const [draft, setDraft] = useState<LearningProfile>({});
  const [target, setTarget] = useState<TargetDraft>({ kind: '', value: '' });
  const [notice, setNotice] = useState<string | null>(null);
  const [busyExam, setBusyExam] = useState<string | null>(null);
  const seeded = useRef(false);
  const config = useExamConfig(draft.examId);
  const [ready, setReady] = useState(false);

  // Seed once from the saved profile. An older profile names its exam in words, so it is looked up.
  useEffect(() => {
    if (seeded.current || !saved || !catalogue.data) return;
    seeded.current = true;
    const exam = findExam(catalogue.data, saved);
    setDraft({ ...saved, examId: exam?.examId });
    setTarget(targetDraft(saved));
    setReady(true);
  }, [saved, catalogue.data]);

  // Settle the saved answers against the configuration the first time it arrives.
  useEffect(() => {
    if (!config.data || draft.examSelections || !draft.examId) return;
    const sel = settle(config.data, legacySelections(draft));
    setDraft((d) => ({ ...d, examSelections: sel, subjects: settleSubjects(config.data!, sel, d.subjects).subjects }));
  }, [config.data, draft]);

  const patch = (p: Partial<LearningProfile>) => setDraft((d) => ({ ...d, ...p }));

  /** Loads the exam's configuration, then switches to it. Throws if it can't be loaded. */
  const pickExam = async (exam: ExamSummary) => {
    setNotice(null);
    if (exam.examId === draft.examId && config.data) return { config: config.data, next: draft };
    setBusyExam(exam.examId);
    try {
      const c = await fetchConfig(exam.examId);
      const sel = settle(c, undefined);
      const hadExam = Boolean(draft.examId);
      const { subjects, dropped } = settleSubjects(c, sel, hadExam ? draft.subjects : undefined);
      const next: LearningProfile = {
        ...draft, examId: c.examId, goal: c.goal, targetExam: c.goal, examSelections: sel, subjects, target: '', targetKind: '',
      };
      setDraft(next);
      setTarget({ kind: '', value: '' });
      if (hadExam) setNotice(`You switched to ${c.shortName}.${dropped.length ? ` ${list(dropped)} ${dropped.length > 1 ? 'are' : 'is'} not part of it, so we took ${dropped.length > 1 ? 'them' : 'it'} out.` : ''} Your target was cleared. Your level and preferences stay.`);
      return { config: c, next };
    } finally {
      setBusyExam(null);
    }
  };

  const answer = (key: string, value: string) => {
    if (!config.data) return;
    const sel = settle(config.data, { ...draft.examSelections, [key]: value });
    // Only subjects that this answer changes are touched; the student's own picks stay.
    const before = settleSubjects(config.data, draft.examSelections ?? {}, []).subjects;
    const untouched = JSON.stringify(before) === JSON.stringify(draft.subjects ?? []);
    const { subjects, dropped } = settleSubjects(config.data, sel, untouched ? [] : draft.subjects);
    patch({ examSelections: sel, subjects });
    setNotice(!untouched && dropped.length ? `${list(dropped)} ${dropped.length > 1 ? 'are' : 'is'} not part of this choice, so we took ${dropped.length > 1 ? 'them' : 'it'} out. Your other subjects stay.` : null);
  };

  const toggleSubject = (name: string) => {
    const now = draft.subjects ?? [];
    patch({ subjects: now.includes(name) ? now.filter((s) => s !== name) : [...now, name] });
  };

  return {
    catalogue, config: config.data, configFailed: config.isError, retryConfig: () => void config.refetch(),
    ready, draft, patch, target, setTarget, notice, busyExam, pickExam, answer, toggleSubject,
  };
}

/** Answers an older profile kept in flat fields. The server reads them the same way. */
function legacySelections(p: LearningProfile): Record<string, string> {
  const out: Record<string, string> = {};
  const cls = /class\s*(\d+)/i.exec(`${p.classLevel ?? ''} ${p.goal ?? ''}`);
  if (cls) out.classLevel = `class-${cls[1]}`;
  const board = (p.board || (/^(cbse|icse|state board)$/i.test(p.goal ?? '') ? p.goal! : '')).toLowerCase();
  if (board) out.board = board.startsWith('icse') ? 'icse-isc' : board.trim().replace(/[^a-z0-9]+/g, '-');
  const stream = p.stream ?? '';
  const named = /^PCB/.test(stream) ? 'pcb' : /^PCM/.test(stream) ? 'pcm' : { science: 'pcmb', commerce: 'commerce', arts: 'humanities', humanities: 'humanities' }[stream.toLowerCase()];
  if (named) out.stream = named;
  return out;
}
