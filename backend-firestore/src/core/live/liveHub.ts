/**
 * In-process "something changed" signals for chat screens and the bell. Events carry ids only, never message
 * text: the browser refetches through the normal, permission-checked API.
 *
 * In-process is enough because one API process serves all traffic and every chat write goes through
 * it. The screens also poll slowly, so a signal missed around a deploy only delays an update. If
 * the API is ever run as several processes, publish through Redis here instead.
 */
export type LiveEvent =
  | { type: 'dm'; conversationId: string }
  | { type: 'channel'; groupId: string; channelId: string }
  | { type: 'notification' }
  | { type: 'typing'; scope: string; uid: string; name: string; typing: boolean };

export type LiveListener = (event: LiveEvent) => void;

export const userTopic = (uid: string) => `user:${uid}`;
export const groupTopic = (groupId: string) => `group:${groupId}`;

class LiveHub {
  private topics = new Map<string, Set<LiveListener>>();

  subscribe(topic: string, listener: LiveListener): () => void {
    const listeners = this.topics.get(topic) ?? new Set<LiveListener>();
    listeners.add(listener);
    this.topics.set(topic, listeners);
    return () => {
      listeners.delete(listener);
      if (!listeners.size && this.topics.get(topic) === listeners) this.topics.delete(topic);
    };
  }

  /** Never throws: the write being announced has already succeeded. */
  publish(topic: string, event: LiveEvent): void {
    for (const listener of [...(this.topics.get(topic) ?? [])]) {
      try { listener(event); } catch { /* a dead connection must not affect the others */ }
    }
  }

  topicCount(): number { return this.topics.size; }
}

export const liveHub = new LiveHub();

/** Conversation ids are `{uidA}__{uidB}`. */
export function announceDm(conversationId: string): void {
  for (const uid of conversationId.split('__')) liveHub.publish(userTopic(uid), { type: 'dm', conversationId });
}

/** The person's own inbox changed: something new, or read on another device. */
export function announceNotifications(uid: string): void {
  liveHub.publish(userTopic(uid), { type: 'notification' });
}

export function announceChannel(groupId: string, channelId: string): void {
  liveHub.publish(groupTopic(groupId), { type: 'channel', groupId, channelId });
}
