import { EXAM_CATALOG, getExamConfig, personalizationFrom, type ExamPersonalization } from '../lib/examPersonalization';
import { findExam } from '../lib/examConfig';
import { useExamCatalogue, useExamConfig } from './api/useExamConfig';
import { useProfile } from './api/useProfile';

/**
 * Test Center content for an exam. Exams without hand-made cards take their subjects from the central
 * exam configuration, so a CTET student sees CTET subjects instead of SSC CGL ones.
 */
export function useExamPersonalization(exam: string): ExamPersonalization {
  const known = !exam || Boolean(EXAM_CATALOG[exam]);
  const { profile } = useProfile();
  const { data: catalogue } = useExamCatalogue();
  const found = known ? null : findExam(catalogue, { goal: exam });
  const { data: config } = useExamConfig(found?.examId);
  if (known) return getExamConfig(exam);
  return personalizationFrom(exam, config, profile?.examId === found?.examId ? profile?.examSelections : undefined);
}
