import assert from 'node:assert/strict';
import test from 'node:test';
import { createLiveUpdates, type LiveEvent } from '../../src/lib/live/liveUpdates';
import { isPodcastInProgress } from '../../src/lib/podcastStatus';

function setup() {
  const timers: { fn: () => void; ms: number }[] = [];
  const calls: { groups: string[]; emit: (e: LiveEvent) => void; signal: AbortSignal; end: () => void }[] = [];
  const live = createLiveUpdates({
    connect: (groups, emit, signal) => new Promise<void>((end) => { calls.push({ groups, emit, signal, end }); }),
    setTimer: (fn, ms) => { const t = { fn, ms }; timers.push(t); return t; },
    clearTimer: (t) => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); },
    random: () => 1,
  });
  const run = () => timers.splice(0).forEach((t) => t.fn());
  const flush = () => new Promise((r) => setImmediate(r));
  return { live, timers, calls, run, flush };
}

test('screens mounting together share one connection that includes their groups', () => {
  const { live, calls, run } = setup();
  const got: string[] = [];
  live.subscribe((e) => got.push(`a:${e.type}`));
  live.subscribe((e) => got.push(`b:${e.type}`), 'g2');
  live.subscribe((e) => got.push(`c:${e.type}`), 'g1');
  run();
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].groups, ['g1', 'g2']);
  calls[0].emit({ type: 'dm', conversationId: 'x' });
  assert.deepEqual(got, ['a:dm', 'b:dm', 'c:dm']);
});

test('opening a new group reconnects once; a second screen on that group does not', () => {
  const { live, calls, run } = setup();
  live.subscribe(() => {}); run();
  live.subscribe(() => {}, 'g1'); run();
  live.subscribe(() => {}, 'g1'); run();
  assert.equal(calls.length, 2);
  assert.equal(calls[0].signal.aborted, true);
  assert.deepEqual(calls[1].groups, ['g1']);
});

test('reconnects with growing waits, and starts over after a good connection', async () => {
  const { live, calls, timers, run, flush } = setup();
  live.subscribe(() => {}); run();
  const waits: number[] = [];
  for (let i = 0; i < 7; i++) { calls.at(-1)!.end(); await flush(); waits.push(timers[0].ms); run(); }
  assert.deepEqual(waits, [2000, 4000, 8000, 16000, 32000, 60000, 60000]);
  calls.at(-1)!.emit({ type: 'ready' }); calls.at(-1)!.end(); await flush();
  assert.equal(timers[0].ms, 2000);
});

test('closes when the last screen leaves and does not reconnect', async () => {
  const { live, calls, timers, run, flush } = setup();
  const off = live.subscribe(() => {}); run();
  off();
  assert.equal(calls[0].signal.aborted, true);
  calls[0].end(); await flush();
  assert.equal(timers.length, 0);
});

test('a hidden tab holds no connection and reconnects when shown', async () => {
  const { live, calls, timers, run, flush } = setup();
  live.subscribe(() => {}); run();
  live.setActive(false);
  assert.equal(calls[0].signal.aborted, true);
  calls[0].end(); await flush();
  live.subscribe(() => {}, 'g1');
  assert.equal(timers.length, 0);
  live.setActive(true); run();
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1].groups, ['g1']);
});

test('podcast polling runs only while the server is working', () => {
  for (const s of ['GENERATING_SCRIPT', 'GENERATING_ASSETS', 'UPLOADING']) assert.equal(isPodcastInProgress(s), true);
  for (const s of [undefined, 'PENDING', 'READY', 'FAILED']) assert.equal(isPodcastInProgress(s), false);
});
