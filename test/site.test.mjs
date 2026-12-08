import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { CSP, REDIRECTS, build, origin } from '../build.mjs';

const KEY = '0123456789abcdef0123456789abcdef';
const dirs = {};
const built = {};

async function htmlFiles(dir, base = dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await htmlFiles(p, base)));
    else if (entry.name.endsWith('.html')) out.push(p);
  }
  return out;
}

test.before(async () => {
  for (const mode of ['noindex', 'indexed']) {
    dirs[mode] = await mkdtemp(join(tmpdir(), `msd-${mode}-`));
    built[mode] = await build({ outDir: dirs[mode], indexable: mode === 'indexed', usageCounting: false, indexNowKey: mode === 'indexed' ? KEY : undefined });
  }
});

const pageFile = (dir, path) => join(dir, path.endsWith('.html') ? path : path + 'index.html');
const read = (dir, path) => readFile(pageFile(dir, path), 'utf8');

test('historic redirects are preserved exactly', async () => {
  const text = await readFile(join(dirs.indexed, '_redirects'), 'utf8');
  for (const [from, to] of [
    ['/index.html', '/'],
    ['/midi-tutorial.html', '/midi-tutorial/'],
    ['/music-sdk.html', '/music-sdk/'],
    ['/music-data-structures.html', '/music-data-structures/'],
  ]) {
    assert.ok(text.includes(`${from} ${to} 301\n`), `${from} -> ${to}`);
    assert.ok(REDIRECTS.some(([a, b]) => a === from && b === to));
  }
});

test('historic homepage fragments #L001–#L004 point to their verified destinations', async () => {
  const home = await read(dirs.indexed, '/');
  const expected = { L001: '/midi-tutorial/', L002: '/web-audio-timing/', L003: '/musicxml-basics/', L004: '/music-sdk/' };
  for (const [id, target] of Object.entries(expected)) {
    const m = home.match(new RegExp(`<article class="card" id="${id}"><h3><a href="([^"]+)"`));
    assert.ok(m, `#${id} present on a card`);
    assert.equal(m[1], target, `#${id} card links to ${target}`);
  }
});

test('every page has one h1, a unique title and description of sensible length', async () => {
  const titles = new Map();
  const descriptions = new Map();
  for (const page of built.indexed.pages) {
    const html = await read(dirs.indexed, page.path);
    assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1, `${page.path} has exactly one h1`);
    const title = html.match(/<title>([^<]+)<\/title>/)[1];
    const description = html.match(/<meta name="description" content="([^"]+)">/)[1];
    if (page.path !== '/404.html') {
      assert.ok(description.length >= 50 && description.length <= 170, `${page.path} description is ${description.length} chars`);
      assert.ok(title.length <= 80, `${page.path} title is ${title.length} chars`);
    }
    assert.ok(!titles.has(title), `${page.path} duplicates the title of ${titles.get(title)}`);
    assert.ok(!descriptions.has(description), `${page.path} duplicates the description of ${descriptions.get(description)}`);
    titles.set(title, page.path);
    descriptions.set(description, page.path);
  }
});

test('every internal link and fragment resolves in the built site', async () => {
  const dir = dirs.indexed;
  const redirectSources = new Map(REDIRECTS);
  const ids = new Map();
  const files = await htmlFiles(dir);
  const pathOf = (file) => {
    const rel = file.slice(dir.length).replace(/\\/g, '/');
    return rel.endsWith('/index.html') ? rel.slice(0, -'index.html'.length) : rel;
  };
  for (const file of files) {
    const html = await readFile(file, 'utf8');
    ids.set(pathOf(file), new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
  }
  const problems = [];
  for (const file of files) {
    const html = await readFile(file, 'utf8');
    for (const [, href] of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
      if (/^(https?:|mailto:|data:|blob:)/.test(href)) continue;
      const [rawPath, fragment] = href.split('#');
      const path = rawPath === '' ? pathOf(file) : rawPath.split('?')[0];
      const target = redirectSources.get(path) ?? path;
      const resolved = target.endsWith('/') ? join(dir, target, 'index.html') : join(dir, target);
      if (!existsSync(resolved)) {
        problems.push(`${pathOf(file)} -> ${href} (missing)`);
        continue;
      }
      if (fragment && !(ids.get(target)?.has(fragment))) problems.push(`${pathOf(file)} -> ${href} (no #${fragment})`);
    }
  }
  assert.deepEqual(problems, []);
});

test('indexable build: canonicals, sitemap, robots, IndexNow key, pages.dev noindex', async () => {
  const dir = dirs.indexed;
  const sitemap = await readFile(join(dir, 'sitemap.xml'), 'utf8');
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const expected = built.indexed.pages.filter((p) => p.path !== '/404.html').map((p) => origin + p.path);
  assert.deepEqual([...locs].sort(), [...expected].sort());
  assert.equal(new Set(locs).size, locs.length, 'no duplicate sitemap URLs');
  for (const page of built.indexed.pages) {
    const html = await read(dir, page.path);
    if (page.path === '/404.html') assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
    else assert.ok(html.includes(`<link rel="canonical" href="${origin}${page.path}">`), `${page.path} canonical`);
  }
  assert.equal(await readFile(join(dir, 'robots.txt'), 'utf8'), `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`);
  assert.equal(await readFile(join(dir, `${KEY}.txt`), 'utf8'), KEY);
  const headers = await readFile(join(dir, '_headers'), 'utf8');
  assert.ok(headers.includes(`  Content-Security-Policy: ${CSP}\n`));
  assert.ok(headers.includes('https://:project.pages.dev/*\n  X-Robots-Tag: noindex, nofollow\n'));
  assert.ok(headers.includes('https://:version.:project.pages.dev/*\n  X-Robots-Tag: noindex, nofollow\n'), 'deployment and branch addresses are noindex');
  const firstRule = headers.split('\n').slice(0, headers.split('\n').indexOf('https://:project.pages.dev/*'));
  assert.ok(!firstRule.some((l) => /X-Robots-Tag/i.test(l)), 'the production rule (/*) carries no noindex');
  assert.ok(!/^\/\*\n(?:  .*\n)*  X-Robots-Tag/m.test(headers), 'the production catch-all is not noindex');
});

test('default build stays noindex everywhere', async () => {
  const dir = dirs.noindex;
  assert.equal(existsSync(join(dir, 'sitemap.xml')), false);
  assert.equal(await readFile(join(dir, 'robots.txt'), 'utf8'), 'User-agent: *\nDisallow: /\n');
  for (const page of built.noindex.pages) {
    const html = await read(dir, page.path);
    assert.match(html, /<meta name="robots" content="noindex, nofollow">/, page.path);
    assert.doesNotMatch(html, /rel="canonical"/, page.path);
  }
  assert.match(await readFile(join(dir, '_headers'), 'utf8'), /^\/\*\n(?:  .*\n)*  X-Robots-Tag: noindex, nofollow/m);
});

test('structured data parses; no inline executable scripts; referenced scripts exist', async () => {
  for (const page of built.indexed.pages) {
    const html = await read(dirs.indexed, page.path);
    for (const [, attrs, body] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
      if (/type="application\/ld\+json"/.test(attrs)) {
        const data = JSON.parse(body);
        assert.equal(data['@context'], 'https://schema.org', page.path);
        continue;
      }
      assert.equal(body.trim(), '', `${page.path} has an inline script (the CSP would block it)`);
      const src = attrs.match(/src="([^"]+)"/)?.[1];
      assert.ok(src && existsSync(join(dirs.indexed, src)), `${page.path} script ${src} exists`);
    }
    assert.doesNotMatch(html, /\son[a-z]+="/i, `${page.path} has an inline event handler`);
    assert.doesNotMatch(html, /\sstyle="/i, `${page.path} has an inline style attribute`);
  }
  const tool = built.indexed.pages.find((p) => p.kind === 'tool');
  const toolHtml = await read(dirs.indexed, tool.path);
  assert.match(toolHtml, /"@type":"WebApplication"/);
  assert.match(toolHtml, /"@type":"BreadcrumbList"/);
});

test('usage beacons require explicit opt-in on an indexable page', async () => {
  const { renderPage } = await import('../build.mjs');
  const pages = built.indexed.pages;
  const player = pages.find((page) => page.path === '/tools/midi-player/');
  const missing = pages.find((page) => page.path === '/404.html');
  const activation = /<body data-usage-counting="on">/;
  assert.doesNotMatch(await read(dirs.indexed, player.path), activation);
  assert.doesNotMatch(renderPage(player, pages, { indexable: false, usageCounting: true }), activation);
  assert.doesNotMatch(renderPage(missing, pages, { indexable: true, usageCounting: true }), activation);
  assert.match(renderPage(player, pages, { indexable: true, usageCounting: true }), activation);
});

test('every code block in the built pages is keyboard-focusable', async () => {
  const { renderPage, loadPages } = await import('../build.mjs');
  const pages = await loadPages();
  for (const page of pages) {
    const html = renderPage(page, pages, { indexable: true });
    const bad = html.match(/<pre(?![^>]*tabindex=)[^>]*>/g) ?? [];
    assert.deepEqual(bad, [], page.path);
    assert.deepEqual(html.match(/<figure(?![^>]*tabindex=)[^>]*>\s*<table/g) ?? [], [], `${page.path}: table figures`);
    // Headings never skip a level (h1 then h3 with no h2 in between).
    let last = 1;
    for (const [, n] of html.matchAll(/<h([1-6])[\s>]/g)) {
      assert.ok(Number(n) <= last + 1, `${page.path}: h${n} after h${last}`);
      last = Number(n);
    }
  }
});

test('every page declares the site icon, and /favicon.ico is built', async () => {
  const { renderPage, loadPages } = await import('../build.mjs');
  const { readFile } = await import('node:fs/promises');
  const pages = await loadPages();
  for (const page of pages) assert.match(renderPage(page, pages, { indexable: true }), /<link rel="icon" href="\/assets\/favicon\.svg" type="image\/svg\+xml">/, page.path);
  const ico = await readFile(new URL('../site/static/favicon.ico', import.meta.url));
  assert.deepEqual([...ico.subarray(0, 4)], [0, 0, 1, 0], 'ICO header');
  assert.match(await readFile(new URL('../src/favicon.svg', import.meta.url), 'utf8'), /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
});
