import { api } from './client';
import type { Emotion } from '../companion/emotions';
import type { PairPrefs } from '../companion/pair/prefs';

/** Same shapes as backend-firestore/src/services/companion/pair/contract.ts. */
export type PairAction = {
  id: string;
  label: string;
  level: 'recommend' | 'prepare' | 'execute' | 'confirm';
  requiresConfirmation: boolean;
  /** What will change, in words, when it needs a yes. */
  confirm?: string;
  run:
    | { kind: 'page'; page: string }
    | { kind: 'link'; to: string }
    | { kind: 'test'; test: Record<string, unknown> }
    | { kind: 'tutor'; prompt: string }
    | { kind: 'local'; what: 'break' | 'focus' | 'rebalance_plan' | 'read_notifications' }
    | { kind: 'remember'; note: string };
};
export interface ServerDecision {
  id: string;
  source: 'ai' | 'rules';
  fallback?: string;
  silent: boolean;
  event: string;
  intent: string;
  lines: { who: 'male' | 'female'; text: string; emotion: Emotion; gesture?: string }[];
  action: PairAction | null;
  priority: number;
}
export interface PairNote { id: string; text: string; createdAt: number }
export interface RespondBody {
  trigger: { type: 'question'; text: string } | { type: 'event'; event: string; data: { accuracy?: number; topic?: string } };
  page: string;
  lang: 'hi' | 'en';
  style: 'normal' | 'short' | 'simple';
  unread?: number;
  recent: { who: 'student' | 'male' | 'female'; text: string }[];
}
export type FeedbackKind = 'helpful' | 'not_helpful' | 'too_frequent' | 'too_long' | 'not_relevant' | 'simpler' | 'focus';

export const companionPairApi = {
  respond: async (body: RespondBody, signal?: AbortSignal): Promise<ServerDecision> => (await api.post('/companion/respond', body, { signal, timeout: 14_000 })).data,
  state: async (): Promise<{ preferences: Partial<PairPrefs>; notes: PairNote[] }> => (await api.get('/companion/state')).data,
  savePreferences: async (p: Partial<PairPrefs>): Promise<void> => void (await api.patch('/companion/preferences', p)),
  remember: async (text: string): Promise<PairNote> => (await api.post('/companion/memory', { text })).data.note,
  forget: async (id: string): Promise<void> => void (await api.delete(`/companion/memory/${encodeURIComponent(id)}`)),
  forgetAll: async (): Promise<void> => void (await api.delete('/companion/memory')),
  feedback: async (kind: FeedbackKind, intent?: string, source?: string): Promise<void> => void (await api.post('/companion/feedback', { kind, ...(intent ? { intent } : {}), ...(source ? { source } : {}) })),
};
