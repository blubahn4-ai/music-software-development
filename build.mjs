import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { pages } from './pages.mjs';

const origin = 'https://music-software-development.com';
const indexable = process.env.SITE_INDEXING === 'approved';
const indexNowKey = indexable ? process.env.INDEXNOW_KEY : undefined;
if (indexNowKey !== undefined && !/^[a-zA-Z0-9-]{8,128}$/.test(indexNowKey)) {
  throw new Error('INDEXNOW_KEY must contain 8–128 letters, digits or hyphens.');
}
const nav = '<nav aria-label="Main"><a href="/#guides">Guides</a><a href="/#tools">Tools</a><a href="/about/">About</a></nav>';
await rm('dist', { recursive: true, force: true });
await mkdir('dist/assets', { recursive: true });
await cp('src', 'dist/assets', { recursive: true });
for (const [path, title, description, content] of pages) {
  const missing = path === '/404.html';
  const file = path.endsWith('.html') ? 'dist' + path : 'dist' + path + 'index.html';
  await mkdir(file.slice(0, file.lastIndexOf('/')), { recursive: true });
  const seo = indexable && !missing
    ? '<link rel="canonical" href="' + origin + path + '">'
    : '<meta name="robots" content="noindex, nofollow">';
  await writeFile(file, '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + title + ' | Music Software Development</title><meta name="description" content="' + description + '">' + seo + '<link rel="stylesheet" href="/assets/vendor/simple.css"><link rel="stylesheet" href="/assets/style.css"></head><body><a class="skip" href="#content">Skip to content</a><header><a href="/">Music Software Development</a>' + nav + '</header><main id="content">' + content + '</main><footer><a href="/about/">About this project</a> · Browser tools run on your device.</footer></body></html>\n');
}
const rules = ['/*', '  X-Content-Type-Options: nosniff', '  Referrer-Policy: strict-origin-when-cross-origin', "  Content-Security-Policy: default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; connect-src 'none'"];
if (!indexable) rules.push('  X-Robots-Tag: noindex, nofollow');
else rules.push('https://:project.pages.dev/*', '  X-Robots-Tag: noindex, nofollow');
await writeFile('dist/_headers', rules.join('\n') + '\n');
await writeFile('dist/_redirects', [
  '/index.html / 301',
  '/midi-tutorial.html /midi-tutorial/ 301',
  '/music-sdk.html /music-sdk/ 301',
  '/music-data-structures.html /music-data-structures/ 301',
].join('\n') + '\n');
await writeFile('dist/robots.txt', indexable ? 'User-agent: *\nAllow: /\nSitemap: ' + origin + '/sitemap.xml\n' : 'User-agent: *\nDisallow: /\n');
if (indexable) {
  if (indexNowKey) await writeFile('dist/' + indexNowKey + '.txt', indexNowKey);
  const urls = pages.filter(([path]) => path !== '/404.html').map(([path]) => '<url><loc>' + origin + path + '</loc></url>');
  await writeFile('dist/sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + urls.join('') + '</urlset>\n');
}
console.log('Built ' + pages.length + ' pages (' + (indexable ? 'indexable' : 'noindex') + ').');
