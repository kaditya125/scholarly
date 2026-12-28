import { test } from 'node:test';
import assert from 'node:assert/strict';
import { actionStateFor, safeInternalPath } from '../../src/lib/notificationActions';

test('reply buttons record a reply', () => {
  assert.equal(actionStateFor('Accept'), 'accepted');
  assert.equal(actionStateFor('Decline'), 'declined');
  assert.equal(actionStateFor('Join'), 'joined');
  assert.equal(actionStateFor('Later'), 'ignored');
});

test('link buttons are links, not "ignored"', () => {
  for (const label of ['View Results', 'Listen Now', 'View Schedule', 'View AI Report']) assert.equal(actionStateFor(label), null);
});

test('only paths inside the app are followed', () => {
  assert.equal(safeInternalPath('/community?tab=people'), '/community?tab=people');
  for (const bad of ['//evil.test', '/\\evil.test', 'https://evil.test', 'javascript:alert(1)', '', undefined]) assert.equal(safeInternalPath(bad), null);
});
