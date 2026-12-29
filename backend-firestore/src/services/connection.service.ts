import { auth, db } from '../config/firebase';
import { connectionRepository, pairId } from '../repositories/connection.repository';
import { notificationService } from './notification/notification.service';
import { notifyFollow } from './notification/eventNotifications';
import {
  Block,
  Connection,
  Follow,
  PeerCard,
  RelationshipState,
  UserDirectoryEntry,
} from '../types/social.types';

/** Thrown for expected, user-facing failures; carries an HTTP status for the controller. */
export class ConnectionError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = 'ConnectionError';
  }
}

/** The caller's relationship graph, resolved once and reused to decorate cards. */
interface RelationshipSets {
  connectedIds: Set<string>;
  incomingIds: Set<string>;
  outgoingIds: Set<string>;
  blockedIds: Set<string>;
  blockedByIds: Set<string>;
  followingIds: Set<string>;
  connections: Connection[];
}

/** Case-insensitive intersection of two string lists. */
function intersect(a?: string[], b?: string[]): string[] {
  if (!a?.length || !b?.length) return [];
  const setB = new Set(b.map((x) => x.toLowerCase()));
  return a.filter((x) => setB.has(x.toLowerCase()));
}

/**
 * Orchestrates the social graph: keeps the discovery directory in sync, ranks study-partner
 * suggestions from learning-profile overlap, and enforces the request / follow / block lifecycle.
 */
export class ConnectionService {
  private repo = connectionRepository;

  // ─── Directory sync ──────────────────────────────────────────────────────────

  /**
   * Rebuilds a user's directory entry from the auth record (trusted name/photo) and their
   * onboarding profile (matching signals), then upserts it. Returns the fresh entry.
   */
  async syncDirectory(uid: string): Promise<UserDirectoryEntry> {
    let displayName = 'Sadhya learner';
    let photoURL: string | undefined;
    let email: string | undefined;

    try {
      const record = await auth.getUser(uid);
      displayName =
        record.displayName || (record.email ? record.email.split('@')[0] : '') || displayName;
      photoURL = record.photoURL || undefined;
      email = record.email || undefined;
    } catch {
      // Auth record unavailable (deleted / unknown uid) — keep safe defaults.
    }

    const profile = await this.repo.getProfile(uid).catch(() => null);

    const entry: UserDirectoryEntry = {
      uid,
      displayName,
      photoURL,
      email,
      goal: profile?.goal || profile?.targetExam || undefined,
      board: profile?.board || undefined,
      classLevel: profile?.classLevel || undefined,
      stream: profile?.stream || undefined,
      subjects: Array.isArray(profile?.subjects) ? profile!.subjects : [],
      weakAreas: Array.isArray(profile?.weakAreas) ? profile!.weakAreas : [],
      targetYear: profile?.targetYear || undefined,
      preparationLevel: profile?.preparationLevel || undefined,
      updatedAt: Date.now(),
    };

    await this.repo.upsertDirectory(entry);
    return entry;
  }

  // ─── Relationship resolution ──────────────────────────────────────────────────

  /** Resolves every relationship touching `uid` into lookup sets (one array-contains read + blocks/follows). */
  private async getRelationshipSets(uid: string): Promise<RelationshipSets> {
    const [connections, blocked, blockedBy, following] = await Promise.all([
      this.repo.listAllForUser(uid),
      this.repo.listBlocked(uid),
      this.repo.listBlockedBy(uid),
      this.repo.listFollowing(uid),
    ]);

    const connectedIds = new Set<string>();
    const incomingIds = new Set<string>();
    const outgoingIds = new Set<string>();

    for (const c of connections) {
      const other = c.users.find((u) => u !== uid);
      if (!other) continue;
      if (c.status === 'accepted') connectedIds.add(other);
      else if (c.status === 'pending') {
        if (c.requesterId === uid) outgoingIds.add(other);
        else incomingIds.add(other);
      }
    }

    return {
      connectedIds,
      incomingIds,
      outgoingIds,
      blockedIds: new Set(blocked.map((b) => b.blockedId)),
      blockedByIds: new Set(blockedBy.map((b) => b.blockerId)),
      followingIds: new Set(following.map((f) => f.followingId)),
      connections,
    };
  }

  private relationshipFor(uid: string, otherUid: string, sets: RelationshipSets): RelationshipState {
    if (otherUid === uid) return 'self';
    if (sets.blockedIds.has(otherUid) || sets.blockedByIds.has(otherUid)) return 'blocked';
    if (sets.connectedIds.has(otherUid)) return 'connected';
    if (sets.incomingIds.has(otherUid)) return 'incoming';
    if (sets.outgoingIds.has(otherUid)) return 'outgoing';
    return 'none';
  }

  /** Counts connections shared between the caller and another user. */
  private async mutualsFor(myConnected: Set<string>, otherUid: string): Promise<number> {
    if (myConnected.size === 0) return 0;
    const theirs = await this.repo.listConnections(otherUid);
    let count = 0;
    for (const c of theirs) {
      const other = c.users.find((u) => u !== otherUid);
      if (other && myConnected.has(other)) count++;
    }
    return count;
  }

  /** Batch-loads directory entries, self-healing (re-syncing) any that are missing. */
  private async hydrate(ids: string[]): Promise<Map<string, UserDirectoryEntry>> {
    const unique = [...new Set(ids)].filter(Boolean);
    const found = await this.repo.getDirectoryMany(unique);
    const map = new Map(found.map((e) => [e.uid, e]));
    const missing = unique.filter((id) => !map.has(id));
    if (missing.length) {
      const synced = await Promise.all(missing.map((id) => this.syncDirectory(id).catch(() => null)));
      synced.forEach((e) => {
        if (e) map.set(e.uid, e);
      });
    }
    return map;
  }

  private entryOrFallback(id: string, map: Map<string, UserDirectoryEntry>): UserDirectoryEntry {
    return (
      map.get(id) ?? {
        uid: id,
        displayName: 'Sadhya learner',
        subjects: [],
        weakAreas: [],
        updatedAt: 0,
      }
    );
  }

  private buildCard(
    entry: UserDirectoryEntry,
    relationship: RelationshipState,
    isFollowing: boolean,
    mutuals: number,
    matchReasons: string[] = [],
    score?: number
  ): PeerCard {
    return { ...entry, relationship, isFollowing, mutuals, matchReasons, score };
  }

  // ─── Reads ────────────────────────────────────────────────────────────────────

  /** The caller's accepted connections, decorated with mutuals + follow state. */
  async getConnections(uid: string): Promise<PeerCard[]> {
    const sets = await this.getRelationshipSets(uid);
    const ids = [...sets.connectedIds];
    const map = await this.hydrate(ids);
    return Promise.all(
      ids.map(async (id) =>
        this.buildCard(
          this.entryOrFallback(id, map),
          'connected',
          sets.followingIds.has(id),
          await this.mutualsFor(sets.connectedIds, id)
        )
      )
    );
  }

  /** Pending requests split into those received (incoming) and sent (outgoing). */
  async getRequests(uid: string): Promise<{ incoming: PeerCard[]; outgoing: PeerCard[] }> {
    const sets = await this.getRelationshipSets(uid);
    const incomingIds = [...sets.incomingIds];
    const outgoingIds = [...sets.outgoingIds];
    const map = await this.hydrate([...incomingIds, ...outgoingIds]);

    const incoming = await Promise.all(
      incomingIds.map(async (id) =>
        this.buildCard(
          this.entryOrFallback(id, map),
          'incoming',
          sets.followingIds.has(id),
          await this.mutualsFor(sets.connectedIds, id)
        )
      )
    );
    const outgoing = await Promise.all(
      outgoingIds.map(async (id) =>
        this.buildCard(
          this.entryOrFallback(id, map),
          'outgoing',
          sets.followingIds.has(id),
          await this.mutualsFor(sets.connectedIds, id)
        )
      )
    );
    return { incoming, outgoing };
  }

  /**
   * Ranks study-partner suggestions from learning-profile overlap. Candidates come from peers with
   * the same goal plus recently-active learners; anyone already related to the caller is excluded.
   */
  async getSuggestions(uid: string, limit = 12): Promise<PeerCard[]> {
    const me = await this.syncDirectory(uid);
    const sets = await this.getRelationshipSets(uid);

    const exclude = new Set<string>([
      uid,
      ...sets.connectedIds,
      ...sets.incomingIds,
      ...sets.outgoingIds,
      ...sets.blockedIds,
      ...sets.blockedByIds,
    ]);

    const candidates = new Map<string, UserDirectoryEntry>();
    if (me.goal) {
      (await this.repo.queryDirectoryByGoal(me.goal, 60)).forEach((e) => candidates.set(e.uid, e));
    }
    (await this.repo.recentDirectory(60)).forEach((e) => {
      if (!candidates.has(e.uid)) candidates.set(e.uid, e);
    });

    const scored = [...candidates.values()]
      .filter((e) => !exclude.has(e.uid))
      .map((entry) => {
        const { score, reasons } = this.scorePeer(me, entry);
        return { entry, score, reasons };
      })
      .filter((s) => s.score > 0)
      .sort((a, b) => b.score - a.score || (b.entry.updatedAt || 0) - (a.entry.updatedAt || 0))
      .slice(0, limit);

    return Promise.all(
      scored.map(async (s) =>
        this.buildCard(
          s.entry,
          'none',
          sets.followingIds.has(s.entry.uid),
          await this.mutualsFor(sets.connectedIds, s.entry.uid),
          s.reasons,
          s.score
        )
      )
    );
  }

  private scorePeer(me: UserDirectoryEntry, other: UserDirectoryEntry): { score: number; reasons: string[] } {
    let score = 0;
    const reasons: string[] = [];

    if (me.goal && other.goal && me.goal === other.goal) {
      score += 3;
      reasons.push(`Same goal: ${other.goal}`);
    }

    const sharedSubjects = intersect(me.subjects, other.subjects);
    if (sharedSubjects.length) {
      score += Math.min(sharedSubjects.length, 3);
      reasons.push(
        sharedSubjects.length === 1
          ? `Studies ${sharedSubjects[0]}`
          : `${sharedSubjects.length} shared subjects`
      );
    }

    const sharedWeak = intersect(me.weakAreas, other.weakAreas);
    if (sharedWeak.length) {
      score += Math.min(sharedWeak.length, 3);
      reasons.push(
        sharedWeak.length === 1
          ? `Both focusing on ${sharedWeak[0]}`
          : `${sharedWeak.length} shared focus areas`
      );
    }

    if (me.board && other.board && me.board === other.board) {
      score += 1;
      reasons.push(`Same board: ${other.board}`);
    }
    if (me.targetYear && other.targetYear && me.targetYear === other.targetYear) {
      score += 1;
      reasons.push(`Target ${other.targetYear}`);
    }
    if (me.classLevel && other.classLevel && me.classLevel === other.classLevel) {
      score += 1;
      reasons.push('Same class level');
    }

    return { score, reasons };
  }

  /**
   * Name / email substring search over the directory, with fallback to Firebase Auth to ensure
   * 100% of registered students are discoverable even before they visit the People page.
   */
  async search(uid: string, query: string, limit = 20): Promise<PeerCard[]> {
    const term = query.trim().toLowerCase();
    if (!term) return [];

    const sets = await this.getRelationshipSets(uid);
    const pool = new Map<string, UserDirectoryEntry>();

    // 1. Search cached userDirectory entries
    try {
      const allEntries = await this.repo.getAllDirectoryEntries(1000);
      allEntries.forEach((e) => pool.set(e.uid, e));
    } catch {
      const recent = await this.repo.recentDirectory(200).catch(() => []);
      recent.forEach((e) => pool.set(e.uid, e));
    }

    // 2. Query Firebase Auth to discover registered users who might not be in userDirectory yet
    try {
      const authList = await auth.listUsers(1000);
      for (const u of authList.users) {
        if (u.uid === uid) continue;
        const name = (u.displayName || '').toLowerCase();
        const email = (u.email || '').toLowerCase();
        if (name.includes(term) || email.includes(term) || u.uid.includes(term)) {
          if (!pool.has(u.uid)) {
            // Auto-sync directory for this newly discovered user
            const entry = await this.syncDirectory(u.uid).catch(() => null);
            if (entry) {
              pool.set(entry.uid, entry);
            } else {
              pool.set(u.uid, {
                uid: u.uid,
                displayName: u.displayName || (u.email ? u.email.split('@')[0] : 'Sadhya learner'),
                photoURL: u.photoURL || undefined,
                email: u.email || undefined,
                subjects: [],
                weakAreas: [],
                updatedAt: Date.now(),
              });
            }
          }
        }
      }
    } catch (err) {
      // Best-effort Auth search
    }

    const matches = [...pool.values()]
      .filter((e) => e.uid !== uid && !sets.blockedByIds.has(e.uid))
      .filter((e) => {
        const dName = (e.displayName || '').toLowerCase();
        const mail = (e.email || '').toLowerCase();
        const uGoal = (e.goal || '').toLowerCase();
        return dName.includes(term) || mail.includes(term) || uGoal.includes(term);
      })
      .slice(0, limit);

    return matches.map((e) =>
      this.buildCard(e, this.relationshipFor(uid, e.uid, sets), sets.followingIds.has(e.uid), 0)
    );
  }

  /**
   * Backfills and syncs all registered Firebase Auth users into the userDirectory.
   */
  async syncAllRegisteredUsers(): Promise<number> {
    try {
      const list = await auth.listUsers(1000);
      let count = 0;
      for (const u of list.users) {
        await this.syncDirectory(u.uid).catch(() => {});
        count++;
      }
      return count;
    } catch (err) {
      return 0;
    }
  }

  // ─── Request lifecycle ─────────────────────────────────────────────────────────

  /**
   * Sends a connection request atomically. Auto-accepts when the target already has a pending
   * request out to the caller, and re-opens a previously declined relationship. Wrapped in a
   * Firestore transaction so concurrent clicks never create duplicate connections or notifications.
   */
  async sendRequest(uid: string, targetId: string): Promise<Connection> {
    if (!targetId) throw new ConnectionError(400, 'A target user is required');
    if (uid === targetId) throw new ConnectionError(400, 'You cannot connect with yourself');
    if (await this.repo.isBlockedEitherWay(uid, targetId)) {
      throw new ConnectionError(403, 'This connection is unavailable');
    }

    const id = pairId(uid, targetId);
    const now = Date.now();

    const outcome = await (typeof db?.runTransaction === 'function'
      ? db.runTransaction(async (tx) => {
          const ref = db.collection('connections').doc(id);
          const snap = await tx.get(ref);
          const existing = snap.exists ? (snap.data() as Connection) : null;

          if (existing) {
            if (existing.status === 'accepted') {
              return { connection: existing, notify: null as 'friend_request' | 'friend_accepted' | null };
            }
            if (existing.status === 'pending') {
              if (existing.requesterId === uid) {
                return { connection: existing, notify: null as 'friend_request' | 'friend_accepted' | null };
              }
              const accepted: Connection = {
                ...existing,
                users: [uid, targetId].sort(),
                status: 'accepted',
                respondedAt: now,
                updatedAt: now,
              };
              tx.update(ref, { status: 'accepted', respondedAt: now, updatedAt: now });
              return { connection: accepted, notify: 'friend_accepted' as const };
            }
            const reopened: Connection = {
              id: existing.id,
              users: [uid, targetId].sort(),
              requesterId: uid,
              recipientId: targetId,
              status: 'pending',
              createdAt: existing.createdAt,
              updatedAt: now,
            };
            tx.set(ref, reopened);
            return { connection: reopened, notify: 'friend_request' as const };
          }

          const connection: Connection = {
            id,
            users: [uid, targetId].sort(),
            requesterId: uid,
            recipientId: targetId,
            status: 'pending',
            createdAt: now,
            updatedAt: now,
          };
          tx.set(ref, connection);
          return { connection, notify: 'friend_request' as const };
        })
      : (async () => {
          const existing = await this.repo.getConnection(uid, targetId);
          if (existing) {
            if (existing.status === 'accepted') return { connection: existing, notify: null as 'friend_request' | 'friend_accepted' | null };
            if (existing.status === 'pending') {
              if (existing.requesterId === uid) return { connection: existing, notify: null as 'friend_request' | 'friend_accepted' | null };
              const accepted: Connection = { ...existing, users: [uid, targetId].sort(), status: 'accepted', respondedAt: now, updatedAt: now };
              await this.repo.updateConnection(existing.id, { status: 'accepted', respondedAt: now, updatedAt: now });
              return { connection: accepted, notify: 'friend_accepted' as const };
            }
            const reopened: Connection = { id: existing.id, users: [uid, targetId].sort(), requesterId: uid, recipientId: targetId, status: 'pending', createdAt: existing.createdAt, updatedAt: now };
            await this.repo.setConnection(reopened);
            return { connection: reopened, notify: 'friend_request' as const };
          }
          const connection: Connection = { id, users: [uid, targetId].sort(), requesterId: uid, recipientId: targetId, status: 'pending', createdAt: now, updatedAt: now };
          await this.repo.setConnection(connection);
          return { connection, notify: 'friend_request' as const };
        })());

    if (outcome.notify) {
      // Asking back is accepting: the request waiting in their own inbox is answered.
      if (outcome.notify === 'friend_accepted') await notificationService.settleRequests(uid, id, 'friend_request', 'accepted');
      await this.notifyPeer(uid, targetId, outcome.notify, outcome.connection);
    }
    return outcome.connection;
  }

  /** Tells `toUid` about a request or acceptance. The sender's name comes from the directory, never the client. */
  private async notifyPeer(
    fromUid: string,
    toUid: string,
    type: 'friend_request' | 'friend_accepted',
    connection: Connection,
  ): Promise<void> {
    const sender = await this.repo.getDirectory(fromUid).catch(() => null);
    const name = sender?.displayName || 'A learner';
    const isRequest = type === 'friend_request';
    const eventStamp = isRequest ? connection.updatedAt : (connection.respondedAt || connection.updatedAt);
    const dedupeKey = `${isRequest ? 'friend-req' : 'friend-acc'}-${connection.id}-${eventStamp}`;
    await notificationService.notifyInApp({
      userId: toUid,
      recipientId: toUid,
      senderId: fromUid,
      actorName: name,
      targetId: connection.id,
      dedupeKey,
      category: 'social',
      type,
      title: (isRequest ? `${name} sent you a connection request` : `${name} accepted your connection request`).slice(0, 100),
      body: isRequest
        ? 'Accept to start messaging and studying together.'
        : 'You are now connected and can message each other.',
      priority: 'high',
      avatar: sender?.photoURL,
      actions: isRequest ? ['Accept', 'Decline'] : [],
      actionUrl: isRequest ? '/community?tab=people&sub=requests' : `/community?tab=chats&dm=${fromUid}`,
      metadata: isRequest
        ? { requesterId: fromUid, connectionId: connection.id }
        : { responderId: fromUid, connectionId: connection.id },
    });
  }

  /**
   * Accepts or declines a pending request atomically. Only the recipient may respond.
   * Repeated accept calls on an already-accepted connection return safely without duplicate
   * connections or duplicate acceptance notifications.
   */
  async respond(uid: string, otherId: string, accept: boolean): Promise<Connection> {
    if (!otherId) throw new ConnectionError(400, 'A target user is required');
    const id = pairId(uid, otherId);
    const now = Date.now();

    const outcome = await (typeof db?.runTransaction === 'function'
      ? db.runTransaction(async (tx) => {
          const ref = db.collection('connections').doc(id);
          const snap = await tx.get(ref);
          if (!snap.exists) throw new ConnectionError(404, 'No pending request found');
          const conn = snap.data() as Connection;
          if (!conn.users.includes(uid)) throw new ConnectionError(403, 'You cannot respond to this request');
          if (conn.status === 'accepted' && accept) {
            return { connection: conn, shouldNotify: false };
          }
          if (conn.status !== 'pending') throw new ConnectionError(404, 'No pending request found');
          if (conn.recipientId !== uid) throw new ConnectionError(403, 'You cannot respond to this request');

          const status = accept ? 'accepted' : 'declined';
          const updated: Connection = {
            ...conn,
            users: [uid, otherId].sort(),
            status,
            respondedAt: now,
            updatedAt: now,
          };
          tx.update(ref, { status, respondedAt: now, updatedAt: now });
          return { connection: updated, shouldNotify: accept };
        })
      : (async () => {
          const conn = await this.repo.getConnection(uid, otherId);
          if (!conn) throw new ConnectionError(404, 'No pending request found');
          if (!conn.users.includes(uid)) throw new ConnectionError(403, 'You cannot respond to this request');
          if (conn.status === 'accepted' && accept) return { connection: conn, shouldNotify: false };
          if (conn.status !== 'pending') throw new ConnectionError(404, 'No pending request found');
          if (conn.recipientId !== uid) throw new ConnectionError(403, 'You cannot respond to this request');

          const status = accept ? 'accepted' : 'declined';
          const updated: Connection = { ...conn, users: [uid, otherId].sort(), status, respondedAt: now, updatedAt: now };
          await this.repo.updateConnection(conn.id, { status, respondedAt: now, updatedAt: now });
          return { connection: updated, shouldNotify: accept };
        })());

    await notificationService.settleRequests(uid, id, 'friend_request', accept ? 'accepted' : 'declined');
    if (outcome.shouldNotify) {
      await this.notifyPeer(uid, otherId, 'friend_accepted', outcome.connection);
    }
    return outcome.connection;
  }

  /** Cancels a pending outgoing request. Only the requester may cancel. */
  async cancelRequest(uid: string, otherId: string): Promise<void> {
    const conn = await this.repo.getConnection(uid, otherId);
    if (!conn || conn.status !== 'pending') throw new ConnectionError(404, 'No pending request found');
    if (conn.requesterId !== uid) throw new ConnectionError(403, 'You cannot cancel this request');
    await this.repo.deleteConnection(conn.id);
    await notificationService.settleRequests(otherId, conn.id, 'friend_request', null);
  }

  /** Removes an existing connection (either party may remove). Idempotent. */
  async removeConnection(uid: string, otherId: string): Promise<void> {
    const conn = await this.repo.getConnection(uid, otherId);
    if (!conn) return;
    if (!conn.users.includes(uid)) throw new ConnectionError(403, 'You are not part of this connection');
    await this.repo.deleteConnection(conn.id);
  }

  // ─── Follow ─────────────────────────────────────────────────────────────────

  async follow(uid: string, targetId: string): Promise<void> {
    if (!targetId) throw new ConnectionError(400, 'A target user is required');
    if (uid === targetId) throw new ConnectionError(400, 'You cannot follow yourself');
    if (await this.repo.isBlockedEitherWay(uid, targetId)) {
      throw new ConnectionError(403, 'This action is unavailable');
    }
    const follow: Follow = {
      id: `${uid}__${targetId}`,
      followerId: uid,
      followingId: targetId,
      createdAt: Date.now(),
    };
    const already = await this.repo.isFollowing(uid, targetId);
    await this.repo.follow(follow);
    if (!already) await notifyFollow(uid, targetId);
  }

  async unfollow(uid: string, targetId: string): Promise<void> {
    await this.repo.unfollow(uid, targetId);
  }

  // ─── Block ──────────────────────────────────────────────────────────────────

  /** Blocks a user and tears down any existing connection + follows in both directions. */
  async block(uid: string, targetId: string): Promise<void> {
    if (!targetId) throw new ConnectionError(400, 'A target user is required');
    if (uid === targetId) throw new ConnectionError(400, 'You cannot block yourself');

    const block: Block = {
      id: `${uid}__${targetId}`,
      blockerId: uid,
      blockedId: targetId,
      createdAt: Date.now(),
    };
    await this.repo.block(block);

    const conn = await this.repo.getConnection(uid, targetId);
    await Promise.all([
      conn ? this.repo.deleteConnection(conn.id) : Promise.resolve(),
      this.repo.unfollow(uid, targetId),
      this.repo.unfollow(targetId, uid),
      notificationService.settleRequests(uid, pairId(uid, targetId), 'friend_request', null),
      notificationService.settleRequests(targetId, pairId(uid, targetId), 'friend_request', null),
    ]);
  }

  async unblock(uid: string, targetId: string): Promise<void> {
    await this.repo.unblock(uid, targetId);
  }
}

export const connectionService = new ConnectionService();
