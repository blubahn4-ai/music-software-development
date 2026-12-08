// Verifies the live production site against this repository's pages.
//   node scripts/verify-production.mjs                 check https://music-software-development.com once
//   node scripts/verify-production.mjs --wait 120      retry for up to 120 s while a new deployment propagates
//   node scripts/verify-production.mjs --origin URL    check another origin (for example a pages.dev preview; canonical checks still expect production)
//   node scripts/verify-production.mjs --deployment-url URL   also check that this deployment's own pages.dev address is noindex
// GET requests only, except one synthetic usage beacon (X-Usage-Test: 1, stored apart from real counts) when
// usage counting is approved and storage is bound. Exit code 1 if any check fails.
import { pathToFileURL } from 'node:url';
import { REDIRECTS, loadPages, origin as PRODUCTION } from '../build.mjs';

const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const base = arg('--origin', PRODUCTION).replace(/\/$/, '');
const waitSeconds = Number(arg('--wait', '0'));
const deploymentUrl = arg('--deployment-url', '').replace(/\/$/, '');
const usageCounting = process.env.SITE_USAGE_COUNTING === 'approved';
const INDEXNOW_KEY = process.env.INDEXNOW_KEY ?? '2aca4eef9888b28c749e8900ee8cb1a4';

async function check() {
  const results = [];
  const ok = (name, pass, detail = '') => results.push({ name, pass: Boolean(pass), detail: pass ? '' : detail });
  const get = (url) => fetch(url, { redirect: 'manual', headers: { 'user-agent': 'msd-verify-production/1.0' } });
  const pages = (await loadPages()).filter((p) => p.path !== '/404.html');

  const sitemap = await get(base + '/sitemap.xml');
  const locs = sitemap.ok ? [...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]) : [];
  const expected = pages.map((p) => PRODUCTION + p.path);
  const missing = expected.filter((u) => !locs.includes(u));
  ok('sitemap lists every page in this build', sitemap.ok && missing.length === 0 && locs.length === expected.length, `HTTP ${sitemap.status}; missing ${missing.join(', ')}; ${locs.length} listed vs ${expected.length}`);

  const robots = await get(base + '/robots.txt');
  ok('robots.txt allows crawling and names the sitemap', robots.ok && (await robots.text()) === `User-agent: *\nAllow: /\nSitemap: ${PRODUCTION}/sitemap.xml\n`, `HTTP ${robots.status}`);

  const key = await get(`${base}/${INDEXNOW_KEY}.txt`);
  ok('IndexNow key file is served', key.ok && (await key.text()) === INDEXNOW_KEY, `HTTP ${key.status}`);

  const assets = new Set();
  for (const page of pages) {
    const res = await get(base + page.path);
    const html = res.ok ? await res.text() : '';
    const canonical = html.includes(`<link rel="canonical" href="${PRODUCTION}${page.path}">`);
    ok(`${page.path} 200 with self-canonical, indexable`, res.status === 200 && canonical && !/name="robots" content="noindex/.test(html) && !/noindex/i.test(res.headers.get('x-robots-tag') ?? ''), `HTTP ${res.status}, canonical ${canonical}`);
    if (page.path === '/') {
      ok('home sends the CSP header', /default-src 'self'/.test(res.headers.get('content-security-policy') ?? ''), 'missing CSP');
      ok('home publishes the expected usage counting setting', html.includes('<body data-usage-counting="on">') === usageCounting, `expected ${usageCounting ? 'on' : 'off'}`);
    }
    for (const [, src] of html.matchAll(/<(?:script[^>]+src|link[^>]+rel="stylesheet"[^>]+href)="(\/[^"]+)"/g)) assets.add(src);
  }
  for (const asset of assets) {
    const res = await get(base + asset);
    ok(`asset ${asset} loads`, res.status === 200, `HTTP ${res.status}`);
  }

  for (const [from, to] of REDIRECTS) {
    const res = await get(base + from);
    const location = res.headers.get('location') ?? '';
    ok(`${from} redirects permanently to ${to}`, res.status === 301 && new URL(location, base).pathname === to, `HTTP ${res.status} → ${location}`);
  }
  // Avoid invoking the Function when counting is disabled.
  if (usageCounting) {
    const usage = await get(base + '/api/usage');
    ok('approved usage storage is available', usage.status === 204, `HTTP ${usage.status}`);
    if (usage.status === 204) {
      const total = async () => (await (await get(base + '/api/usage?test-total=1')).json()).total;
      const before = await total();
      const beacon = await fetch(base + '/api/usage', { method: 'POST', headers: { 'content-type': 'text/plain', 'x-usage-test': '1', 'user-agent': 'msd-verify-production/1.0' }, body: '{"tool":"midi-player","action":"run","source":"none"}' });
      const after = await total();
      ok('usage counting persists a synthetic test count', beacon.status === 204 && after === before + 1, `beacon HTTP ${beacon.status}; test total ${before} → ${after}`);
    }
  }
  const missingPage = await get(base + '/this-page-does-not-exist-msd/');
  ok('unknown path returns 404', missingPage.status === 404, `HTTP ${missingPage.status}`);

  try {
    const downloads = [];
    for (const source of ['../site/downloads.mjs', '../site/musicxml-samples.mjs', '../site/measure-check-samples.mjs', '../site/validator-samples.mjs', '../site/demo-songs.mjs']) downloads.push(...(await import(new URL(source, import.meta.url).href)).default);
    for (const d of downloads) {
      const res = await get(`${base}/downloads/${d.file}`);
      const bytes = res.ok ? new Uint8Array(await res.arrayBuffer()) : new Uint8Array();
      ok(`download ${d.file}`, res.ok && bytes.length === d.bytes.length, `HTTP ${res.status}, ${bytes.length} bytes vs ${d.bytes.length}`);
    }
  } catch (err) {
    if (err?.code !== 'ERR_MODULE_NOT_FOUND') throw err;
  }

  if (base === PRODUCTION) {
    const www = await get('https://www.music-software-development.com/tools/?check=1');
    ok('www redirects to the apex keeping path and query', [301, 308].includes(www.status) && www.headers.get('location') === `${PRODUCTION}/tools/?check=1`, `HTTP ${www.status} → ${www.headers.get('location')}`);
    const alias = await get('https://music-software-development.pages.dev/');
    ok('pages.dev alias is noindex', /noindex/i.test(alias.headers.get('x-robots-tag') ?? ''), `x-robots-tag: ${alias.headers.get('x-robots-tag')}`);
    if (deploymentUrl) {
      // The address Wrangler printed for this deployment, e.g. https://1a2b3c4d.music-software-development.pages.dev
      for (const path of ['/', '/tools/midi-player/', '/sitemap.xml']) {
        const res = await get(deploymentUrl + path);
        ok(`deployment address ${path} is noindex`, res.status === 200 && /noindex/i.test(res.headers.get('x-robots-tag') ?? ''), `HTTP ${res.status}, x-robots-tag: ${res.headers.get('x-robots-tag')}`);
      }
    }
    for (const path of ['/', '/tools/midi-player/']) {
      const res = await get(PRODUCTION + path);
      ok(`production ${path} has no noindex header`, res.ok && !/noindex/i.test(res.headers.get('x-robots-tag') ?? ''), `x-robots-tag: ${res.headers.get('x-robots-tag')}`);
    }
  }
  return results;
}

export async function main() {
  const deadline = Date.now() + waitSeconds * 1000;
  let results;
  for (;;) {
    results = await check();
    if (results.every((r) => r.pass) || Date.now() >= deadline) break;
    await new Promise((r) => setTimeout(r, 15000));
  }
  for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}${r.pass ? '' : `  [${r.detail}]`}`);
  const failed = results.filter((r) => !r.pass).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  return failed === 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = (await main()) ? 0 : 1;
