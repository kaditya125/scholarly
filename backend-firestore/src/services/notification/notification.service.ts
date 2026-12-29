import { db } from '../../config/firebase';
import { NotificationPayload, NotificationAnalytics } from '../../core/notifications/NotificationEngine';
import { resolveEmailAllowed, resolveQuietHours } from './notificationPreferences';
import { announceNotifications } from '../../core/live/liveHub';
import { logger } from '../../utils/logger';
import { v4 as uuidv4 } from 'uuid';

export interface NotificationDocument extends NotificationPayload {
  id: string;
  recipientId: string;
  senderId: string | null;
  message: string;
  read: boolean;
  isRead: boolean;
  archived: boolean;
  isArchived: boolean;
  actionState: 'accepted' | 'declined' | 'joined' | 'ignored' | null;
  targetId: string | null;
  /** ISO string, like every other inbox writer: Firestore cannot order a mix of strings and Timestamps. */
  createdAt: string;
  updatedAt: string;
}

/** Extra card fields the in-app inbox renders; other channels ignore them. */
export interface InAppNotification extends NotificationPayload {
  avatar?: string;
  actions?: string[];
  /** Who did it, in words. The name always comes from the server's own directory. */
  actorName?: string;
  /** The conversation it belongs to (`dm:{uid}`, `group:{id}`), so a muted one stays quiet. Not stored. */
  muteKey?: string;
  /** After this moment it is no longer shown or counted. */
  expiresAt?: Date;
}

/** One inbox entry per conversation, however many messages arrive before it is opened. */
export interface ThreadNotification extends Omit<InAppNotification, 'title' | 'dedupeKey' | 'id'> {
  threadKey: string;
  messageId: string;
  title: (count: number) => string;
  /** Whether the reader still has unread messages there. Asked last, so an open chat announces nothing. */
  stillUnread?: () => Promise<boolean>;
}

/** Reading further than this for a badge that shows "99+" would only cost money. */
const UNREAD_READ_LIMIT = 500;

export const threadId = (threadKey: string) => `thread-${threadKey}`;

export function isExpired(data: Record<string, any>, now = Date.now()): boolean {
  const at = data.expiresAt;
  const ms = at instanceof Date ? at.getTime() : typeof at?.toMillis === 'function' ? at.toMillis() : NaN;
  return ms <= now;
}

const isUnread = (d: Record<string, any>) => d.isRead !== true && d.read !== true && d.isArchived !== true && d.archived !== true;

export interface UserNotificationPreferences {
  [key: string]: any;
  // Category flags (flat for backward compatibility)
  learning: boolean;
  ai: boolean;
  system: boolean;
  security: boolean;
  social: boolean;
  administrative: boolean;
  subscription: boolean;
  payment: boolean;
  achievement: boolean;
  reminder: boolean;
  progress: boolean;
  recommendation: boolean;

  // Channel settings
  channels: {
    inApp: boolean;
    push: boolean;
    email: boolean;
    whatsapp: boolean;
    sms: boolean;
  };

  // Contacts
  phoneNumber?: string;
  whatsappNumber?: string;
  preferredChannels: ('inApp' | 'push' | 'email' | 'whatsapp' | 'sms')[];
  quietHours?: { start: string; end: string }; // e.g. { start: "22:00", end: "07:00" }
  timezone: string;
  /** Conversations that must not notify: `dm:{uid}` or `group:{groupId}`. */
  mutedConversations: string[];
  consent: {
    marketing: boolean;
    transactional: boolean;
    lastUpdated: number;
  };
}

const SAFE_INTERNAL_PATH_RE = /^\/(?![/\\])/;

/** Ensures any stored notification actionUrl is strictly an in-app relative path. */
export function sanitizeActionUrl(url?: string): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  return SAFE_INTERNAL_PATH_RE.test(trimmed) && trimmed.length <= 300 ? trimmed : '';
}

function isAlreadyExistsError(error: any): boolean {
  return error?.code === 6 || error?.code === 'already-exists' || /ALREADY_EXISTS/i.test(String(error?.message || ''));
}

class NotificationService {
  private inboxOf(userId: string) {
    return db.collection('users').doc(userId).collection('notifications');
  }

  private getDefaults(): UserNotificationPreferences {
    return {
      learning: true,
      ai: true,
      system: true,
      security: true,
      social: true,
      administrative: true,
      subscription: true,
      payment: true,
      achievement: true,
      reminder: true,
      progress: true,
      recommendation: true,
      channels: {
        inApp: true,
        push: true,
        email: true,
        whatsapp: false, // off by default, opt-in
        sms: false // off by default, opt-in
      },
      preferredChannels: ['inApp', 'push'],
      timezone: 'Asia/Kolkata',
      mutedConversations: [],
      consent: {
        marketing: false,
        transactional: true,
        lastUpdated: Date.now()
      }
    };
  }

  /**
   * Retrieves user's notification preferences from the configured `default` Firestore database.
   */
  async getPreferences(userId: string): Promise<UserNotificationPreferences> {
    const doc = await db.collection('users').doc(userId).collection('notification_preferences').doc('config').get();

    const defaults = this.getDefaults();
    if (!doc.exists) {
      return defaults;
    }

    const data = doc.data() || {};
    return {
      ...defaults,
      ...data,
      channels: {
        ...defaults.channels,
        ...(data.channels || {})
      },
      consent: {
        ...defaults.consent,
        ...(data.consent || {})
      },
      // Security notifications are never mutable via user preferences.
      security: true,
      // Translates settings screen's boolean + from/to shape into { start, end }.
      quietHours: resolveQuietHours(data, data.timezone || defaults.timezone),
    } as UserNotificationPreferences;
  }

  /** Updates user's notification preferences. */
  async updatePreferences(userId: string, updates: Partial<UserNotificationPreferences>): Promise<void> {
    await db
      .collection('users')
      .doc(userId)
      .collection('notification_preferences')
      .doc('config')
      .set(updates, { merge: true });
  }

  /** Mutes or unmutes one conversation. */
  async setConversationMuted(userId: string, key: string, muted: boolean): Promise<string[]> {
    const ref = db.collection('users').doc(userId).collection('notification_preferences').doc('config');
    return db.runTransaction(async (tx) => {
      const current: string[] = (await tx.get(ref)).data()?.mutedConversations ?? [];
      const next = [...current.filter((k) => k !== key), ...(muted ? [key] : [])].slice(-500);
      tx.set(ref, { mutedConversations: next }, { merge: true });
      return next;
    });
  }

  /** Whether the student wants this at all. Security notifications cannot be turned off. */
  private async wanted(payload: Pick<InAppNotification, 'userId' | 'category' | 'muteKey'>): Promise<boolean> {
    if (payload.category === 'security') return true;
    const preferences = await this.getPreferences(payload.userId);
    if (preferences[payload.category] === false) return false;
    return !(payload.muteKey && preferences.mutedConversations.includes(payload.muteKey));
  }

  private buildDoc(payload: InAppNotification, notificationId: string): NotificationDocument {
    const now = new Date().toISOString();
    const cleanBody = String(payload.body ?? '').slice(0, 500);
    const cleanTitle = String(payload.title ?? 'Notification').slice(0, 100);
    const safeUrl = sanitizeActionUrl(payload.actionUrl);

    const doc: NotificationDocument = {
      ...payload,
      id: notificationId,
      userId: payload.userId,
      recipientId: payload.userId,
      senderId: payload.senderId ?? null,
      title: cleanTitle,
      body: cleanBody,
      message: cleanBody,
      actionUrl: safeUrl,
      targetId: payload.targetId ?? null,
      actionState: null,
      metadata: payload.metadata || {},
      isRead: false,
      read: false,
      isArchived: false,
      archived: false,
      createdAt: now,
      updatedAt: now,
    };

    // Keep clean document shape — don't store undefined fields.
    if (doc.actions === undefined) doc.actions = [];
    delete (doc as any).muteKey;
    for (const key of Object.keys(doc)) if ((doc as any)[key] === undefined) delete (doc as any)[key];
    return doc;
  }

  /**
   * Stores a notification atomically when a deterministic id/dedupeKey is provided so concurrent
   * calls or worker retries never overwrite or duplicate an existing notification.
   */
  async createNotificationOnce(
    payload: InAppNotification,
    id?: string
  ): Promise<{ id: string; duplicate: boolean }> {
    const deterministicId = id || payload.dedupeKey || payload.id;
    const notificationId = deterministicId || uuidv4();
    const ref = this.inboxOf(payload.userId).doc(notificationId);
    const doc = this.buildDoc(payload, notificationId);

    if (deterministicId && typeof (ref as any).create === 'function') {
      try {
        await (ref as any).create(doc);
        announceNotifications(payload.userId);
        return { id: notificationId, duplicate: false };
      } catch (error: any) {
        if (isAlreadyExistsError(error)) {
          return { id: notificationId, duplicate: true };
        }
        throw error;
      }
    }

    if (deterministicId) {
      // Fallback for minimal mock refs without .create(): check existence atomically if tx available.
      const existing = await ref.get();
      if (existing.exists) return { id: notificationId, duplicate: true };
    }

    await ref.set(doc);
    announceNotifications(payload.userId);
    return { id: notificationId, duplicate: false };
  }

  /**
   * Stores a newly generated notification into Firestore (`default` database).
   */
  async createNotification(payload: InAppNotification, id?: string): Promise<string> {
    const result = await this.createNotificationOnce(payload, id);
    return result.id;
  }

  /**
   * Writes straight to the student's inbox, honouring category mutes (except `security`, which
   * can never be muted) and deterministic dedupe keys. Never throws: the action being announced
   * has already succeeded and must not fail because its notification did.
   */
  async notifyInApp(payload: InAppNotification): Promise<boolean> {
    try {
      if (!(await this.wanted(payload))) return false;
      const { duplicate } = await this.createNotificationOnce(payload, payload.dedupeKey || payload.id);
      return !duplicate;
    } catch (error: any) {
      logger.error('[Notification] In-app delivery failed', { type: payload.type, error: error?.message });
      return false;
    }
  }

  /**
   * Announces a message, folding it into the conversation's entry while that is still unread:
   * "New message from Rahul" becomes "3 new messages from Rahul". Never throws.
   */
  async notifyThread(input: ThreadNotification): Promise<boolean> {
    const { threadKey, messageId, title, stillUnread, ...rest } = input;
    try {
      if (!(await this.wanted(rest))) return false;
      const id = threadId(threadKey);
      const ref = this.inboxOf(rest.userId).doc(id);
      const written = await db.runTransaction(async (tx) => {
        const before = (await tx.get(ref)).data();
        if (before?.metadata?.lastMessageId === messageId) return false; // the same message, delivered twice
        const count = before && isUnread(before) ? (Number(before.metadata?.count) || 1) + 1 : 1;
        tx.set(ref, this.buildDoc({ ...rest, title: title(count), metadata: { ...rest.metadata, count, lastMessageId: messageId } }, id));
        return true;
      });
      if (!written) return false;
      // Asked after writing: if they read it meanwhile, whoever comes second clears the entry.
      if (stillUnread && !(await stillUnread())) {
        await this.clearThread(rest.userId, threadKey);
        return false;
      }
      announceNotifications(rest.userId);
      return true;
    } catch (error: any) {
      logger.error('[Notification] Message notification failed', { type: rest.type, error: error?.message });
      return false;
    }
  }

  /** The conversation has been read, so its entry is too. Never throws. */
  async clearThread(userId: string, threadKey: string): Promise<void> {
    try {
      const ref = this.inboxOf(userId).doc(threadId(threadKey));
      const data = (await ref.get()).data();
      if (!data || !isUnread(data)) return;
      await ref.update({ isRead: true, read: true, updatedAt: new Date().toISOString() });
      announceNotifications(userId);
    } catch (error: any) {
      logger.warn('[Notification] Could not clear a conversation entry', { error: error?.message });
    }
  }

  /** After an edit or delete, the preview must not keep showing the old words. Never throws. */
  async updateThreadPreview(userId: string, threadKey: string, messageId: string, body: string): Promise<void> {
    try {
      const ref = this.inboxOf(userId).doc(threadId(threadKey));
      const data = (await ref.get()).data();
      if (data?.metadata?.lastMessageId !== messageId) return;
      await ref.update({ body: body.slice(0, 500), message: body.slice(0, 500), updatedAt: new Date().toISOString() });
      announceNotifications(userId);
    } catch (error: any) {
      logger.warn('[Notification] Could not update a message preview', { error: error?.message });
    }
  }

  /**
   * Closes open requests about one thing: records the answer, or with `null` removes them because
   * the request was withdrawn. Never throws.
   */
  async settleRequests(userId: string, targetId: string, type: string, outcome: 'accepted' | 'declined' | null): Promise<void> {
    try {
      const snap = await this.inboxOf(userId).where('targetId', '==', targetId).get();
      const open = snap.docs.filter((d) => d.data().type === type && !d.data().actionState);
      if (!open.length) return;
      await Promise.all(open.map((d) => (outcome
        ? d.ref.update({ actionState: outcome, isRead: true, read: true, updatedAt: new Date().toISOString() })
        : d.ref.delete())));
      announceNotifications(userId);
    } catch (error: any) {
      logger.warn('[Notification] Could not settle a request', { type, error: error?.message });
    }
  }

  /** Marks entries read by id, for steps that are now done. Missing ones are skipped. Never throws. */
  async markDone(userId: string, ids: string[]): Promise<void> {
    const results = await Promise.allSettled(ids.map(async (id) => {
      const ref = this.inboxOf(userId).doc(id);
      const data = (await ref.get()).data();
      if (!data || !isUnread(data)) return false;
      await ref.update({ isRead: true, read: true, updatedAt: new Date().toISOString() });
      return true;
    }));
    if (results.some((r) => r.status === 'fulfilled' && r.value)) announceNotifications(userId);
  }

  /** Counts unread, non-archived notifications across the entire inbox (handles legacy `read: false` docs). */
  async getUnreadCount(userId: string): Promise<number> {
    const inbox = this.inboxOf(userId);
    const [modernSnap, legacySnap] = await Promise.all([
      inbox.where('isRead', '==', false).limit(UNREAD_READ_LIMIT).get(),
      inbox.where('read', '==', false).limit(UNREAD_READ_LIMIT).get(),
    ]);
    const seen = new Set<string>();
    let count = 0;
    for (const d of [...modernSnap.docs, ...legacySnap.docs]) {
      if (seen.has(d.id)) continue;
      seen.add(d.id);
      const data = d.data() || {};
      if (isUnread(data) && !isExpired(data)) count++;
    }
    return count;
  }

  /** Whether the student's email choices allow this category. */
  emailAllowed(preferences: UserNotificationPreferences, category: string): boolean {
    return resolveEmailAllowed(preferences, category);
  }

  /** Marks a notification as read and tracks CTR if clicked. */
  async markRead(userId: string, notificationId: string, clickedActionUrl?: string): Promise<void> {
    const docRef = this.inboxOf(userId).doc(notificationId);
    await docRef.update({
      isRead: true,
      read: true,
      updatedAt: new Date().toISOString(),
    });
    announceNotifications(userId);

    if (clickedActionUrl) {
      await NotificationAnalytics.trackClicked(notificationId, clickedActionUrl);
    }
  }
}

export const notificationService = new NotificationService();
