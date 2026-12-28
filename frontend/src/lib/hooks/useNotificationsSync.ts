import { useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../firebase';
import { useNotificationStore } from '../store/useNotificationStore';
import { NOTIFICATIONS_CHANGED_EVENT } from '../api/realtimeNotifications';

const POLL_MS = 60_000;

// The bell and the notifications page both use this hook; they share one poller.
let mounted = 0;
let stop: (() => void) | null = null;

function start(): () => void {
  const refresh = () => {
    if (auth.currentUser && document.visibilityState === 'visible') void useNotificationStore.getState().refresh();
  };

  let uid: string | null = null;
  const offAuth = onAuthStateChanged(auth, (user) => {
    if (user?.uid !== uid) useNotificationStore.getState().reset();
    uid = user?.uid ?? null;
    if (!user) return;
    refresh();
    void useNotificationStore.getState().loadPreferences();
  });

  const timer = window.setInterval(refresh, POLL_MS);
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh);
  return () => {
    offAuth();
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', refresh);
    window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh);
  };
}

/** Keeps the notification store in step with the server while any consumer is mounted. */
export function useNotificationsSync() {
  useEffect(() => {
    if (mounted++ === 0) stop = start();
    return () => {
      if (--mounted === 0) { stop?.(); stop = null; }
    };
  }, []);
}
