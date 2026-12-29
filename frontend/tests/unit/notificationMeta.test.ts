import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterByTab, groupNotificationsByDate, notificationTone, shortTime, tabOf } from '../../src/lib/notificationMeta';

const n = (type: string, category: string, extra: object = {}) =>
  ({ id: type, type, category, isRead: false, isArchived: false, createdAt: '2026-12-29T06:00:00Z', ...extra }) as any;

test('every kind of notification has one tab', () => {
  const expected: [string, string, string][] = [
    ['dm.received', 'social', 'messages'], ['group.reply', 'social', 'messages'],
    ['friend_request', 'social', 'connections'], ['follow', 'social', 'connections'], ['study_group_added', 'social', 'connections'], ['discussion.reply', 'social', 'connections'],
    ['result.ready', 'learning', 'results'], ['assignment.published', 'learning', 'results'], ['assessment', 'learning', 'results'],
    ['plan.ready', 'learning', 'learning'], ['notebook.failed', 'learning', 'learning'], ['class.requested', 'administrative', 'learning'],
    ['class_announcement', 'administrative', 'learning'], ['exam.countdown', 'reminder', 'learning'], ['agent.completed', 'ai', 'learning'],
    ['welcome', 'system', 'system'], ['payment.failed', 'payment', 'system'], ['security.alert', 'security', 'system'],
  ];
  for (const [type, category, tab] of expected) assert.equal(tabOf({ type, category }), tab, type);
});

test('dismissed items appear nowhere, read ones not under Unread', () => {
  const items = [n('dm.received', 'social'), n('follow', 'social', { isRead: true }), n('welcome', 'system', { isArchived: true })];
  assert.deepEqual(filterByTab(items, 'all').map((i) => i.id), ['dm.received', 'follow']);
  assert.deepEqual(filterByTab(items, 'unread').map((i) => i.id), ['dm.received']);
});

test('days are the reader’s own calendar days', () => {
  const now = new Date(2026, 11, 29, 0, 30);
  const at = (day: number, hour: number) => n(`${day}`, 'system', { createdAt: new Date(2026, 11, day, hour).toISOString() });
  const groups = groupNotificationsByDate([at(29, 0), at(28, 23), at(25, 9), at(1, 9)], now);
  assert.deepEqual(groups.map(([label, list]) => [label, list.length]), [['Today', 1], ['Yesterday', 1], ['This week', 1], ['Earlier', 1]]);
});

test('short times', () => {
  const now = Date.parse('2026-12-29T12:00:00Z');
  assert.equal(shortTime('2026-12-29T11:59:40Z', now), 'now');
  assert.equal(shortTime('2026-12-29T11:15:00Z', now), '45 min');
  assert.equal(shortTime('2026-12-29T07:00:00Z', now), '5 h');
  assert.equal(shortTime('not a date', now), '');
});

test('only a failure is red, whatever tab it is in', () => {
  assert.match(notificationTone({ type: 'payment.failed', category: 'payment' }), /rose/);
  assert.match(notificationTone({ type: 'notebook.failed', category: 'learning' }), /rose/);
  for (const [type, category] of [['dm.received', 'social'], ['follow', 'social'], ['plan.ready', 'learning'], ['result.ready', 'learning'], ['welcome', 'system']]) {
    assert.doesNotMatch(notificationTone({ type, category }), /rose|undefined/, type);
  }
});
