import { useEffect, useRef } from 'react';
import { auth } from '../firebase';
import { API_BASE_URL } from '../api/client';
import { parseSseBlock } from '../api/agent';
import { createLiveUpdates, type LiveEvent } from './liveUpdates';

// EventSource cannot send an Authorization header, so the stream is read through fetch.
const live = createLiveUpdates({
  async connect(groups, onEvent, signal) {
    const token = await auth.currentUser?.getIdToken();
    if (!token) throw new Error('not signed in');
    const query = groups.length ? `?groups=${groups.map(encodeURIComponent).join(',')}` : '';
    const res = await fetch(`${API_BASE_URL}/live/stream${query}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
      signal,
    });
    if (!res.ok || !res.body) throw new Error(`live stream failed (${res.status})`);
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      buffer += decoder.decode(value, { stream: true });
      let end: number;
      while ((end = buffer.indexOf('\n\n')) >= 0) {
        const frame = parseSseBlock(buffer.slice(0, end));
        buffer = buffer.slice(end + 2);
        if (frame?.data?.type) onEvent(frame.data as LiveEvent);
      }
    }
  },
});

if (typeof document !== 'undefined') {
  const sync = () => live.setActive(document.visibilityState === 'visible');
  document.addEventListener('visibilitychange', sync);
  sync();
}

/** For code outside a component; returns the unsubscribe function. */
export const subscribeToLive = (listener: (e: LiveEvent) => void) => live.subscribe(listener);

/** Calls `onEvent` for live signals while mounted. Pass `groupId` to include that group's channels. */
export function useLiveUpdates(onEvent: (e: LiveEvent) => void, opts: { enabled: boolean; uid?: string; groupId?: string }) {
  const handler = useRef(onEvent);
  handler.current = onEvent;
  const { enabled, uid, groupId } = opts;
  useEffect(() => {
    if (!enabled || !uid) return;
    return live.subscribe((e) => handler.current(e), groupId);
  }, [enabled, uid, groupId]);
}
