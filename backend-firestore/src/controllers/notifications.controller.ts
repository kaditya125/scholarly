import { Request, Response } from 'express';
import { z } from 'zod';
import { db } from '../config/firebase';
import { InAppNotification, isExpired, notificationService } from '../services/notification/notification.service';
import { isMuteKey, sanitizePreferences } from '../services/notification/notificationPreferences';
import { settleStarters, starterItems } from '../services/notification/starterItems';
import { connectionService, ConnectionError } from '../services/connection.service';
import { announceNotifications } from '../core/live/liveHub';
import { logger } from '../utils/logger';

const PAGE_MAX = 100;
const BATCH_MAX = 400; // Firestore rejects batches above 500 writes
const VALID_ID_RE = /^[A-Za-z0-9_.:-]{1,160}$/;

const inboxOf = (uid: string) => db.collection('users').doc(uid).collection('notifications');

function isValidId(raw: unknown): raw is string {
  return typeof raw === 'string' && VALID_ID_RE.test(raw) && !raw.includes('..');
}

/** Links written before a page moved. Everything else is passed through. */
function currentLink(url: string, data: Record<string, any>): string {
  if (/^\/messages\//.test(url)) return data.metadata?.senderId ? `/community?tab=chats&dm=${data.metadata.senderId}` : '/community?tab=chats';
  if (/^\/podcast\//.test(url)) return '/podcasts';
  const notebook = /^\/notebooks\/([A-Za-z0-9_-]+)$/.exec(url);
  return notebook ? `/notebooks?open=${notebook[1]}` : url;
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
    actorName: data.actorName,
    targetBadge: data.targetBadge,
    quote: data.quote,
    targetId: data.targetId ?? null,
    actionUrl: currentLink(data.actionUrl || '', data),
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

const ActionSchema = z.object({ actionState: z.enum(['accepted', 'declined', 'ignored']) });
const MuteSchema = z.object({ key: z.string().refine(isMuteKey), muted: z.boolean() });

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
        // Fixed ids: two tabs opening together must not seed the starter set twice.
        for (const item of await starterItems(userId)) {
          await notificationService.createNotificationOnce({ ...item, userId }, item.id);
        }
        snapshot = await inbox.orderBy('createdAt', 'desc').limit(limit).get();
      } else if (!cursor && (await settleStarters(userId, snapshot.docs.map((d: any) => ({ id: d.id, ...d.data() }))))) {
        snapshot = await inbox.orderBy('createdAt', 'desc').limit(limit).get();
      }

      const notifications = snapshot.docs
        .filter((d: any) => !isExpired(d.data()))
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
      announceNotifications(userId);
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
      if (docs.length) announceNotifications(userId);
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
        isRead: true,
        read: true,
        updatedAt: new Date().toISOString(),
      });
      announceNotifications(userId);
      const unreadCount = await notificationService.getUnreadCount(userId);
      res.status(200).json({ success: true, unreadCount });
    } catch (error: any) {
      this.fail(res, 'archive', error);
    }
  }

  /**
   * Does what the button says and only then records it: "accepted" is never stored for a request
   * that was not accepted. Requests answered elsewhere, or withdrawn, are closed instead.
   */
  async setAction(req: Request, res: Response) {
    if (!isValidId(req.params.id)) return res.status(400).json({ error: 'Invalid notification id' });
    const parsed = ActionSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid action' });
    try {
      const userId = (req as any).user.uid;
      const ref = inboxOf(userId).doc(req.params.id);
      const snap = await ref.get();
      if (!snap.exists) return res.status(404).json({ error: 'Notification not found' });
      const item: any = snap.data();
      const answer = parsed.data.actionState;
      if (answer !== 'ignored' && item.actionState !== answer) {
        const requesterId = item.type === 'friend_request' ? item.metadata?.requesterId || item.senderId : null;
        if (!requesterId || item.actionState) return res.status(409).json({ error: 'This can no longer be answered.' });
        try {
          await connectionService.respond(userId, requesterId, answer === 'accepted');
        } catch (error: any) {
          if (!(error instanceof ConnectionError)) throw error;
          await ref.update({ actionState: 'ignored', isRead: true, read: true, updatedAt: new Date().toISOString() });
          announceNotifications(userId);
          return res.status(409).json({ error: 'This request is no longer open.', actionState: 'ignored' });
        }
      }
      await ref.update({
        actionState: answer,
        isRead: true,
        read: true,
        updatedAt: new Date().toISOString(),
      });
      announceNotifications(userId);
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
      const muted = doc.data()?.mutedConversations;
      res.status(200).json({
        preferences: { ...sanitizePreferences(doc.data()), mutedConversations: Array.isArray(muted) ? muted.filter(isMuteKey) : [] },
      });
    } catch (error: any) {
      this.fail(res, 'preferences read', error);
    }
  }

  /** PUT /notifications/mutes { key, muted } — one conversation on or off. */
  async setMuted(req: Request, res: Response) {
    const parsed = MuteSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid conversation' });
    try {
      const mutedConversations = await notificationService.setConversationMuted((req as any).user.uid, parsed.data.key, parsed.data.muted);
      res.status(200).json({ mutedConversations });
    } catch (error: any) {
      this.fail(res, 'mute', error);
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
