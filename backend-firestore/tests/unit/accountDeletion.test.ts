/** Deleting an account: what goes, what stays, who may not, and what happens when it stops half way. */
import * as fs from 'fs';
import * as path from 'path';
jest.mock('../../src/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
const mockDelete = jest.fn();
jest.mock('../../src/services/accountDeletion', () => ({ accountDeletionService: { delete: (...a: any[]) => mockDelete(...a) } }));
jest.mock('../../src/config/firebase', () => ({ auth: {}, db: {} }));

import { deleteMyAccount } from '../../src/controllers/accountDeletion.controller';
import { AccountDeletionService, DeletionBlockedError, GONE, recordId } from '../../src/services/accountDeletion/accountDeletion.service';
import { ANONYMISE, BY_FIELD, BY_ID, HANDLED, KEPT, NESTED, NOT_PERSONAL, storageFolders } from '../../src/services/accountDeletion/dataMap';
import { memoryFirestore } from '../helpers/memoryFirestore';

function setup(seed: Record<string, any>) {
  const { db, data } = memoryFirestore(seed);
  const did: string[] = [];
  const fail = { files: false, login: false };
  const vectors: any[] = [];
  const service = new AccountDeletionService({
    db,
    deleteFolder: async (p) => { if (fail.files) throw new Error('storage down'); did.push(p); },
    deleteVectors: async (...a) => void vectors.push(a),
    deleteLogin: async () => { if (fail.login) throw new Error('auth down'); did.push('login'); },
    clearCaches: () => {},
  });
  return { data, did, fail, vectors, service, run: () => service.delete('u1', false) };
}
const person = (id: string) => ({
  [`users/${id}`]: { uid: id, email: `${id}@example.test` },
  [`users/${id}/profile/onboarding`]: { goal: 'SSC CGL' },
  [`companion_state/${id}`]: { notes: [{ text: 'subah padhna' }] },
  [`user_stats/${id}`]: { xp: 3 },
  [`chat_sessions/c-${id}`]: { userId: id },
  [`chat_sessions/c-${id}/messages/m1`]: { text: 'private' },
  [`payments/p-${id}`]: { userId: id, amount: 199 },
});

describe('what goes and what stays', () => {
  it('removes this person’s records, with everything inside them, and nobody else’s', async () => {
    const s = setup({ ...person('u1'), ...person('u12') });
    await s.run();
    const left = [...s.data.keys()].filter((k) => !k.startsWith('account_deletions/'));
    expect(left.sort()).toEqual(['payments/p-u1', ...Object.keys(person('u12'))].sort());
  });
  it('covers every listed collection', async () => {
    const seed: Record<string, any> = {};
    for (const [name, field, op] of BY_FIELD) {
      const doc: any = {};
      const keys = field.split('.');
      keys.slice(0, -1).reduce((v: any, k) => (v[k] = {}), doc)[keys[keys.length - 1]] = op ? ['u1', 'x'] : 'u1';
      seed[`${name}/${field}`] = doc;
    }
    for (const name of BY_ID) seed[`${name}/u1`] = { a: 1 };
    for (const [name, field] of ANONYMISE) seed[`${name}/x`] = { [field]: 'u1', cost: 2 };
    const s = setup(seed);
    await s.run();
    const left = [...s.data.entries()].filter(([k]) => !k.startsWith('account_deletions/'));
    expect(left).toEqual(ANONYMISE.map(([name, field]) => [`${name}/x`, { [field]: GONE, cost: 2 }]));
  });
  it('keeps payments and earnings, and a receipt that does not name the person', async () => {
    const s = setup({ ...person('u1'), 'teacherEarnings/e1': { teacherUid: 'u1', state: 'paid' } });
    await s.run();
    expect(s.data.get('payments/p-u1')).toBeDefined();
    expect(s.data.get('teacherEarnings/e1')).toBeDefined();
    const receipt = s.data.get(`account_deletions/${recordId('u1')}`);
    expect(receipt.status).toBe('done');
    expect(JSON.stringify([recordId('u1'), receipt])).not.toMatch(/u1|example\.test/);
  });
  it('removes their files, never the folder of someone whose id starts the same', async () => {
    const s = setup(person('u1'));
    await s.run();
    expect(s.did).toEqual([...storageFolders('u1'), 'login']);
    expect(storageFolders('u1').every((f) => f.endsWith('/u1/'))).toBe(true);
  });
});

describe('notebooks', () => {
  it('removes their own and their search vectors, and leaves those shared with them', async () => {
    const s = setup({
      ...person('u1'),
      'notebooks/mine': { owner: 'u1', userId: 'u1' }, 'notebooks/mine/sources/s1': { userId: 'u1' }, 'notebooks/old': { userId: 'u1' },
      'notebooks/theirs': { owner: 'u2', userId: 'u2', editors: ['u1', 'u3'], viewers: ['u1@example.test'], auditLogs: [{ userId: 'u2', details: { target: 'u1@example.test' } }, { userId: 'u2', action: 'RENAMED' }] },
      'notebooks/theirs/sources/a': { userId: 'u1' }, 'notebooks/theirs/sources/b': { userId: 'u2' },
    });
    await s.run();
    expect(s.vectors).toEqual([['u1', ['mine', 'old']]]);
    expect([...s.data.keys()].filter((k) => k.startsWith('notebooks/'))).toEqual(['notebooks/theirs', 'notebooks/theirs/sources/b']);
    expect(s.data.get('notebooks/theirs')).toMatchObject({ editors: ['u3'], viewers: [], auditLogs: [{ userId: 'u2', action: 'RENAMED' }] });
  });
});

describe('what is shared with others', () => {
  it('empties their direct messages and keeps the other person’s', async () => {
    const s = setup({
      'dmConversations/u1__u2': { users: ['u1', 'u2'], lastMessage: { text: 'my number', senderId: 'u1' } },
      'dmConversations/u1__u2/messages/a': { senderId: 'u1', text: 'my number', attachments: [{ name: 'me.jpg' }] },
      'dmConversations/u1__u2/messages/b': { senderId: 'u2', text: 'thanks', replyTo: { id: 'a', senderId: 'u1', text: 'my number' } },
    });
    await s.run();
    expect(s.data.get('dmConversations/u1__u2/messages/a')).toMatchObject({ deleted: true, text: '', attachments: [], senderId: GONE });
    expect(s.data.get('dmConversations/u1__u2/messages/b')).toMatchObject({ senderId: 'u2', text: 'thanks' });
    expect(JSON.stringify([...s.data.values()])).not.toContain('my number');
  });
  it('hands a group to an admin, and finds messages in a group they had left', async () => {
    const group = (members: [string, string, number][], ownerId: string) => ({ ownerId, memberIds: members.map((m) => m[0]), members: members.map(([userId, role, joinedAt]) => ({ userId, role, joinedAt })) });
    const s = setup({
      'studyGroups/owned': group([['u1', 'admin', 1], ['u2', 'member', 2], ['u3', 'admin', 3]], 'u1'),
      'studyGroups/owned/circleChat/q': { askedBy: 'u1', question: 'x' },
      'studyGroups/alone': group([['u1', 'admin', 1]], 'u1'), 'studyGroups/alone/channels/g': {},
      'studyGroups/left': group([['u2', 'admin', 1]], 'u2'),
      'studyGroups/left/reads/u1': { channels: {} }, 'studyGroups/left/channels/g': { lastMessage: { senderId: 'u1', text: 'bye' } },
      'studyGroups/left/channels/g/messages/m': { senderId: 'u1', text: 'bye' },
      'studyGroups/other': group([['u2', 'admin', 1]], 'u2'),
    });
    await s.run();
    expect(s.data.get('studyGroups/owned')).toMatchObject({ ownerId: 'u3', memberIds: ['u2', 'u3'] });
    expect([...s.data.keys()].filter((k) => /alone|circleChat|reads/.test(k))).toEqual([]);
    expect(JSON.stringify([...s.data.values()])).not.toContain('bye');
    expect(s.data.get('studyGroups/other')).toEqual(group([['u2', 'admin', 1]], 'u2'));
  });
  it('keeps an answered question for the others, without its words or its author', async () => {
    const s = setup({
      'discussions/mine': { authorId: 'u1', authorName: 'Asha', title: 'My doubt', participants: ['u1', 'u2'], likes: ['u1', 'u3'] },
      'discussions/mine/responses/r': { authorId: 'u2', text: 'Try this' },
      'discussions/unanswered': { authorId: 'u1', title: 'Another', participants: ['u1'] },
      'discussions/theirs': { authorId: 'u2', title: 'Theirs', participants: ['u2', 'u1'] },
      'discussions/theirs/responses/r': { authorId: 'u1', author: { displayName: 'Asha' }, text: 'I am Asha' },
    });
    await s.run();
    expect(s.data.get('discussions/mine')).toMatchObject({ authorId: GONE, title: 'Deleted question', participants: [GONE, 'u2'], likes: ['u3'] });
    expect(s.data.get('discussions/mine/responses/r').text).toBe('Try this');
    expect(s.data.has('discussions/unanswered')).toBe(false);
    expect(s.data.get('discussions/theirs').title).toBe('Theirs');
    expect(JSON.stringify([...s.data.values()])).not.toContain('Asha');
  });
  it('leaves their classes, keeps the count honest and the replies under their post', async () => {
    const s = setup({
      'classes/k': { ownerUid: 't', status: 'active', counts: { enrolled: 5 } }, 'classes/j': { ownerUid: 't', status: 'active', counts: { enrolled: 2 } },
      'classEnrollments/k_u1': { classId: 'k', studentUid: 'u1', state: 'ACTIVE' }, 'classEnrollments/j_u1': { classId: 'j', studentUid: 'u1', state: 'LEFT' },
      'classPosts/q': { authorUid: 'u1', body: 'My doubt' }, 'classPosts/a': { authorUid: 't', parentId: 'q', body: 'Answer' }, 'classPosts/z': { authorUid: 'u1', body: 'Hi' },
    });
    await s.run();
    expect([s.data.get('classes/k').counts.enrolled, s.data.get('classes/j').counts.enrolled]).toEqual([4, 2]);
    expect(s.data.get('classPosts/q')).toMatchObject({ authorUid: GONE, body: 'Deleted post' });
    expect(s.data.get('classPosts/a').body).toBe('Answer');
    expect(s.data.has('classPosts/z')).toBe(false);
  });
});

describe('who cannot delete alone', () => {
  it.each([
    ['staff', {}, true],
    ['official_content', { 'notebooks/ncert-c11-physics': { owner: 'u1' } }, false],
    ['official_content', { 'notebooks/x': { owner: 'u1', userId: 'ncert-curriculum' } }, false],
    ['teaching', { 'classes/k': { ownerUid: 'u1', status: 'archived' } }, false],
    ['money_owed', { 'teacherEarnings/e': { teacherUid: 'u1', state: 'pending' } }, false],
  ])('%s: refused with nothing touched', async (reason, extra, staff) => {
    const s = setup({ ...person('u1'), ...extra });
    const before = [...s.data.entries()];
    await expect(s.service.delete('u1', staff)).rejects.toMatchObject({ reason });
    expect([...s.data.entries()]).toEqual(before);
    expect(s.did).toEqual([]);
  });
  it('a teacher with only an unpublished class can', async () => {
    const s = setup({ 'classes/k': { ownerUid: 'u1', status: 'draft' } });
    await s.run();
    expect(s.data.has('classes/k')).toBe(false);
  });
  it('never runs without an id', async () => {
    const s = setup({ 'users/u2': {} });
    for (const id of ['', 'u2/profile']) await expect(s.service.delete(id, false)).rejects.toThrow();
    expect(s.data.size).toBe(1);
  });
});

describe('when it stops half way', () => {
  it('keeps the sign-in, says where it stopped, and finishes on the next try', async () => {
    const s = setup(person('u1'));
    s.fail.files = true;
    await expect(s.run()).rejects.toThrow('storage down');
    expect(s.did).not.toContain('login');
    expect(s.data.get(`account_deletions/${recordId('u1')}`)).toMatchObject({ status: 'failed', failedStep: 'files' });
    s.fail.files = false;
    await s.run();
    expect(s.did).toContain('login');
    expect(s.data.get(`account_deletions/${recordId('u1')}`)).toMatchObject({ status: 'done', failedStep: null });
  });
  it('a second press joins the first', async () => {
    const s = setup(person('u1'));
    await Promise.all([s.run(), s.run()]);
    expect(s.did.filter((d) => d === 'login')).toHaveLength(1);
  });
});

describe('DELETE /users/me', () => {
  const call = async (user: any) => {
    const res: any = { status: jest.fn(() => res), json: jest.fn(() => res) };
    await deleteMyAccount({ user, params: { userId: 'other' }, body: { uid: 'other' } } as any, res);
    return { status: res.status.mock.calls[0]?.[0] ?? 200, body: res.json.mock.calls[0][0] };
  };
  const now = () => Math.floor(Date.now() / 1000);
  beforeEach(() => mockDelete.mockReset());

  it('deletes the owner of the token, whoever else is named', async () => {
    expect((await call({ uid: 'u1', auth_time: now() })).status).toBe(200);
    expect(mockDelete.mock.calls).toEqual([['u1', false]]);
  });
  it('needs a recent sign-in', async () => {
    for (const auth_time of [now() - 3600, undefined]) expect((await call({ uid: 'u1', auth_time })).body.code).toBe('recent_login_required');
    expect(mockDelete).not.toHaveBeenCalled();
  });
  it('tells a refusal from a failure and leaks no details', async () => {
    mockDelete.mockRejectedValueOnce(new DeletionBlockedError('teaching'));
    expect(await call({ uid: 'u1', auth_time: now() })).toMatchObject({ status: 409, body: { code: 'blocked_teaching' } });
    mockDelete.mockRejectedValueOnce(new Error('secret path'));
    const failed = await call({ uid: 'u1', auth_time: now() });
    expect(failed.status).toBe(500);
    expect(JSON.stringify(failed.body)).not.toContain('secret');
  });
  it('marks staff', async () => {
    await call({ uid: 'u1', auth_time: now(), role: 'admin' });
    expect(mockDelete).toHaveBeenCalledWith('u1', true);
  });
});

it('every collection the code uses has a decision in dataMap.ts', () => {
  const known = new Set<string>([...BY_ID, ...BY_FIELD.map((b) => b[0]), ...ANONYMISE.map((a) => a[0]), ...HANDLED, ...Object.keys(KEPT), ...NOT_PERSONAL, ...NESTED]);
  const used = new Map<string, string>();
  const read = (dir: string) => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name);
      if (f.isDirectory()) { if (!['scripts', 'seed'].includes(f.name)) read(p); }
      else if (p.endsWith('.ts')) {
        const text = fs.readFileSync(p, 'utf8');
        for (const m of text.matchAll(/\bcollection(?:Group)?\(\s*['"`]([\w-]+)['"`]/g)) used.set(m[1], p);
        // Names kept in a constant or field: `const X_COLLECTION = 'x'`
        for (const m of text.matchAll(/\b\w*(?:COLLECTION|Collection|collection|collectionName|ENROLLMENTS|INVITATIONS|CLASSES|COL|EVENTS)\s*=\s*['"]([\w-]+)['"]/g)) used.set(m[1], p);
      }
    }
  };
  read(path.join(__dirname, '../../src'));
  expect(used.size).toBeGreaterThan(100);
  expect([...used].filter(([name]) => !known.has(name))).toEqual([]);
});
