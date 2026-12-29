import { api } from './client';
import type { Emotion } from '../companion/emotions';
import type { PairPrefs } from '../companion/pair/prefs';
import type { CompanionKey } from '../companion/registry';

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
    | { kind: 'remember'; note: string; by?: CompanionKey };
};
export interface ServerDecision {
  id: string;
  source: 'ai' | 'rules';
  fallback?: string;
  silent: boolean;
  event: string;
  intent: string;
  primary: CompanionKey;
  lines: { who: CompanionKey; text: string; emotion: Emotion; gesture?: string }[];
  /** Acting without words. */
  reactions?: { who: CompanionKey; emotion: Emotion; gesture?: string }[];
  action: PairAction | null;
  priority: number;
}
export interface PairNote { id: string; text: string; createdAt: number; by?: CompanionKey }
export interface RespondBody {
  trigger: { type: 'question'; text: string } | { type: 'event'; event: string; data: { accuracy?: number; topic?: string; title?: string; days?: number; minutes?: number } };
  page: string;
  lang: 'hi' | 'en';
  style: 'normal' | 'short' | 'simple';
  unread?: number;
  recent: { who: 'student' | CompanionKey; text: string }[];
  /** Who can speak here; everybody by default. */
  cast?: CompanionKey[];
  to?: CompanionKey;
  declined?: string[];
}
export type FeedbackKind = 'helpful' | 'not_helpful' | 'too_frequent' | 'too_long' | 'not_relevant' | 'simpler' | 'focus';

export const companionPairApi = {
  respond: async (body: RespondBody, signal?: AbortSignal): Promise<ServerDecision> => (await api.post('/companion/respond', body, { signal, timeout: 14_000 })).data,
  /** For the public pages: only the typed question goes, nothing about the person. */
  askAsVisitor: async (body: Pick<RespondBody, 'trigger' | 'page' | 'lang' | 'recent' | 'cast' | 'to'>, signal?: AbortSignal): Promise<ServerDecision> => (await api.post('/companion/visitor', body, { signal, timeout: 14_000 })).data,
  state: async (): Promise<{ preferences: Partial<PairPrefs>; notes: PairNote[] }> => (await api.get('/companion/state')).data,
  savePreferences: async (p: Partial<PairPrefs>): Promise<void> => void (await api.patch('/companion/preferences', p)),
  remember: async (text: string, by?: CompanionKey): Promise<PairNote> => (await api.post('/companion/memory', { text, ...(by ? { by } : {}) })).data.note,
  forget: async (id: string): Promise<void> => void (await api.delete(`/companion/memory/${encodeURIComponent(id)}`)),
  forgetAll: async (): Promise<void> => void (await api.delete('/companion/memory')),
  feedback: async (kind: FeedbackKind, intent?: string, source?: string): Promise<void> => void (await api.post('/companion/feedback', { kind, ...(intent ? { intent } : {}), ...(source ? { source } : {}) })),
};
