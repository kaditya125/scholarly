import { api } from './client';

export interface NotificationPayload {
  id: string;
  userId: string;
  recipientId?: string;
  senderId?: string | null;
  category: string;
  type: string;
  title: string;
  body: string;
  message?: string;
  priority: 'critical' | 'high' | 'medium' | 'low' | 'silent';
  avatar?: string;
  targetBadge?: string;
  quote?: string;
  targetId?: string | null;
  actionUrl?: string;
  actions?: string[];
  actionState?: 'accepted' | 'declined' | 'joined' | 'ignored' | null;
  metadata?: Record<string, any>;
  isRead: boolean;
  read?: boolean;
  isArchived: boolean;
  archived?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface NotificationsPageResponse {
  notifications: NotificationPayload[];
  unreadCount: number;
  nextCursor: string | null;
  hasMore: boolean;
}

/** The settings screen's values; the server keeps only the keys it knows. */
export type NotificationPreferences = Record<string, any>;

/** What a page may add to the signed-in student's own inbox (the server enforces the same list). */
export interface SelfNotification {
  type: 'welcome' | 'podcast_ready' | 'test_scheduled' | 'quiz_completed' | 'assessment' | 'achievement' | 'system';
  category: 'learning' | 'ai' | 'achievement' | 'system';
  title: string;
  body: string;
  priority?: 'high' | 'medium' | 'low';
  actionUrl?: string;
  actions?: string[];
  /** Letters, digits, -, _, :, and .. The same key is stored once. */
  dedupeKey?: string;
}

export const notificationsApi = {
  getNotifications: async (limit: number, cursor?: string) => {
    const params: Record<string, string | number> = { limit };
    if (cursor) params.cursor = cursor;
    const { data } = await api.get<NotificationsPageResponse>('/notifications', { params });
    return data;
  },
  getUnreadCount: async (): Promise<number> => {
    const { data } = await api.get<{ unreadCount: number }>('/notifications/unread-count');
    return data.unreadCount;
  },
  create: async (payload: SelfNotification) => {
    // The server refuses longer text; a long quiz title should be shortened, not lose the notification.
    await api.post('/notifications', { ...payload, title: payload.title.slice(0, 100), body: payload.body.slice(0, 500) });
  },
  markAsRead: async (id: string) => {
    const { data } = await api.post<{ success: boolean; unreadCount?: number }>(`/notifications/${encodeURIComponent(id)}/read`);
    return data;
  },
  markAllAsRead: async () => {
    const { data } = await api.post<{ success: boolean; count: number; unreadCount: number }>('/notifications/mark-all-read');
    return data;
  },
  archive: async (id: string) => {
    const { data } = await api.post<{ success: boolean; unreadCount?: number }>(`/notifications/${encodeURIComponent(id)}/archive`);
    return data;
  },
  setAction: async (id: string, actionState: string) => {
    const { data } = await api.post<{ success: boolean; unreadCount?: number }>(`/notifications/${encodeURIComponent(id)}/action`, { actionState });
    return data;
  },
  getPreferences: async (): Promise<NotificationPreferences> => {
    const { data } = await api.get<{ preferences: NotificationPreferences }>('/notifications/preferences');
    return data.preferences;
  },
  updatePreferences: async (preferences: NotificationPreferences) => {
    await api.put('/notifications/preferences', preferences);
  },
};
