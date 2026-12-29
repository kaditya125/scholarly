import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DuoDirector, MIN_LINE_MS, PRIORITY, readingMs, walkPlan, type Scene } from '../../src/lib/landingGuide/director';
import { DOUBTS, reactionTo, SECTIONS, tipFor, WELCOME } from '../../src/lib/landingGuide/script';
import { EXAM_CHIPS } from '../../src/lib/examChips';

const scene = (id: string, priority: number, texts: string[], more: Partial<Scene> = {}): Scene => ({
  id, priority, beats: texts.map((text) => ({ who: 'male', text, ms: 3000 })), ...more,
});

function stage() {
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const said: (string | null)[] = [];
  return { said, director: new DuoDirector((b) => said.push(b?.text ?? null)), tick: (ms: number) => mock.timers.tick(ms) };
}

test('lines follow one another and end in silence', () => {
  const { said, director, tick } = stage();
  director.play(scene('a', 30, ['1', '2']));
  tick(3000);
  tick(3000);
  assert.deepEqual(said, ['1', '2', null]);
});

test('a warning waits for a readable part of the line, then the explanation carries on', () => {
  const { said, director, tick } = stage();
  director.play(scene('section', PRIORITY.section, ['1', '2'], { resumes: true }));
  tick(400);
  assert.equal(director.play(scene('warn', PRIORITY.warning, ['stop'])), true);
  assert.deepEqual(said, ['1']);
  tick(MIN_LINE_MS - 400);
  assert.deepEqual(said, ['1', 'stop']);
  tick(3000);
  assert.deepEqual(said, ['1', 'stop', '2']);
});

test('play never talks over an explanation', () => {
  const { said, director } = stage();
  director.play(scene('tip', PRIORITY.explain, ['tip']));
  assert.equal(director.play(scene('fun', PRIORITY.play, ['fun'])), false);
  assert.deepEqual(said, ['tip']);
});

test('what a click did replaces the explanation of that same control', () => {
  const { said, director } = stage();
  director.play(scene('tip', PRIORITY.explain, ['tip'], { about: 'billing' }));
  assert.equal(director.play(scene('did', PRIORITY.feedback, ['done'], { about: 'billing' })), true);
  assert.deepEqual(said, ['tip', 'done']);
  assert.equal(director.play(scene('tip2', PRIORITY.explain, ['tip'], { about: 'billing' })), false);
});

test('once the pointer has left a warning, what the student does next is answered', () => {
  const { said, director, tick } = stage();
  director.play(scene('warn', PRIORITY.warning, ['stop'], { about: 'pro' }));
  assert.equal(director.play(scene('did', PRIORITY.feedback, ['ok'], { about: 'billing' })), false);
  director.leave('pro');
  assert.equal(director.play(scene('did', PRIORITY.feedback, ['ok'], { about: 'billing' })), true);
  tick(MIN_LINE_MS);
  assert.deepEqual(said, ['stop', 'ok']);
});

test('nothing is repeated within its cooldown, and a section is introduced once', () => {
  const { director, tick } = stage();
  assert.equal(director.play(scene('tip', 50, ['x'], { cooldownMs: 45000 })), true);
  tick(10000);
  assert.equal(director.play(scene('tip', 50, ['x'], { cooldownMs: 45000 })), false);
  tick(40000);
  assert.equal(director.play(scene('tip', 50, ['x'], { cooldownMs: 45000 })), true);
  for (const s of Object.values(SECTIONS)) assert.equal(s!.cooldownMs, Infinity);
});

test('a pointer that leaves takes its explanation away, but not at once', () => {
  const { said, director, tick } = stage();
  director.play(scene('tip', 50, ['x'], { about: 'card' }));
  director.leave('card');
  assert.deepEqual(said, ['x']);
  tick(MIN_LINE_MS);
  assert.deepEqual(said, ['x', null]);
});

test('out of view they are silent, and go on with the same line afterwards', () => {
  const { said, director, tick } = stage();
  director.play(scene('a', 30, ['1', '2']));
  director.pause();
  tick(60000);
  assert.deepEqual(said, ['1']);
  director.resume();
  assert.deepEqual(said, ['1', '1']);
});

test('a finished answer stays while the student reads it', () => {
  const { said, director, tick } = stage();
  director.play({ id: 'd', priority: 20, beats: [{ who: 'male', text: '1', ms: 1000, holdable: true }, { who: 'male', text: '2', ms: 1000 }] });
  director.holding = true;
  tick(20000);
  assert.deepEqual(said, ['1']);
  director.holding = false;
  tick(300);
  assert.deepEqual(said, ['1', '2']);
});

test('only the nearer one walks, they keep their distance and stay in their place', () => {
  const homes = { male: 100, female: 210 };
  const room = { min: 0, max: 500, gap: 110, reach: 190 };
  assert.deepEqual(walkPlan(homes, 900, room), { who: 'female', to: 400 });
  assert.deepEqual(walkPlan(homes, 20, room), { who: 'male', to: 20 });
  assert.equal(walkPlan(homes, 150, room), null); // he would bump into her
  assert.equal(walkPlan({ male: 0, female: 110 }, 900, { ...room, max: 110 }), null); // no room
});

test('everything they point at exists on the page, and every marked feature has words', () => {
  const read = (f: string) => fs.readFileSync(new URL(`../../src/${f}`, import.meta.url), 'utf8');
  const page = read('pages/Landing.tsx') + read('components/landing/Hero.tsx') + read('components/landing/PricingSection.tsx') + read('components/landing/VoiceOrbDemo.tsx');
  const marked = new Set([...page.matchAll(/(?:data-duo=|duo=|duo: )["']([a-z-]+)["']/g)].map((m) => m[1]));
  const targets = Object.values(SECTIONS).flatMap((s) => s!.beats.map((b) => b.target)).filter(Boolean) as string[];
  for (const t of targets) assert.ok(marked.has(t), `no data-duo="${t}" on the page`);
  for (const key of marked) assert.ok(tipFor(key, { signedIn: false }), `nothing to say about ${key}`);
  const spots = new Set([...(page + read('components/landing/HeroDemo.tsx')).matchAll(/<DuoSpot\s+id="([a-z]+)"/g)].map((m) => m[1]));
  for (const id of Object.keys(SECTIONS)) assert.ok(spots.has(id), `no place for ${id}`);
});

test('warnings need a real reason', () => {
  assert.equal(tipFor('plan-pro', { signedIn: false })!.priority, PRIORITY.warning);
  assert.equal(tipFor('plan-pro', { signedIn: true })!.priority, PRIORITY.explain);
  for (const e of EXAM_CHIPS) assert.equal(tipFor(`exam:${e.slug}`, { signedIn: false })!.priority, PRIORITY.explain);
  assert.match(tipFor('exam:ssc-cgl', { signedIn: false })!.beats[0].text!, /loaded hai/);
  assert.match(tipFor('exam:cuet', { signedIn: false })!.beats[0].text!, /abhi loaded nahi/);
});

test('she walks in second, and he and she speak in their own grammar', () => {
  assert.equal(WELCOME.beats[0].who, 'male');
  assert.ok(WELCOME.beats.findIndex((b) => b.cue === 'enter-female') > 0);
  const all = [WELCOME, DOUBTS, ...Object.values(SECTIONS)].flatMap((s) => s!.beats);
  for (const b of all) {
    if (b.who === 'male') assert.doesNotMatch(b.text ?? '', /\b(\w+ti hoon)\b/);
    else assert.doesNotMatch(b.text ?? '', /\b(\w+ta hoon)\b/);
    assert.ok((b.text ?? '').length <= 64, `too long to read in a bubble: ${b.text}`);
    if (b.text && b.ms && b.ms < 6500 && !b.cue) assert.ok(b.ms >= readingMs(b.text) * 0.7, b.text);
  }
  assert.equal(reactionTo({ type: 'voice-stopped' }), null);
});

test('what is next in line is not pushed out by something less important', () => {
  const { said, director, tick } = stage();
  director.play(scene('role', PRIORITY.feedback, ['role']));
  director.play(scene('wrong', PRIORITY.warning, ['wrong email']));
  assert.equal(director.play(scene('tip', PRIORITY.explain, ['tip'])), false);
  tick(MIN_LINE_MS);
  assert.deepEqual(said, ['role', 'wrong email']);
});
