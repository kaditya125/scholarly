import create from 'zustand';
import { auth } from '../firebase';
import { NotificationPayload, NotificationPreferences, notificationsApi } from '../api/notifications';
import { connectionsApi } from '../api/connections';
import type { NotificationActionState } from '../notificationActions';

const PAGE = 20;

interface NotificationState {
  notifications: NotificationPayload[];
  unreadCount: number;
  preferences: NotificationPreferences;
  limit: number;
  nextCursor: string | null;
  hasMore: boolean;
  isLoading: boolean;
  isLoadingMore: boolean;
  hasLoaded: boolean;
  error: string | null;
  inFlightIds: Record<string, boolean>;

  refresh: () => Promise<void>;
  reset: () => void;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  archive: (id: string) => Promise<void>;
  handleAction: (id: string, actionState: NotificationActionState) => Promise<void>;
  loadPreferences: () => Promise<void>;
  updatePreferences: (prefs: NotificationPreferences) => Promise<void>;
  loadMore: () => Promise<void>;
}

const isUnreadActive = (n: NotificationPayload) => !n.isRead && !n.isArchived;

// Bumped by every local change, so a list fetched before the change cannot undo it on screen.
let revision = 0;

function mergeById(existing: NotificationPayload[], incoming: NotificationPayload[]): NotificationPayload[] {
  const map = new Map<string, NotificationPayload>();
  for (const item of existing) map.set(item.id, item);
  for (const item of incoming) map.set(item.id, item);
  return [...map.values()].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export const useNotificationStore = create<NotificationState>((set, get) => {
  /** Shows the change at once; never double-decrements unreadCount; rolls back if the server refuses. */
  const change = async (
    id: string,
    updates: Partial<NotificationPayload>,
    save: () => Promise<{ unreadCount?: number } | void>,
  ) => {
    const before = get().notifications.find((n) => n.id === id);
    if (!before || get().inFlightIds[id]) return;

    const wasUnreadActive = isUnreadActive(before);
    const nextItem: NotificationPayload = { ...before, ...updates };
    const willBeUnreadActive = isUnreadActive(nextItem);
    const delta = (willBeUnreadActive ? 1 : 0) - (wasUnreadActive ? 1 : 0);

    revision++;
    set((s) => ({
      inFlightIds: { ...s.inFlightIds, [id]: true },
      notifications: s.notifications.map((x) => (x.id === id ? nextItem : x)),
      unreadCount: Math.max(0, s.unreadCount + delta),
      error: null,
    }));

    try {
      const result = await save();
      revision++;
      set((s) => {
        const nextInFlight = { ...s.inFlightIds };
        delete nextInFlight[id];
        return {
          inFlightIds: nextInFlight,
          ...(result && typeof result.unreadCount === 'number' ? { unreadCount: result.unreadCount } : {}),
        };
      });
    } catch (error) {
      console.error('Notification update failed:', error);
      revision++;
      set((s) => {
        const nextInFlight = { ...s.inFlightIds };
        delete nextInFlight[id];
        return {
          inFlightIds: nextInFlight,
          notifications: s.notifications.map((x) => (x.id === id ? before : x)),
          unreadCount: Math.max(0, s.unreadCount - delta),
          error: 'Could not update notification. Please try again.',
        };
      });
    }
  };

  return {
    notifications: [],
    unreadCount: 0,
    preferences: {},
    limit: PAGE,
    nextCursor: null,
    hasMore: false,
    isLoading: false,
    isLoadingMore: false,
    hasLoaded: false,
    error: null,
    inFlightIds: {},

    refresh: async () => {
      const uid = auth.currentUser?.uid;
      if (!uid) return;
      const at = revision;
      if (!get().hasLoaded) set({ isLoading: true, error: null });
      try {
        const pageSize = Math.min(Math.max(get().notifications.length, PAGE), 100);
        const res = await notificationsApi.getNotifications(pageSize);
        if (auth.currentUser?.uid !== uid || at !== revision) return;
        const unreadCount =
          typeof res.unreadCount === 'number'
            ? res.unreadCount
            : res.notifications.filter(isUnreadActive).length;
        set({
          notifications: res.notifications,
          unreadCount,
          nextCursor: res.nextCursor ?? null,
          hasMore: res.hasMore,
          isLoading: false,
          hasLoaded: true,
          error: null,
        });
      } catch (error) {
        if (auth.currentUser?.uid !== uid) return;
        console.warn('Could not load notifications:', error);
        set({
          isLoading: false,
          hasLoaded: true,
          error: 'Could not load notifications right now.',
        });
      }
    },

    reset: () => {
      revision++;
      set({
        notifications: [],
        unreadCount: 0,
        preferences: {},
        limit: PAGE,
        nextCursor: null,
        hasMore: false,
        isLoading: false,
        isLoadingMore: false,
        hasLoaded: false,
        error: null,
        inFlightIds: {},
      });
    },

    markAsRead: (id) => {
      const existing = get().notifications.find((n) => n.id === id);
      if (!existing || existing.isRead) return Promise.resolve();
      return change(id, { isRead: true, read: true }, () => notificationsApi.markAsRead(id));
    },

    archive: (id) => change(id, { isArchived: true, archived: true }, () => notificationsApi.archive(id)),

    markAllAsRead: async () => {
      const prevNotifications = get().notifications;
      const prevUnread = get().unreadCount;
      revision++;
      set((s) => ({
        notifications: s.notifications.map((n) => ({ ...n, isRead: true, read: true })),
        unreadCount: 0,
        error: null,
      }));
      try {
        await notificationsApi.markAllAsRead();
        revision++;
      } catch (error) {
        console.error('Failed to mark all as read:', error);
        revision++;
        set({
          notifications: prevNotifications,
          unreadCount: prevUnread,
          error: 'Could not mark all notifications as read.',
        });
      }
    },

    handleAction: (id, actionState) => {
      const n = get().notifications.find((x) => x.id === id);
      return change(id, { actionState, isRead: true, read: true }, async () => {
        // The domain action itself runs first: a card must never say "accepted" when the connection failed.
        const requesterId = n?.type === 'friend_request' ? n.metadata?.requesterId : undefined;
        if (requesterId && actionState === 'accepted') await connectionsApi.accept(requesterId);
        if (requesterId && actionState === 'declined') await connectionsApi.decline(requesterId);
        return notificationsApi.setAction(id, actionState);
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

    loadMore: async () => {
      const { hasMore, nextCursor, isLoadingMore } = get();
      const uid = auth.currentUser?.uid;
      if (!uid || !hasMore || isLoadingMore || !nextCursor) return;
      const at = revision;
      set({ isLoadingMore: true });
      try {
        const res = await notificationsApi.getNotifications(PAGE, nextCursor);
        if (auth.currentUser?.uid !== uid || at !== revision) {
          set({ isLoadingMore: false });
          return;
        }
        set((s) => ({
          notifications: mergeById(s.notifications, res.notifications),
          unreadCount: typeof res.unreadCount === 'number' ? res.unreadCount : s.unreadCount,
          nextCursor: res.nextCursor ?? null,
          hasMore: res.hasMore,
          isLoadingMore: false,
        }));
      } catch (error) {
        console.warn('Could not load more notifications:', error);
        set({ isLoadingMore: false });
      }
    },
  };
});
