import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deleteAccount } from '../../src/lib/companion/deleteAccount';

function setup(signedInMinutesAgo = 1, fail?: 'forget' | 'delete') {
  const did: string[] = [];
  const issued = Date.UTC(2026, 11, 29, 10);
  const user = {
    uid: 'u1',
    getIdTokenResult: async () => ({ issuedAtTime: new Date(issued).toUTCString(), authTime: new Date(issued - signedInMinutesAgo * 60_000).toUTCString() }),
  } as any;
  const kept = new Map([['sadhya_pair_prefs_v1_u1', '{}'], ['sadhya_pair_prefs_v1_u2', '{}'], ['theme', 'dark']]);
  const step = (name: 'forget' | 'delete') => async () => {
    if (fail === name) throw new Error('no');
    did.push(name);
  };
  const storage = { get length() { return kept.size; }, key: (i: number) => [...kept.keys()][i] ?? null, removeItem: (k: string) => void kept.delete(k) };
  return { did, kept, run: () => deleteAccount(user, { forget: step('forget'), deleteUser: step('delete'), storage }) };
}

test('the companions forget first, then the account goes', async () => {
  const s = setup();
  await s.run();
  assert.deepEqual(s.did, ['forget', 'delete']);
});

test('only this student’s companion settings leave the browser', async () => {
  const s = setup();
  await s.run();
  assert.deepEqual([...s.kept.keys()], ['sadhya_pair_prefs_v1_u2', 'theme']);
});

test('an old sign-in is refused before anything is removed', async () => {
  const s = setup(6);
  await assert.rejects(s.run(), { code: 'auth/requires-recent-login' });
  assert.deepEqual(s.did, []);
});

test('the account stays when the memory could not be removed', async () => {
  const s = setup(1, 'forget');
  await assert.rejects(s.run(), /not deleted/);
  assert.deepEqual(s.did, []);
});

test('the browser keeps its settings when the account could not be deleted', async () => {
  const s = setup(1, 'delete');
  await assert.rejects(s.run());
  assert.equal(s.kept.size, 3);
});
