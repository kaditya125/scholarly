import { api } from './client';
export interface NotificationPayload {
  id: string;
  userId: string;
  category: string;
  type: string;
  title: string;
  body: string;
  priority?: 'critical' | 'high' | 'medium' | 'low' | 'silent';
  avatar?: string;
  targetBadge?: string;
  quote?: string;
  actionUrl?: string;
  actions?: string[];
  actionState?: 'accepted' | 'declined' | 'joined' | 'ignored' | null;
  metadata?: Record<string, any>;
  isRead: boolean;
  isArchived: boolean;
  createdAt: string;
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
  /** Letters, digits, - and _. The same key is stored once. */
  dedupeKey?: string;
}

export const notificationsApi = {
  getNotifications: async (limit: number) => {
    const { data } = await api.get<{ notifications: NotificationPayload[]; hasMore: boolean }>('/notifications', { params: { limit } });
    return data;
  },
  create: async (payload: SelfNotification) => {
    // The server refuses longer text; a long quiz title should be shortened, not lose the notification.
    await api.post('/notifications', { ...payload, title: payload.title.slice(0, 100), body: payload.body.slice(0, 500) });
  },
  markAsRead: async (id: string) => { await api.post(`/notifications/${id}/read`); },
  markAllAsRead: async () => { await api.post('/notifications/mark-all-read'); },
  archive: async (id: string) => { await api.post(`/notifications/${id}/archive`); },
  setAction: async (id: string, actionState: string) => { await api.post(`/notifications/${id}/action`, { actionState }); },
  getPreferences: async (): Promise<NotificationPreferences> => {
    const { data } = await api.get<{ preferences: NotificationPreferences }>('/notifications/preferences');
    return data.preferences;
  },
  updatePreferences: async (preferences: NotificationPreferences) => { await api.put('/notifications/preferences', preferences); },
};
