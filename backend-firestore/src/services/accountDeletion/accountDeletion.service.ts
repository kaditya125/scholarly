import { createHash } from 'crypto';
import type { Firestore, Query } from 'firebase-admin/firestore';
import { logger } from '../../utils/logger';
import { ANONYMISE, BY_FIELD, BY_ID, storageFolders } from './dataMap';

export type BlockedReason = 'staff' | 'official_content' | 'teaching' | 'money_owed';
/** The account cannot be deleted by the person alone; nothing has been touched. */
export class DeletionBlockedError extends Error {
  constructor(public readonly reason: BlockedReason) {
    super(`Account deletion blocked: ${reason}`);
    this.name = 'DeletionBlockedError';
  }
}

export interface DeletionDeps {
  db: Firestore;
  deleteFolder: (prefix: string) => Promise<void>;
  /** Removes the person's search vectors: everything stamped with their id, and everything in these notebooks. */
  deleteVectors: (uid: string, notebookIds: string[]) => Promise<void>;
  /** Removes the sign-in. An account that is already gone is a success. */
  deleteLogin: (uid: string) => Promise<void>;
  clearCaches: (uid: string) => void;
}

export const GONE = 'deleted-account';
const GONE_NAME = 'Deleted account';
const CURRICULUM_OWNER = 'ncert-curriculum';
const PAGE = 300;
/** Money that has not reached the teacher yet. */
const OWED = ['pending', 'eligible', 'processing', 'failed'];
/** Not the uid, so the record cannot be read back to a person's other records by eye. */
export const recordId = (uid: string): string => createHash('sha256').update(uid).digest('hex');

/**
 * Removes a person from Sadhya. Every step can be repeated: a run that stopped half way is finished by
 * the next one. The sign-in goes last, so until all else is gone the person can still try again.
 */
export class AccountDeletionService {
  private running = new Map<string, Promise<void>>();
  constructor(private readonly deps: DeletionDeps) {}

  /** A second press while the first still works joins it. */
  delete(uid: string, isStaff: boolean): Promise<void> {
    if (!uid || uid.includes('/')) return Promise.reject(new Error('A user id is required'));
    const current = this.running.get(uid);
    if (current) return current;
    const run = this.run(uid, isStaff).finally(() => this.running.delete(uid));
    this.running.set(uid, run);
    return run;
  }

  private async run(uid: string, isStaff: boolean): Promise<void> {
    const { db } = this.deps;
    await this.refuseIfOthersDepend(uid, isStaff);

    const record = db.collection('account_deletions').doc(recordId(uid));
    const removed: Record<string, number> = {};
    await record.set({ status: 'running', startedAt: Date.now() }, { merge: true });

    const steps: [string, () => Promise<number | void>][] = [
      ['discussions', () => this.discussions(uid)],
      ['dmConversations', () => this.directMessages(uid)],
      ['studyGroups', () => this.studyGroups(uid)],
      ['classEnrollments', () => this.enrolments(uid)],
      ['classPosts', () => this.classPosts(uid)],
      ['classes', () => this.eachDoc(db.collection('classes').where('ownerUid', '==', uid), (d) => db.recursiveDelete(d.ref))],
      ['notebooks', () => this.notebooks(uid)],
      ['files', async () => { for (const folder of storageFolders(uid)) await this.deps.deleteFolder(folder); }],
      ...BY_FIELD.map(([name, field, op]): [string, () => Promise<number>] => [
        name,
        () => this.eachDoc(db.collection(name).where(field, op ?? '==', uid), (d) => db.recursiveDelete(d.ref)),
      ]),
      ...ANONYMISE.map(([name, field]): [string, () => Promise<number>] => [
        name,
        () => this.eachDoc(db.collection(name).where(field, '==', uid), (d) => d.ref.update({ [field]: GONE })),
      ]),
      // Its document name holds the user id, so it cannot be anonymised in place
      ['podcast_monthly_costs', () => this.eachDoc(db.collection('podcast_monthly_costs').where('userId', '==', uid), (d) => d.ref.delete())],
      ...BY_ID.map((name): [string, () => Promise<void>] => [name, () => db.recursiveDelete(db.collection(name).doc(uid))]),
      ['login', () => this.deps.deleteLogin(uid)],
    ];

    for (const [name, step] of steps) {
      try {
        const count = await step();
        if (typeof count === 'number') removed[name] = (removed[name] ?? 0) + count;
      } catch (e: any) {
        await record.set({ status: 'failed', failedStep: name, failedAt: Date.now() }, { merge: true }).catch(() => {});
        logger.error('[AccountDeletion] step failed', { step: name, code: e?.code ?? e?.name });
        throw e;
      }
    }
    this.deps.clearCaches(uid);
    // Everything is gone by now: a lost receipt must not read as a failed deletion
    await record.set({ status: 'done', finishedAt: Date.now(), failedStep: null, removed }, { merge: true })
      .catch((e: any) => logger.error('[AccountDeletion] receipt not saved', { code: e?.code ?? e?.name }));
    logger.info('[AccountDeletion] done', { removed });
  }

  /** Before anything is touched: is there something here that other people rely on? */
  private async refuseIfOthersDepend(uid: string, isStaff: boolean): Promise<void> {
    const { db } = this.deps;
    if (isStaff) throw new DeletionBlockedError('staff');
    for (const n of await this.ownNotebooks(uid)) {
      const { userId, owner } = n.data();
      if (userId === CURRICULUM_OWNER || owner === CURRICULUM_OWNER || n.id.startsWith('ncert-')) throw new DeletionBlockedError('official_content');
    }
    const classes = await db.collection('classes').where('ownerUid', '==', uid).get();
    if (classes.docs.some((d) => d.data().status !== 'draft')) throw new DeletionBlockedError('teaching');
    const earnings = await db.collection('teacherEarnings').where('teacherUid', '==', uid).get();
    if (earnings.docs.some((d) => OWED.includes(d.data().state))) throw new DeletionBlockedError('money_owed');
  }

  private async eachDoc(query: Query, act: (d: FirebaseFirestore.QueryDocumentSnapshot) => Promise<unknown>): Promise<number> {
    const { docs } = await query.get();
    for (let i = 0; i < docs.length; i += 20) await Promise.all(docs.slice(i, i + 20).map(act));
    return docs.length;
  }

  private async ownNotebooks(uid: string) {
    const col = this.deps.db.collection('notebooks');
    const found = await Promise.all([col.where('owner', '==', uid).get(), col.where('userId', '==', uid).get()]);
    return [...new Map(found.flatMap((s) => s.docs).map((d) => [d.id, d])).values()];
  }

  private async notebooks(uid: string): Promise<number> {
    const { db } = this.deps;
    const own = await this.ownNotebooks(uid);
    // The vectors first: once the notebooks are gone, a retry could no longer name them
    await this.deps.deleteVectors(uid, own.map((d) => d.id));
    for (const d of own) await db.recursiveDelete(d.ref);

    // Notebooks of others: what this person uploaded there goes, and so does their access
    // (sharing stores whichever was typed: the id or the email)
    const email = (await db.collection('users').doc(uid).get()).data()?.email;
    const names = [uid, email].filter((x): x is string => typeof x === 'string' && x !== '');
    for (const role of ['editors', 'viewers'] as const) for (const name of names) {
      await this.eachDoc(db.collection('notebooks').where(role, 'array-contains', name), async (d) => {
        await this.eachDoc(d.ref.collection('sources').where('userId', '==', uid), (s) => db.recursiveDelete(s.ref));
        await db.runTransaction(async (tx) => {
          const now = (await tx.get(d.ref)).data();
          if (!now) return;
          tx.update(d.ref, {
            [role]: (now[role] ?? []).filter((id: string) => id !== name),
            auditLogs: (now.auditLogs ?? []).filter((l: any) => !names.includes(l.userId) && !names.includes(l.details?.target)),
          });
        });
      });
    }
    return own.length;
  }

  /** The class keeps an honest count of its students. */
  private enrolments(uid: string): Promise<number> {
    const { db } = this.deps;
    return this.eachDoc(db.collection('classEnrollments').where('studentUid', '==', uid), (d) =>
      db.runTransaction(async (tx) => {
        const now = (await tx.get(d.ref)).data();
        if (!now) return;
        const classRef = db.collection('classes').doc(now.classId);
        const enrolled = (await tx.get(classRef)).data()?.counts?.enrolled;
        if (now.state === 'ACTIVE' && enrolled > 0) tx.update(classRef, { 'counts.enrolled': enrolled - 1 });
        tx.delete(d.ref);
      }));
  }

  /** A post others replied to stays as an empty one, or the replies under it would vanish from the feed. */
  private classPosts(uid: string): Promise<number> {
    const posts = this.deps.db.collection('classPosts');
    return this.eachDoc(posts.where('authorUid', '==', uid), async (d) => {
      const replies = await posts.where('parentId', '==', d.id).get();
      if (replies.docs.some((r) => r.data().authorUid !== uid)) await d.ref.update({ title: null, body: 'Deleted post', authorUid: GONE });
      else await d.ref.delete();
    });
  }

  /** Their messages lose their words and files, as when someone deletes a message; the other person's stay. */
  private async blankMessages(messages: FirebaseFirestore.CollectionReference, uid: string): Promise<void> {
    await this.eachDoc(messages.where('senderId', '==', uid), (m) =>
      m.ref.update({ deleted: true, text: '', attachments: [], reactions: {}, pinned: false, senderId: GONE }));
    await this.eachDoc(messages.where('replyTo.senderId', '==', uid), (m) => m.ref.update({ replyTo: { ...m.data().replyTo, senderId: GONE, text: '' } }));
  }

  private directMessages(uid: string): Promise<number> {
    const { db } = this.deps;
    return this.eachDoc(db.collection('dmConversations').where('users', 'array-contains', uid), async (d) => {
      await this.blankMessages(d.ref.collection('messages'), uid);
      const others = (d.data().users as string[]).filter((id) => id !== uid && id !== GONE);
      const last = d.data().lastMessage;
      if (!others.length) await db.recursiveDelete(d.ref);
      else if (last?.senderId === uid) await d.ref.update({ lastMessage: { ...last, senderId: GONE, text: '' } });
    });
  }

  /**
   * Every group is looked at, not only the current ones: messages stay behind in a group someone left.
   * Their read marker, which leaving does not remove, tells which groups those are.
   */
  private async studyGroups(uid: string): Promise<number> {
    const { db } = this.deps;
    const groups = (await db.collection('studyGroups').get()).docs;
    let count = 0;
    for (let i = 0; i < groups.length; i += PAGE) {
      const page = groups.slice(i, i + PAGE);
      const reads = await db.getAll(...page.map((g) => g.ref.collection('reads').doc(uid)));
      for (const [j, group] of page.entries()) {
        if (!reads[j].exists && !(group.data().memberIds ?? []).includes(uid)) continue;
        count++;
        await this.leaveGroup(group.ref, uid);
      }
    }
    return count;
  }

  private async leaveGroup(ref: FirebaseFirestore.DocumentReference, uid: string): Promise<void> {
    const { db } = this.deps;
    for (const channel of (await ref.collection('channels').get()).docs) {
      await this.blankMessages(channel.ref.collection('messages'), uid);
      const last = channel.data().lastMessage;
      if (last?.senderId === uid) await channel.ref.update({ lastMessage: { ...last, senderId: GONE, text: '' } });
    }
    await this.eachDoc(ref.collection('circleChat').where('askedBy', '==', uid), (d) => d.ref.delete());
    await this.eachDoc(ref.collection('circleKnowledge').where('addedBy', '==', uid), (d) => d.ref.delete());

    const empty = await db.runTransaction(async (tx) => {
      const group = (await tx.get(ref)).data();
      if (!group || !(group.memberIds ?? []).includes(uid)) return false;
      const members = (group.members ?? []).filter((m: any) => m.userId !== uid);
      if (!members.length) return true;
      // A group must have an owner: an admin if there is one, else whoever has been there longest
      const byAge = [...members].sort((a: any, b: any) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
      const next = byAge.find((m: any) => m.role === 'admin') ?? byAge[0];
      const newOwner = group.ownerId === uid ? { ownerId: next.userId } : {};
      tx.update(ref, {
        ...newOwner,
        memberIds: group.memberIds.filter((id: string) => id !== uid),
        members: members.map((m: any) => (m.userId === (newOwner as any).ownerId ? { ...m, role: 'admin' } : m)),
        updatedAt: Date.now(),
      });
      return false;
    });
    if (empty) await db.recursiveDelete(ref);
    // Last: until here it is what leads a repeated run back to this group
    else await ref.collection('reads').doc(uid).delete();
  }

  /** A question others have answered stays for them, without its words or its author. */
  private discussions(uid: string): Promise<number> {
    const { db } = this.deps;
    const author = { uid: GONE, displayName: GONE_NAME };
    const nameless = { authorId: GONE, authorName: GONE_NAME, authorPhotoURL: null, author };
    return this.eachDoc(db.collection('discussions').where('participants', 'array-contains', uid), async (d) => {
      const responses = await d.ref.collection('responses').get();
      const own = d.data().authorId === uid;
      if (own && responses.docs.every((r) => r.data().authorId === uid || r.data().authorId === GONE)) return void (await db.recursiveDelete(d.ref));
      for (const r of responses.docs) if (r.data().authorId === uid) await r.ref.update({ ...nameless, text: '' });
      await d.ref.update({
        ...(own ? { ...nameless, title: 'Deleted question', description: '', aiSummary: null } : {}),
        likes: (d.data().likes ?? []).filter((id: string) => id !== uid),
        // Last, in one write: this list is how a repeated run finds the discussion
        participants: d.data().participants.map((id: string) => (id === uid ? GONE : id)),
      });
    });
  }
}
