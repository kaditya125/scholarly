import { randomUUID } from 'crypto';
import { db } from '../../../config/firebase';
import { FEEDBACK, preferencesSchema, type PairPreferences, type Speaker } from './contract';
import { redact } from './sanitize';

/**
 * The companions' own small memory: how a student wants to be talked to, and the few things they asked
 * to be remembered. One document per student, apart from every academic record. Conversations are not
 * stored here or anywhere on the server. Only this service reads it; browsers have no Firestore access.
 */
export interface PairNote { id: string; text: string; createdAt: number; /** The companion it was told to; all of them may use it. */ by?: Speaker }
export interface PairState {
  preferences: PairPreferences;
  notes: PairNote[];
  feedback: Partial<Record<(typeof FEEDBACK)[number], number>>;
}

const COLLECTION = 'companion_state';
export const MAX_NOTES = 12;
/** A note not confirmed again within this time is dropped. */
export const NOTE_DAYS = 180;
const fresh = (n: any, now: number): n is PairNote => typeof n?.id === 'string' && typeof n?.text === 'string' && now - n.createdAt < NOTE_DAYS * 86_400_000;
/** Never kept, even when asked: it is not needed to study. */
const PRIVATE = /\b(removed\]|password|otp|aadhaa?r|pan card|account number|bimaari|disease|illness|diagnos\w+|medicine|dawai|pregnan\w+|religion|dharm|caste|jaati|salary|address|ghar ka pata)\b|removed\]/i;

export class PairMemoryService {
  private ref(userId: string) { return db.collection(COLLECTION).doc(userId); }

  async get(userId: string, now = Date.now()): Promise<PairState> {
    const data = (await this.ref(userId).get()).data() ?? {};
    const prefs = preferencesSchema.safeParse(data.preferences ?? {});
    return {
      preferences: prefs.success ? prefs.data : {},
      notes: (Array.isArray(data.notes) ? data.notes : []).filter((n: unknown) => fresh(n, now)),
      feedback: data.feedback ?? {},
    };
  }

  async setPreferences(userId: string, patch: PairPreferences): Promise<void> {
    await this.ref(userId).set({ preferences: patch, updatedAt: Date.now() }, { merge: true });
  }

  /** Called only after the student pressed the button that says what will be remembered. */
  async remember(userId: string, raw: string, now = Date.now(), by?: Speaker): Promise<PairNote | null> {
    const text = redact(raw).slice(0, 120);
    if (text.length < 3 || PRIVATE.test(text)) return null;
    const ref = this.ref(userId);
    return db.runTransaction(async (tx) => {
      const kept: PairNote[] = ((await tx.get(ref)).data()?.notes ?? []).filter((n: unknown) => fresh(n, now));
      const note: PairNote = { id: randomUUID(), text, createdAt: now, ...(by ? { by } : {}) };
      const others = kept.filter((n) => n.text.toLowerCase() !== text.toLowerCase());
      tx.set(ref, { notes: [note, ...others].slice(0, MAX_NOTES), updatedAt: now }, { merge: true });
      return note;
    });
  }

  async forget(userId: string, noteId: string): Promise<void> {
    const ref = this.ref(userId);
    await db.runTransaction(async (tx) => {
      const notes: PairNote[] = (await tx.get(ref)).data()?.notes ?? [];
      tx.set(ref, { notes: notes.filter((n) => n.id !== noteId), updatedAt: Date.now() }, { merge: true });
    });
  }

  /** Everything: notes, feedback and preferences. */
  async forgetAll(userId: string): Promise<void> {
    await this.ref(userId).delete();
  }

  async feedback(userId: string, kind: (typeof FEEDBACK)[number]): Promise<void> {
    const ref = this.ref(userId);
    await db.runTransaction(async (tx) => {
      const data = (await tx.get(ref)).data() ?? {};
      const change: PairPreferences = kind === 'too_frequent' ? { frequency: 'quiet' } : kind === 'too_long' ? { style: 'short' } : kind === 'simpler' ? { style: 'simple' } : {};
      tx.set(ref, { feedback: { [kind]: Number(data.feedback?.[kind] ?? 0) + 1 }, ...(Object.keys(change).length ? { preferences: change } : {}), updatedAt: Date.now() }, { merge: true });
    });
  }
}
export const pairMemoryService = new PairMemoryService();
