import * as crypto from 'crypto';
import { studyGroupRepository } from '../repositories/studyGroup.repository';
import { connectionRepository } from '../repositories/connection.repository';
import { notificationService } from './notification/notification.service';
import { notifyGroupChange } from './notification/eventNotifications';
import { StudyGroup } from '../types';
import { v4 as uuidv4 } from 'uuid';

/**
 * Study groups: membership and administration.
 *
 * Authorization rules (enforced here, not in the client):
 *   - read detail / leave          → any member
 *   - edit details, invite, remove, change roles → group admins
 *   - delete the group            → the owner only
 *   - invite / add                → only the caller's ACCEPTED connections (the invite UI offers
 *                                   nothing else; without this check anyone could add strangers)
 *   - join                        → anyone holding the group's invite code
 * A non-member gets 404 for every group-scoped call, so probing ids reveals nothing.
 * The owner is always an admin, cannot be removed or demoted, and cannot leave (delete instead).
 */

export const MAX_GROUP_MEMBERS = 50;
const MAX_INVITES_PER_CALL = 20;
/** Unambiguous alphabet: no 0/O, 1/I/L. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;

export type StudyGroupErrorCode =
  | 'NOT_FOUND' | 'FORBIDDEN' | 'INVALID_REQUEST' | 'GROUP_FULL' | 'NOT_CONNECTED' | 'OWNER_CANNOT_LEAVE' | 'INVALID_CODE';

const STATUS: Record<StudyGroupErrorCode, number> = {
  NOT_FOUND: 404, FORBIDDEN: 403, INVALID_REQUEST: 400, GROUP_FULL: 409, NOT_CONNECTED: 403,
  OWNER_CANNOT_LEAVE: 409, INVALID_CODE: 404,
};

export class StudyGroupError extends Error {
  readonly status: number;
  constructor(readonly code: StudyGroupErrorCode, message: string, readonly details?: Record<string, unknown>) {
    super(message);
    this.name = 'StudyGroupError';
    this.status = STATUS[code];
  }
}

export interface StudyGroupMemberProfile {
  uid: string;
  displayName: string;
  photoURL?: string;
  role: 'admin' | 'member';
  isOwner: boolean;
  joinedAt: number;
}

export interface StudyGroupDetail extends StudyGroup {
  inviteCode: string;
  memberProfiles: StudyGroupMemberProfile[];
}

export function generateInviteCode(random: (n: number) => Buffer = crypto.randomBytes): string {
  const bytes = random(CODE_LENGTH);
  let out = '';
  for (let i = 0; i < CODE_LENGTH; i++) out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return out;
}

const normaliseCode = (code: unknown) => String(code ?? '').trim().toUpperCase().replace(/[\s-]/g, '');

function text(v: unknown, field: string, max: number, required = false): string | undefined {
  if (v === undefined || v === null) {
    if (required) throw new StudyGroupError('INVALID_REQUEST', `${field} is required`);
    return undefined;
  }
  if (typeof v !== 'string') throw new StudyGroupError('INVALID_REQUEST', `${field} must be a string`);
  const t = v.trim();
  if (required && !t) throw new StudyGroupError('INVALID_REQUEST', `${field} is required`);
  if (t.length > max) throw new StudyGroupError('INVALID_REQUEST', `${field} must be at most ${max} characters`);
  return t;
}

const isMember = (g: StudyGroup, uid: string) => g.memberIds.includes(uid);
const isAdmin = (g: StudyGroup, uid: string) => g.ownerId === uid || g.members.some((m) => m.userId === uid && m.role === 'admin');

export class StudyGroupService {
  async createGroup(userId: string, name: unknown, description: unknown, subject?: unknown): Promise<StudyGroup> {
    const group: StudyGroup = {
      id: uuidv4(),
      name: text(name, 'name', 80, true)!,
      description: text(description, 'description', 500) ?? '',
      ...(text(subject, 'subject', 60) ? { subject: text(subject, 'subject', 60) } : {}),
      ownerId: userId,
      memberIds: [userId],
      members: [{ userId, role: 'admin', joinedAt: Date.now() }],
      notebookIds: [],
      plannerIds: [],
      createdAt: Date.now(),
      inviteCode: await this.uniqueCode(),
      weeklyChallenges: [],
    };
    await studyGroupRepository.createGroup(group);
    return group;
  }

  async getGroups(userId: string): Promise<StudyGroup[]> {
    return await studyGroupRepository.getGroupsByUser(userId);
  }

  /** Member-only detail with member profiles; mints an invite code for groups created before codes existed. */
  async getDetail(groupId: string, userId: string): Promise<StudyGroupDetail> {
    let group = await this.memberGroup(groupId, userId);
    if (!group.inviteCode) {
      const code = await this.uniqueCode();
      group = (await studyGroupRepository.mutate(groupId, (g) => (g.inviteCode ? null : { inviteCode: code })))!;
    }
    return this.toDetail(group);
  }

  async updateGroup(groupId: string, userId: string, patch: { name?: unknown; description?: unknown; subject?: unknown }): Promise<StudyGroupDetail> {
    const update: Partial<StudyGroup> = {};
    const name = text(patch.name, 'name', 80);
    if (patch.name !== undefined) {
      if (!name) throw new StudyGroupError('INVALID_REQUEST', 'name cannot be empty');
      update.name = name;
    }
    if (patch.description !== undefined) update.description = text(patch.description, 'description', 500) ?? '';
    if (patch.subject !== undefined) update.subject = text(patch.subject, 'subject', 60) ?? '';
    if (!Object.keys(update).length) throw new StudyGroupError('INVALID_REQUEST', 'nothing to update');

    const group = await this.mutateAs(groupId, userId, 'admin', () => ({ ...update, updatedAt: Date.now() }));
    return this.toDetail(group);
  }

  async joinByCode(userId: string, rawCode: unknown): Promise<StudyGroup> {
    const code = normaliseCode(rawCode);
    if (code.length !== CODE_LENGTH) throw new StudyGroupError('INVALID_CODE', 'That invite code is not valid.');
    const found = await studyGroupRepository.findByInviteCode(code);
    if (!found) throw new StudyGroupError('INVALID_CODE', 'That invite code is not valid.');
    let joined = false; // reassigned, not only set: the transaction may retry
    const group = await studyGroupRepository.mutate(found.id, (g) => {
      joined = false;
      if (g.inviteCode !== code) throw new StudyGroupError('INVALID_CODE', 'That invite code is not valid.');
      if (isMember(g, userId)) return null;
      if (g.memberIds.length >= MAX_GROUP_MEMBERS) throw new StudyGroupError('GROUP_FULL', `This group is full (${MAX_GROUP_MEMBERS} members).`);
      joined = true;
      return {
        memberIds: [...g.memberIds, userId],
        members: [...g.members, { userId, role: 'member', joinedAt: Date.now() }],
        updatedAt: Date.now(),
      };
    });
    if (!group) throw new StudyGroupError('INVALID_CODE', 'That invite code is not valid.');
    if (joined) await notifyGroupChange('joined', group, userId, group.ownerId, group.updatedAt ?? Date.now());
    return group;
  }

  /** Add the caller's accepted connections. All-or-nothing: one non-connection rejects the call. */
  async invite(groupId: string, userId: string, targetIds: unknown): Promise<StudyGroupDetail> {
    if (!Array.isArray(targetIds) || !targetIds.length || targetIds.some((t) => typeof t !== 'string' || !t.trim())) {
      throw new StudyGroupError('INVALID_REQUEST', 'targetIds must be a non-empty array of user ids');
    }
    const targets = [...new Set((targetIds as string[]).map((t) => t.trim()))].filter((t) => t !== userId);
    if (targets.length > MAX_INVITES_PER_CALL) throw new StudyGroupError('INVALID_REQUEST', `At most ${MAX_INVITES_PER_CALL} people per invite.`);
    await this.memberGroup(groupId, userId); // 404 before revealing anything about connections

    const notConnected: string[] = [];
    for (const t of targets) {
      const c = await connectionRepository.getConnection(userId, t);
      if (c?.status !== 'accepted') notConnected.push(t);
    }
    if (notConnected.length) {
      throw new StudyGroupError('NOT_CONNECTED', 'You can only add people you are connected with.', { notConnected });
    }

    let added: string[] = [];
    const group = await this.mutateAs(groupId, userId, 'admin', (g) => {
      const fresh = targets.filter((t) => !isMember(g, t));
      added = fresh; // reassigned, not appended: the transaction may retry
      if (!fresh.length) return null;
      if (g.memberIds.length + fresh.length > MAX_GROUP_MEMBERS) {
        throw new StudyGroupError('GROUP_FULL', `A group can have at most ${MAX_GROUP_MEMBERS} members.`);
      }
      const now = Date.now();
      return {
        memberIds: [...g.memberIds, ...fresh],
        members: [...g.members, ...fresh.map((t) => ({ userId: t, role: 'member' as const, joinedAt: now }))],
        updatedAt: now,
      };
    });
    const detail = await this.toDetail(group);
    const inviter = detail.memberProfiles.find((m) => m.uid === userId);
    // Inviting adds people directly, so this informs them; there is nothing to accept.
    await Promise.all(added.map((uid) => notificationService.notifyInApp({
      userId: uid,
      recipientId: uid,
      senderId: userId,
      targetId: groupId,
      dedupeKey: `sg-add-${groupId}-${uid}-${group.updatedAt}`,
      category: 'social',
      type: 'study_group_added',
      title: `${inviter?.displayName || 'A classmate'} added you to a study group`.slice(0, 100),
      body: `You are now a member of "${group.name}".`,
      priority: 'medium',
      avatar: inviter?.photoURL,
      actionUrl: `/community?tab=chats&g=${groupId}`,
      metadata: { groupId, addedBy: userId },
    })));
    return detail;
  }

  /** Legacy single-add route (POST /:id/members): same rules as invite. */
  async addMember(groupId: string, userId: string, targetUserId: unknown, role: unknown = 'member'): Promise<void> {
    await this.invite(groupId, userId, [targetUserId]);
    if (role === 'admin') await this.setRole(groupId, userId, String(targetUserId), 'admin');
  }

  async removeMember(groupId: string, userId: string, memberId: string): Promise<StudyGroupDetail> {
    if (memberId === userId) throw new StudyGroupError('INVALID_REQUEST', 'Use leave to remove yourself.');
    const group = await this.mutateAs(groupId, userId, 'admin', (g) => {
      if (!isMember(g, memberId)) throw new StudyGroupError('NOT_FOUND', 'That person is not in this group.');
      if (memberId === g.ownerId) throw new StudyGroupError('FORBIDDEN', 'The group owner cannot be removed.');
      return {
        memberIds: g.memberIds.filter((m) => m !== memberId),
        members: g.members.filter((m) => m.userId !== memberId),
        updatedAt: Date.now(),
      };
    });
    await notifyGroupChange('removed', group, userId, memberId, group.updatedAt ?? Date.now());
    return this.toDetail(group);
  }

  async setRole(groupId: string, userId: string, memberId: string, role: unknown): Promise<StudyGroupDetail> {
    if (role !== 'admin' && role !== 'member') throw new StudyGroupError('INVALID_REQUEST', "role must be 'admin' or 'member'");
    let changed = false;
    const group = await this.mutateAs(groupId, userId, 'admin', (g) => {
      changed = false;
      const target = g.members.find((m) => m.userId === memberId);
      if (!target) throw new StudyGroupError('NOT_FOUND', 'That person is not in this group.');
      if (memberId === g.ownerId) throw new StudyGroupError('FORBIDDEN', "The owner's role cannot be changed.");
      if (target.role === role) return null;
      changed = true;
      return { members: g.members.map((m) => (m.userId === memberId ? { ...m, role } : m)), updatedAt: Date.now() };
    });
    if (changed && role === 'admin') await notifyGroupChange('made_admin', group, userId, memberId, group.updatedAt ?? Date.now());
    return this.toDetail(group);
  }

  async leave(groupId: string, userId: string): Promise<void> {
    await this.mutateAs(groupId, userId, 'member', (g) => {
      if (g.ownerId === userId) {
        throw new StudyGroupError('OWNER_CANNOT_LEAVE', 'The owner cannot leave the group. Delete it instead.');
      }
      return {
        memberIds: g.memberIds.filter((m) => m !== userId),
        members: g.members.filter((m) => m.userId !== userId),
        updatedAt: Date.now(),
      };
    });
  }

  async deleteGroup(groupId: string, userId: string): Promise<void> {
    const group = await this.memberGroup(groupId, userId);
    if (group.ownerId !== userId) throw new StudyGroupError('FORBIDDEN', 'Only the group owner can delete it.');
    await studyGroupRepository.deleteGroup(groupId);
  }

  // ─── internals ──────────────────────────────────────────────────────────────────────────────

  private async memberGroup(groupId: string, userId: string): Promise<StudyGroup> {
    const g = await studyGroupRepository.getGroupById(groupId);
    if (!g || !isMember(g, userId)) throw new StudyGroupError('NOT_FOUND', 'Group not found');
    return g;
  }

  /** Transactional mutation with the caller's membership/admin re-checked on the fresh document. */
  private async mutateAs(
    groupId: string,
    userId: string,
    need: 'member' | 'admin',
    fn: (g: StudyGroup) => Partial<StudyGroup> | null,
  ): Promise<StudyGroup> {
    const result = await studyGroupRepository.mutate(groupId, (g) => {
      if (!isMember(g, userId)) throw new StudyGroupError('NOT_FOUND', 'Group not found');
      if (need === 'admin' && !isAdmin(g, userId)) throw new StudyGroupError('FORBIDDEN', 'Only group admins can do that.');
      return fn(g);
    });
    if (!result) throw new StudyGroupError('NOT_FOUND', 'Group not found');
    return result;
  }

  private async uniqueCode(): Promise<string> {
    for (let i = 0; i < 5; i++) {
      const code = generateInviteCode();
      if (!(await studyGroupRepository.findByInviteCode(code))) return code;
    }
    throw new Error('could not allocate a unique invite code');
  }

  private async toDetail(group: StudyGroup): Promise<StudyGroupDetail> {
    const directory = await connectionRepository.getDirectoryMany(group.memberIds);
    const byUid = new Map(directory.map((d) => [d.uid, d]));
    // Other members' emails are deliberately not exposed — name and photo only.
    const memberProfiles: StudyGroupMemberProfile[] = group.members.map((m) => ({
      uid: m.userId,
      displayName: byUid.get(m.userId)?.displayName || 'Sadhya learner',
      ...(byUid.get(m.userId)?.photoURL ? { photoURL: byUid.get(m.userId)!.photoURL } : {}),
      role: m.userId === group.ownerId ? 'admin' : m.role,
      isOwner: m.userId === group.ownerId,
      joinedAt: m.joinedAt,
    }));
    return { ...group, inviteCode: group.inviteCode ?? '', memberProfiles };
  }
}

export const studyGroupService = new StudyGroupService();
