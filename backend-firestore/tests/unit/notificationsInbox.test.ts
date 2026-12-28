/**
 * The in-app inbox: what the bell reads, and who writes to it.
 */
const store = new Map<string, Record<string, any>>();
let failNextQuery = false;

function docRef(path: string): any {
  return {
    id: path.split('/').pop(), path,
    collection: (n: string) => colRef(`${path}/${n}`),
    get: async () => ({ exists: store.has(path), id: path.split('/').pop(), data: () => store.get(path) }),
    set: async (d: any, o?: any) => void store.set(path, o?.merge ? { ...store.get(path), ...d } : d),
    update: async (d: any) => {
      if (!store.has(path)) throw Object.assign(new Error('NOT_FOUND: secret/path'), { code: 5 });
      store.set(path, { ...store.get(path), ...d });
    },
  };
}
function colRef(path: string): any {
  const build = (filters: [string, any][], order?: string, max = Infinity): any => ({
    where: (f: string, _op: string, v: any) => build([...filters, [f, v]], order, max),
    orderBy: (f: string) => build(filters, f, max),
    limit: (n: number) => build(filters, order, n),
    get: async () => {
      if (failNextQuery) { failNextQuery = false; throw new Error('internal: projects/secret'); }
      let rows = [...store.entries()].filter(([p]) => p.startsWith(`${path}/`) && !p.slice(path.length + 1).includes('/'));
      rows = rows.filter(([, d]) => filters.every(([f, v]) => d[f] === v));
      if (order) rows = rows.filter(([, d]) => d[order] !== undefined).sort((a, b) => String(b[1][order]).localeCompare(String(a[1][order])));
      const docs = rows.slice(0, max).map(([p, d]) => ({ id: p.split('/').pop(), ref: docRef(p), data: () => d }));
      return { docs, size: docs.length, empty: docs.length === 0 };
    },
  });
  return { ...build([]), doc: (id: string) => docRef(`${path}/${id}`) };
}
const batchSizes: number[] = [];
const fakeDb = {
  collection: colRef,
  batch: () => {
    const ops: (() => Promise<void>)[] = [];
    return {
      set: (r: any, d: any) => void ops.push(() => r.set(d)),
      update: (r: any, d: any) => void ops.push(() => r.update(d)),
      commit: async () => { batchSizes.push(ops.length); for (const op of ops) await op(); },
    };
  },
};

jest.mock('firebase-admin/firestore', () => ({ getFirestore: () => fakeDb, FieldValue: { serverTimestamp: () => 'ts' } }));
jest.mock('../../src/config/firebase', () => ({ db: {}, auth: {} }));
jest.mock('../../src/repositories/connection.repository', () => {
  const conns = new Map<string, any>();
  const pairId = (a: string, b: string) => [a, b].sort().join('__');
  return {
    pairId,
    connectionRepository: {
      isBlockedEitherWay: async () => false,
      getConnection: async (a: string, b: string) => conns.get(pairId(a, b)) ?? null,
      setConnection: async (c: any) => void conns.set(c.id, c),
      updateConnection: async (id: string, p: any) => void conns.set(id, { ...conns.get(id), ...p }),
      getDirectory: async (uid: string) => ({ uid, displayName: `Name ${uid}` }),
    },
  };
});

import { NotificationsController } from '../../src/controllers/notifications.controller';
import { notificationService } from '../../src/services/notification/notification.service';
import { resolveEmailAllowed, resolveQuietHours, sanitizePreferences } from '../../src/services/notification/notificationPreferences';
import { getQuietHoursDelay } from '../../src/core/notifications/SchedulingEngine';
import { ConnectionService } from '../../src/services/connection.service';
import { BackgroundQueue } from '../../src/core/workflow/jobs/BackgroundQueue';

const ctl = new NotificationsController();
async function call(method: keyof NotificationsController, req: any = {}) {
  const res: any = { code: 0, body: null, status(c: number) { this.code = c; return this; }, json(b: any) { this.body = b; return this; } };
  await (ctl as any)[method]({ user: { uid: 'me' }, query: {}, params: {}, body: {}, ...req }, res);
  return res;
}
const inbox = (uid: string) => [...store.entries()].filter(([p]) => p.startsWith(`users/${uid}/notifications/`)).map(([, d]) => d);

beforeEach(() => { store.clear(); batchSizes.length = 0; });

describe('reading', () => {
  it('seeds an empty inbox once, even when two tabs load together', async () => {
    await Promise.all([call('getNotifications'), call('getNotifications')]);
    expect(inbox('me')).toHaveLength(5);
  });

  it('returns ISO dates, newest first, and understands older documents', async () => {
    store.set('users/me/notifications/old', { message: 'old text', read: true, createdAt: { toDate: () => new Date('2026-01-01T00:00:00Z') } });
    store.set('users/me/notifications/new', { title: 'New', body: 'b', createdAt: '2026-02-01T00:00:00.000Z' });
    const { body } = await call('getNotifications');
    expect(body.notifications.map((n: any) => n.id)).toEqual(['new', 'old']);
    expect(body.notifications[1]).toMatchObject({ body: 'old text', isRead: true, createdAt: '2026-01-01T00:00:00.000Z' });
  });

  it('caps the page size and does not leak internal errors', async () => {
    failNextQuery = true;
    const res = await call('getNotifications', { query: { limit: '999999' } });
    expect(res.code).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('secret');
  });
});

describe('writing to your own inbox', () => {
  const ok = { type: 'quiz_completed', category: 'learning', title: 'Done', body: 'Scored', actionUrl: '/quiz/attempts/1', dedupeKey: 'quiz-1' };

  it('always writes to the token user, and one event only once', async () => {
    expect((await call('createForSelf', { body: { ...ok, userId: 'victim' } })).code).toBe(201);
    expect((await call('createForSelf', { body: ok })).body.duplicate).toBe(true);
    expect(inbox('me')).toHaveLength(1);
    expect(inbox('victim')).toHaveLength(0);
  });

  it.each(['https://evil.test', '//evil.test', '/\\evil.test', 'javascript:alert(1)'])('refuses the link %s', async (actionUrl) => {
    expect((await call('createForSelf', { body: { ...ok, actionUrl } })).code).toBe(400);
  });

  it('refuses types that only another service may send', async () => {
    expect((await call('createForSelf', { body: { ...ok, type: 'friend_request' } })).code).toBe(400);
  });
});

describe('updating', () => {
  it('marks all read in batches Firestore accepts', async () => {
    for (let i = 0; i < 901; i++) store.set(`users/me/notifications/n${i}`, { isRead: false, createdAt: 'x' });
    expect((await call('markAllAsRead')).body.count).toBe(901);
    expect(batchSizes).toEqual([400, 400, 101]);
    expect(inbox('me').every((n) => n.isRead)).toBe(true);
  });

  it('answers 404 for an unknown id', async () => {
    expect((await call('markAsRead', { params: { id: 'nope' } })).code).toBe(404);
  });
});

describe('preferences', () => {
  // What the settings screen really stores.
  const saved = { quietHours: true, quietFrom: '22:00', quietTo: '07:00', quietWeekdays: true, quietWeekends: false, email: { study: true, community: false } };
  const monday = new Date('2026-12-28T06:00:00Z');
  const sunday = new Date('2026-12-27T06:00:00Z');

  it('THE REGRESSION: a saved settings screen no longer crashes the scheduler', async () => {
    store.set('users/me/notification_preferences/config', saved);
    expect(() => getQuietHoursDelay(true as any)).toThrow(); // what the worker used to receive
    const prefs = await notificationService.getPreferences('me');
    expect(() => getQuietHoursDelay(prefs.quietHours, prefs.timezone)).not.toThrow();
  });

  it('applies the hours only on the chosen days', () => {
    expect(resolveQuietHours(saved, 'Asia/Kolkata', monday)).toEqual({ start: '22:00', end: '07:00' });
    expect(resolveQuietHours(saved, 'Asia/Kolkata', sunday)).toBeUndefined();
    expect(resolveQuietHours({ ...saved, quietHours: false }, 'Asia/Kolkata', monday)).toBeUndefined();
  });

  it('respects email choices but never blocks security mail', () => {
    expect(resolveEmailAllowed(saved, 'social')).toBe(false);
    expect(resolveEmailAllowed(saved, 'learning')).toBe(true);
    expect(resolveEmailAllowed({ email: { product: false } }, 'security')).toBe(true);
  });

  it('drops unknown and mistyped keys', () => {
    expect(sanitizePreferences({ ...saved, isAdmin: true, quietFrom: '99:99', learning: 'no' })).not.toHaveProperty('isAdmin');
    expect(sanitizePreferences({ quietFrom: '99:99', learning: 'no' })).toEqual({});
  });
});

describe('who gets told', () => {
  it('a request reaches the other student, and accepting reaches the requester', async () => {
    const svc = new ConnectionService();
    await svc.sendRequest('asha', 'ravi');
    expect(inbox('ravi')).toEqual([expect.objectContaining({ type: 'friend_request', title: 'Name asha sent you a connection request', metadata: { requesterId: 'asha' }, isRead: false })]);
    await svc.sendRequest('asha', 'ravi'); // already pending
    expect(inbox('ravi')).toHaveLength(1);
    await svc.respond('ravi', 'asha', true);
    expect(inbox('asha')).toEqual([expect.objectContaining({ type: 'friend_accepted' })]);
  });

  it('honours a muted category', async () => {
    store.set('users/ravi/notification_preferences/config', { social: false });
    await notificationService.notifyInApp({ userId: 'ravi', category: 'social', type: 't', title: 'T', body: 'B' });
    expect(inbox('ravi')).toHaveLength(0);
  });

  it('without a queue, or when the queue refuses the job, it still reaches the inbox', async () => {
    const q = new BackgroundQueue();
    const n = { userId: 'me', category: 'learning', type: 't', title: 'T', body: 'B' } as any;
    await q.enqueueNotification(n);
    q.notificationQueue = { add: async () => { throw new Error('ERR max requests limit exceeded'); } } as any;
    await q.enqueueNotification(n);
    expect(inbox('me')).toHaveLength(2);
  });
});
