import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../lib/AuthContext';
import { api } from '../lib/api/client';
import { useLiveUpdates } from '../lib/live/useLiveUpdates';

const TYPING_TTL_MS = 6000; // treat as "typing" only if updated within this window
const THROTTLE_MS = 3000; // resend our own typing signal at most this often

export interface TypingUser {
  uid: string;
  name: string;
}

/**
 * Typing indicators for a conversation/channel. `basePath` identifies it (e.g.
 * `['dmConversations', convId]` or `['studyGroups', gid, 'channels', cid]`). Signals go through the
 * API and are never stored. `notifyTyping()` throttles and auto-clears after a pause.
 */
export function useTyping(basePath: string[] | null) {
  const { user } = useAuth();
  const [typers, setTypers] = useState<Record<string, { name: string; at: number }>>({});
  const lastSent = useRef(0);
  const stopTimer = useRef<number | null>(null);

  const scope = basePath && basePath.every(Boolean) ? basePath.join('/') : '';
  const groupId = basePath?.[0] === 'studyGroups' ? basePath[1] : undefined;

  useLiveUpdates((e) => {
    if (e.type !== 'typing' || e.scope !== scope || e.uid === user?.uid) return;
    setTypers((prev) => {
      const next = { ...prev };
      if (e.typing) next[e.uid] = { name: e.name || 'Someone', at: Date.now() };
      else delete next[e.uid];
      return next;
    });
  }, { enabled: !!scope, uid: user?.uid, groupId });

  // Drop anyone we have not heard from lately (closed tab, lost connection).
  const anyTyping = Object.keys(typers).length > 0;
  useEffect(() => {
    if (!anyTyping) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setTypers((prev) => Object.fromEntries(Object.entries(prev).filter(([, t]) => now - t.at < TYPING_TTL_MS)));
    }, 2000);
    return () => clearInterval(timer);
  }, [anyTyping]);

  const send = (target: string, typing: boolean) => {
    api.post('/live/typing', { scope: target, typing }).catch(() => {}); // best-effort
  };

  // Leaving the conversation/channel ends our own indicator.
  useEffect(() => {
    setTypers({});
    return () => {
      if (stopTimer.current) clearTimeout(stopTimer.current);
      if (scope && lastSent.current) send(scope, false);
      lastSent.current = 0;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope]);

  const notifyTyping = () => {
    if (!scope || !user?.uid) return;
    const now = Date.now();
    if (now - lastSent.current >= THROTTLE_MS) {
      lastSent.current = now;
      send(scope, true);
    }
    if (stopTimer.current) clearTimeout(stopTimer.current);
    stopTimer.current = window.setTimeout(() => {
      lastSent.current = 0;
      send(scope, false);
    }, TYPING_TTL_MS);
  };

  const typingUsers: TypingUser[] = Object.entries(typers).map(([uid, t]) => ({ uid, name: t.name }));
  return { typingUsers, notifyTyping };
}
