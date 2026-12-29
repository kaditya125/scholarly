/**
 * What a visitor sees between the HTML arriving and the app starting. See the comment in index.html.
 *
 * Both screens are rendered from the app's own components, so they cannot drift from the page that replaces them.
 * They travel inside <template> elements, which browsers do not draw and text readers do not count as content; a
 * line of script puts the right one on screen. The home page's HTML is also what the server returns for app-only
 * addresses such as /dashboard, so the choice is made from the address, not from the file.
 */
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { BrandedLoader } from '../src/components/brand/BrandedLoader';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'src');

export const loaderScreen = (): string => renderToStaticMarkup(createElement(BrandedLoader));

/**
 * The top of the landing page, as a signed-out visitor sees it.
 *
 * The header reads the auth and theme contexts, whose modules start Firebase and need a browser. Those two are
 * swapped for fixed answers; every other component is the real one.
 */
export async function landingFirstScreen(): Promise<string> {
  const fixed: Record<string, string> = {
    AuthContext: 'export const useAuth = () => ({ user: null, role: null });',
    ThemeContext: "export const useTheme = () => ({ theme: 'dark', toggleTheme() {} });",
  };
  const bundle = await build({
    entryPoints: [join(SRC, 'components/landing/LandingFirstScreen.tsx')],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    packages: 'external',
    jsx: 'automatic',
    logLevel: 'silent',
    plugins: [{
      name: 'fixed-contexts',
      setup(b) {
        b.onResolve({ filter: /\/lib\/(AuthContext|ThemeContext)$/ }, (args) => ({ path: args.path.split('/').pop()!, namespace: 'fixed' }));
        b.onLoad({ filter: /.*/, namespace: 'fixed' }, (args) => ({ contents: fixed[args.path], loader: 'ts' }));
      },
    }],
  });
  const module = { exports: {} as { renderLandingFirstScreen(): string } };
  new Function('require', 'module', 'exports', bundle.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
  return module.exports.renderLandingFirstScreen();
}

interface ManifestEntry { file: string; imports?: string[]; css?: string[] }

/** The files the landing page needs beyond the ones index.html already asks for. */
export function landingFiles(manifest: Record<string, ManifestEntry>): string[] {
  const reach = (key: string, seen: Set<string>): Set<string> => {
    if (!manifest[key] || seen.has(key)) return seen;
    seen.add(key);
    manifest[key].imports?.forEach((k) => reach(k, seen));
    return seen;
  };
  if (!manifest['src/pages/Landing.tsx']) throw new Error('[boot] the build manifest has no src/pages/Landing.tsx.');
  const already = reach('index.html', new Set());
  return [...reach('src/pages/Landing.tsx', new Set())].filter((k) => !already.has(k)).map((k) => `/${manifest[k].file}`);
}

const MARKER = /<!-- boot-screen:[\s\S]*?-->(?:[\s\S]*?<!-- boot-screen-end -->)?/;

/** Returns index.html for a route with its boot screen filled in. Only the home page carries the landing page's. */
export function withBootScreen(html: string, landing: { html: string; files: string[] } | null): string {
  if (!MARKER.test(html)) throw new Error('index.html has no boot-screen marker — the boot screen cannot be built.');
  const home = landing ? `<template id="boot-home">${landing.html}</template>` : '';
  const files = JSON.stringify(landing?.files ?? []);
  const script =
    `(function(){var home=location.pathname==='/'&&document.getElementById('boot-home');` +
    `document.querySelector('.boot-splash').innerHTML=(home||document.getElementById('boot-loader')).innerHTML;` +
    `if(home)${files}.forEach(function(f){var l=document.createElement('link');l.rel='modulepreload';l.crossOrigin='';l.href=f;document.head.appendChild(l)})})()`;
  const filled =
    `<!-- boot-screen: see scripts/boot-screen.ts -->${home}<template id="boot-loader">${loaderScreen()}</template>` +
    `<div class="boot-splash"></div><script>${script}</script><!-- boot-screen-end -->`;
  return html.replace(MARKER, () => filled);
}

/** Everything the home page's boot screen needs from a finished build. Takes the manifest out of what is served. */
export async function landingBoot(dist: string): Promise<{ html: string; files: string[] }> {
  const dir = join(dist, '.vite');
  const path = join(dir, 'manifest.json');
  // Without a manifest (the prerender run a second time on one build) the page only loses its head start.
  const files = existsSync(path) ? landingFiles(JSON.parse(readFileSync(path, 'utf8'))) : [];
  rmSync(dir, { recursive: true, force: true });
  return { html: await landingFirstScreen(), files };
}
