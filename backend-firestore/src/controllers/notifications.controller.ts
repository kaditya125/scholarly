import { Request, Response } from 'express';
import { z } from 'zod';
import { InAppNotification, notificationService } from '../services/notification/notification.service';
import { sanitizePreferences } from '../services/notification/notificationPreferences';
import { getFirestore } from 'firebase-admin/firestore';
import { logger } from '../utils/logger';

const DEFAULT_NOTIFICATIONS = [
  {
    title: 'Welcome to Sadhya',
    body: 'Your account has been created successfully. Welcome to your AI-powered learning journey!',
    category: 'system',
    type: 'success',
    priority: 'high',
    actionUrl: '/dashboard',
    isRead: false,
    isArchived: false,
  },
  {
    title: 'Complete Your Profile',
    body: 'Finish your profile to unlock AI personalization and tailored study roadmaps.',
    category: 'learning',
    type: 'info',
    priority: 'medium',
    actionUrl: '/onboarding',
    isRead: false,
    isArchived: false,
  },
  {
    title: 'AI Baseline Assessment',
    body: 'Take the assessment to discover your academic level and build your Student Digital Twin.',
    category: 'ai',
    type: 'assessment',
    priority: 'high',
    actionUrl: '/baseline-assessment',
    isRead: false,
    isArchived: false,
  },
  {
    title: 'Create Your First Notebook',
    body: 'Upload a PDF or add notes to build your first interactive study workspace.',
    category: 'learning',
    type: 'education',
    priority: 'medium',
    actionUrl: '/notebooks',
    isRead: false,
    isArchived: false,
  },
  {
    title: 'Chat with AI Tutor',
    body: 'Ask any question and receive step-by-step explanations from your AI assistant.',
    category: 'ai',
    type: 'assistant',
    priority: 'medium',
    actionUrl: '/chat',
    isRead: false,
    isArchived: false,
  }
];

const PAGE_MAX = 100;
const BATCH_MAX = 400; // Firestore rejects batches above 500 writes

const inboxOf = (uid: string) => getFirestore().collection('users').doc(uid).collection('notifications');

/** Older documents hold Timestamps, or the read/archived/message field names. */
function toDto(id: string, data: Record<string, any>) {
  const raw = data.createdAt ?? data.timestamp;
  const createdAt = typeof raw === 'string' ? raw : raw?.toDate?.().toISOString() ?? new Date(0).toISOString();
  return {
    ...data,
    id,
    category: data.category || 'system',
    type: data.type || 'system',
    title: data.title || 'Notification',
    body: data.body || data.message || '',
    isRead: Boolean(data.isRead || data.read),
    isArchived: Boolean(data.isArchived || data.archived),
    actionState: data.actionState ?? null,
    createdAt,
  };
}

/**
 * What a signed-in student may put in their OWN inbox. Anything addressed to somebody else is
 * written by the service that performed the action (connections, study groups, classes, DMs).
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
  dedupeKey: z.string().regex(/^[A-Za-z0-9_-]{1,120}$/).optional(),
});

const ActionSchema = z.object({ actionState: z.enum(['accepted', 'declined', 'joined', 'ignored']) });

export class NotificationsController {
  private fail(res: Response, operation: string, error: any) {
    if (error?.code === 5) return res.status(404).json({ error: 'Notification not found' });
    logger.error(`[Notifications] ${operation} failed`, { error: error?.message });
    return res.status(500).json({ error: 'Could not complete the notification request' });
  }

  /** The newest notifications. Seeds the starter set for a student whose inbox is empty. */
  async getNotifications(req: Request, res: Response) {
    try {
      const userId = (req as any).user.uid;
      const limit = Math.min(Math.max(Math.trunc(Number(req.query.limit)) || 20, 1), PAGE_MAX);
      const inbox = inboxOf(userId);
      const page = () => inbox.orderBy('createdAt', 'desc').limit(limit).get();

      let snapshot = await page();
      if (snapshot.empty) {
        const batch = getFirestore().batch();
        const now = Date.now();
        DEFAULT_NOTIFICATIONS.forEach((item, index) => {
          // Fixed ids: two tabs opening together must not seed the set twice.
          const ref = inbox.doc(`starter-${index}`);
          const at = new Date(now - (DEFAULT_NOTIFICATIONS.length - 1 - index) * 60000).toISOString();
          batch.set(ref, { id: ref.id, userId, ...item, createdAt: at, updatedAt: at });
        });
        await batch.commit();
        snapshot = await page();
      }

      const notifications = snapshot.docs
        .map((d) => toDto(d.id, d.data()))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      res.status(200).json({ notifications, hasMore: snapshot.size === limit && limit < PAGE_MAX });
    } catch (error: any) {
      this.fail(res, 'list', error);
    }
  }

  /** Adds a notification to the caller's own inbox. */
  async createForSelf(req: Request, res: Response) {
    const parsed = SelfNotificationSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid notification' });
    try {
      const userId = (req as any).user.uid;
      const { dedupeKey, ...fields } = parsed.data;
      const id = dedupeKey ? `self-${dedupeKey}` : undefined;
      if (id && (await inboxOf(userId).doc(id).get()).exists) return res.status(200).json({ id, duplicate: true });
      const created = await notificationService.createNotification({ ...fields, userId } as InAppNotification, id);
      res.status(201).json({ id: created });
    } catch (error: any) {
      this.fail(res, 'create', error);
    }
  }

  /** Marks a single notification as read. */
  async markAsRead(req: Request, res: Response) {
    try {
      await inboxOf((req as any).user.uid).doc(req.params.id).update({ isRead: true });
      res.status(200).json({ success: true });
    } catch (error: any) {
      this.fail(res, 'read', error);
    }
  }

  /** Marks all notifications as read. */
  async markAllAsRead(req: Request, res: Response) {
    try {
      const unread = await inboxOf((req as any).user.uid).where('isRead', '==', false).get();
      for (let i = 0; i < unread.docs.length; i += BATCH_MAX) {
        const batch = getFirestore().batch();
        unread.docs.slice(i, i + BATCH_MAX).forEach((d) => batch.update(d.ref, { isRead: true }));
        await batch.commit();
      }
      res.status(200).json({ success: true, count: unread.size });
    } catch (error: any) {
      this.fail(res, 'read-all', error);
    }
  }

  /** Archives a single notification. */
  async archive(req: Request, res: Response) {
    try {
      await inboxOf((req as any).user.uid).doc(req.params.id).update({ isArchived: true });
      res.status(200).json({ success: true });
    } catch (error: any) {
      this.fail(res, 'archive', error);
    }
  }

  /** Records which button the student pressed. The action itself goes through its own API. */
  async setAction(req: Request, res: Response) {
    const parsed = ActionSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid action' });
    try {
      await inboxOf((req as any).user.uid).doc(req.params.id).update({
        actionState: parsed.data.actionState,
        isRead: true,
        updatedAt: new Date().toISOString(),
      });
      res.status(200).json({ success: true });
    } catch (error: any) {
      this.fail(res, 'action', error);
    }
  }

  /** The stored preferences, in the shape the settings screen saved them. */
  async getPreferences(req: Request, res: Response) {
    try {
      const doc = await getFirestore()
        .collection('users').doc((req as any).user.uid)
        .collection('notification_preferences').doc('config').get();
      res.status(200).json({ preferences: sanitizePreferences(doc.data()) });
    } catch (error: any) {
      this.fail(res, 'preferences read', error);
    }
  }

  /** Updates notification preferences. */
  async updatePreferences(req: Request, res: Response) {
    try {
      await notificationService.updatePreferences((req as any).user.uid, sanitizePreferences(req.body));
      res.status(200).json({ success: true });
    } catch (error: any) {
      this.fail(res, 'preferences update', error);
    }
  }
}
