/** Live chat signals over real HTTP: who receives what, and who is refused. */
import express from 'express';
import * as http from 'http';
import { AddressInfo } from 'net';

const members: Record<string, string[]> = { g1: ['alice', 'bob'] };
const presence: Record<string, any> = {};

jest.mock('../../src/middlewares/auth', () => ({
  requireAuth: (req: any, res: any, next: any) => {
    const uid = req.headers.authorization?.split('Bearer ')[1];
    if (!uid) return res.status(401).json({ error: 'Unauthorized' });
    req.user = { uid, name: `Name ${uid}` };
    next();
  },
}));
jest.mock('../../src/config/firebase', () => ({
  db: {
    collection: () => ({ doc: (id: string) => ({ id }) }),
    getAll: async (...refs: any[]) => refs.map((r) => ({ id: r.id, data: () => presence[r.id] })),
  },
}));
jest.mock('../../src/repositories/studyGroup.repository', () => ({
  studyGroupRepository: { getGroupById: jest.fn(async (id: string) => (members[id] ? { memberIds: members[id] } : null)) },
}));
jest.mock('../../src/services/dm.service', () => {
  class DmError extends Error { constructor(public status: number, m: string) { super(m); } }
  return {
    DmError,
    dmService: { assertCanMessage: jest.fn(async (_a: string, b: string) => { if (b === 'blocked') throw new DmError(403, 'no'); }) },
  };
});

import liveRoutes from '../../src/routes/live.routes';
import { closeLiveStreams } from '../../src/controllers/live.controller';
import { announceChannel, announceDm, liveHub } from '../../src/core/live/liveHub';

let server: http.Server;
let base: string;
const aborts: AbortController[] = [];

beforeAll((done) => {
  const app = express();
  app.use(express.json());
  app.use('/live', liveRoutes);
  server = app.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/live`; done(); });
});
afterEach(() => { closeLiveStreams(); aborts.splice(0).forEach((a) => a.abort()); });
afterAll((done) => { server.close(done); });

const as = (uid: string) => ({ Authorization: `Bearer ${uid}`, 'Content-Type': 'application/json' });
const until = async (ok: () => boolean) => { for (let i = 0; i < 100 && !ok(); i++) await new Promise((r) => setTimeout(r, 10)); };

async function listen(uid: string, groups = '') {
  const abort = new AbortController();
  aborts.push(abort);
  const res = await fetch(`${base}/stream${groups ? `?groups=${groups}` : ''}`, { headers: as(uid), signal: abort.signal });
  const events: any[] = [];
  const state = { events, ended: false, type: res.headers.get('content-type') };
  void (async () => {
    let buffer = '';
    try {
      for await (const chunk of res.body as any) {
        buffer += Buffer.from(chunk).toString();
        let end: number;
        while ((end = buffer.indexOf('\n\n')) >= 0) {
          const block = buffer.slice(0, end); buffer = buffer.slice(end + 2);
          if (block.startsWith('data: ')) events.push(JSON.parse(block.slice(6)));
        }
      }
    } catch { /* aborted */ }
    state.ended = true;
  })();
  await until(() => events.length > 0);
  return state;
}
const typing = (uid: string, scope: unknown, on: unknown = true) =>
  fetch(`${base}/typing`, { method: 'POST', headers: as(uid), body: JSON.stringify({ scope, typing: on }) }).then((r) => r.status);
const settle = () => new Promise((r) => setTimeout(r, 60));

it('requires sign-in on every route', async () => {
  for (const p of ['/stream', '/online?uids=a']) expect((await fetch(base + p)).status).toBe(401);
  expect((await fetch(`${base}/typing`, { method: 'POST' })).status).toBe(401);
});

it('tells both people in a conversation, and nobody else', async () => {
  const [alice, bob, eve] = await Promise.all([listen('alice'), listen('bob'), listen('eve')]);
  expect(alice.type).toMatch(/text\/event-stream/);
  announceDm('alice__bob');
  await until(() => alice.events.length > 1 && bob.events.length > 1);
  await settle();
  expect(alice.events).toEqual([{ type: 'ready' }, { type: 'dm', conversationId: 'alice__bob' }]);
  expect(bob.events).toEqual(alice.events);
  expect(eve.events).toEqual([{ type: 'ready' }]);
});

it('sends group signals to members only, even if an outsider asks for the group', async () => {
  const [bob, eve] = await Promise.all([listen('bob', 'g1'), listen('eve', 'g1')]);
  announceChannel('g1', 'c1');
  await until(() => bob.events.length > 1);
  await settle();
  expect(bob.events[1]).toEqual({ type: 'channel', groupId: 'g1', channelId: 'c1' });
  expect(eve.events).toEqual([{ type: 'ready' }]);
});

it('rejects malformed group lists', async () => {
  for (const g of ['a/b', 'a,b,c,d,e,f']) expect((await fetch(`${base}/stream?groups=${encodeURIComponent(g)}`, { headers: as('alice') })).status).toBe(400);
});

it('delivers typing to the other person, with the name taken from the token', async () => {
  const [alice, bob, eve] = await Promise.all([listen('alice'), listen('bob'), listen('eve')]);
  expect(await typing('alice', 'dmConversations/alice__bob')).toBe(204);
  await until(() => bob.events.length > 1);
  expect(bob.events[1]).toEqual({ type: 'typing', scope: 'dmConversations/alice__bob', uid: 'alice', name: 'Name alice', typing: true });
  expect(alice.events).toHaveLength(1);
  expect(eve.events).toHaveLength(1);
});

it('refuses typing signals from outsiders, across a block, or for anything that is not a chat', async () => {
  expect(await typing('eve', 'dmConversations/alice__bob')).toBe(403);
  expect(await typing('alice', 'dmConversations/alice__blocked')).toBe(403);
  expect(await typing('eve', 'studyGroups/g1/channels/c1')).toBe(403);
  expect(await typing('bob', 'studyGroups/g1/channels/c1')).toBe(204);
  for (const s of ['users/alice', 'dmConversations/alice', '', 5]) expect(await typing('alice', s)).toBe(400);
  expect(await typing('alice', 'dmConversations/alice__bob', 'yes')).toBe(400);
});

it('reports only fresh, online people', async () => {
  Object.assign(presence, { a: { state: 'online', lastActive: Date.now() }, b: { state: 'offline', lastActive: Date.now() }, c: { state: 'online', lastActive: Date.now() - 600_000 } });
  const get = (q: string) => fetch(`${base}/online?uids=${q}`, { headers: as('alice') });
  expect(await (await get('a,b,c,missing')).json()).toEqual({ online: ['a'] });
  expect(await (await get('')).json()).toEqual({ online: [] });
  expect((await get(Array.from({ length: 101 }, (_, i) => `u${i}`).join(','))).status).toBe(400);
});

it('ends every stream on shutdown and leaves no listeners behind', async () => {
  const s = await listen('alice', 'g1');
  expect(liveHub.topicCount()).toBe(2);
  closeLiveStreams();
  await until(() => s.ended);
  expect(s.ended).toBe(true);
  expect(liveHub.topicCount()).toBe(0);
});

it('drops the oldest stream when one person opens too many', async () => {
  const streams: Awaited<ReturnType<typeof listen>>[] = [];
  for (let i = 0; i < 9; i++) streams.push(await listen('alice'));
  await until(() => streams[0].ended);
  expect(streams.map((s) => s.ended)).toEqual([true, ...Array(8).fill(false)]);
});
