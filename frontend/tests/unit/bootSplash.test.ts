import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { SEO_ROUTES } from '../../scripts/seo-routes';
import { renderStaticBody } from '../../scripts/seo-static-body';
import { landingFiles, landingFirstScreen, loaderScreen, withBootScreen } from '../../scripts/boot-screen';

const read = (p: string) => fs.readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');
const html = read('../../index.html');

test('the text page is hidden only while a script says the app is starting', () => {
  assert.match(html, /\.booting \.static-body \{ display: none; \}/);
  assert.match(html, /classList\.add\('booting'\)/);
  assert.doesNotMatch(html, /<html[^>]*booting/, 'without JavaScript the text page must stay visible');
  assert.match(html, /setTimeout\(giveUp, \d+\)/, 'a stuck app must not leave the loader up for ever');
  assert.match(html, /<!-- boot-screen:/);
});

test('every public route wraps its text page so the loader can stand in for it', () => {
  for (const route of SEO_ROUTES) assert.match(renderStaticBody(route), /^<div class="static-body"/, route.path);
});

test('the text page carries the current logo', () => {
  const mark = read('../../src/components/brand/Logo.tsx').match(/d="(M2\.6[^"]+)"/)![1];
  assert.ok(renderStaticBody(SEO_ROUTES[0]).includes(mark));
  assert.ok(html.includes(mark));
});

test('the boot screen on / is the real top of the landing page, signed out', async () => {
  const hero = await landingFirstScreen();
  assert.match(hero, /Ask anything from/);
  assert.match(hero, /<a [^>]*data-duo="hero-start"[^>]*href="\/signup"/);
  assert.match(hero, /Get started/);
  assert.match(hero, /Why does the resistance of a metal/, 'the chat window is part of it');
  assert.doesNotMatch(hero, /Dashboard/);
  assert.doesNotMatch(hero, /<\/template|<script/i, 'it is carried inside a template element');
  assert.match(loaderScreen(), /role="status"/);
});

test('only the home page carries the landing screen, and filling it in twice changes nothing', () => {
  const landing = { html: '<h1>hero</h1>', files: ['/assets/Landing-x.js'] };
  assert.match(withBootScreen(html, landing), /boot-home.*Landing-x/);
  assert.doesNotMatch(withBootScreen(html, null), /<template id="boot-home"/);
  assert.equal(withBootScreen(withBootScreen(html, landing), landing), withBootScreen(html, landing));
});

test('the landing page asks early only for files the app shell does not already load', () => {
  const files = landingFiles({
    'index.html': { file: 'i.js', imports: ['_react'] },
    _react: { file: 'react.js' },
    _icon: { file: 'icon.js', imports: ['_react'] },
    'src/pages/Landing.tsx': { file: 'landing.js', imports: ['index.html', '_icon'] },
  });
  assert.deepEqual(files, ['/landing.js', '/icon.js']);
});
