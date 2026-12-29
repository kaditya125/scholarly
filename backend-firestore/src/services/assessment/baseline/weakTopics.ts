import type { WeakTopic } from '../../../types/quizAttempt.types';
import type { TopicResult } from './analysis';

/** Same scale as quizAttempts.sampleConfidence: eight answers count as a settled sample. */
const confidenceOf = (total: number) => Math.min(1, total / 8);
const keyOf = (examId: string | undefined, topic: string) => `${examId || 'unknown-exam'}::${topic}`;

/**
 * Adds a baseline's topic evidence to what practice has already recorded. Nothing is replaced: a
 * topic already on record gains the new answers, and other exams' topics are left alone.
 */
export function mergeWeakTopics(
  stats: { weakTopics?: unknown; strongTopics?: unknown; weakTopicDetails?: unknown },
  examId: string,
  weak: TopicResult[],
  strong: TopicResult[],
  at: string,
): { weakTopics: string[]; strongTopics: string[]; weakTopicDetails: WeakTopic[] } {
  const names = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  const details = new Map<string, WeakTopic>();
  // The old baseline wrote rows without topicName, which nothing could read. They are dropped here.
  for (const d of Array.isArray(stats.weakTopicDetails) ? (stats.weakTopicDetails as WeakTopic[]) : []) {
    if (d?.topicName) details.set(d.syllabusNodeId ? `node:${d.examId}:${d.syllabusNodeId}` : keyOf(d.examId, d.topicName), d);
  }
  for (const t of weak) {
    const key = keyOf(examId, t.topic);
    const prior = details.get(key);
    const correct = (prior?.correct ?? 0) + t.correct;
    const total = (prior?.total ?? 0) + t.answers;
    details.set(key, {
      ...(prior ?? {}), examId, topicName: t.topic, attempts: (prior?.attempts ?? 0) + 1, correct, incorrect: total - correct, total,
      accuracy: Math.round((correct / total) * 100), confidence: confidenceOf(total), lastAttemptAt: at,
    });
  }
  const weakNames = weak.map((t) => t.topic);
  const strongNames = strong.map((t) => t.topic);
  return {
    weakTopics: [...new Set([...weakNames, ...names(stats.weakTopics)])].slice(0, 12),
    // Two or three answers can't overrule weakness that practice has measured, so those stay weak.
    strongTopics: [...new Set([...names(stats.strongTopics), ...strongNames.filter((t) => !names(stats.weakTopics).includes(t))])].filter((t) => !weakNames.includes(t)).slice(-12),
    weakTopicDetails: [...details.values()].sort((a, b) => a.accuracy - b.accuracy).slice(0, 24),
  };
}
