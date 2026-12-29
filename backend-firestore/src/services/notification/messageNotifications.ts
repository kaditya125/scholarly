import { dmRepository } from '../../repositories/dm.repository';
import { groupChannelRepository } from '../../repositories/groupChannel.repository';
import { nameOf } from './eventNotifications';
import { notificationService } from './notification.service';
import type { DmMessage } from '../../types/dm.types';
import type { GroupChannelMessage } from '../../types/channel.types';
import type { StudyGroup } from '../../types';
import { logger } from '../../utils/logger';

/**
 * Tells people about chat messages: one inbox entry per conversation, never to the sender, never for
 * a muted conversation, and nothing for a chat the reader has open.
 *
 * An open chat reloads as soon as a message arrives and that marks it read. Someone who loaded the
 * chat moments ago therefore gets a few seconds to do so before anything is announced.
 */
const RECENT_MS = 20_000; // an open chat also reloads every 15 seconds
let graceMs = 4_000;
/** Tests should not wait. */
export const setGraceMs = (ms: number) => { graceMs = ms; };

const viewed = new Map<string, number>();
const slot = (uid: string, threadKey: string) => `${uid}|${threadKey}`;

export const dmThread = (conversationId: string) => `dm-${conversationId}`;
export const channelThread = (groupId: string, channelId: string) => `ch-${groupId}-${channelId}`;

/** The reader has just loaded this conversation. */
export function noteViewing(uid: string, threadKey: string): void {
  if (viewed.size > 5000) viewed.clear();
  viewed.set(slot(uid, threadKey), Date.now());
}

async function readSoon(uid: string, threadKey: string, stillUnread: () => Promise<boolean>): Promise<boolean> {
  if (Date.now() - (viewed.get(slot(uid, threadKey)) ?? 0) > RECENT_MS) return false;
  await new Promise((r) => setTimeout(r, graceMs));
  return !(await stillUnread());
}

/** What may be shown. Encrypted messages cannot be read here, and must not look like gibberish. */
export function messagePreview(text: string, attachments = 0): string {
  if (text.startsWith('e2ee:')) return attachments ? 'Sent an attachment' : 'Open the chat to read it.';
  return text.trim() || (attachments ? 'Sent an attachment' : 'New message');
}

export async function notifyDirectMessage(from: string, to: string, msg: DmMessage): Promise<void> {
  if (from === to) return;
  try {
    const threadKey = dmThread(msg.conversationId);
    const stillUnread = async () => ((await dmRepository.getById(msg.conversationId))?.unread?.[to] ?? 0) > 0;
    if (await readSoon(to, threadKey, stillUnread)) return;
    const sender = await nameOf(from);
    const name = sender.actorName;
    await notificationService.notifyThread({
      threadKey, messageId: msg.id, stillUnread, muteKey: `dm:${from}`,
      ...sender, userId: to, targetId: msg.conversationId,
      category: 'social', type: 'dm.received', priority: 'high',
      title: (n) => (n === 1 ? `New message from ${name}` : `${n} new messages from ${name}`),
      body: messagePreview(msg.text, msg.attachments?.length),
      actionUrl: `/community?tab=chats&dm=${from}`,
      metadata: { senderId: from, conversationId: msg.conversationId },
    });
  } catch (error: any) {
    logger.error('[Notification] Direct message not announced', { error: error?.message });
  }
}

export async function notifyChannelMessage(group: StudyGroup, msg: GroupChannelMessage): Promise<void> {
  try {
    const threadKey = channelThread(group.id, msg.channelId);
    const sender = await nameOf(msg.senderId);
    const name = sender.actorName;
    const text = messagePreview(msg.text, msg.attachments?.length);
    await Promise.all(group.memberIds.filter((uid) => uid !== msg.senderId).map(async (uid) => {
      const stillUnread = async () => ((await groupChannelRepository.getReads(group.id, uid))[msg.channelId] ?? 0) < msg.createdAt;
      if (await readSoon(uid, threadKey, stillUnread)) return;
      const isReply = msg.replyTo?.senderId === uid;
      await notificationService.notifyThread({
        threadKey, messageId: msg.id, stillUnread, muteKey: `group:${group.id}`,
        ...sender, userId: uid, targetId: group.id,
        category: 'social', type: isReply ? 'group.reply' : 'group.message', priority: isReply ? 'high' : 'medium',
        title: (n) => (isReply ? `${name} replied to you in ${group.name}`
          : n === 1 ? `New message in ${group.name}` : `${n} new messages in ${group.name}`),
        body: isReply ? text : `${name}: ${text}`,
        actionUrl: `/community?tab=chats&g=${group.id}&c=${msg.channelId}`,
        metadata: { groupId: group.id, channelId: msg.channelId },
      });
    }));
  } catch (error: any) {
    logger.error('[Notification] Group message not announced', { groupId: group.id, error: error?.message });
  }
}
