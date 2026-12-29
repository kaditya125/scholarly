import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { SEO_ROUTES } from '../../scripts/seo-routes';
import { renderStaticBody } from '../../scripts/seo-static-body';

const read = (p: string) => fs.readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');
const html = read('../../index.html');

test('the text page is hidden only while a script says the app is starting', () => {
  assert.match(html, /\.booting \.static-body \{ display: none; \}/);
  assert.match(html, /classList\.add\('booting'\)/);
  assert.doesNotMatch(html, /<html[^>]*booting/, 'without JavaScript the text page must stay visible');
  assert.match(html, /setTimeout\(giveUp, \d+\)/, 'a stuck app must not leave the loader up for ever');
  assert.match(html, /<!-- boot-splash:/);
});

test('every public route wraps its text page so the loader can stand in for it', () => {
  for (const route of SEO_ROUTES) assert.match(renderStaticBody(route), /^<div class="static-body"/, route.path);
});

test('the text page carries the current logo', () => {
  const mark = read('../../src/components/brand/Logo.tsx').match(/d="(M2\.6[^"]+)"/)![1];
  assert.ok(renderStaticBody(SEO_ROUTES[0]).includes(mark));
  assert.ok(html.includes(mark));
});
