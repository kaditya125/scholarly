import { Request, Response } from 'express';
import { db } from '../config/firebase';
import { LiveEvent, groupTopic, liveHub, userTopic } from '../core/live/liveHub';
import { studyGroupRepository } from '../repositories/studyGroup.repository';
import { dmService, DmError } from '../services/dm.service';
import { logger } from '../utils/logger';

const PING_MS = 25_000;
const RECHECK_MS = 60_000;
/** Ends before the ID token it was opened with expires; the browser reconnects with a fresh one. */
const MAX_STREAM_MS = 50 * 60_000;
const MAX_GROUPS = 5;
const MAX_STREAMS_PER_USER = 8;
const MAX_ONLINE_UIDS = 100;
const ONLINE_FRESH_MS = 5 * 60_000;

const ID = /^[A-Za-z0-9_-]{1,128}$/;
const CHANNEL_SCOPE = /^studyGroups\/([A-Za-z0-9_-]{1,128})\/channels\/([A-Za-z0-9_-]{1,128})$/;
const DM_SCOPE = /^dmConversations\/([A-Za-z0-9_-]{1,260})$/;

const open = new Map<string, Set<() => void>>();

/** Ends every stream so a restart does not have to wait for them. */
export function closeLiveStreams(): void {
  for (const streams of [...open.values()]) for (const close of [...streams]) close();
}

async function isMember(groupId: string, uid: string): Promise<boolean> {
  const group = await studyGroupRepository.getGroupById(groupId);
  return !!group?.memberIds?.includes(uid);
}

const listParam = (raw: unknown): string[] =>
  typeof raw === 'string' ? [...new Set(raw.split(',').map((s) => s.trim()).filter(Boolean))] : [];

export class LiveController {
  /** GET /live/stream?groups=a,b — the caller's DM signals, plus those of groups they belong to. */
  stream = async (req: Request, res: Response) => {
    const uid = (req as any).user.uid as string;
    const groups = listParam(req.query.groups);
    if (groups.length > MAX_GROUPS || groups.some((g) => !ID.test(g))) {
      return res.status(400).json({ error: 'Invalid groups' });
    }
    let allowed: string[];
    try {
      const checks = await Promise.all(groups.map((g) => isMember(g, uid)));
      allowed = groups.filter((_, i) => checks[i]);
    } catch (error: any) {
      logger.error('[Live] stream failed', { error: error?.message });
      return res.status(500).json({ error: 'Live updates are unavailable' });
    }
    if (req.destroyed || res.destroyed) return;

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const send = (event: LiveEvent | { type: 'ready' }) => res.write(`data: ${JSON.stringify(event)}\n\n`);
    const groupSubs = new Map(allowed.map((g) => [g, liveHub.subscribe(groupTopic(g), send)]));
    const offUser = liveHub.subscribe(userTopic(uid), send);

    // Someone removed from a group must stop receiving its signals.
    const recheck = setInterval(() => {
      for (const [groupId, off] of [...groupSubs]) {
        isMember(groupId, uid)
          .then((ok) => { if (!ok) { off(); groupSubs.delete(groupId); } })
          .catch(() => { /* try again next time */ });
      }
    }, RECHECK_MS);
    const ping = setInterval(() => res.write(': ping\n\n'), PING_MS);

    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      clearInterval(ping);
      clearInterval(recheck);
      clearTimeout(expiry);
      offUser();
      groupSubs.forEach((off) => off());
      const mine = open.get(uid);
      mine?.delete(close);
      if (mine && !mine.size) open.delete(uid);
      res.end();
    };
    const expiry = setTimeout(close, MAX_STREAM_MS);

    const mine = open.get(uid) ?? new Set<() => void>();
    open.set(uid, mine);
    mine.add(close);
    if (mine.size > MAX_STREAMS_PER_USER) [...mine][0]();

    res.on('close', close);
    res.on('error', close);
    send({ type: 'ready' });
  };

  /** POST /live/typing { scope, typing } — tells the other side the caller is typing. Not stored. */
  typing = async (req: Request, res: Response) => {
    const uid = (req as any).user.uid as string;
    const { scope, typing } = req.body || {};
    if (typeof scope !== 'string' || typeof typing !== 'boolean') return res.status(400).json({ error: 'Invalid typing signal' });
    const name = String((req as any).user.name || 'Someone').slice(0, 80);
    const event: LiveEvent = { type: 'typing', scope, uid, name, typing };
    try {
      const channel = CHANNEL_SCOPE.exec(scope);
      if (channel) {
        if (!(await isMember(channel[1], uid))) return res.status(403).json({ error: 'Forbidden' });
        liveHub.publish(groupTopic(channel[1]), event);
        return res.status(204).end();
      }
      const users = DM_SCOPE.exec(scope)?.[1].split('__') ?? [];
      if (users.length !== 2) return res.status(400).json({ error: 'Invalid typing signal' });
      if (!users.includes(uid)) return res.status(403).json({ error: 'Forbidden' });
      const other = users[0] === uid ? users[1] : users[0];
      await dmService.assertCanMessage(uid, other);
      liveHub.publish(userTopic(other), event);
      return res.status(204).end();
    } catch (error: any) {
      if (error instanceof DmError) return res.status(error.status).json({ error: error.message });
      logger.error('[Live] typing failed', { error: error?.message });
      return res.status(500).json({ error: 'Could not send the typing signal' });
    }
  };

  /** GET /live/online?uids=a,b — which of these people are online now. */
  online = async (req: Request, res: Response) => {
    const uids = listParam(req.query.uids);
    if (uids.length > MAX_ONLINE_UIDS || uids.some((u) => !ID.test(u))) return res.status(400).json({ error: 'Invalid uids' });
    if (!uids.length) return res.json({ online: [] });
    try {
      const docs = await db.getAll(...uids.map((u) => db.collection('presence').doc(u)));
      const now = Date.now();
      const online = docs
        .filter((d) => {
          const p = d.data();
          return p?.state === 'online' && now - (Number(p.lastActive) || 0) < ONLINE_FRESH_MS;
        })
        .map((d) => d.id);
      return res.json({ online });
    } catch (error: any) {
      logger.error('[Live] online failed', { error: error?.message });
      return res.status(500).json({ error: 'Could not load who is online' });
    }
  };
}

export const liveController = new LiveController();
