import { db } from '../config/firebase';
import { StudyGroup } from '../types';

export class StudyGroupRepository {
  private collection = db.collection('studyGroups');

  async createGroup(group: StudyGroup): Promise<void> {
    await this.collection.doc(group.id).set(group);
  }

  async getGroupsByUser(userId: string): Promise<StudyGroup[]> {
    const snapshot = await this.collection.where('memberIds', 'array-contains', userId).get();
    return snapshot.docs.map(doc => doc.data() as StudyGroup);
  }

  async getGroupById(groupId: string): Promise<StudyGroup | null> {
    const doc = await this.collection.doc(groupId).get();
    return doc.exists ? (doc.data() as StudyGroup) : null;
  }

  async updateGroup(groupId: string, updates: Partial<StudyGroup>): Promise<void> {
    await this.collection.doc(groupId).update(updates);
  }

  async findByInviteCode(code: string): Promise<StudyGroup | null> {
    const snap = await this.collection.where('inviteCode', '==', code).limit(1).get();
    return snap.empty ? null : (snap.docs[0].data() as StudyGroup);
  }

  async deleteGroup(groupId: string): Promise<void> {
    await this.collection.doc(groupId).delete();
  }

  /**
   * Read-modify-write a group inside a transaction, so concurrent joins / role changes / removals
   * never lose each other's updates. `fn` returns the patch to apply (or null for no write) and may
   * throw to abort. Returns the group as it stands after the write; null if it does not exist.
   */
  async mutate(
    groupId: string,
    fn: (group: StudyGroup) => Partial<StudyGroup> | null,
  ): Promise<StudyGroup | null> {
    const ref = this.collection.doc(groupId);
    return db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return null;
      const group = snap.data() as StudyGroup;
      const patch = fn(group);
      if (!patch) return group;
      tx.update(ref, patch);
      return { ...group, ...patch };
    });
  }
}

export const studyGroupRepository = new StudyGroupRepository();
