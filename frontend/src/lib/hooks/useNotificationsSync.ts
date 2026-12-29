import { useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../firebase';
import { useNotificationStore } from '../store/useNotificationStore';
import { subscribeToLive } from '../live/useLiveUpdates';

/** Only a backstop: the live connection says when something changed. */
const POLL_MS = 60_000;
/** Several changes at once (a burst of messages) are fetched together. */
const SETTLE_MS = 400;

// The bell and the notifications page both use this hook; they share one poller.
let mounted = 0;
let stop: (() => void) | null = null;

function start(): () => void {
  const refresh = () => {
    if (auth.currentUser && document.visibilityState === 'visible') void useNotificationStore.getState().refresh();
  };

  let settle: number | undefined;
  const refreshSoon = () => {
    window.clearTimeout(settle);
    settle = window.setTimeout(refresh, SETTLE_MS);
  };

  let offLive: (() => void) | null = null;
  let uid: string | null = null;
  const offAuth = onAuthStateChanged(auth, (user) => {
    if (user?.uid !== uid) useNotificationStore.getState().reset();
    uid = user?.uid ?? null;
    offLive?.(); // the connection belongs to whoever was signed in
    offLive = null;
    if (!user) return;
    offLive = subscribeToLive((e) => { if (e.type === 'notification' || e.type === 'ready') refreshSoon(); });
    refresh();
    void useNotificationStore.getState().loadPreferences();
  });

  const timer = window.setInterval(refresh, POLL_MS);
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('online', refresh);
  return () => {
    offAuth();
    offLive?.();
    window.clearTimeout(settle);
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', refresh);
    window.removeEventListener('online', refresh);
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
