/**
 * Study groups core: membership, administration and authorization.
 * In-memory repository (mutate() has the same read-modify-write contract as the Firestore one).
 */
const groups = new Map<string, any>();
const connections = new Set<string>(); // "a__b" sorted pairs that are accepted
const pair = (a: string, b: string) => [a, b].sort().join('__');

jest.mock('../../src/config/firebase', () => ({ db: {} }));
jest.mock('../../src/repositories/studyGroup.repository', () => ({
  studyGroupRepository: {
    createGroup: jest.fn(async (g: any) => { groups.set(g.id, JSON.parse(JSON.stringify(g))); }),
    getGroupsByUser: jest.fn(async (uid: string) => [...groups.values()].filter((g) => g.memberIds.includes(uid))),
    getGroupById: jest.fn(async (id: string) => (groups.has(id) ? JSON.parse(JSON.stringify(groups.get(id))) : null)),
    updateGroup: jest.fn(),
    findByInviteCode: jest.fn(async (code: string) => [...groups.values()].find((g) => g.inviteCode === code) ?? null),
    deleteGroup: jest.fn(async (id: string) => { groups.delete(id); }),
    mutate: jest.fn(async (id: string, fn: (g: any) => any) => {
      if (!groups.has(id)) return null;
      const g = JSON.parse(JSON.stringify(groups.get(id)));
      const patch = fn(g);
      if (!patch) return g;
      const next = { ...g, ...patch };
      groups.set(id, next);
      return next;
    }),
  },
}));
jest.mock('../../src/repositories/connection.repository', () => ({
  connectionRepository: {
    getConnection: jest.fn(async (a: string, b: string) => (connections.has(pair(a, b)) ? { status: 'accepted' } : null)),
    getDirectory: jest.fn(async (uid: string) => ({ uid, displayName: `Name ${uid}` })),
    getDirectoryMany: jest.fn(async (uids: string[]) => uids.map((uid) => ({ uid, displayName: `Name ${uid}`, photoURL: `https://p/${uid}`, email: `${uid}@mail` }))),
  },
}));

import { StudyGroupService, StudyGroupError, MAX_GROUP_MEMBERS, generateInviteCode } from '../../src/services/studyGroup.service';

const svc = new StudyGroupService();
const err = (code: string, status: number) => expect.objectContaining({ code, status });

let gid: string;
beforeEach(async () => {
  groups.clear();
  connections.clear();
  const g = await svc.createGroup('owner', '  Physics squad ', 'JEE prep', 'Physics');
  gid = g.id;
});

describe('create', () => {
  it('stores trimmed name, subject and an invite code; owner is the sole admin', async () => {
    const g = groups.get(gid);
    expect(g).toMatchObject({ name: 'Physics squad', subject: 'Physics', ownerId: 'owner', memberIds: ['owner'] });
    expect(g.members).toEqual([expect.objectContaining({ userId: 'owner', role: 'admin' })]);
    expect(g.inviteCode).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
  });
  it('rejects a missing or overlong name', async () => {
    await expect(svc.createGroup('u', '   ', '')).rejects.toEqual(err('INVALID_REQUEST', 400));
    await expect(svc.createGroup('u', 'x'.repeat(81), '')).rejects.toEqual(err('INVALID_REQUEST', 400));
  });
  it('invite codes use the unambiguous alphabet only', () => {
    const code = generateInviteCode(() => Buffer.from([0, 30, 31, 61, 8, 13, 255, 7]));
    expect(code).toHaveLength(8);
    expect(code).not.toMatch(/[01OIL]/);
  });
});

describe('detail', () => {
  it('a non-member gets NOT_FOUND (no information disclosure)', async () => {
    await expect(svc.getDetail(gid, 'stranger')).rejects.toEqual(err('NOT_FOUND', 404));
    await expect(svc.getDetail('no-such-group', 'owner')).rejects.toEqual(err('NOT_FOUND', 404));
  });
  it('members get profiles with name and photo, never other members\' emails', async () => {
    const d = await svc.getDetail(gid, 'owner');
    expect(d.memberProfiles).toEqual([{ uid: 'owner', displayName: 'Name owner', photoURL: 'https://p/owner', role: 'admin', isOwner: true, joinedAt: expect.any(Number) }]);
    expect(JSON.stringify(d.memberProfiles)).not.toContain('@mail');
  });
  it('mints an invite code for a group created before codes existed', async () => {
    delete groups.get(gid).inviteCode;
    const d = await svc.getDetail(gid, 'owner');
    expect(d.inviteCode).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(groups.get(gid).inviteCode).toBe(d.inviteCode);
  });
});

describe('join by code', () => {
  it('joins with a valid code (case and spacing normalised), idempotently', async () => {
    const code = groups.get(gid).inviteCode;
    await svc.joinByCode('amy', ` ${code.slice(0, 4).toLowerCase()}-${code.slice(4)} `);
    await svc.joinByCode('amy', code);
    expect(groups.get(gid).memberIds).toEqual(['owner', 'amy']);
    expect(groups.get(gid).members[1]).toMatchObject({ userId: 'amy', role: 'member' });
  });
  it('a wrong code is INVALID_CODE', async () => {
    await expect(svc.joinByCode('amy', 'ZZZZZZZZ')).rejects.toEqual(err('INVALID_CODE', 404));
    await expect(svc.joinByCode('amy', 'short')).rejects.toEqual(err('INVALID_CODE', 404));
  });
  it('a full group refuses new members', async () => {
    const g = groups.get(gid);
    g.memberIds = Array.from({ length: MAX_GROUP_MEMBERS }, (_, i) => `m${i}`);
    await expect(svc.joinByCode('amy', g.inviteCode)).rejects.toEqual(err('GROUP_FULL', 409));
  });
});

describe('invite (accepted connections only)', () => {
  it('adds accepted connections', async () => {
    connections.add(pair('owner', 'amy'));
    connections.add(pair('owner', 'bob'));
    const d = await svc.invite(gid, 'owner', ['amy', 'bob', 'amy']);
    expect(d.memberIds).toEqual(['owner', 'amy', 'bob']);
  });
  it('refuses the whole call if anyone is not a connection — nobody is added', async () => {
    connections.add(pair('owner', 'amy'));
    await expect(svc.invite(gid, 'owner', ['amy', 'stranger'])).rejects.toEqual(expect.objectContaining({ code: 'NOT_CONNECTED', details: { notConnected: ['stranger'] } }));
    expect(groups.get(gid).memberIds).toEqual(['owner']);
  });
  it('a plain member cannot invite; a non-member gets NOT_FOUND before any connection lookup', async () => {
    await svc.joinByCode('amy', groups.get(gid).inviteCode);
    connections.add(pair('amy', 'bob'));
    await expect(svc.invite(gid, 'amy', ['bob'])).rejects.toEqual(err('FORBIDDEN', 403));
    await expect(svc.invite(gid, 'stranger', ['bob'])).rejects.toEqual(err('NOT_FOUND', 404));
  });
  it('validates the payload', async () => {
    await expect(svc.invite(gid, 'owner', [])).rejects.toEqual(err('INVALID_REQUEST', 400));
    await expect(svc.invite(gid, 'owner', 'amy' as any)).rejects.toEqual(err('INVALID_REQUEST', 400));
    await expect(svc.invite(gid, 'owner', Array.from({ length: 21 }, (_, i) => `u${i}`))).rejects.toEqual(err('INVALID_REQUEST', 400));
  });
  it('the legacy add-member route obeys the same rule', async () => {
    await expect(svc.addMember(gid, 'owner', 'stranger')).rejects.toEqual(err('NOT_CONNECTED', 403));
    connections.add(pair('owner', 'amy'));
    await svc.addMember(gid, 'owner', 'amy', 'admin');
    expect(groups.get(gid).members.find((m: any) => m.userId === 'amy').role).toBe('admin');
  });
});

describe('administration', () => {
  beforeEach(async () => {
    const code = groups.get(gid).inviteCode;
    await svc.joinByCode('amy', code);
    await svc.joinByCode('bob', code);
  });

  it('admins edit details; members cannot; empty name rejected', async () => {
    await expect(svc.updateGroup(gid, 'amy', { name: 'Hijack' })).rejects.toEqual(err('FORBIDDEN', 403));
    const d = await svc.updateGroup(gid, 'owner', { name: 'Mechanics', description: 'Rotation' });
    expect(d).toMatchObject({ name: 'Mechanics', description: 'Rotation' });
    await expect(svc.updateGroup(gid, 'owner', { name: '  ' })).rejects.toEqual(err('INVALID_REQUEST', 400));
    await expect(svc.updateGroup(gid, 'owner', {})).rejects.toEqual(err('INVALID_REQUEST', 400));
  });

  it('roles: admins promote/demote; the owner is fixed; invalid roles rejected', async () => {
    await svc.setRole(gid, 'owner', 'amy', 'admin');
    await svc.setRole(gid, 'amy', 'bob', 'admin'); // a promoted admin can administer
    expect(groups.get(gid).members.find((m: any) => m.userId === 'bob').role).toBe('admin');
    await expect(svc.setRole(gid, 'amy', 'owner', 'member')).rejects.toEqual(err('FORBIDDEN', 403));
    await expect(svc.setRole(gid, 'owner', 'amy', 'god')).rejects.toEqual(err('INVALID_REQUEST', 400));
    await expect(svc.setRole(gid, 'owner', 'nobody', 'admin')).rejects.toEqual(err('NOT_FOUND', 404));
  });

  it('removal: admins remove members, never the owner; members remove nobody', async () => {
    await expect(svc.removeMember(gid, 'amy', 'bob')).rejects.toEqual(err('FORBIDDEN', 403));
    const d = await svc.removeMember(gid, 'owner', 'bob');
    expect(d.memberIds).toEqual(['owner', 'amy']);
    await svc.setRole(gid, 'owner', 'amy', 'admin');
    await expect(svc.removeMember(gid, 'amy', 'owner')).rejects.toEqual(err('FORBIDDEN', 403));
    await expect(svc.removeMember(gid, 'owner', 'owner')).rejects.toEqual(err('INVALID_REQUEST', 400));
  });

  it('leave: members leave; the owner cannot; outsiders get NOT_FOUND', async () => {
    await svc.leave(gid, 'amy');
    expect(groups.get(gid).memberIds).toEqual(['owner', 'bob']);
    await expect(svc.leave(gid, 'owner')).rejects.toEqual(err('OWNER_CANNOT_LEAVE', 409));
    await expect(svc.leave(gid, 'amy')).rejects.toEqual(err('NOT_FOUND', 404));
  });

  it('delete: owner only (a promoted admin cannot)', async () => {
    await svc.setRole(gid, 'owner', 'amy', 'admin');
    await expect(svc.deleteGroup(gid, 'amy')).rejects.toEqual(err('FORBIDDEN', 403));
    await svc.deleteGroup(gid, 'owner');
    expect(groups.has(gid)).toBe(false);
  });
});

describe('controller', () => {
  const { StudyGroupController } = require('../../src/controllers/studyGroup.controller');
  const c = new StudyGroupController();
  const res = () => { const r: any = {}; r.status = jest.fn(() => r); r.json = jest.fn(() => r); r.end = jest.fn(() => r); return r; };

  it('401 without a user', async () => {
    const r = res();
    await c.getGroup({ params: { id: gid } }, r);
    expect(r.status).toHaveBeenCalledWith(401);
  });
  it('acts as the authenticated user, never a body-supplied one, and maps typed errors', async () => {
    const r = res();
    await c.deleteGroup({ user: { uid: 'stranger' }, params: { id: gid }, body: { userId: 'owner' } }, r);
    expect(r.status).toHaveBeenCalledWith(404);
    expect(r.json).toHaveBeenCalledWith(expect.objectContaining({ code: 'NOT_FOUND' }));
    expect(groups.has(gid)).toBe(true);
  });
  it('204 on leave/delete success, 201 on create', async () => {
    const r1 = res();
    await c.deleteGroup({ user: { uid: 'owner' }, params: { id: gid } }, r1);
    expect(r1.status).toHaveBeenCalledWith(204);
    const r2 = res();
    await c.createGroup({ user: { uid: 'owner' }, body: { name: 'New' } }, r2);
    expect(r2.status).toHaveBeenCalledWith(201);
  });
});

void StudyGroupError;
