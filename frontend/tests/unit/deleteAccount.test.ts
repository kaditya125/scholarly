import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deleteAccount } from '../../src/lib/deleteAccount';

type Reply = 'ok' | { status?: number; code?: string };

function setup(replies: Reply[] = ['ok'], signedInMinutesAgo = 1) {
  const did: string[] = [];
  const issued = Date.UTC(2026, 11, 29, 10);
  const user = {
    uid: 'u1',
    getIdTokenResult: async () => ({ issuedAtTime: new Date(issued).toUTCString(), authTime: new Date(issued - signedInMinutesAgo * 60_000).toUTCString() }),
  } as any;
  const kept = new Map([['sadhya_pair_prefs_v1_u1', '{}'], ['sadhya_recent_chapters_v1_u1', '[]'], ['sadhya_pair_prefs_v1_u2', '{}'], ['theme', 'dark']]);
  const storage = { get length() { return kept.size; }, key: (i: number) => [...kept.keys()][i] ?? null, removeItem: (k: string) => void kept.delete(k) };
  const remove = async () => {
    const reply = replies[did.filter((d) => d === 'remove').length];
    did.push('remove');
    if (reply !== 'ok') throw { response: reply.status ? { status: reply.status, data: { code: reply.code } } : undefined };
  };
  return { did, kept, run: () => deleteAccount(user, { remove, signOut: async () => void did.push('signOut'), storage, wait: async () => {} }) };
}

test('the server removes everything, then this browser signs out and forgets only this student', async () => {
  const s = setup();
  await s.run();
  assert.deepEqual(s.did, ['remove', 'signOut']);
  assert.deepEqual([...s.kept.keys()], ['sadhya_pair_prefs_v1_u2', 'theme']);
});

test('an old sign-in is refused before anything is asked', async () => {
  const s = setup(['ok'], 6);
  await assert.rejects(s.run(), /sign in again/);
  assert.deepEqual(s.did, []);
});

test('an unanswered request is asked again', async () => {
  const s = setup([{}, { status: 504 }, 'ok']);
  await s.run();
  assert.deepEqual(s.did, ['remove', 'remove', 'remove', 'signOut']);
});

test('it does not ask for ever', async () => {
  const s = setup([{}, {}, {}, 'ok']);
  await assert.rejects(s.run(), /try again/);
  assert.equal(s.did.length, 3);
});

test('a refusal or failure keeps the sign-in and what this browser holds', async () => {
  for (const [reply, words] of [
    [{ status: 409, code: 'blocked_teaching' }, /students depend/],
    [{ status: 409, code: 'blocked_staff' }, /needs our help/],
    [{ status: 403, code: 'recent_login_required' }, /sign in again/],
    [{ status: 500, code: 'incomplete' }, /try again/],
  ] as const) {
    const s = setup([reply]);
    await assert.rejects(s.run(), words);
    assert.deepEqual(s.did, ['remove']);
    assert.equal(s.kept.size, 4);
  }
});
