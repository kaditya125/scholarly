import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../lib/AuthContext';
import { getAuth } from 'firebase/auth';
import { api, API_BASE_URL as API_BASE } from '../lib/api/client';

const HEARTBEAT_MS = 60_000;
const ACTIVITY_THROTTLE_MS = 60_000;


async function postPresence(state: 'online' | 'offline') {
  const auth = getAuth();
  const user = auth.currentUser;
  if (!user) return;
  try {
    const token = await user.getIdToken();
    const endpoint = state === 'online'
      ? `${API_BASE}/presence/heartbeat`
      : `${API_BASE}/presence/offline`;
    await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // silent – presence is best-effort
  }
}

/**
 * Publishes the current user's presence via the backend API (Admin SDK bypass).
 * Mount once app-wide via GlobalPresencePublisher in App.tsx.
 */
export function usePresenceHeartbeat() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user?.uid) return;
    let lastWriteTime = 0;

    const write = (state: 'online' | 'offline', force = false) => {
      const now = Date.now();
      if (!force && state === 'online' && now - lastWriteTime < ACTIVITY_THROTTLE_MS) {
        return;
      }
      lastWriteTime = now;
      postPresence(state);
    };

    // Initial write
    write('online', true);

    // Periodic heartbeat
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        write('online', true);
      }
    }, HEARTBEAT_MS);

    // User activity listeners (throttled)
    const onUserActivity = () => {
      if (document.visibilityState === 'visible') {
        write('online', false);
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        write('online', true);
      } else {
        write('offline', true);
      }
    };

    // Only fire offline on actual tab/browser close — NOT on React effect cleanup
    // (cleanup runs on remount/route change, which would create a race with the new online write)
    const onHide = () => write('offline', true);

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onHide);
    window.addEventListener('click', onUserActivity, { passive: true });
    window.addEventListener('keydown', onUserActivity, { passive: true });

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('click', onUserActivity);
      window.removeEventListener('keydown', onUserActivity);
      // DO NOT call write('offline') here — React cleanup fires on every remount/route change,
      // which would race against the next mount's online write and drop the counter to 0.
    };
  }, [user?.uid]);
}

/** Reactive set of the given uids that are currently online (fresh heartbeat within 5min). */
export function useOnlineStatuses(uids: string[]): Set<string> {
  const { user } = useAuth();
  const ids = [...new Set(uids.filter(Boolean))].sort().slice(0, 100);
  const { data } = useQuery<string[]>({
    queryKey: ['presence', 'online', ids.join(',')],
    queryFn: async () => (await api.get('/live/online', { params: { uids: ids.join(',') } })).data.online,
    enabled: !!user?.uid && ids.length > 0,
    staleTime: 30_000,
    refetchInterval: HEARTBEAT_MS,
    retry: false,
  });
  return useMemo(() => new Set(data ?? []), [data]);
}
