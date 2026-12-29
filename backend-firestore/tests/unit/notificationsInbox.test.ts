/**
 * Comprehensive unit & integration tests for the server-authoritative notification inbox,
 * friend request/connection lifecycle, DM notifications, deduplication, pagination, preferences,
 * and authorization checks.
 */
const store = new Map<string, Record<string, any>>();
const conns = new Map<string, any>();
const dmMessages = new Map<string, any>();
const publishedEvents: Array<{ event: string; payload: any; options?: any }> = [];
let failNextQuery = false;

function docRef(path: string): any {
  const id = path.split('/').pop()!;
  return {
    id,
    path,
    collection: (n: string) => colRef(`${path}/${n}`),
    get: async () => ({ exists: store.has(path), id, data: () => store.get(path) }),
    create: async (d: any) => {
      if (store.has(path)) {
        throw Object.assign(new Error('ALREADY_EXISTS'), { code: 6 });
      }
      store.set(path, { ...d });
    },
    set: async (d: any, o?: any) => void store.set(path, o?.merge ? { ...store.get(path), ...d } : { ...d }),
    update: async (d: any) => {
      if (!store.has(path)) throw Object.assign(new Error('NOT_FOUND: secret/path'), { code: 5 });
      store.set(path, { ...store.get(path), ...d });
    },
    delete: async () => void store.delete(path),
  };
}

function colRef(path: string): any {
  const build = (
    filters: [string, any][],
    order?: string,
    max = Infinity,
    afterId?: string,
  ): any => ({
    where: (f: string, _op: string, v: any) => build([...filters, [f, v]], order, max, afterId),
    orderBy: (f: string) => build(filters, f, max, afterId),
    startAfter: (snap: any) => build(filters, order, max, snap?.id),
    limit: (n: number) => build(filters, order, n, afterId),
    get: async () => {
      if (failNextQuery) {
        failNextQuery = false;
        throw new Error('internal: projects/secret');
      }
      let rows = [...store.entries()].filter(
        ([p]) => p.startsWith(`${path}/`) && !p.slice(path.length + 1).includes('/'),
      );
      rows = rows.filter(([, d]) => filters.every(([f, v]) => d[f] === v));
      if (order) {
        rows = rows
          .filter(([, d]) => d[order] !== undefined)
          .sort((a, b) => String(b[1][order]).localeCompare(String(a[1][order])));
      }
      if (afterId) {
        const idx = rows.findIndex(([p]) => p.split('/').pop() === afterId);
        rows = idx >= 0 ? rows.slice(idx + 1) : [];
      }
      const docs = rows.slice(0, max).map(([p, d]) => ({
        id: p.split('/').pop()!,
        ref: docRef(p),
        data: () => d,
      }));
      return { docs, size: docs.length, empty: docs.length === 0 };
    },
  });
  return { ...build([]), doc: (id: string) => docRef(`${path}/${id}`) };
}

const batchSizes: number[] = [];
const fakeDb: any = {
  collection: colRef,
  runTransaction: async (fn: (tx: any) => Promise<any>) => {
    const ops: (() => void)[] = [];
    const tx = {
      get: async (ref: any) => ref.get(),
      set: (ref: any, d: any, o?: any) => void ops.push(() => { store.set(ref.path, o?.merge ? { ...store.get(ref.path), ...d } : { ...d }); }),
      update: (ref: any, d: any) => void ops.push(() => {
        if (!store.has(ref.path)) throw Object.assign(new Error('NOT_FOUND'), { code: 5 });
        store.set(ref.path, { ...store.get(ref.path), ...d });
      }),
    };
    const res = await fn(tx);
    for (const op of ops) op();
    return res;
  },
  batch: () => {
    const ops: (() => Promise<void>)[] = [];
    return {
      set: (r: any, d: any) => void ops.push(() => r.set(d)),
      update: (r: any, d: any) => void ops.push(() => r.update(d)),
      commit: async () => {
        batchSizes.push(ops.length);
        for (const op of ops) await op();
      },
    };
  },
};

jest.mock('../../src/config/firebase', () => ({ db: fakeDb, auth: {} }));
jest.mock('../../src/core/events/EventBus', () => ({
  eventBus: {
    publish: async (event: string, payload: any, options?: any) => {
      publishedEvents.push({ event, payload, options });
      return true;
    },
  },
}));
jest.mock('../../src/repositories/connection.repository', () => {
  const pairId = (a: string, b: string) => [a, b].sort().join('__');
  return {
    pairId,
    connectionRepository: {
      isBlockedEitherWay: async (a: string, b: string) => store.has(`blocks/${a}__${b}`) || store.has(`blocks/${b}__${a}`),
      getConnection: async (a: string, b: string) => store.get(`connections/${pairId(a, b)}`) ?? conns.get(pairId(a, b)) ?? null,
      setConnection: async (c: any) => { store.set(`connections/${c.id}`, c); conns.set(c.id, c); },
      updateConnection: async (id: string, p: any) => {
        const next = { ...(store.get(`connections/${id}`) || conns.get(id)), ...p };
        store.set(`connections/${id}`, next);
        conns.set(id, next);
      },
      getDirectory: async (uid: string) => ({ uid, displayName: `Name ${uid}`, photoURL: `https://img/${uid}.png` }),
      deleteConnection: async (id: string) => { store.delete(`connections/${id}`); conns.delete(id); },
      isFollowing: async (a: string, b: string) => store.has(`follows/${a}__${b}`),
      follow: async (f: any) => void store.set(`follows/${f.followerId}__${f.followingId}`, f),
      unfollow: async (a: string, b: string) => void store.delete(`follows/${a}__${b}`),
    },
  };
});
jest.mock('../../src/repositories/dm.repository', () => {
  const conversationId = (a: string, b: string) => [a, b].sort().join('__');
  let msgSeq = 0;
  return {
    conversationId,
    dmRepository: {
      getById: async (id: string) => store.get(`dmConversations/${id}`) ?? null,
      create: async (a: string, b: string) => {
        const conv = { id: conversationId(a, b), users: [a, b].sort(), unread: { [a]: 0, [b]: 0 }, lastReadAt: {}, createdAt: 1, updatedAt: 1 };
        store.set(`dmConversations/${conv.id}`, conv);
        return conv;
      },
      markRead: async (id: string, uid: string) => { store.get(`dmConversations/${id}`)!.unread[uid] = 0; },
      listMessages: async () => ({ messages: [], hasMore: false }),
      addMessage: async (id: string, senderId: string, recipientId: string, text: string) => {
        store.get(`dmConversations/${id}`)!.unread[recipientId]++;
        const msg = { id: `msg-${++msgSeq}`, conversationId: id, senderId, text, createdAt: Date.now() };
        dmMessages.set(msg.id, msg);
        return msg;
      },
      getMessage: async () => null,
    },
  };
});

import { NotificationsController } from '../../src/controllers/notifications.controller';
import { notificationService } from '../../src/services/notification/notification.service';
import { resolveEmailAllowed, resolveQuietHours, sanitizePreferences } from '../../src/services/notification/notificationPreferences';
import { getQuietHoursDelay } from '../../src/core/notifications/SchedulingEngine';
import { NotificationValidator } from '../../src/core/notifications/NotificationEngine';
import { ConnectionService } from '../../src/services/connection.service';
import { DmService } from '../../src/services/dm.service';
import { notifyDirectMessage, setGraceMs } from '../../src/services/notification/messageNotifications';
import { BackgroundQueue } from '../../src/core/workflow/jobs/BackgroundQueue';

/** Announcements are deliberately not awaited by the services. */
const settle = () => new Promise((r) => setTimeout(r, 30));
setGraceMs(5);

const ctl = new NotificationsController();
async function call(method: keyof NotificationsController, req: any = {}) {
  const res: any = {
    code: 0,
    body: null,
    status(c: number) { this.code = c; return this; },
    json(b: any) { this.body = b; return this; },
  };
  await (ctl as any)[method]({ user: { uid: 'me' }, query: {}, params: {}, body: {}, ...req }, res);
  return res;
}
const inbox = (uid: string) =>
  [...store.entries()].filter(([p]) => p.startsWith(`users/${uid}/notifications/`)).map(([, d]) => d);

beforeEach(() => {
  store.clear();
  conns.clear();
  dmMessages.clear();
  publishedEvents.length = 0;
  batchSizes.length = 0;
});

describe('reading, pagination, and unread counts', () => {
  it('seeds an empty inbox once, even when two tabs load together, with open steps only', async () => {
    await Promise.all([call('getNotifications'), call('getNotifications')]);
    expect(inbox('me').map((n) => n.id).sort()).toEqual(['starter-0', 'starter-1']);
  });

  it('does not ask for steps that are already done', async () => {
    store.set('users/me/profile/onboarding', { targetExam: 'GATE', baselineCompleted: true });
    await call('getNotifications');
    expect(inbox('me').map((n) => n.id)).toEqual(['starter-0']);
  });

  it('closes an old starter item once its step is done', async () => {
    store.set('users/done/profile/onboarding', { targetExam: 'GATE', baselineCompleted: true });
    store.set('users/done/notifications/starter-2', { title: 'x', isRead: false, read: false, createdAt: '2026-01-01T00:00:00.000Z' });
    const { body } = await call('getNotifications', { user: { uid: 'done' } });
    expect(body.unreadCount).toBe(0);
  });

  it('hides expired reminders from the list and the count', async () => {
    store.set('users/me/notifications/old', { title: 'x', isRead: false, read: false, createdAt: '1', expiresAt: new Date(Date.now() - 1000) });
    store.set('users/me/notifications/new', { title: 'y', isRead: false, read: false, createdAt: '2', expiresAt: new Date(Date.now() + 60000) });
    const { body } = await call('getNotifications');
    expect(body.notifications.map((n: any) => n.id)).toEqual(['new']);
    expect(body.unreadCount).toBe(1);
  });

  it('repairs links to pages that have moved', async () => {
    store.set('users/me/notifications/a', { title: 'x', actionUrl: '/messages/asha__me', metadata: { senderId: 'asha' }, createdAt: '2' });
    store.set('users/me/notifications/b', { title: 'x', actionUrl: '/podcast/pod_1', createdAt: '1' });
    const { body } = await call('getNotifications');
    expect(body.notifications.map((n: any) => n.actionUrl)).toEqual(['/community?tab=chats&dm=asha', '/podcasts']);
  });

  it('normalizes legacy documents and supports canonical schema fields', async () => {
    store.set('users/me/notifications/old', {
      message: 'old text',
      read: true,
      createdAt: { toDate: () => new Date('2026-01-01T00:00:00Z') },
    });
    store.set('users/me/notifications/new', {
      title: 'New',
      body: 'b',
      isRead: false,
      createdAt: '2026-02-01T00:00:00.000Z',
    });
    const { body } = await call('getNotifications');
    expect(body.notifications.map((n: any) => n.id)).toEqual(['new', 'old']);
    expect(body.notifications[0]).toMatchObject({ recipientId: 'me', userId: 'me', message: 'b', isRead: false, read: false });
    expect(body.notifications[1]).toMatchObject({ body: 'old text', message: 'old text', isRead: true, read: true, createdAt: '2026-01-01T00:00:00.000Z' });
    expect(body.unreadCount).toBe(1);
  });

  it('supports cursor pagination and returns full-inbox unreadCount', async () => {
    for (let i = 1; i <= 5; i++) {
      store.set(`users/me/notifications/n${i}`, {
        title: `N${i}`,
        body: `Body ${i}`,
        isRead: i === 5, // 4 unread total (n1..n4)
        read: i === 5,
        isArchived: false,
        createdAt: `2026-02-0${i}T00:00:00.000Z`,
      });
    }
    const page1 = await call('getNotifications', { query: { limit: '2' } });
    expect(page1.body.notifications.map((n: any) => n.id)).toEqual(['n5', 'n4']);
    expect(page1.body.hasMore).toBe(true);
    expect(page1.body.nextCursor).toBe('n4');
    expect(page1.body.unreadCount).toBe(4);

    const page2 = await call('getNotifications', { query: { limit: '2', cursor: page1.body.nextCursor } });
    expect(page2.body.notifications.map((n: any) => n.id)).toEqual(['n3', 'n2']);
    expect(page2.body.nextCursor).toBe('n2');

    const badCursor = await call('getNotifications', { query: { cursor: '../evil' } });
    expect(badCursor.code).toBe(400);
  });

  it('caps the page size and does not leak internal errors', async () => {
    failNextQuery = true;
    const res = await call('getNotifications', { query: { limit: '999999' } });
    expect(res.code).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('secret');
  });

  it('returns authoritative unread count via GET /unread-count excluding archived', async () => {
    store.set('users/me/notifications/a', { isRead: false, isArchived: false, createdAt: '1' });
    store.set('users/me/notifications/b', { read: false, archived: false, createdAt: '2' }); // legacy
    store.set('users/me/notifications/c', { isRead: false, isArchived: true, createdAt: '3' });
    store.set('users/me/notifications/d', { isRead: true, read: true, isArchived: false, createdAt: '4' });
    const res = await call('getUnreadCount');
    expect(res.code).toBe(200);
    expect(res.body.unreadCount).toBe(2);
  });
});

describe('writing to your own inbox & security validation', () => {
  const ok = { userId: 'me', category: 'learning' as const, type: 't', title: 'Done', body: 'Scored', actionUrl: '/quiz/attempts/1' };

  it('one event stored twice at the same moment gives one entry', async () => {
    const results = await Promise.all([1, 2].map(() => notificationService.createNotificationOnce(ok, 'quiz-1')));
    expect(results.map((r) => r.duplicate).sort()).toEqual([false, true]);
    expect(inbox('me')).toHaveLength(1);
  });

  it.each(['https://evil.test', '//evil.test', '/\\evil.test', 'javascript:alert(1)'])('refuses unsafe link %s', (actionUrl) => {
    expect(() => NotificationValidator.validate({ ...ok, actionUrl })).toThrow();
  });

  it('offers no way for a page to write a notification', () => {
    const routes = require('../../src/routes/notifications.routes').default.stack.filter((l: any) => l.route)
      .map((l: any) => `${Object.keys(l.route.methods)[0]} ${l.route.path}`);
    expect(routes).not.toContain('post /');
    expect(routes).toContain('put /mutes');
  });

  it('cannot modify another user notification via markAsRead', async () => {
    store.set('users/victim/notifications/n1', { isRead: false, read: false, createdAt: 'x' });
    const res = await call('markAsRead', { user: { uid: 'attacker' }, params: { id: 'n1' } });
    expect(res.code).toBe(404);
    expect(store.get('users/victim/notifications/n1')?.isRead).toBe(false);
  });

  it('rejects malformed notification IDs with 400', async () => {
    expect((await call('markAsRead', { params: { id: '../secret' } })).code).toBe(400);
    expect((await call('archive', { params: { id: 'a/b' } })).code).toBe(400);
    expect((await call('setAction', { params: { id: 'a/b' }, body: { actionState: 'ignored' } })).code).toBe(400);
  });
});

describe('updating', () => {
  it('marks all read (including legacy read:false docs) in batches Firestore accepts', async () => {
    for (let i = 0; i < 900; i++) store.set(`users/me/notifications/n${i}`, { isRead: false, createdAt: 'x' });
    store.set('users/me/notifications/legacy', { read: false, createdAt: 'x' });
    const res = await call('markAllAsRead');
    expect(res.body).toEqual({ success: true, count: 901, unreadCount: 0 });
    expect(batchSizes).toEqual([400, 400, 101]);
    expect(inbox('me').every((n) => n.isRead && n.read)).toBe(true);
  });

  it('answers 404 for an unknown id', async () => {
    expect((await call('markAsRead', { params: { id: 'nope' } })).code).toBe(404);
  });

  it('updates both read and isRead flags and returns fresh unreadCount', async () => {
    store.set('users/me/notifications/n1', { isRead: false, read: false, isArchived: false, createdAt: '1' });
    store.set('users/me/notifications/n2', { isRead: false, read: false, isArchived: false, createdAt: '2' });
    const res = await call('markAsRead', { params: { id: 'n1' } });
    expect(res.body).toEqual({ success: true, unreadCount: 1 });
    expect(store.get('users/me/notifications/n1')).toMatchObject({ isRead: true, read: true });
    // Re-marking same doc leaves count unchanged
    const again = await call('markAsRead', { params: { id: 'n1' } });
    expect(again.body.unreadCount).toBe(1);
  });
});

describe('preferences', () => {
  const saved = {
    quietHours: true,
    quietFrom: '22:00',
    quietTo: '07:00',
    quietWeekdays: true,
    quietWeekends: false,
    email: { study: true, community: false },
  };
  const monday = new Date('2026-12-28T06:00:00Z');
  const sunday = new Date('2026-12-27T06:00:00Z');

  it('THE REGRESSION: a saved settings screen no longer crashes the scheduler', async () => {
    store.set('users/me/notification_preferences/config', saved);
    expect(() => getQuietHoursDelay(true as any)).toThrow();
    const prefs = await notificationService.getPreferences('me');
    expect(() => getQuietHoursDelay(prefs.quietHours, prefs.timezone)).not.toThrow();
  });

  it('applies the hours only on the chosen days', () => {
    expect(resolveQuietHours(saved, 'Asia/Kolkata', monday)).toEqual({ start: '22:00', end: '07:00' });
    expect(resolveQuietHours(saved, 'Asia/Kolkata', sunday)).toBeUndefined();
    expect(resolveQuietHours({ ...saved, quietHours: false }, 'Asia/Kolkata', monday)).toBeUndefined();
  });

  it('respects email choices and never blocks security notifications or mail', async () => {
    expect(resolveEmailAllowed(saved, 'social')).toBe(false);
    expect(resolveEmailAllowed(saved, 'learning')).toBe(true);
    expect(resolveEmailAllowed({ email: { product: false } }, 'security')).toBe(true);

    store.set('users/ravi/notification_preferences/config', { security: false, social: false });
    await notificationService.notifyInApp({ userId: 'ravi', category: 'social', type: 't', title: 'T', body: 'B' });
    await notificationService.notifyInApp({ userId: 'ravi', category: 'security', type: 'security.alert', title: 'Alert', body: 'Login' });
    expect(inbox('ravi')).toHaveLength(1);
    expect(inbox('ravi')[0].category).toBe('security');
  });

  it('drops unknown and mistyped keys', () => {
    expect(sanitizePreferences({ ...saved, isAdmin: true, quietFrom: '99:99', learning: 'no' })).not.toHaveProperty('isAdmin');
    expect(sanitizePreferences({ quietFrom: '99:99', learning: 'no' })).toEqual({});
  });
});

describe('friend request, connection persistence, and duplicate prevention', () => {
  it('completes the full friend request -> accept -> persistent bidirectional connection flow', async () => {
    const svc = new ConnectionService();
    await svc.sendRequest('asha', 'ravi');
    expect(inbox('ravi')).toHaveLength(1);
    expect(inbox('ravi')[0]).toMatchObject({
      type: 'friend_request',
      senderId: 'asha',
      recipientId: 'ravi',
      targetId: 'asha__ravi',
      actionUrl: '/community?tab=people&sub=requests',
      metadata: { requesterId: 'asha', connectionId: 'asha__ravi' },
      isRead: false,
      read: false,
    });

    // Duplicate requests (sequential and concurrent) produce zero duplicate notifications
    await Promise.all([svc.sendRequest('asha', 'ravi'), svc.sendRequest('asha', 'ravi')]);
    expect(inbox('ravi')).toHaveLength(1);

    // Unauthorized accept attempts are rejected (404 avoids leaking existence for strangers; 403 for requester)
    await expect(svc.respond('stranger', 'asha', true)).rejects.toThrow(/no pending request/i);
    await expect(svc.respond('asha', 'ravi', true)).rejects.toThrow(/cannot respond/i);

    // Authorized accept creates persistent bidirectional connection & notifies requester once
    const accepted = await svc.respond('ravi', 'asha', true);
    expect(accepted.status).toBe('accepted');
    expect(accepted.users).toEqual(['asha', 'ravi']);
    expect(store.get('connections/asha__ravi')).toMatchObject({ status: 'accepted', users: ['asha', 'ravi'] });
    expect(inbox('asha')).toHaveLength(1);
    expect(inbox('asha')[0]).toMatchObject({
      type: 'friend_accepted',
      senderId: 'ravi',
      recipientId: 'asha',
      targetId: 'asha__ravi',
      actionUrl: '/community?tab=chats&dm=ravi',
    });

    // Repeated accept is safe & idempotent (zero duplicate acceptance notifications)
    const repeated = await svc.respond('ravi', 'asha', true);
    expect(repeated.status).toBe('accepted');
    expect(inbox('asha')).toHaveLength(1);
  });
});

describe('answering a request from the bell', () => {
  const request = () => inbox('ravi').find((n) => n.type === 'friend_request')!;
  const ask = async () => {
    await new ConnectionService().sendRequest('asha', 'ravi');
    const id = request().id;
    return (actionState: string, uid = 'ravi') => call('setAction', { user: { uid }, params: { id }, body: { actionState } });
  };

  it('accepting really creates the connection, and pressing twice changes nothing', async () => {
    const press = await ask();
    expect((await press('accepted')).code).toBe(200);
    expect(store.get('connections/asha__ravi')!.status).toBe('accepted');
    expect(request()).toMatchObject({ actionState: 'accepted', isRead: true });
    expect((await press('accepted')).code).toBe(200);
    expect(inbox('asha').filter((n) => n.type === 'friend_accepted')).toHaveLength(1);
  });

  it('never says accepted for a request that was withdrawn', async () => {
    const press = await ask();
    store.delete('connections/asha__ravi');
    conns.clear();
    const res = await press('accepted');
    expect(res.code).toBe(409);
    expect(request().actionState).toBe('ignored');
  });

  it('refuses to accept something that is not a request, or is in another inbox', async () => {
    store.set('users/ravi/notifications/plain', { type: 'system', isRead: false, createdAt: '1' });
    expect((await call('setAction', { user: { uid: 'ravi' }, params: { id: 'plain' }, body: { actionState: 'accepted' } })).code).toBe(409);
    const press = await ask();
    expect((await press('accepted', 'mallory')).code).toBe(404);
    expect(store.get('connections/asha__ravi')!.status).toBe('pending');
  });

  it('a cancelled request disappears and one answered elsewhere is closed', async () => {
    const svc = new ConnectionService();
    await svc.sendRequest('asha', 'ravi');
    await svc.cancelRequest('asha', 'ravi');
    expect(inbox('ravi')).toHaveLength(0);
    await svc.sendRequest('asha', 'ravi');
    await svc.respond('ravi', 'asha', false);
    expect(request().actionState).toBe('declined');
  });
});

describe('followers', () => {
  it('announces a new follower once, even after following again', async () => {
    const svc = new ConnectionService();
    await svc.follow('asha', 'ravi');
    await svc.follow('asha', 'ravi');
    store.delete('follows/asha__ravi');
    await svc.follow('asha', 'ravi');
    expect(inbox('ravi')).toHaveLength(1);
    expect(inbox('ravi')[0]).toMatchObject({ title: 'Name asha started following you', senderId: 'asha' });
    expect(inbox('asha')).toHaveLength(0);
  });
});

describe('direct message notifications', () => {
  const connect = () => { store.set('connections/asha__ravi', { id: 'asha__ravi', users: ['asha', 'ravi'], status: 'accepted' }); };
  const messages = (uid: string) => inbox(uid).filter((n) => n.type === 'dm.received');

  it('folds a burst of messages into one entry, drops none, and starts again after reading', async () => {
    connect();
    const dm = new DmService();
    for (const text of ['one', 'two', 'three', 'four', 'five']) { await dm.sendMessage('asha', 'ravi', text); await settle(); }
    expect(messages('ravi')).toHaveLength(1);
    expect(messages('ravi')[0]).toMatchObject({ title: '5 new messages from Name asha', body: 'five', isRead: false });
    expect(messages('asha')).toHaveLength(0);

    await dm.getThread('ravi', 'asha');
    expect(messages('ravi')[0].isRead).toBe(true);
    expect(await notificationService.getUnreadCount('ravi')).toBe(0);
  });

  it('stays quiet while the reader has the chat open, and for a muted chat', async () => {
    connect();
    const dm = new DmService();
    await dm.sendMessage('asha', 'ravi', 'hi');
    await settle();
    await dm.getThread('ravi', 'asha');
    const before = messages('ravi')[0].metadata.lastMessageId;
    await dm.sendMessage('asha', 'ravi', 'still there?');
    store.get('dmConversations/asha__ravi')!.unread.ravi = 0; // the open chat reloaded
    await settle();
    expect(messages('ravi')[0].metadata.lastMessageId).toBe(before);

    store.set('connections/asha__zoe', { id: 'asha__zoe', users: ['asha', 'zoe'], status: 'accepted' });
    expect((await call('setMuted', { user: { uid: 'zoe' }, body: { key: 'dm:asha', muted: true } })).body.mutedConversations).toEqual(['dm:asha']);
    await dm.sendMessage('asha', 'zoe', 'hello');
    await settle();
    expect(messages('zoe')).toHaveLength(0);
    await call('setMuted', { user: { uid: 'zoe' }, body: { key: 'dm:asha', muted: false } });
    await dm.sendMessage('asha', 'zoe', 'hello again');
    await settle();
    expect(messages('zoe')).toHaveLength(1);
  });

  it('never shows encrypted text', async () => {
    connect();
    await new DmService().sendMessage('asha', 'ravi', 'e2ee:v1:Zm9vYmFy');
    await settle();
    expect(messages('ravi')[0].body).toBe('Open the chat to read it.');
  });

  it('refuses a malformed conversation key', async () => {
    expect((await call('setMuted', { body: { key: '../x', muted: true } })).code).toBe(400);
  });

  it('emits deduplicated DM notification to recipient with sender & conversation refs', async () => {
    const connSvc = new ConnectionService();
    await connSvc.sendRequest('asha', 'ravi');
    await connSvc.respond('ravi', 'asha', true);

    const dmSvc = new DmService();
    const msg = await dmSvc.sendMessage('asha', 'ravi', 'Hello Ravi!');
    await settle();
    expect(publishedEvents).toHaveLength(0); // private text no longer enters the queue
    expect(inbox('ravi').find((n) => n.type === 'dm.received')).toMatchObject({
      title: 'New message from Name asha',
      userId: 'ravi',
      recipientId: 'ravi',
      senderId: 'asha',
      targetId: 'asha__ravi',
      type: 'dm.received',
      actionUrl: '/community?tab=chats&dm=asha',
      metadata: { senderId: 'asha', conversationId: 'asha__ravi', count: 1, lastMessageId: msg.id },
    });

    // The same message announced twice is still one message
    await notifyDirectMessage('asha', 'ravi', msg);
    expect(inbox('ravi').find((n) => n.type === 'dm.received')!.metadata.count).toBe(1);
  });

  it('rejects DM to unconnected or self users without emitting notifications', async () => {
    const dmSvc = new DmService();
    await expect(dmSvc.sendMessage('asha', 'stranger', 'Hi')).rejects.toThrow(/connected/i);
    await expect(dmSvc.sendMessage('asha', 'asha', 'Self')).rejects.toThrow(/yourself/i);
    await settle();
    expect(inbox('stranger')).toHaveLength(0);
    expect(inbox('asha')).toHaveLength(0);
  });
});

describe('queue fallback delivery', () => {
  it('without a queue, or when the queue refuses the job, it still reaches the inbox', async () => {
    const q = new BackgroundQueue();
    const n1 = { userId: 'me', category: 'learning', type: 't', title: 'T1', body: 'B1', dedupeKey: 'q-1' } as any;
    const n2 = { userId: 'me', category: 'learning', type: 't', title: 'T2', body: 'B2', dedupeKey: 'q-2' } as any;
    await q.enqueueNotification(n1);
    q.notificationQueue = { add: async () => { throw new Error('ERR max requests limit exceeded'); } } as any;
    await q.enqueueNotification(n2);
    // Retrying same dedupeKey must not duplicate
    await q.enqueueNotification(n2);
    expect(inbox('me')).toHaveLength(2);
  });
});
