import { access, cp, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Modules whose default export lists generated downloads: [{ file, bytes }]. */
export const DOWNLOAD_SOURCES = ['./site/downloads.mjs', './site/musicxml-samples.mjs', './site/measure-check-samples.mjs', './site/validator-samples.mjs', './site/demo-songs.mjs', './site/lyrics-samples.mjs'];

export const origin = 'https://music-software-development.com';
export const SITE_NAME = 'Music Software Development';

// Historical URLs with verified evidence (docs/SEO-BASELINE.md). Never remove one without new evidence.
export const REDIRECTS = [
  ['/index.html', '/'],
  ['/midi-tutorial.html', '/midi-tutorial/'],
  ['/music-sdk.html', '/music-sdk/'],
  ['/music-data-structures.html', '/music-data-structures/'],
];

export const CSP =
  "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; connect-src 'self'";

// The feedback page alone can connect to the form processor; all other pages retain the original CSP.
export const FEEDBACK_CSP = CSP + ' https://api.web3forms.com';

const escapeAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const stripTags = (s) => String(s).replace(/<[^>]+>/g, '');

/** Loads every page module in site/pages. Adding a page never requires editing a shared list. */
export async function loadPages() {
  const dir = new URL('./site/pages/', import.meta.url);
  const files = (await readdir(dir)).filter((f) => f.endsWith('.mjs')).sort();
  const pages = [];
  for (const file of files) {
    const page = (await import(pathToFileURL(new URL(file, dir).pathname).href)).default;
    for (const key of ['path', 'kind', 'title', 'description', 'content']) {
      if (typeof page[key] !== 'string' || !page[key]) throw new Error(`${file}: missing ${key}`);
    }
    if (!['home', 'hub', 'guide', 'tool', 'page'].includes(page.kind)) throw new Error(`${file}: unknown kind ${page.kind}`);
    pages.push({ ...page, file });
  }
  const byPath = new Map();
  for (const page of pages) {
    if (byPath.has(page.path)) throw new Error(`Duplicate page path ${page.path} (${page.file} and ${byPath.get(page.path).file})`);
    byPath.set(page.path, page);
  }
  for (const page of pages) {
    for (const rel of page.related ?? []) if (!byPath.has(rel)) throw new Error(`${page.file}: related path ${rel} does not exist`);
  }
  return pages.sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9) || a.path.localeCompare(b.path));
}

// `level` is the card heading level: 3 under a section heading (home page), 2 directly under the page's h1 (WCAG heading order).
const card = (page, level = 3) =>
  '<article class="card"' + (page.card.anchor ? ' id="' + page.card.anchor + '"' : '') + `><h${level}><a href="` + page.path + '">' +
  page.card.name + `</a></h${level}><p>` + page.card.summary + '</p></article>';

export const cards = (pages, kind, level = 3) =>
  '<div class="grid">' +
  pages
    .filter((p) => p.kind === kind && p.card)
    .sort((a, b) => (a.card.rank ?? 1e9) - (b.card.rank ?? 1e9) || a.path.localeCompare(b.path))
    .map((p) => card(p, level))
    .join('') +
  '</div>';

const sectionOf = (page) =>
  page.kind === 'tool' ? { name: 'Tools', path: '/tools/' } : page.kind === 'guide' ? { name: 'Guides', path: '/guides/' } : null;

function breadcrumbTrail(page) {
  if (page.kind === 'home' || page.path === '/404.html') return [];
  const trail = [{ name: 'Home', path: '/' }];
  const section = sectionOf(page);
  if (section) trail.push(section);
  trail.push({ name: page.card?.name ?? page.title, path: page.path });
  return trail;
}

/** The site name follows the title only while both fit in 60 characters, so search results do not cut the title off. */
export function documentTitle(title) {
  const full = title + ' | ' + SITE_NAME;
  return full.length <= 60 ? full : title;
}

function structuredData(page) {
  const url = origin + page.path;
  const publisher = { '@type': 'Organization', name: SITE_NAME, url: origin + '/' };
  const blocks = [];
  if (page.kind === 'home') {
    blocks.push({ '@context': 'https://schema.org', '@type': 'WebSite', name: SITE_NAME, url: origin + '/', description: page.description });
  } else if (page.kind === 'guide' || page.article) {
    // `article`: a page listed with the tools that has no script to run, such as the test-file downloads.
    blocks.push({
      '@context': 'https://schema.org',
      '@type': 'TechArticle',
      headline: page.card?.name ?? page.title,
      description: page.description,
      url,
      mainEntityOfPage: url,
      ...(page.updated ? { dateModified: page.updated } : {}),
      inLanguage: 'en',
      author: publisher,
      publisher,
    });
  } else if (page.kind === 'tool') {
    blocks.push({
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: page.card?.name ?? page.title,
      description: page.description,
      url,
      applicationCategory: 'MultimediaApplication',
      operatingSystem: 'Any',
      browserRequirements: 'Requires JavaScript. Files are processed locally in the browser.',
      isAccessibleForFree: true,
      ...(page.features?.length ? { featureList: page.features } : {}),
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      publisher,
    });
  }
  const trail = breadcrumbTrail(page);
  if (trail.length > 1) {
    blocks.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: trail.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: stripTags(t.name), item: origin + t.path })),
    });
  }
  // JSON-LD is data, not script: it is not executed, so the CSP's script rules do not apply to it.
  return blocks.map((b) => '<script type="application/ld+json">' + JSON.stringify(b).replace(/</g, '\\u003c') + '</script>').join('');
}

const IMPORT_RE = /(?:^|[;\n])\s*(?:import|export)\s+(?:[^'";]*?\sfrom\s*)?['"](\.{1,2}\/[^'"]+)['"]/g;
const graphCache = new Map();
/**
 * Every module a page script imports statically, directly or not, as /assets/ URLs (the entry itself excluded).
 * Emitted as <link rel="modulepreload"> so the browser fetches the whole graph at once instead of level by level.
 */
export function moduleDependencies(entry) {
  if (graphCache.has(entry)) return graphCache.get(entry);
  const seen = new Set();
  const visit = (url) => {
    const file = 'src/' + url.slice('/assets/'.length);
    if (!url.startsWith('/assets/') || !existsSync(file)) return;
    for (const m of readFileSync(file, 'utf8').matchAll(IMPORT_RE)) {
      const dep = posix.normalize(posix.join(posix.dirname(url), m[1]));
      if (dep !== entry && !seen.has(dep) && existsSync('src/' + dep.slice('/assets/'.length))) {
        seen.add(dep);
        visit(dep);
      }
    }
  };
  visit(entry);
  const list = [...seen].sort();
  graphCache.set(entry, list);
  return list;
}

export function renderPage(page, pages, { indexable, usageCounting = false }) {
  const missing = page.path === '/404.html';
  const byPath = new Map(pages.map((p) => [p.path, p]));
  const nav = '<nav aria-label="Main"><a href="/guides/">Guides</a><a href="/tools/">Tools</a><a href="/about/">About</a></nav>';
  const seo = indexable && !missing
    ? '<link rel="canonical" href="' + origin + page.path + '">'
    : '<meta name="robots" content="noindex, nofollow">';
  const social = missing
    ? ''
    : '<meta property="og:type" content="' + (page.kind === 'guide' ? 'article' : 'website') + '"><meta property="og:site_name" content="' + SITE_NAME +
      '"><meta property="og:title" content="' + escapeAttr(page.title) + '"><meta property="og:description" content="' + escapeAttr(page.description) +
      '"><meta property="og:url" content="' + origin + page.path + '">';
  const trail = breadcrumbTrail(page);
  const crumbs = trail.length > 1
    ? '<nav class="breadcrumbs" aria-label="Breadcrumb"><ol>' +
      trail.map((t, i) => '<li>' + (i === trail.length - 1 ? '<span aria-current="page">' + t.name + '</span>' : '<a href="' + t.path + '">' + t.name + '</a>') + '</li>').join('') +
      '</ol></nav>'
    : '';
  const content = page.content
    .replace(/\{\{GUIDE_CARDS( h2)?\}\}/, (m, h2) => cards(pages, 'guide', h2 ? 2 : 3))
    .replace(/\{\{TOOL_CARDS( h2)?\}\}/, (m, h2) => cards(pages, 'tool', h2 ? 2 : 3))
    // Code blocks can scroll sideways; tabindex lets keyboard users reach and scroll them (WCAG 2.1.1, axe
    // scrollable-region-focusable).
    .replace(/<pre(?![^>]*\btabindex=)(\s[^>]*)?>/g, (m, attrs = '') => `<pre tabindex="0"${attrs}>`)
    // Wide tables scroll inside their figure on phones; the figure needs to be reachable by keyboard too.
    .replace(/<figure(?![^>]*\btabindex=)(\s[^>]*)?>(\s*<table)/g, (m, attrs = '', table) => `<figure tabindex="0"${attrs}>${table}`);
  const related = (page.related ?? []).map((p) => byPath.get(p));
  const relatedBlock = related.length
    ? '<aside class="related" aria-labelledby="related-heading"><h2 id="related-heading">Related</h2><ul>' +
      related.map((p) => '<li><a href="' + p.path + '">' + (p.card?.name ?? p.title) + '</a>' + (p.card?.summary ? ' — ' + p.card.summary : '') + '</li>').join('') +
      '</ul></aside>'
    : '';
  const scripts = (page.scripts ?? []).map((src) => '<script type="module" src="' + src + '"></script>').join('');
  const preloads = [...new Set((page.scripts ?? []).flatMap(moduleDependencies))].map((href) => '<link rel="modulepreload" href="' + href + '">').join('');
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' +
    documentTitle(page.title) + '</title><meta name="description" content="' + escapeAttr(page.description) + '">' + seo + social +
    '<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/assets/vendor/simple.css"><link rel="stylesheet" href="/assets/style.css">' +
    (page.styles ?? []).map((href) => '<link rel="stylesheet" href="' + href + '">').join('') + preloads + (missing ? '' : structuredData(page)) +
    '</head><body' + (indexable && usageCounting && !missing ? ' data-usage-counting="on"' : '') + '><a class="skip" href="#content">Skip to content</a><header><a href="/">' + SITE_NAME + '</a>' + nav +
    '</header><main id="content">' + crumbs + content + relatedBlock + scripts +
    '</main><footer><a href="/about/">About this project</a> · <a href="/about/#website-feedback">Website feedback</a> · <a href="/tools/">All tools</a> · <a href="/guides/">All guides</a> · Browser tools run on your device.' + (page.footerCredit ?? '') + '</footer></body></html>\n';
}

/**
 * A browser module without its whole-line comments, which are about a fifth of what a tool page downloads. The code
 * itself is not touched. Returns the source unchanged if a template literal may span lines, because a line that looks
 * like a comment could then be text.
 */
export function stripModuleComments(source) {
  const out = source
    .replace(/^[ \t]*\/\*[^]*?\*\/[ \t]*\n/gm, '')
    .replace(/^[ \t]*\/\/.*\n/gm, '')
    .replace(/\n{3,}/g, '\n\n');
  return out.split('\n').some((line) => (line.match(/`/g)?.length ?? 0) % 2) ? source : out;
}

/** CSS without comments or indentation. A comment at the very start is kept: it can carry a licence notice. */
export function stripCss(source) {
  const head = /^\s*\/\*[^]*?\*\//.exec(source)?.[0] ?? '';
  return head + source.slice(head.length).replace(/\/\*[^]*?\*\//g, '').replace(/^\s+/gm, '');
}

/** Lightens the copied assets. Modules a page links to for reading (the parser, the examples) keep their comments. */
async function lightenAssets(outDir, pages) {
  const readable = new Set(pages.flatMap((p) => [...p.content.matchAll(/<a [^>]*href="\/assets\/([^"#]+)"/g)].map((m) => m[1])));
  for (const entry of await readdir(outDir + '/assets', { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = posix.join(entry.parentPath, entry.name);
    const name = posix.relative(outDir + '/assets', file);
    if (name.startsWith('examples/') || readable.has(name)) continue;
    const strip = name.endsWith('.mjs') ? stripModuleComments : name.endsWith('.css') ? stripCss : null;
    if (strip) await writeFile(file, strip(readFileSync(file, 'utf8')));
  }
}

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

/**
 * Builds the site into outDir.
 * indexable: emit canonicals, sitemap and an allow-all robots.txt (production only, SITE_INDEXING=approved).
 * indexNowKey: also emit /<key>.txt (production only).
 */
export async function build({
  outDir = 'dist',
  indexable = process.env.SITE_INDEXING === 'approved',
  usageCounting = process.env.SITE_USAGE_COUNTING === 'approved',
  indexNowKey,
} = {}) {
  indexNowKey = indexable ? (indexNowKey ?? process.env.INDEXNOW_KEY) : undefined;
  if (indexNowKey !== undefined && !/^[a-zA-Z0-9-]{8,128}$/.test(indexNowKey)) {
    throw new Error('INDEXNOW_KEY must contain 8–128 letters, digits or hyphens.');
  }
  const pages = await loadPages();
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir + '/assets', { recursive: true });
  await cp('src', outDir + '/assets', { recursive: true });
  await lightenAssets(outDir, pages);
  for (const page of pages) {
    const file = page.path.endsWith('.html') ? outDir + page.path : outDir + page.path + 'index.html';
    await mkdir(file.slice(0, file.lastIndexOf('/')), { recursive: true });
    await writeFile(file, renderPage(page, pages, { indexable, usageCounting }));
  }
  // Generated downloads (for example MIDI test files) are produced from code so their bytes are reviewable and tested.
  const downloads = [];
  for (const source of DOWNLOAD_SOURCES) {
    if (!(await exists(new URL(source, import.meta.url)))) continue;
    const list = (await import(new URL(source, import.meta.url).href)).default;
    await mkdir(outDir + '/downloads', { recursive: true });
    for (const item of list) {
      if (!/^[a-z0-9-]+\.(mid|zip|txt|musicxml|mxl)$/.test(item.file)) throw new Error(`Bad download file name ${item.file}`);
      if (downloads.includes(item.file)) throw new Error(`Duplicate download ${item.file}`);
      await writeFile(outDir + '/downloads/' + item.file, item.bytes);
      downloads.push(item.file);
    }
  }
  const rules = ['/*', '  X-Content-Type-Options: nosniff', '  Referrer-Policy: strict-origin-when-cross-origin', '  Content-Security-Policy: ' + CSP];
  if (!indexable) rules.push('  X-Robots-Tag: noindex, nofollow');
  // Production (the custom domain) stays indexable. Every pages.dev address is not production: the project alias,
  // each deployment's own address (<hash>.<project>.pages.dev) and branch aliases (<branch>.<project>.pages.dev).
  else rules.push('https://:project.pages.dev/*', '  X-Robots-Tag: noindex, nofollow', 'https://:version.:project.pages.dev/*', '  X-Robots-Tag: noindex, nofollow');
  rules.push('/about/', '  ! Content-Security-Policy', '  Content-Security-Policy: ' + FEEDBACK_CSP);
  rules.push('/downloads/*', '  Content-Disposition: attachment');
  await writeFile(outDir + '/_headers', rules.join('\n') + '\n');
  await writeFile(outDir + '/_redirects', REDIRECTS.map(([from, to]) => `${from} ${to} 301`).join('\n') + '\n');
  // /favicon.ico for browsers and tools that request it directly instead of reading <link rel="icon"> (avoids a 404 on every page).
  await cp('site/static/favicon.ico', outDir + '/favicon.ico');
  await writeFile(outDir + '/robots.txt', indexable ? 'User-agent: *\nAllow: /\nSitemap: ' + origin + '/sitemap.xml\n' : 'User-agent: *\nDisallow: /\n');
  if (indexable) {
    if (indexNowKey) await writeFile(outDir + '/' + indexNowKey + '.txt', indexNowKey);
    const urls = pages
      .filter((p) => p.path !== '/404.html')
      .map((p) => '<url><loc>' + origin + p.path + '</loc>' + (p.updated ? '<lastmod>' + p.updated + '</lastmod>' : '') + '</url>');
    await writeFile(outDir + '/sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + urls.join('') + '</urlset>\n');
  }
  console.log('Built ' + pages.length + ' pages and ' + downloads.length + ' downloads (' + (indexable ? 'indexable' : 'noindex') + ').');
  return { pages, downloads };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await build();
