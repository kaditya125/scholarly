import { db } from '../../config/firebase';
import { NotificationPayload, NotificationAnalytics } from '../../core/notifications/NotificationEngine';
import { resolveEmailAllowed, resolveQuietHours } from './notificationPreferences';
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
}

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
    if (doc.avatar === undefined) delete doc.avatar;
    if (doc.actions === undefined) doc.actions = [];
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
      if (payload.category !== 'security') {
        const preferences = await this.getPreferences(payload.userId);
        if (preferences[payload.category] === false) return false;
      }
      const { duplicate } = await this.createNotificationOnce(payload, payload.dedupeKey || payload.id);
      return !duplicate;
    } catch (error: any) {
      logger.error('[Notification] In-app delivery failed', { type: payload.type, error: error?.message });
      return false;
    }
  }

  /** Counts unread, non-archived notifications across the entire inbox (handles legacy `read: false` docs). */
  async getUnreadCount(userId: string): Promise<number> {
    const inbox = this.inboxOf(userId);
    const [modernSnap, legacySnap] = await Promise.all([
      inbox.where('isRead', '==', false).get(),
      inbox.where('read', '==', false).get(),
    ]);
    const seen = new Set<string>();
    let count = 0;
    for (const d of [...modernSnap.docs, ...legacySnap.docs]) {
      if (seen.has(d.id)) continue;
      seen.add(d.id);
      const data = d.data() || {};
      if (data.isRead === true || data.read === true) continue;
      if (data.isArchived === true || data.archived === true) continue;
      count++;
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

    if (clickedActionUrl) {
      await NotificationAnalytics.trackClicked(notificationId, clickedActionUrl);
    }
  }
}

export const notificationService = new NotificationService();
