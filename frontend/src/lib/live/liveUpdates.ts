/**
 * One shared streaming connection that says "this conversation, channel or inbox changed" or
 * "someone is typing". It carries no message text: screens refetch through the API. Screens also poll slowly,
 * so losing the connection only makes updates slower.
 */
export type LiveEvent =
  | { type: 'ready' } // connected or reconnected: anything may have changed meanwhile
  | { type: 'dm'; conversationId: string }
  | { type: 'channel'; groupId: string; channelId: string }
  | { type: 'notification' } // something in the person's own inbox changed
  | { type: 'typing'; scope: string; uid: string; name: string; typing: boolean };

export interface LiveDeps {
  /** Opens the stream and resolves when it ends; rejects if it fails. */
  connect: (groups: string[], onEvent: (e: LiveEvent) => void, signal: AbortSignal) => Promise<void>;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: any) => void;
  random?: () => number;
}

const MIN_RETRY_MS = 2_000;
const MAX_RETRY_MS = 60_000;

export function createLiveUpdates(deps: LiveDeps) {
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((id) => clearTimeout(id));
  const random = deps.random ?? Math.random;
  const listeners = new Set<(e: LiveEvent) => void>();
  const groups = new Map<string, number>();
  let abort: AbortController | null = null;
  let timer: unknown = null;
  let failures = 0;
  let active = true;

  const stop = () => {
    if (timer !== null) clearTimer(timer);
    timer = null;
    abort?.abort();
    abort = null;
  };

  const schedule = (ms: number) => {
    stop();
    if (listeners.size && active) timer = setTimer(open, ms);
  };

  function open() {
    timer = null;
    const mine = new AbortController();
    abort = mine;
    const again = () => {
      if (abort !== mine) return; // replaced or stopped
      failures++;
      schedule(Math.min(MAX_RETRY_MS, MIN_RETRY_MS * 2 ** (failures - 1)) * (0.5 + random() / 2));
    };
    deps
      .connect([...groups.keys()].sort(), (event) => {
        if (abort !== mine) return;
        if (event.type === 'ready') failures = 0;
        listeners.forEach((l) => l(event));
      }, mine.signal)
      .then(again, again);
  }

  return {
    /** Hidden tabs hold no connection: browsers allow only six per site over HTTP/1.1. */
    setActive(next: boolean) {
      if (next === active) return;
      active = next;
      failures = 0;
      schedule(0); // closes when inactive; otherwise reconnects, and `ready` makes screens catch up
    },
    subscribe(listener: (e: LiveEvent) => void, groupId?: string): () => void {
      const newGroup = !!groupId && !groups.has(groupId);
      if (groupId) groups.set(groupId, (groups.get(groupId) ?? 0) + 1);
      listeners.add(listener);
      // Deferred so several components mounting together share one connection.
      if (listeners.size === 1 || newGroup) schedule(0);
      return () => {
        listeners.delete(listener);
        if (groupId) {
          const left = (groups.get(groupId) ?? 1) - 1;
          if (left > 0) groups.set(groupId, left);
          else groups.delete(groupId); // the open stream may keep it until the next reconnect
        }
        if (!listeners.size) { stop(); failures = 0; }
      };
    },
  };
}
