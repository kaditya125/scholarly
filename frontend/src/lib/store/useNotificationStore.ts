import create from 'zustand';
import { auth } from '../firebase';
import { NotificationPayload, NotificationPreferences, notificationsApi } from '../api/notifications';
import { connectionsApi } from '../api/connections';
import type { NotificationActionState } from '../notificationActions';

const PAGE = 20;
const MAX = 100; // the server's page cap

interface NotificationState {
  notifications: NotificationPayload[];
  unreadCount: number;
  preferences: NotificationPreferences;
  limit: number;
  hasMore: boolean;

  refresh: () => Promise<void>;
  reset: () => void;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  archive: (id: string) => Promise<void>;
  handleAction: (id: string, actionState: NotificationActionState) => Promise<void>;
  loadPreferences: () => Promise<void>;
  updatePreferences: (prefs: NotificationPreferences) => Promise<void>;
  loadMore: () => void;
}

const withCount = (notifications: NotificationPayload[]) => ({
  notifications,
  unreadCount: notifications.filter((n) => !n.isRead && !n.isArchived).length,
});

// Bumped by every local change, so a list fetched before the change cannot undo it on screen.
let revision = 0;

export const useNotificationStore = create<NotificationState>((set, get) => {
  /** Shows the change at once; puts the old values back if the server refuses it. */
  const change = async (id: string, updates: Partial<NotificationPayload>, save: () => Promise<unknown>) => {
    const before = get().notifications.find((n) => n.id === id);
    if (!before) return;
    const apply = (n: Partial<NotificationPayload>) => {
      revision++;
      set((s) => withCount(s.notifications.map((x) => (x.id === id ? { ...x, ...n } : x))));
    };
    apply(updates);
    try {
      await save();
      revision++;
    } catch (error) {
      console.error('Notification update failed:', error);
      apply(before);
    }
  };

  return {
    notifications: [],
    unreadCount: 0,
    preferences: {},
    limit: PAGE,
    hasMore: false,

    refresh: async () => {
      const uid = auth.currentUser?.uid;
      const at = revision;
      try {
        const { notifications, hasMore } = await notificationsApi.getNotifications(get().limit);
        if (auth.currentUser?.uid !== uid || at !== revision) return;
        set({ ...withCount(notifications), hasMore });
      } catch (error) {
        console.warn('Could not load notifications:', error);
      }
    },

    reset: () => {
      revision++;
      set({ ...withCount([]), preferences: {}, limit: PAGE, hasMore: false });
    },

    markAsRead: (id) => change(id, { isRead: true }, () => notificationsApi.markAsRead(id)),

    archive: (id) => change(id, { isArchived: true }, () => notificationsApi.archive(id)),

    markAllAsRead: async () => {
      revision++;
      set((s) => withCount(s.notifications.map((n) => ({ ...n, isRead: true }))));
      try {
        await notificationsApi.markAllAsRead();
        revision++;
      } catch (error) {
        console.error('Failed to mark all as read:', error);
        await get().refresh();
      }
    },

    handleAction: (id, actionState) => {
      const n = get().notifications.find((x) => x.id === id);
      return change(id, { actionState, isRead: true }, async () => {
        // The request itself first: a card must not say "accepted" when the connection was not made.
        const requesterId = n?.type === 'friend_request' ? n.metadata?.requesterId : undefined;
        if (requesterId && actionState === 'accepted') await connectionsApi.accept(requesterId);
        if (requesterId && actionState === 'declined') await connectionsApi.decline(requesterId);
        await notificationsApi.setAction(id, actionState);
      });
    },

    loadPreferences: async () => {
      try {
        set({ preferences: await notificationsApi.getPreferences() });
      } catch (error) {
        console.warn('Could not load notification preferences:', error);
      }
    },

    updatePreferences: async (prefs) => {
      const prev = get().preferences;
      set({ preferences: { ...prev, ...prefs } });
      try {
        await notificationsApi.updatePreferences(prefs);
      } catch (error) {
        console.error('Failed to update preferences:', error);
        set({ preferences: prev });
      }
    },

    loadMore: () => {
      const { limit, hasMore } = get();
      if (!hasMore || limit >= MAX) return;
      set({ limit: Math.min(limit + PAGE, MAX), hasMore: false });
      void get().refresh();
    },
  };
});
