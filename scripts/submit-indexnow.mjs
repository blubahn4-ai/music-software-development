// Submits the production sitemap's URLs to IndexNow (shared by Bing, Yandex, Seznam, Naver and others).
// Run by the release workflow after production verification. Usage: node scripts/submit-indexnow.mjs [dist]
// Reads dist/sitemap.xml, checks the live key file first, then POSTs the URL list. Exits 0 on success,
// 1 on failure; the workflow marks the step continue-on-error so a refusal never fails a deploy.
import { readFile } from 'node:fs/promises';

const HOST = 'music-software-development.com';
const KEY = process.env.INDEXNOW_KEY;
const dist = process.argv[2] ?? 'dist';

if (!KEY || !/^[a-f0-9]{32}$/.test(KEY)) {
  console.error('INDEXNOW_KEY is missing or not a 32-character hex key.');
  process.exit(1);
}
const sitemap = await readFile(`${dist}/sitemap.xml`, 'utf8');
const urlList = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).filter((u) => new URL(u).host === HOST);
if (!urlList.length) {
  console.error('No URLs found in the sitemap.');
  process.exit(1);
}
const keyLocation = `https://${HOST}/${KEY}.txt`;
const keyFile = await fetch(keyLocation);
const keyText = keyFile.ok ? (await keyFile.text()).trim() : '';
if (keyText !== KEY) {
  console.error(`The live key file ${keyLocation} does not contain the key (HTTP ${keyFile.status}).`);
  process.exit(1);
}
const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation, urlList }),
});
// 200: received; 202: received, key validation pending. Anything else is a refusal.
console.log(`IndexNow: HTTP ${res.status} for ${urlList.length} URLs`);
if (res.status !== 200 && res.status !== 202) {
  console.error(await res.text());
  process.exit(1);
}
