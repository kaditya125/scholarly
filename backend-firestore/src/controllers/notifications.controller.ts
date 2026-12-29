import { Request, Response } from 'express';
import { z } from 'zod';
import { db } from '../config/firebase';
import { InAppNotification, notificationService } from '../services/notification/notification.service';
import { sanitizePreferences } from '../services/notification/notificationPreferences';
import { logger } from '../utils/logger';

const DEFAULT_NOTIFICATIONS = [
  {
    title: 'Welcome to Sadhya',
    body: 'Your account has been created successfully. Welcome to your AI-powered learning journey!',
    category: 'system',
    type: 'welcome',
    priority: 'high',
    actionUrl: '/dashboard',
    isRead: false,
    read: false,
    isArchived: false,
    archived: false,
  },
  {
    title: 'Complete Your Profile',
    body: 'Finish your profile to unlock AI personalization and tailored study roadmaps.',
    category: 'learning',
    type: 'profile',
    priority: 'medium',
    actionUrl: '/onboarding',
    isRead: false,
    read: false,
    isArchived: false,
    archived: false,
  },
  {
    title: 'AI Baseline Assessment',
    body: 'Take the assessment to discover your academic level and build your Student Digital Twin.',
    category: 'ai',
    type: 'assessment',
    priority: 'high',
    actionUrl: '/baseline-assessment',
    isRead: false,
    read: false,
    isArchived: false,
    archived: false,
  },
  {
    title: 'Create Your First Notebook',
    body: 'Upload a PDF or add notes to build your first interactive study workspace.',
    category: 'learning',
    type: 'education',
    priority: 'medium',
    actionUrl: '/notebooks',
    isRead: false,
    read: false,
    isArchived: false,
    archived: false,
  },
  {
    title: 'Chat with AI Tutor',
    body: 'Ask any question and receive step-by-step explanations from your AI assistant.',
    category: 'ai',
    type: 'ai_message',
    priority: 'medium',
    actionUrl: '/chat',
    isRead: false,
    read: false,
    isArchived: false,
    archived: false,
  }
];

const PAGE_MAX = 100;
const BATCH_MAX = 400; // Firestore rejects batches above 500 writes
const VALID_ID_RE = /^[A-Za-z0-9_.:-]{1,160}$/;

const inboxOf = (uid: string) => db.collection('users').doc(uid).collection('notifications');

function isValidId(raw: unknown): raw is string {
  return typeof raw === 'string' && VALID_ID_RE.test(raw) && !raw.includes('..');
}

/** Normalizes legacy docs (Timestamps, read/archived/message aliases) into one consistent DTO. */
function toDto(id: string, userId: string, data: Record<string, any>) {
  const raw = data.createdAt ?? data.timestamp;
  const createdAt = typeof raw === 'string' ? raw : raw?.toDate?.().toISOString() ?? new Date(0).toISOString();
  const rawUpdated = data.updatedAt ?? createdAt;
  const updatedAt = typeof rawUpdated === 'string' ? rawUpdated : rawUpdated?.toDate?.().toISOString() ?? createdAt;
  const body = data.body || data.message || '';
  const isRead = Boolean(data.isRead || data.read);
  const isArchived = Boolean(data.isArchived || data.archived);
  const recipientId = data.recipientId || data.userId || userId;
  return {
    id,
    userId: recipientId,
    recipientId,
    senderId: data.senderId ?? null,
    category: data.category || 'system',
    type: data.type || 'system',
    title: data.title || 'Notification',
    body,
    message: body,
    priority: data.priority || 'medium',
    avatar: data.avatar,
    targetBadge: data.targetBadge,
    quote: data.quote,
    targetId: data.targetId ?? null,
    actionUrl: data.actionUrl || '',
    actions: Array.isArray(data.actions) ? data.actions : [],
    actionState: data.actionState ?? null,
    metadata: data.metadata && typeof data.metadata === 'object' ? data.metadata : {},
    isRead,
    read: isRead,
    isArchived,
    archived: isArchived,
    createdAt,
    updatedAt,
  };
}

/**
 * What a signed-in student may put in their OWN inbox. Anything addressed to somebody else
 * (friend_request, friend_accepted, dm.received, study_group_added, class_announcement, etc.)
 * is strictly server-authoritative and written only by the service that performed the action.
 */
const SelfNotificationSchema = z.object({
  type: z.enum(['welcome', 'podcast_ready', 'test_scheduled', 'quiz_completed', 'assessment', 'achievement', 'system']),
  category: z.enum(['learning', 'ai', 'achievement', 'system']),
  title: z.string().trim().min(1).max(100),
  body: z.string().trim().min(1).max(500),
  priority: z.enum(['high', 'medium', 'low']).default('medium'),
  // In-app paths only: "//host" and "/\\host" are read by browsers as another site.
  actionUrl: z.string().max(300).regex(/^\/(?![/\\])/).optional(),
  actions: z.array(z.string().min(1).max(30)).max(2).optional(),
  /** Same key = same notification, so a remounted page cannot announce one event twice. */
  dedupeKey: z.string().regex(/^[A-Za-z0-9_.:-]{1,120}$/).optional(),
});

const ActionSchema = z.object({ actionState: z.enum(['accepted', 'declined', 'joined', 'ignored']) });

export class NotificationsController {
  private fail(res: Response, operation: string, error: any) {
    if (error?.code === 5) return res.status(404).json({ error: 'Notification not found' });
    logger.error(`[Notifications] ${operation} failed`, { error: error?.message });
    return res.status(500).json({ error: 'Could not complete the notification request' });
  }

  /**
   * Lists newest notifications for the authenticated user with cursor pagination and an
   * authoritative server-side unread count. Seeds starter items once for an empty inbox.
   */
  async getNotifications(req: Request, res: Response) {
    try {
      const userId = (req as any).user.uid;
      const limit = Math.min(Math.max(Math.trunc(Number(req.query.limit)) || 20, 1), PAGE_MAX);
      const cursor = typeof req.query.cursor === 'string' && req.query.cursor.trim() ? req.query.cursor.trim() : undefined;
      if (cursor && !isValidId(cursor)) {
        return res.status(400).json({ error: 'Invalid cursor' });
      }

      const inbox = inboxOf(userId);
      let q: any = inbox.orderBy('createdAt', 'desc');
      if (cursor) {
        const cursorSnap = await inbox.doc(cursor).get();
        if (!cursorSnap.exists) {
          return res.status(400).json({ error: 'Invalid cursor' });
        }
        q = q.startAfter(cursorSnap);
      }

      let snapshot = await q.limit(limit).get();
      if (snapshot.empty && !cursor) {
        const batch = db.batch();
        const now = Date.now();
        DEFAULT_NOTIFICATIONS.forEach((item, index) => {
          // Fixed ids: two tabs opening together must not seed the starter set twice.
          const ref = inbox.doc(`starter-${index}`);
          const at = new Date(now - (DEFAULT_NOTIFICATIONS.length - 1 - index) * 60000).toISOString();
          batch.set(ref, {
            id: ref.id,
            userId,
            recipientId: userId,
            senderId: null,
            message: item.body,
            targetId: null,
            actionState: null,
            metadata: {},
            ...item,
            createdAt: at,
            updatedAt: at,
          });
        });
        await batch.commit();
        snapshot = await inbox.orderBy('createdAt', 'desc').limit(limit).get();
      }

      const notifications = snapshot.docs
        .map((d: any) => toDto(d.id, userId, d.data()))
        .sort((a: any, b: any) => b.createdAt.localeCompare(a.createdAt));
      const unreadCount = await notificationService.getUnreadCount(userId);
      const nextCursor = snapshot.size === limit ? snapshot.docs[snapshot.docs.length - 1]?.id ?? null : null;

      res.status(200).json({
        notifications,
        unreadCount,
        nextCursor,
        hasMore: snapshot.size === limit,
      });
    } catch (error: any) {
      this.fail(res, 'list', error);
    }
  }

  /** Lightweight authoritative unread badge count for the caller's inbox. */
  async getUnreadCount(req: Request, res: Response) {
    try {
      const userId = (req as any).user.uid;
      const unreadCount = await notificationService.getUnreadCount(userId);
      res.status(200).json({ unreadCount });
    } catch (error: any) {
      this.fail(res, 'unread-count', error);
    }
  }

  /** Adds a safe self-notification to the caller's OWN inbox (never another user's). */
  async createForSelf(req: Request, res: Response) {
    const parsed = SelfNotificationSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid notification' });
    try {
      const userId = (req as any).user.uid;
      const { dedupeKey, ...fields } = parsed.data;
      const id = dedupeKey ? `self-${dedupeKey}` : undefined;
      const result = await notificationService.createNotificationOnce(
        { ...fields, userId, recipientId: userId, senderId: null } as InAppNotification,
        id,
      );
      if (result.duplicate) {
        return res.status(200).json({ id: result.id, duplicate: true });
      }
      res.status(201).json({ id: result.id });
    } catch (error: any) {
      this.fail(res, 'create', error);
    }
  }

  /** Marks a single notification as read (idempotent; only in caller's own inbox). */
  async markAsRead(req: Request, res: Response) {
    if (!isValidId(req.params.id)) return res.status(400).json({ error: 'Invalid notification id' });
    try {
      const userId = (req as any).user.uid;
      await inboxOf(userId).doc(req.params.id).update({
        isRead: true,
        read: true,
        updatedAt: new Date().toISOString(),
      });
      const unreadCount = await notificationService.getUnreadCount(userId);
      res.status(200).json({ success: true, unreadCount });
    } catch (error: any) {
      this.fail(res, 'read', error);
    }
  }

  /** Marks all unread notifications (including legacy `read: false` docs) as read in safe batches. */
  async markAllAsRead(req: Request, res: Response) {
    try {
      const userId = (req as any).user.uid;
      const inbox = inboxOf(userId);
      const [modernSnap, legacySnap] = await Promise.all([
        inbox.where('isRead', '==', false).get(),
        inbox.where('read', '==', false).get(),
      ]);
      const refs = new Map<string, any>();
      for (const d of [...modernSnap.docs, ...legacySnap.docs]) {
        refs.set(d.id, d.ref);
      }
      const docs = [...refs.values()];
      const now = new Date().toISOString();
      for (let i = 0; i < docs.length; i += BATCH_MAX) {
        const batch = db.batch();
        docs.slice(i, i + BATCH_MAX).forEach((ref) =>
          batch.update(ref, { isRead: true, read: true, updatedAt: now })
        );
        await batch.commit();
      }
      res.status(200).json({ success: true, count: docs.length, unreadCount: 0 });
    } catch (error: any) {
      this.fail(res, 'read-all', error);
    }
  }

  /** Archives a single notification (only in caller's own inbox). */
  async archive(req: Request, res: Response) {
    if (!isValidId(req.params.id)) return res.status(400).json({ error: 'Invalid notification id' });
    try {
      const userId = (req as any).user.uid;
      await inboxOf(userId).doc(req.params.id).update({
        isArchived: true,
        archived: true,
        updatedAt: new Date().toISOString(),
      });
      const unreadCount = await notificationService.getUnreadCount(userId);
      res.status(200).json({ success: true, unreadCount });
    } catch (error: any) {
      this.fail(res, 'archive', error);
    }
  }

  /** Records which button the student pressed. The domain action itself goes through its own API. */
  async setAction(req: Request, res: Response) {
    if (!isValidId(req.params.id)) return res.status(400).json({ error: 'Invalid notification id' });
    const parsed = ActionSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid action' });
    try {
      const userId = (req as any).user.uid;
      await inboxOf(userId).doc(req.params.id).update({
        actionState: parsed.data.actionState,
        isRead: true,
        read: true,
        updatedAt: new Date().toISOString(),
      });
      const unreadCount = await notificationService.getUnreadCount(userId);
      res.status(200).json({ success: true, unreadCount });
    } catch (error: any) {
      this.fail(res, 'action', error);
    }
  }

  /** The stored preferences, in the shape the settings screen saved them. */
  async getPreferences(req: Request, res: Response) {
    try {
      const doc = await db
        .collection('users').doc((req as any).user.uid)
        .collection('notification_preferences').doc('config').get();
      res.status(200).json({ preferences: sanitizePreferences(doc.data()) });
    } catch (error: any) {
      this.fail(res, 'preferences read', error);
    }
  }

  /** Updates notification preferences using strict key/type whitelist. */
  async updatePreferences(req: Request, res: Response) {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ error: 'Invalid preferences payload' });
    }
    try {
      await notificationService.updatePreferences((req as any).user.uid, sanitizePreferences(req.body));
      res.status(200).json({ success: true });
    } catch (error: any) {
      this.fail(res, 'preferences update', error);
    }
  }
}
