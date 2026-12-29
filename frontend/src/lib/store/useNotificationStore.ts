import create from 'zustand';
import { auth } from '../firebase';
import { NotificationPayload, NotificationPreferences, notificationsApi } from '../api/notifications';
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
  /** Why the last button press on an item did not work. */
  itemErrors: Record<string, string>;
  preferencesError: string | null;

  refresh: () => Promise<void>;
  reset: () => void;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  archive: (id: string) => Promise<void>;
  /** True once the server has done it. */
  handleAction: (id: string, actionState: NotificationActionState) => Promise<boolean>;
  loadPreferences: () => Promise<void>;
  updatePreferences: (prefs: NotificationPreferences) => Promise<void>;
  /** Stops or restarts notifications from one conversation; false if it could not be saved. */
  setMuted: (key: string, muted: boolean) => Promise<boolean>;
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
    itemErrors: {},
    preferencesError: null,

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
        itemErrors: {},
        preferencesError: null,
      });
    },

    markAsRead: (id) => {
      const existing = get().notifications.find((n) => n.id === id);
      if (!existing || existing.isRead) return Promise.resolve();
      return change(id, { isRead: true, read: true }, () => notificationsApi.markAsRead(id));
    },

    archive: (id) => change(id, { isArchived: true, archived: true, isRead: true, read: true }, () => notificationsApi.archive(id)),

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

    // Unlike reading or dismissing, this is not shown before the server confirms it: a card must
    // never say "accepted" when the connection was not made.
    handleAction: async (id, actionState) => {
      if (get().inFlightIds[id]) return false; // pressed twice
      const without = (s: Record<string, any>) => Object.fromEntries(Object.entries(s).filter(([k]) => k !== id));
      const finish = (updates: Partial<NotificationPayload>, unreadCount?: number) => {
        revision++;
        set((s) => ({
          inFlightIds: without(s.inFlightIds),
          notifications: s.notifications.map((n) => (n.id === id ? { ...n, ...updates } : n)),
          ...(typeof unreadCount === 'number' ? { unreadCount } : {}),
        }));
      };
      set((s) => ({ inFlightIds: { ...s.inFlightIds, [id]: true }, itemErrors: without(s.itemErrors) }));
      try {
        const result = await notificationsApi.setAction(id, actionState);
        finish({ actionState, isRead: true, read: true }, result.unreadCount);
        return true;
      } catch (error: any) {
        const answer = error?.response?.data;
        const closed = answer?.actionState === 'ignored'; // withdrawn, or answered somewhere else
        finish(closed ? { actionState: 'ignored', isRead: true, read: true } : {});
        set((s) => ({ itemErrors: { ...s.itemErrors, [id]: closed ? answer.error : 'That didn’t work. Please try again.' } }));
        return false;
      }
    },

    setMuted: async (key, muted) => {
      try {
        const mutedConversations = await notificationsApi.setMuted(key, muted);
        set((s) => ({ preferences: { ...s.preferences, mutedConversations } }));
        return true;
      } catch (error) {
        console.warn('Could not change the mute setting:', error);
        return false;
      }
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
      set({ preferences: { ...prev, ...prefs }, preferencesError: null });
      try {
        await notificationsApi.updatePreferences(prefs);
      } catch (error) {
        console.error('Failed to update preferences:', error);
        // Only this change is undone: another one may have been saved meanwhile.
        set((s) => ({
          preferences: { ...s.preferences, ...Object.fromEntries(Object.keys(prefs).map((k) => [k, prev[k]])) },
          preferencesError: 'That change was not saved. Please try again.',
        }));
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
