// Read-only browser check for music-software-development.com, written for WebKit (Safari's engine) in GitHub Actions.
//
//   node scripts/browser-check.mjs dist                                  serve a local build (with its CSP) and test it
//   node scripts/browser-check.mjs https://music-software-development.com   test production (GET requests only)
//   BROWSER=chromium node scripts/browser-check.mjs dist                 same checks in another engine
//
// Needs the `playwright` and `axe-core` packages (installed in CI with --no-save). Nothing is submitted anywhere:
// pages are loaded, built-in samples are opened and files are downloaded to a temporary folder. Usage beacons are
// sent with X-Usage-Test: 1 so they are stored as synthetic, never as visitors. Exit code 1 if any check fails.
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, readdirSync, appendFileSync, mkdirSync } from 'node:fs';
import { join, extname, relative } from 'node:path';
import { createRequire } from 'node:module';
import { inflateSync } from 'node:zlib';
import { extractNotes, parseSmf, writeSmf } from '../src/lib/smf.mjs';
import { MIDI_TOOLS } from '../src/tools/handoff.mjs';
import { listZip } from '../src/lib/zip.mjs';
import { bentNoteFile, denseFile, hostileSmpteFile, karaokeFile, lateNoteFile, lateSmpteFile, patternLyricsFile, twoHeldNotesFile } from './fixtures.mjs';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
// AXE=off skips axe for a quick local run where axe-core is not installed; CI always runs it.
const axeSource = process.env.AXE === 'off' ? 'window.axe = { run: async () => ({ violations: [] }) };' : readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const engineName = process.env.BROWSER || 'webkit';
const engine = playwright[engineName];
const target = process.argv[2] || 'dist';
const results = [];
const record = (status, name, info = '') => results.push({ status, name, info: String(info).replace(/\s+/g, ' ').slice(0, 700) });
const ok = (name, pass, info) => record(pass ? 'PASS' : 'FAIL', name, info);
/** Average colour of an 8-bit RGB/RGBA, non-interlaced PNG (Playwright screenshots), as #rrggbb. Diagnostics only. */
function averagePngColour(png) {
  let at = 8, width = 0, height = 0, channels = 4;
  const idat = [];
  while (at < png.length) {
    const len = png.readUInt32BE(at), type = png.toString('ascii', at + 4, at + 8), data = png.subarray(at + 8, at + 8 + len);
    if (type === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); channels = data[9] === 6 ? 4 : 3; }
    if (type === 'IDAT') idat.push(data);
    at += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const out = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const v = raw[y * (stride + 1) + 1 + x];
      const a = x >= channels ? out[y * stride + x - channels] : 0;
      const b = y ? out[(y - 1) * stride + x] : 0;
      const c = x >= channels && y ? out[(y - 1) * stride + x - channels] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      out[y * stride + x] = (v + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter]) & 255;
    }
  }
  const sum = [0, 0, 0];
  for (let i = 0; i < out.length; i += channels) for (let k = 0; k < 3; k++) sum[k] += out[i + k];
  return '#' + sum.map((s) => Math.round(s / (width * height)).toString(16).padStart(2, '0')).join('');
}

const secs = (s) => { const m = /(\d+):(\d+(?:\.\d+)?)/.exec(s ?? ''); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };

// ---------------------------------------------------------------- target: a local build (served with its CSP) or a URL
let base, server, paths;
if (/^https?:\/\//.test(target)) {
  base = target.replace(/\/$/, '');
  const sitemap = await (await fetch(`${base}/sitemap.xml`)).text();
  paths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
} else {
  const root = target;
  const headers = readFileSync(join(root, '_headers'), 'utf8');
  const csp = /Content-Security-Policy: (.+)/.exec(headers)?.[1];
  const types = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css', '.mid': 'audio/midi', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json', '.xml': 'application/xml', '.musicxml': 'application/xml', '.mxl': 'application/octet-stream', '.zip': 'application/zip', '.txt': 'text/plain' };
  server = createServer((req, res) => {
    if (req.url.startsWith('/api/usage')) { req.resume(); res.writeHead(204); return res.end(); }
    let file = join(root, decodeURIComponent(req.url.split('?')[0]));
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', ...(csp ? { 'Content-Security-Policy': csp } : {}) });
    res.end(readFileSync(file));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : e.name === 'index.html' ? [join(dir, e.name)] : []));
  paths = walk(root).map((f) => `/${relative(root, f).replace(/\\/g, '/').replace(/index\.html$/, '')}`).sort();
}

// BROWSER_PATH: use an installed browser binary (for example Google Chrome) instead of Playwright's download.
const browser = await engine.launch(process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : {});
const profiles = [['iPhone 13', playwright.devices['iPhone 13']], ['Desktop 1280', { viewport: { width: 1280, height: 900 } }]];

/**
 * Lyrics of format 2 patterns, and piano-roll exports that are complete or refused. Run at 320, 390 and 1280 px.
 * SHOTS_DIR: also save pictures of the main states there.
 */
async function lyricsAndRollFlows(label, open) {
  const midi = (name, bytes) => ({ name, mimeType: 'audio/midi', buffer: Buffer.from(bytes) });
  const shot = async (page, name, selector) => {
    if (!process.env.SHOTS_DIR) return;
    await page.waitForTimeout(500); // the page may still be scrolling to its result
    await page.$eval(selector, (el) => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 12, behavior: 'instant' }));
    await page.waitForTimeout(200);
    await page.screenshot({ path: join(process.env.SHOTS_DIR, `${name}-${page.viewportSize().width}.png`) });
  };
  const saved = async (page, button) => {
    const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click(button)]);
    return { name: d.suggestedFilename(), bytes: readFileSync(await d.path()) };
  };
  const text = (page, id) => page.textContent(id);
  const shown = (page, id) => page.$eval(id, (el) => el.getClientRects().length > 0);
  const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth <= 0);

  const words = await open('/tools/midi-lyrics/');
  await words.setInputFiles('#mly-file', midi('technical.kar', karaokeFile()));
  await words.waitForSelector('#mly-result:not([hidden])');
  await shot(words, 'lyrics-ordinary', '#mly-status');
  ok(`${label} lyrics .kar: one song, so no pattern list`, !(await shown(words, '#mly-pattern-box')) && /^technical\.kar: 5 lines/.test(await text(words, '#mly-status')), await text(words, '#mly-status'));
  const kar = [];
  for (const format of ['lrc', 'words', 'srt', 'txt']) {
    await words.selectOption('#mly-format', format);
    const file = await saved(words, '#mly-download');
    kar.push(`${file.name}:${file.bytes.toString() === await text(words, '#mly-output') && /First|<00:00\.50>/.test(file.bytes)}`);
  }
  ok(`${label} lyrics .kar: all four formats are saved as shown`, kar.join() === 'technical.lrc:true,technical.lrc:true,technical.srt:true,technical.txt:true', kar.join());

  await words.selectOption('#mly-format', 'lrc');
  await words.setInputFiles('#mly-file', midi('patterns.mid', patternLyricsFile()));
  await words.waitForFunction(() => /^patterns\.mid/.test(document.getElementById('mly-status').textContent));
  const list = await words.$$eval('#mly-pattern option', (o) => o.map((x) => x.textContent + (x.selected ? '*' : '')).join('|'));
  ok(`${label} lyrics format 2: patterns are listed and the first with words is open`, list === 'Pattern 1 of 4 (no lyrics)|Pattern 2 of 4*|Pattern 3 of 4|Pattern 4 of 4 (no lyrics)' && await shown(words, '#mly-pattern'), list);
  ok(`${label} lyrics format 2: pattern 2 uses its own tempo`, (await text(words, '#mly-output')) === '[00:00.25]pattern two lyric events\n', await text(words, '#mly-output'));
  await shot(words, 'lyrics-pattern-selector', '#mly-status');
  await words.selectOption('#mly-source', '1');
  ok(`${label} lyrics format 2: another set of words in the same pattern`, (await text(words, '#mly-output')) === '[00:00.25]pattern two\n[00:00.50]text events\n', await text(words, '#mly-output'));
  await words.click('#mly-copy');
  await words.waitForFunction(() => document.getElementById('mly-copied').textContent);
  await words.focus('#mly-pattern');
  await words.selectOption('#mly-pattern', '2');
  const three = await saved(words, '#mly-download');
  ok(`${label} lyrics format 2: changing pattern resets the track choice, the preview and the download`,
    (await text(words, '#mly-output')) === '[00:01.00]pattern three\n' && three.name === 'patterns-pattern-3.lrc' && three.bytes.toString() === '[00:01.00]pattern three\n'
      && !(await shown(words, '#mly-source-box')) && (await text(words, '#mly-copied')) === '' && /pattern 3 of 4: 1 line /.test(await text(words, '#mly-status')), `${three.name} ${await text(words, '#mly-status')}`);
  await words.selectOption('#mly-pattern', '0');
  ok(`${label} lyrics format 2: a pattern without words shows no old words, and the list stays`,
    !(await shown(words, '#mly-result')) && (await text(words, '#mly-output')) === '' && await shown(words, '#mly-pattern') && /pattern 1 of 4 has no lyrics\. Choose another/.test(await text(words, '#mly-status')), await text(words, '#mly-status'));
  await shot(words, 'lyrics-pattern-without-words', '#mly-status');
  await words.selectOption('#mly-pattern', '1');
  ok(`${label} lyrics format 2: back to pattern 2 starts at its first set of words`, (await text(words, '#mly-output')) === '[00:00.25]pattern two lyric events\n', await text(words, '#mly-output'));
  await words.setInputFiles('#mly-file', midi('notes-only.mid', lateNoteFile(2)));
  await words.waitForFunction(() => /^notes-only\.mid has no lyrics inside/.test(document.getElementById('mly-status').textContent));
  ok(`${label} lyrics: a new file clears the patterns, words and preview of the last one`, !(await shown(words, '#mly-pattern-box')) && !(await shown(words, '#mly-result')) && (await text(words, '#mly-output')) === '');
  await words.setInputFiles('#mly-file', midi('patterns.mid', patternLyricsFile()));
  await words.waitForSelector('#mly-result:not([hidden])');
  await words.setInputFiles('#mly-file', { name: 'broken.mid', mimeType: 'audio/midi', buffer: Buffer.from('this is not a MIDI file') });
  await words.waitForFunction(() => document.getElementById('mly-error').textContent);
  ok(`${label} lyrics: an unreadable file clears the last one too`, !(await shown(words, '#mly-pattern-box')) && !(await shown(words, '#mly-result')) && (await text(words, '#mly-status')) === '', await text(words, '#mly-error'));
  ok(`${label} lyrics flows: no page errors or overflow`, !words.errors.length && await fits(words), words.errors.join(' | '));
  await words.close();

  // The player shows the words of the pattern it plays.
  const player = await open('/tools/midi-player/');
  await player.setInputFiles('#mp-file', midi('patterns.mid', patternLyricsFile()));
  await player.waitForSelector('#mp-ui:not([hidden])');
  const sung = [];
  for (const pattern of ['1', '2', '0']) {
    await player.selectOption('#mp-pattern', pattern);
    await player.waitForFunction((v) => document.getElementById('mp-pattern').value === v && /^Loaded/.test(document.getElementById('mp-status').textContent), pattern);
    await player.waitForTimeout(300);
    sung.push((await shown(player, '#mp-lyrics')) ? (await player.$eval('#mp-lyrics', (el) => [...el.querySelectorAll('#mp-lyric-sung, #mp-lyric-rest, #mp-lyric-next')].map((n) => n.textContent).join(''))).trim() : '-');
  }
  ok(`${label} player lyrics follow the pattern`, sung.join('|') === 'pattern two lyric events|pattern three|-' && !player.errors.length, `${sung.join('|')} ${player.errors.join(' | ')}`);
  await player.close();

  const roll = await open('/tools/printable-piano-roll/');
  const openRoll = async (name, bytes) => {
    await roll.setInputFiles('#ppr-file', midi(name, bytes));
    await roll.waitForFunction((n) => document.getElementById('ppr-status').textContent.startsWith(n), name, { timeout: 60000 });
  };
  const status = () => text(roll, '#ppr-status');
  const range = async (from, to) => { for (const [id, v] of [['#ppr-from', from], ['#ppr-to', to]]) { await roll.fill(id, String(v)); await roll.press(id, 'Tab'); } };
  // Notes are grey when "A colour for each part" is off, and nothing else on the page has that colour.
  const noteCount = (svg) => (String(svg).match(/<rect[^>]*fill="#444444"/g) ?? []).length;
  const zipNotes = (bytes) => ({ files: listZip(new Uint8Array(bytes)).length, notes: noteCount(bytes.toString('latin1')) });
  const printed = () => roll.evaluate(() => {
    let calls = 0;
    window.print = () => { calls++; };
    document.getElementById('ppr-print').click();
    const paper = document.getElementById('ppr-paper');
    const out = { calls, pages: paper?.children.length ?? 0, notes: paper?.querySelectorAll('rect[fill="#444444"]').length ?? 0 };
    window.dispatchEvent(new Event('afterprint'));
    return out;
  });

  await openRoll('late.mid', lateNoteFile(10500));
  await roll.uncheck('#ppr-colour');
  ok(`${label} printable roll: a note in bar 10,500 is counted and laid out`, /^late\.mid: 2 notes on 875 pages\.$/.test(await status()), await status());
  const warning = await text(roll, '#ppr-limit');
  ok(`${label} printable roll: too many pages to print or zip gives a warning and stops both`,
    warning === 'This is 875 pages. At most 100 can be printed at once, and at most 500 saved in one ZIP. Choose more bars per row, or a range: bars 1 to 1,200 fill 100 pages.'
      && await shown(roll, '#ppr-limit') && await roll.isDisabled('#ppr-print') && await roll.isDisabled('#ppr-zip') && await roll.isEnabled('#ppr-png'), warning);
  await shot(roll, 'roll-too-many-pages', '#ppr-status');
  await range(10489, 10500);
  ok(`${label} printable roll: the end of the song by range`, /^late\.mid: 1 of 2 notes on 1 page, bars 10,489 to 10,500 of 10,500\.$/.test(await status()) && !(await shown(roll, '#ppr-limit')), await status());
  const lastSvg = await saved(roll, '#ppr-svg');
  const lastPng = await saved(roll, '#ppr-png');
  const lastZip = await saved(roll, '#ppr-zip');
  const lastPrint = await printed();
  ok(`${label} printable roll: SVG, PNG, ZIP and print of that range hold its one note`,
    lastSvg.name === 'late-bars-10489-10500-page-01.svg' && noteCount(lastSvg.bytes) === 1 && lastPng.bytes.readUInt32BE(16) === 2240 && JSON.stringify(zipNotes(lastZip.bytes)) === '{"files":1,"notes":1}' && JSON.stringify(lastPrint) === '{"calls":1,"pages":1,"notes":1}',
    `${lastSvg.name} ${noteCount(lastSvg.bytes)} ${lastPng.bytes.length} ${JSON.stringify(zipNotes(lastZip.bytes))} ${JSON.stringify(lastPrint)}`);
  await shot(roll, 'roll-range', '#ppr-status');
  await roll.selectOption('#ppr-bars', '16');
  await range(1, 10500);
  const wide = zipNotes((await saved(roll, '#ppr-zip')).bytes);
  ok(`${label} printable roll: 16 bars a row fits the whole song in one ZIP`, /2 notes on 219 pages/.test(await status()) && wide.files === 219 && wide.notes === 2 && await roll.isDisabled('#ppr-print'), `${await status()} ${JSON.stringify(wide)}`);
  await roll.selectOption('#ppr-bars', '4');

  await openRoll('smpte.mid', lateSmpteFile(30000));
  ok(`${label} printable roll: SMPTE file is counted in seconds, and its export is bounded`, /2 notes on 1,251 pages/.test(await status()) && await roll.isDisabled('#ppr-zip') && (await text(roll, '#ppr-from-label')) === 'From second' && /seconds 0 to 2,400 fill 100 pages/.test(await text(roll, '#ppr-limit')), `${await status()} ${await text(roll, '#ppr-limit')}`);
  await range(29998, 30002);
  ok(`${label} printable roll: SMPTE range`, /^smpte\.mid: 1 of 2 notes on 1 page, seconds 29,998 to 30,002 of 30,002\.$/.test(await status()), await status());
  await openRoll('endless.mid', hostileSmpteFile());
  ok(`${label} printable roll: an endless SMPTE file is refused with advice, and nothing old stays`,
    /nothing is drawn yet/.test(await status()) && /11,184,811 pages\. At most 10,000/.test(await text(roll, '#ppr-limit')) && !(await shown(roll, '#ppr-sheet')) && !(await roll.$('#ppr-preview svg')), `${await status()} ${await text(roll, '#ppr-limit')}`);
  await shot(roll, 'roll-refused', '#ppr-status');
  await range(0, 24);
  ok(`${label} printable roll: a range opens an endless file`, /1 of 2 notes on 1 page/.test(await status()) && Boolean(await roll.$('#ppr-preview svg')), await status());

  await openRoll('large.mid', denseFile(50000, 64));
  const large = zipNotes((await saved(roll, '#ppr-zip')).bytes);
  const savedText = await text(roll, '#ppr-saving');
  const largePrint = await printed();
  ok(`${label} printable roll: 50,000 notes, all in the ZIP and all printed`, /50,000 notes on 66 pages/.test(await status()) && large.files === 66 && large.notes === 50000 && largePrint.pages === 66 && largePrint.notes === 50000, `${await status()} ${JSON.stringify(large)} ${JSON.stringify(largePrint)}`);
  ok(`${label} printable roll: the ZIP says what it holds`, savedText === 'Saved large-piano-roll.zip with 66 pages.', savedText);
  await openRoll('solid.mid', denseFile(45000, 1920));
  ok(`${label} printable roll: a page with too many notes is refused, not thinned`, /Page 1 would hold 23,040 notes\. At most 20,000/.test(await text(roll, '#ppr-limit')) && await roll.isDisabled('#ppr-png') && !(await roll.$('#ppr-preview svg')), await text(roll, '#ppr-limit'));
  const refused = await printed();
  ok(`${label} printable roll: such a song is not printed in part`, refused.calls === 0 && refused.pages === 0 && /Nothing was sent to the printer/.test(await text(roll, '#ppr-saving')), `${JSON.stringify(refused)} ${await text(roll, '#ppr-saving')}`);
  // Changing a setting while a ZIP is being made drops the ZIP. The clock is sped up, so that a fast machine pauses after every page too.
  await openRoll('large.mid', denseFile(50000, 64));
  let stray = 0;
  roll.on('download', () => { stray++; });
  await roll.evaluate(() => { let t = 0; performance.now = () => (t += 100); document.getElementById('ppr-zip').click(); document.getElementById('ppr-to').value = '4'; document.getElementById('ppr-to').dispatchEvent(new Event('change')); });
  await roll.waitForTimeout(1500);
  ok(`${label} printable roll: a changed setting drops the ZIP that was being made`, stray === 0 && await roll.isEnabled('#ppr-zip') && (await text(roll, '#ppr-saving')) === '', `${stray} downloads; ${await text(roll, '#ppr-saving')}`);

  await openRoll('patterns.mid', patternLyricsFile());
  await roll.selectOption('#ppr-pattern', '1');
  const pattern = await saved(roll, '#ppr-svg');
  ok(`${label} printable roll: the file name says which pattern`, pattern.name === 'patterns-pattern-2-page-01.svg', pattern.name);
  await roll.click('#ppr-sample');
  await roll.waitForFunction(() => /^demo-bach/.test(document.getElementById('ppr-status').textContent));
  const bach = zipNotes((await saved(roll, '#ppr-zip')).bytes);
  ok(`${label} printable roll: an ordinary song has no warning, and its ZIP is complete`, /^demo-bach-prelude-in-c\.mid: 181 notes on 1 page\.$/.test(await status()) && !(await shown(roll, '#ppr-limit')) && bach.files === 1 && bach.notes >= 181, `${await status()} ${JSON.stringify(bach)}`);
  await shot(roll, 'roll-ordinary', '#ppr-status');
  const labelled = await roll.$$eval('#ppr-options input, #ppr-options select', (els) => els.filter((e) => !e.labels?.length).map((e) => e.id));
  const small = await roll.$$eval('#ppr-options button, #ppr-options select, #ppr-options input[type="number"]', (els) => els.filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < 44).map((e) => e.id));
  ok(`${label} printable roll flows: labels, 44 px controls, no page errors or overflow`, !labelled.length && !small.length && !roll.errors.length && await fits(roll), [...labelled, ...small, ...roll.errors].join(' | '));
  await roll.close();
}

/** The merger, trimmer and instrument changer, and what the player does while it is playing. Run at 320, 390, 768 and 1280 px. */
async function editingAndPlaybackFlows(label, open) {
  const midi = (name, bytes) => ({ name, mimeType: 'audio/midi', buffer: Buffer.from(bytes) });
  const text = (page, id) => page.textContent(id);
  const shown = (page, id) => page.$eval(id, (el) => el.getClientRects().length > 0);
  const saved = async (page, button) => {
    const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click(button)]);
    return { name: d.suggestedFilename(), bytes: new Uint8Array(readFileSync(await d.path())) };
  };
  const shot = async (page, name) => {
    if (!process.env.SHOTS_DIR) return;
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(process.env.SHOTS_DIR, `${name}-${page.viewportSize().width}.png`), fullPage: true });
  };
  /** Labels, 44 px controls, no sideways scrolling, no errors. */
  const sound = async (page, root) => {
    const problems = await page.$$eval(`${root} button, ${root} select, ${root} input`, (els) => els.filter((e) => e.getClientRects().length).flatMap((e) => {
      const box = (e.type === 'checkbox' || e.type === 'radio' ? e.closest('label') : e).getBoundingClientRect();
      const named = e.tagName === 'BUTTON' ? e.textContent.trim() || e.ariaLabel : e.labels?.length || e.ariaLabel;
      return [...(box.height < 44 ? [`${e.id || e.textContent} is ${Math.round(box.height)} px high`] : []), ...(named ? [] : [`${e.id} has no label`])];
    }));
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    return [...problems, ...(wide > 0 ? [`${wide} px too wide`] : []), ...page.errors];
  };

  // Merger.
  const mrg = await open('/tools/midi-merger/');
  await mrg.setInputFiles('#mrg-file', [midi('one <b>.mid', lateNoteFile(2)), midi('not-midi.mid', new TextEncoder().encode('These are words, not notes.')), midi('two.mid', lateNoteFile(3))]);
  await mrg.waitForFunction(() => document.querySelectorAll('#mrg-list li').length === 2);
  ok(`${label} merger: several files at once, and the bad one is named`, /not-midi\.mid: .*It is a text file/.test(await text(mrg, '#mrg-error')) && /^2 files, played in this order/.test(await text(mrg, '#mrg-status')), `${await text(mrg, '#mrg-error')} ${await text(mrg, '#mrg-status')}`);
  await mrg.focus('button[aria-label="Move down one <b>.mid"]');
  await mrg.keyboard.press('Enter');
  const names = await mrg.$$eval('#mrg-list strong', (els) => els.map((e) => e.textContent).join('|'));
  ok(`${label} merger: reorder by keyboard keeps the focus on that file`, names === 'two.mid|one <b>.mid' && /one <b>\.mid$/.test(await mrg.evaluate(() => document.activeElement.ariaLabel)), names);
  await mrg.fill('#mrg-list li:nth-child(2) input', '2');
  await mrg.keyboard.press('Tab');
  await mrg.click('#mrg-run');
  const joined = await saved(mrg, '#mrg-download');
  const starts = await mrg.$$eval('#mrg-lines li', (els) => els.map((e) => e.textContent).join('|'));
  ok(`${label} merger: joined file starts each song on its bar`, starts === '0:00.0  two.mid|0:06.0  one <b>.mid (1 of 2)|0:10.0  one <b>.mid (2 of 2)' && extractNotes(parseSmf(joined.bytes)).map((n) => n.start).join() === '0,4,6,8,10,12', `${starts} ${extractNotes(parseSmf(joined.bytes)).map((n) => n.start)}`);
  await shot(mrg, 'merger');
  await mrg.check('#mrg-layer');
  ok(`${label} merger: a changed choice clears the old result`, !(await shown(mrg, '#mrg-report')) && !(await shown(mrg, '#mrg-join-options')) && await shown(mrg, '#mrg-layer-options'));
  await mrg.click('#mrg-run');
  const layers = extractNotes(parseSmf((await saved(mrg, '#mrg-download')).bytes)).map((n) => `${n.start}:${n.channel}`).join();
  ok(`${label} merger: layered file starts together on separate channels`, layers === '0:0,0:1,2:1,4:0', layers);
  const mrgProblems = await sound(mrg, '#mrg');
  ok(`${label} merger: labels, 44 px controls, no overflow or errors`, !mrgProblems.length, mrgProblems.join(' | '));
  await mrg.click('a.handoff-play');
  await mrg.waitForSelector('#mp-ui:not([hidden])');
  ok(`${label} merger: plays the result in the player`, /merged\.mid: 4 notes/.test(await text(mrg, '#mp-info')), await text(mrg, '#mp-info'));
  await mrg.close();

  // Trimmer.
  const trm = await open('/tools/midi-trimmer/');
  await trm.setInputFiles('#trm-file', midi('late.mid', lateNoteFile(5)));
  await trm.waitForSelector('#trm-options:not([hidden])');
  await trm.fill('#trm-from', '4');
  await trm.press('#trm-from', 'Enter');
  const tail = await saved(trm, '#trm-download');
  ok(`${label} trimmer: bars 4 to 5, with the Enter key`, tail.name === 'late-bars-4-5.mid' && extractNotes(parseSmf(tail.bytes)).map((n) => n.start).join() === '2', `${tail.name} ${await text(trm, '#trm-status')}`);
  await shot(trm, 'trimmer');
  await trm.fill('#trm-from', '9');
  await trm.click('#trm-run');
  ok(`${label} trimmer: a bar past the end is explained and nothing old stays`, (await text(trm, '#trm-error')) === 'The song has 5 bars, so bar 9 is past its end.' && !(await shown(trm, '#trm-report')), await text(trm, '#trm-error'));
  await trm.check('#trm-seconds');
  await trm.click('#trm-fit');
  ok(`${label} trimmer: seconds, fitted to the notes`, (await trm.inputValue('#trm-from')) === '0' && (await trm.inputValue('#trm-to')) === '8.5', `${await trm.inputValue('#trm-from')} ${await trm.inputValue('#trm-to')}`);
  await trm.fill('#trm-every', '2');
  await trm.click('#trm-split');
  const zip = await saved(trm, '#trm-zip');
  ok(`${label} trimmer: pieces of two bars in a ZIP`, zip.name === 'late-pieces.zip' && listZip(zip.bytes).map((e) => e.name).join() === 'late-bars-1-2.mid,late-bars-3-4.mid,late-bars-5-5.mid', listZip(zip.bytes).map((e) => e.name).join());
  // Cuts in seconds are exact, and a note that only the pedal holds starts again at the cut.
  const at = (tick, ...bytes) => ({ tick, bytes });
  const heldFile = writeSmf({ format: 0, division: 480, tracks: [[at(0, 0xb0, 64, 127), at(0, 0x90, 60, 90), at(480, 0x80, 60, 0), at(940, 0x91, 62, 90), at(1440, 0x81, 62, 0), at(1440, 0xb0, 64, 0), at(2400, 0x90, 72, 90), at(2880, 0x80, 72, 0)]] });
  await trm.setInputFiles('#trm-file', midi('held.mid', heldFile));
  await trm.waitForFunction(() => /^held\.mid/.test(document.getElementById('trm-status').textContent));
  await trm.check('#trm-seconds');
  const exact = async (from, to, held) => {
    await trm.fill('#trm-from', from);
    await trm.fill('#trm-to', to);
    await trm.selectOption('#trm-held', held);
    await trm.click('#trm-run');
    return extractNotes(parseSmf((await saved(trm, '#trm-download')).bytes)).map((n) => `${n.pitch}:${n.startTick}-${n.endTick}`).sort().join();
  };
  const cuts = [await exact('0', '1', 'restart'), await exact('1', '2', 'drop'), await exact('0.75', '1.25', 'restart')].join(' | ');
  ok(`${label} trimmer: seconds are exact, and pedal-held notes restart`, cuts === '60:0-480,62:940-960 |  | 60:0-480,62:220-480', cuts);
  const trmProblems = await sound(trm, '#trm');
  ok(`${label} trimmer: labels, 44 px controls, no overflow or errors`, !trmProblems.length, trmProblems.join(' | '));
  await trm.setInputFiles('#trm-file', midi('seconds.mid', lateSmpteFile(3)));
  await trm.waitForFunction(() => /^seconds\.mid/.test(document.getElementById('trm-status').textContent));
  ok(`${label} trimmer: a file without bars offers seconds only`, await trm.isDisabled('#trm-bars') && await trm.isChecked('#trm-seconds') && !(await shown(trm, '#trm-split-box')));
  await trm.close();

  // Instrument changer.
  const ins = await open('/tools/midi-instrument-changer/');
  await ins.click('#ins-sample');
  await ins.waitForSelector('#ins-options:not([hidden])');
  await ins.click('#ins-run');
  ok(`${label} instruments: nothing chosen is explained`, /^Nothing is changed yet/.test(await text(ins, '#ins-error')), await text(ins, '#ins-error'));
  await ins.selectOption('#ins-0-73', '40');
  await ins.selectOption('#ins-to-2', { value: '4' });
  await ins.click('#ins-run');
  const changed = parseSmf((await saved(ins, '#ins-download')).bytes);
  const programs = changed.tracks.flatMap((t) => t.events.filter((e) => e.type === 'programChange').map((e) => `${e.channel}:${e.program}`)).join();
  ok(`${label} instruments: violin for the flute, and the bass on channel 5`, programs === '0:40,1:48,4:33' && (await ins.$$eval('#ins-lines li', (els) => els.map((e) => e.textContent).join('|'))) === 'Channel 1: Flute → Violin|Channel 3 → channel 5', programs);
  await shot(ins, 'instruments');
  await ins.selectOption('#ins-all', '0');
  ok(`${label} instruments: one choice for all parts leaves the drums alone`, (await ins.$$eval('#ins-parts select[data-from]', (els) => els.map((e) => e.value).join())) === '0,0,0,' && !(await shown(ins, '#ins-report')));
  const banks = writeSmf({ format: 0, division: 480, tracks: [[at(0, 0xb0, 0, 8), at(0, 0xb0, 32, 4), at(0, 0xc0, 10), at(0, 0x90, 60, 90), at(480, 0x80, 60, 0), at(480, 0xc0, 20), at(480, 0x90, 62, 90), at(960, 0x80, 62, 0)]] });
  await ins.setInputFiles('#ins-file', midi('banks.mid', banks));
  await ins.waitForSelector('#ins-0-10');
  await ins.selectOption('#ins-0-10', '40');
  await ins.click('#ins-run');
  const sent = parseSmf((await saved(ins, '#ins-download')).bytes).tracks[0].events.filter((e) => e.type === 'programChange' || e.type === 'controlChange').map((e) => (e.type === 'programChange' ? `program ${e.program}` : `CC${e.controller}=${e.value}`)).join();
  ok(`${label} instruments: an instrument that was not picked keeps its bank`, sent === 'CC0=0,CC32=0,program 40,CC0=8,CC32=4,program 20', sent);
  const insProblems = await sound(ins, '#ins');
  ok(`${label} instruments: labels, 44 px controls, no overflow or errors`, !insProblems.length, insProblems.join(' | '));
  await ins.close();

  // Player: an empty file keeps the open song; speed and mute while playing; pitch bend in the WAV.
  const page = await open('/tools/midi-player/');
  await page.setInputFiles('#mp-file', midi('held.mid', twoHeldNotesFile()));
  await page.waitForSelector('#mp-ui:not([hidden])');
  await page.setInputFiles('#mp-file', midi('nothing.mid', new Uint8Array()));
  await page.waitForFunction(() => document.getElementById('mp-error').textContent);
  ok(`${label} player: an empty file is named and the open song stays`, /^nothing\.mid: This file is empty.*held\.mid is still open below\.$/.test(await text(page, '#mp-error')) && await shown(page, '#mp-ui'), await text(page, '#mp-error'));
  await page.evaluate(() => {
    window.started = [];
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) { window.started.push(Math.round(this.frequency.value)); return start.call(this, when); };
  });
  await page.click('#mp-play');
  await page.waitForTimeout(1500);
  const running = await page.evaluate(() => { const t = document.getElementById('mp-time').textContent; return new Promise((r) => setTimeout(() => r(document.getElementById('mp-time').textContent !== t), 300)); });
  if (!running) record('SKIP', `${label} player: speed and mute while playing`, 'audio clock did not advance in this environment');
  else {
    const jump = await page.evaluate(() => {
      const now = () => { const m = /(\d+):(\d+\.\d)/.exec(document.getElementById('mp-time').textContent); return Number(m[1]) * 60 + Number(m[2]); };
      const before = now();
      const s = document.getElementById('mp-speed');
      s.value = '0.25';
      s.dispatchEvent(new Event('change'));
      return new Promise((r) => setTimeout(() => r([before, now()]), 200));
    });
    ok(`${label} player: a new speed does not move the position`, jump[1] >= jump[0] - 0.05 && jump[1] < jump[0] + 0.5, jump.join(' → '));
    const mute = '#mp-channels li:nth-child(1) button:first-child';
    await page.click(mute);
    await page.waitForTimeout(200);
    await page.evaluate(() => { window.started = []; });
    await page.click(mute);
    await page.waitForTimeout(200);
    const back = await page.evaluate(() => window.started.join());
    ok(`${label} player: unmuting in the middle of a long note brings it back, and no other`, back === '262', back);
  }
  await page.click('#mp-stop');
  await page.setInputFiles('#mp-file', midi('bend.mid', bentNoteFile()));
  await page.waitForFunction(() => /^Loaded bend\.mid/.test(document.getElementById('mp-status').textContent));
  const wav = Buffer.from((await saved(page, '#mp-wav')).bytes);
  const pitch = (from, to) => {
    let crossings = 0, last = 0;
    for (let i = Math.floor(from * 44100); i < to * 44100; i++) { const v = wav.readInt16LE(44 + i * 2); if (last < 0 && v >= 0) crossings++; if (v) last = v; }
    return crossings / (to - from);
  };
  const heard = [pitch(0.2, 0.9), pitch(1.2, 1.9), pitch(2.2, 2.9)];
  ok(`${label} player: A4 bent up an octave and back is heard so in the WAV`, [440, 880, 440].every((hz, i) => Math.abs(heard[i] - hz) < 4), heard.map(Math.round).join(', '));
  ok(`${label} player playback flows: no page errors`, !page.errors.length, page.errors.join(' | '));
  await page.close();
}

/** A browser window for one profile, and a function that opens a page in it and collects the page's errors. */
async function openContext(profile) {
  const context = await browser.newContext({ ...profile, acceptDownloads: true });
  await context.route('**/api/usage', (route) => route.continue({ headers: { ...route.request().headers(), 'x-usage-test': '1' } }));
  await context.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP blocked ${e.violatedDirective} ${e.blockedURI}`)));
  const open = async (path) => {
    const page = await context.newPage();
    page.errors = [];
    page.on('pageerror', (e) => page.errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
    const response = await page.goto(base + path, { waitUntil: 'networkidle' });
    page.status = response?.status();
    return page;
  };
  return { context, open };
}

// The narrowest phones and tablets get the changed flows only; the full run below covers 390 and 1280 px.
{
  const { context, open } = await openContext({ viewport: { width: 768, height: 1024 }, hasTouch: true });
  await editingAndPlaybackFlows('Tablet 768', open);
  await context.close();
}
{
  const { context, open } = await openContext(playwright.devices['iPhone SE']);
  await lyricsAndRollFlows('iPhone SE 320', open);
  await editingAndPlaybackFlows('iPhone SE 320', open);
  await context.close();
}

for (const [label, profile] of profiles) {
  const { context, open } = await openContext(profile);

  // Every page: loads, no script or CSP errors, no sideways scrolling, no axe violations; tools: open their sample.
  for (const path of paths) {
    const page = await open(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await page.evaluate(axeSource);
    // For contrast, include the colours axe measured, so an engine difference can be told apart from a real defect.
    const violations = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.map((v) => {
      const d = v.nodes[0].any?.[0]?.data;
      return `${v.id} ${v.nodes.length}: ${v.nodes[0].target.join(' ')}${d?.fgColor ? ` (fg ${d.fgColor} on bg ${d.bgColor}, ${d.contrastRatio}:1)` : ''}`;
    }));
    let action = '';
    const sample = await page.$('main button[id$="-sample"]:not([disabled])');
    if (sample) { action = ` + ${await sample.getAttribute('id')}`; await sample.click(); await page.waitForTimeout(1200); }
    const errors = [...page.errors]; // before any diagnostic screenshot (Playwright's screenshot style is, correctly, refused by the CSP)
    if (violations.some((v) => v.startsWith('color-contrast'))) {
      // What is really on screen behind the site name, versus what axe computed.
      const facts = await page.evaluate(() => {
        const a = document.querySelector('header > a');
        const r = a.getBoundingClientRect();
        const bg = (el) => getComputedStyle(el).backgroundColor;
        const hex = (rgb) => '#' + (rgb.match(/\d+/g) || []).slice(0, 3).map((n) => Number(n).toString(16).padStart(2, '0')).join('');
        return { box: { x: r.right + 4, y: r.top + window.scrollY, width: 12, height: Math.max(4, r.height) }, body: hex(bg(document.body)), html: bg(document.documentElement) };
      });
      const pixel = await page.screenshot({ clip: facts.box, fullPage: true }).then(averagePngColour, () => null);
      const index = violations.findIndex((v) => v.startsWith('color-contrast'));
      // Known WebKit + axe measurement artifact: axe reports a white (#ffffff) background while the page really
      // renders the body colour there (html is transparent, so the body background fills the canvas). Recorded as a
      // skip with the evidence; any other contrast finding still fails. Chromium's axe runs still check contrast.
      if (engineName === 'webkit' && pixel === facts.body && violations[index].includes('on bg #ffffff')) {
        record('SKIP', `${label} ${path} axe colour contrast`, `axe in WebKit measured a white background; rendered pixels are the page background ${pixel}, so the light text is readable (${violations[index].split(' (')[0]})`);
        violations.splice(index, 1);
      } else {
        violations.push(`(diagnosis: rendered pixels next to the site name ${pixel}; computed body ${facts.body}, html ${facts.html})`);
      }
    }
    const pass = page.status === 200 && !errors.length && overflow <= 0 && !violations.length;
    if (!pass && process.env.SCREENSHOT_DIR) {
      mkdirSync(process.env.SCREENSHOT_DIR, { recursive: true });
      await page.screenshot({ path: join(process.env.SCREENSHOT_DIR, `${label}${path}`.replace(/[^a-z0-9]+/gi, '-') + '.png'), fullPage: false });
    }
    ok(`${label} ${path}${action}`, pass,
      [page.status !== 200 && `HTTP ${page.status}`, errors.join(' | '), overflow > 0 && `overflow ${overflow}px`, violations.join(' ; ')].filter(Boolean).join(' || '));
    await page.close();
  }

  // Player: practice controls. If the engine's audio clock does not run here (no audio device), say so: that is the
  // test machine, not the site.
  const player = await open('/tools/midi-player/');
  ok(`${label} player: Web Audio available`, await player.evaluate(() => typeof (window.AudioContext || window.webkitAudioContext) === 'function'));
  await player.click('#mp-sample');
  await player.waitForSelector('#mp-ui:not([hidden])');
  await player.selectOption('#mp-speed', '1.5');
  await player.selectOption('#mp-transpose', '2');
  await player.uncheck('#mp-snap');
  const seek = (t) => player.evaluate((t) => { const s = document.getElementById('mp-seek'); s.value = String(t); s.dispatchEvent(new Event('input')); s.dispatchEvent(new Event('change')); }, t);
  await seek(0.5); await player.click('#mp-loop-a'); await seek(1.5); await player.click('#mp-loop-b');
  ok(`${label} player: loop set from the marks`, /Loop on: 0:00\.5/.test(await player.textContent('#mp-loop-status')), await player.textContent('#mp-loop-status'));
  await player.click('#mp-play');
  const seen = [];
  for (let i = 0; i < 14; i++) { await player.waitForTimeout(200); seen.push(secs(await player.textContent('#mp-time'))); }
  if (new Set(seen).size <= 1) record('SKIP', `${label} player: loop playback`, `audio clock did not advance in this environment (${seen[0]})`);
  else ok(`${label} player: playback stays inside the loop and wraps`, seen.every((t) => t >= 0.5 && t <= 1.6) && seen.some((t, i) => i && t < seen[i - 1] - 0.2), seen.join(','));
  if ((await player.getAttribute('#mp-play', 'aria-pressed')) === 'true') await player.click('#mp-play');
  const wav = await Promise.all([player.waitForEvent('download', { timeout: 30000 }), player.click('#mp-wav')]).then(([d]) => d.suggestedFilename(), (e) => `none: ${e.message.split('\n')[0]}`);
  ok(`${label} player: WAV download`, /\.wav$/.test(wav), wav);
  await player.click('#mp-hub a[href="/tools/midi-cleanup/"]');
  const handed = await player.waitForSelector('#mcl-options:not([hidden])', { timeout: 10000 }).then(() => true, () => false);
  ok(`${label} hand-off: player → cleanup`, handed, await player.textContent('#mcl-status').catch(() => ''));
  if (handed) {
    await player.click('#mcl-run');
    await player.waitForSelector('#mcl-report:not([hidden])');
    await player.click('a.handoff-play');
    const back = await player.waitForSelector('#mp-ui:not([hidden])', { timeout: 10000 }).then(() => true, () => false);
    ok(`${label} hand-off: cleanup → player`, back && /-clean\.mid/.test(await player.textContent('#mp-status')), await player.textContent('#mp-status'));
  }
  ok(`${label} player flow: no page errors`, !player.errors.length, player.errors.join(' | '));
  await player.close();


  // Player: demo songs, parts mixer, falling-notes view, shortcuts, full screen and touch.
  const demo = await open('/tools/midi-player/');
  await demo.click('button[data-demo="demo-bach-prelude-in-c.mid"]');
  await demo.waitForSelector('#mp-ui:not([hidden])');
  const parts = await demo.$$eval('#mp-channels li strong', (els) => els.map((e) => e.textContent));
  ok(`${label} player demo: two hands as separate parts`, parts.join('|') === 'Right hand|Left hand', parts.join('|'));
  ok(`${label} player demo: opens in the falling-notes view`, (await demo.getAttribute('#mp-view-falling', 'aria-pressed')) === 'true' && /^Falling notes of 181 notes/.test(await demo.getAttribute('#mp-roll', 'aria-label')), await demo.getAttribute('#mp-roll', 'aria-label'));
  // A demo starts on the click that chose it. Everything below is measured from a stopped player at 0:00.
  const playing = await demo.waitForFunction(() => document.getElementById('mp-play').getAttribute('aria-pressed') === 'true', null, { timeout: 5000 }).then(() => true, () => false);
  if (playing || (await demo.evaluate(() => new AudioContext().resume().then(() => true, () => false)))) ok(`${label} player demo: one click plays it`, playing, await demo.textContent('#mp-status'));
  else record('SKIP', `${label} player demo: one click plays it`, 'this environment cannot start audio');
  await demo.click('#mp-stop');
  const painted = () => demo.evaluate(() => {
    const c = document.getElementById('mp-roll');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const colours = new Set();
    for (let i = 0; i < d.length; i += 4 * 97) colours.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
    return colours.size;
  });
  ok(`${label} player demo: falling notes and keyboard are drawn`, (await painted()) > 4, `${await painted()} colours sampled`);
  await demo.click('#mp-channels li:nth-child(2) button:has-text("Solo")');
  ok(`${label} player mixer: solo one hand silences the other`, await demo.$eval('#mp-channels li:nth-child(1)', (li) => li.classList.contains('is-silent')));
  ok(`${label} player mixer: each part has a labelled volume slider`, (await demo.$$('#mp-channels li label.mp-part-volume input[type="range"]')).length === 2);
  await demo.click('h1');
  const key = async (k) => { await demo.keyboard.press(k); await demo.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); };
  await key('v');
  ok(`${label} player shortcut: V switches to the piano roll`, (await demo.getAttribute('#mp-view-roll', 'aria-pressed')) === 'true');
  await key('ArrowRight');
  await key('ArrowRight');
  ok(`${label} player shortcut: → moves forward 5 s`, Math.abs(secs(await demo.textContent('#mp-time')) - 10) < 0.2, await demo.textContent('#mp-time'));
  await key('Shift+ArrowLeft');
  ok(`${label} player shortcut: Shift+← goes to a bar line`, Math.abs(secs(await demo.textContent('#mp-time')) - 7.27) < 0.1, await demo.textContent('#mp-time'));
  await key('[');
  await key('ArrowRight');
  await key(']');
  ok(`${label} player shortcut: [ and ] set a loop`, /^Loop on: 0:07\.3 \(bar 3\)/.test(await demo.textContent('#mp-loop-status')), await demo.textContent('#mp-loop-status'));
  await key('Shift+Period');
  ok(`${label} player shortcut: > speeds up`, (await demo.$eval('#mp-speed', (s) => s.value)) === '1.1');
  await demo.click('#mp-full');
  ok(`${label} player: full screen fills the screen`, await demo.$eval('#mp-stage', (s) => {
    const r = s.getBoundingClientRect();
    return s.classList.contains('is-full') && r.height >= window.innerHeight - 2 && document.getElementById('mp-roll').getBoundingClientRect().height > window.innerHeight * 0.5;
  }), await demo.$eval('#mp-stage', (s) => `${s.className} ${Math.round(s.getBoundingClientRect().height)}/${window.innerHeight}`));
  await demo.click('#mp-full');
  ok(`${label} player: full screen closes again`, await demo.$eval('#mp-stage', (s) => !s.classList.contains('is-full') && !document.documentElement.classList.contains('mp-locked')));
  if (profile.hasTouch) {
    await demo.$eval('#mp-roll', (c) => c.scrollIntoView({ block: 'center' }));
    const box = await demo.$eval('#mp-roll', (c) => { const r = c.getBoundingClientRect(); return { x: r.left + r.width * 0.75, y: r.top + r.height / 2 }; });
    const before = secs(await demo.textContent('#mp-time'));
    await demo.touchscreen.tap(box.x, box.y);
    await demo.waitForTimeout(150);
    const after = secs(await demo.textContent('#mp-time'));
    ok(`${label} player touch: tapping the roll moves the playhead`, after !== before, `${before} → ${after}`);
  }
  await demo.click('button[data-demo="demo-ode-to-joy-band.mid"]');
  await demo.waitForFunction(() => /^Loaded demo-ode-to-joy-band\.mid/.test(document.getElementById('mp-status').textContent));
  const band = await demo.$$eval('#mp-channels li', (lis) => lis.map((li) => li.querySelector('.mp-part-detail').textContent.split(' · ')[0]));
  ok(`${label} player demo: band instruments identified`, band.join('|') === 'Flute|String Ensemble 1|Electric Bass (finger)|Drum kit', band.join('|'));
  await demo.click('#mp-channels li:nth-child(4) button:has-text("Mute")');
  const bandWav = await Promise.all([demo.waitForEvent('download', { timeout: 30000 }), demo.click('#mp-wav')]).then(([d]) => d.suggestedFilename(), (e) => `none: ${e.message.split('\n')[0]}`);
  ok(`${label} player: WAV of the band without drums`, bandWav === 'demo-ode-to-joy-band.wav' && /of 4 part|3 of 4|Saved/.test(await demo.textContent('#mp-wav-status')), `${bandWav}: ${await demo.textContent('#mp-wav-status')}`);
  const overflow = await demo.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(`${label} player: no sideways scrolling with a song loaded`, overflow <= 0, `${overflow}px`);
  const small = await demo.$$eval('#mp button, #mp input[type="range"], #mp select, #mp summary', (els) => els.filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44).map((e) => e.id || e.textContent.trim()).slice(0, 5));
  ok(`${label} player: controls at least 44 px high`, !small.length, small.join(', '));
  await demo.click('#mp-stop');
  await demo.focus('#mp-seek');
  await demo.keyboard.press('ArrowRight');
  await demo.keyboard.press('ArrowRight');
  await demo.waitForTimeout(100);
  ok(`${label} player: arrow keys move the position slider by 1 s`, Math.abs(secs(await demo.textContent('#mp-time')) - 2) < 0.11, await demo.textContent('#mp-time'));
  const words = await open('/tools/midi-player/?example=lyrics-karaoke-sample.mid');
  await words.waitForSelector('#mp-lyrics:not([hidden])');
  await words.focus('#mp-seek');
  for (let i = 0; i < 4; i++) await words.keyboard.press('ArrowRight');
  await words.waitForTimeout(100);
  const sung = await words.$eval('#mp-lyrics', (el) => [...el.querySelectorAll('#mp-lyric-sung, #mp-lyric-rest, #mp-lyric-next')].map((n) => n.textContent).join('|'));
  ok(`${label} player lyrics: words sung so far, the rest and the next line`, sung === 'Each sylla|ble has a time|The slash starts a line', sung);
  ok(`${label} player lyrics: no page errors`, !words.errors.length, words.errors.join(' | '));
  await words.close();
  const deep = await open('/tools/midi-player/?example=demo-fur-elise.mid&view=falling');
  await deep.waitForSelector('#mp-ui:not([hidden])');
  ok(`${label} player deep link: demo in the falling-notes view`, (await deep.getAttribute('#mp-view-falling', 'aria-pressed')) === 'true' && /sustain pedal holds 30 notes/.test(await deep.textContent('#mp-info')), await deep.textContent('#mp-info'));
  ok(`${label} player demo flows: no page errors`, !demo.errors.length && !deep.errors.length, [...demo.errors, ...deep.errors].join(' | '));
  await deep.close();
  await demo.close();

  // New tools: results, downloads and the hand-off from the player.
  const lyricsPage = await open('/tools/midi-lyrics/');
  await lyricsPage.click('button[data-sample="/downloads/lyrics-karaoke-sample.mid"]');
  await lyricsPage.waitForSelector('#mly-result:not([hidden])');
  await lyricsPage.selectOption('#mly-format', 'srt');
  const [srt] = await Promise.all([lyricsPage.waitForEvent('download'), lyricsPage.click('#mly-download')]);
  const srtText = readFileSync(await srt.path(), 'utf8');
  ok(`${label} lyrics: SRT download`, srt.suggestedFilename() === 'lyrics-karaoke-sample.srt' && srtText.startsWith('1\n00:00:00,500 --> 00:00:03,000\nThis line starts a verse\n'), srtText.slice(0, 80));
  ok(`${label} lyrics: no page errors`, !lyricsPage.errors.length, lyricsPage.errors.join(' | '));
  await lyricsPage.close();

  const paper = await open('/tools/printable-piano-roll/');
  await paper.click('#ppr-sample');
  await paper.waitForSelector('#ppr-preview svg');
  await paper.selectOption('#ppr-bars', '2');
  await paper.selectOption('#ppr-rows', '1');
  ok(`${label} printable roll: 12 bars at 2 a row and 1 row a page make 6 pages`, /181 notes on 6 pages/.test(await paper.textContent('#ppr-status')), await paper.textContent('#ppr-status'));
  await paper.click('#ppr-next');
  const [png] = await Promise.all([paper.waitForEvent('download'), paper.click('#ppr-png')]);
  const pngBytes = readFileSync(await png.path());
  ok(`${label} printable roll: PNG of page 2`, png.suggestedFilename() === 'demo-bach-prelude-in-c-page-02.png' && pngBytes.readUInt32BE(16) === 2240 && pngBytes.readUInt32BE(20) === 1584, `${png.suggestedFilename()} ${pngBytes.readUInt32BE(16)}x${pngBytes.readUInt32BE(20)}`);
  const printed = await paper.evaluate(() => { window.print = () => {}; document.getElementById('ppr-print').click(); return document.querySelectorAll('#ppr-paper svg').length; });
  ok(`${label} printable roll: every page goes to the printer`, printed === 6, printed);
  ok(`${label} printable roll: no page errors or overflow`, !paper.errors.length && (await paper.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0, paper.errors.join(' | '));
  await paper.close();

  await lyricsAndRollFlows(label, open);
  await editingAndPlaybackFlows(label, open);

  const osc = await open('/web-audio-synthesizer/');
  await osc.selectOption('#osc-type', 'square');
  await osc.$eval('#osc-frequency', (el) => { el.value = '220'; el.dispatchEvent(new Event('input')); });
  ok(`${label} oscillator: the code follows the controls`, /osc\.type = 'square';[^]*frequency\.value = 220;/.test(await osc.textContent('#osc-code')));
  await osc.click('#osc-play');
  await osc.waitForTimeout(300);
  await osc.click('#osc-play');
  ok(`${label} oscillator: starts and stops without errors`, !osc.errors.length && /Start/.test(await osc.textContent('#osc-play')), osc.errors.join(' | '));
  await osc.close();

  const midiGuide = await open('/midi-files/');
  await midiGuide.click('main a[href="/tools/midi-player/?example=middle-c-one-beat.mid"]');
  await midiGuide.waitForSelector('#mp-ui:not([hidden])');
  ok(`${label} guide: opens the first example in the player`, /middle-c-one-beat\.mid/.test(await midiGuide.textContent('#mp-status')));
  await midiGuide.close();

  const analyzer = await open('/tools/midi-file-analyzer/');
  await analyzer.click('#mfa-sample');
  await analyzer.waitForSelector('#mfa-results:not([hidden])');
  const [notesCsv] = await Promise.all([analyzer.waitForEvent('download'), analyzer.click('#mfa-notes-csv')]);
  const csvRows = readFileSync(await notesCsv.path(), 'utf8').trim().split('\r\n');
  ok(`${label} analyzer: notes CSV has one row per note`, notesCsv.suggestedFilename() === 'sample-song-notes.csv' && csvRows.length === 72, `${csvRows.length} rows`);
  await analyzer.click('#mfa-copy');
  await analyzer.waitForFunction(() => document.getElementById('mfa-copied').textContent);
  ok(`${label} analyzer: copy the summary`, /copied|selected/.test(await analyzer.textContent('#mfa-copied')), await analyzer.textContent('#mfa-copied'));
  await analyzer.click('#mfa-results a.handoff-play');
  await analyzer.waitForSelector('#mp-ui:not([hidden])');
  ok(`${label} analyzer: hands the analyzed sample to the player`, /sample-song\.mid/.test(await analyzer.textContent('#mp-status')));
  await analyzer.close();

  // Stuck note fixer: from the analyzer's check, repair, download a valid file.
  const fixer = await open('/tools/midi-file-analyzer/?example=stuck-notes-sample.mid');
  await fixer.waitForSelector('#mfa-results:not([hidden])');
  await fixer.click('#mfa-stuck a[href="/tools/midi-stuck-note-fixer/"]');
  const received = await fixer.waitForSelector('#snf-found:not([hidden])', { timeout: 10000 }).then(() => true, () => false);
  ok(`${label} fixer: receives the analyzer's file`, received && /3 missing Note Offs/.test(await fixer.textContent('#snf-status')), await fixer.textContent('#snf-status'));
  if (received) {
    await fixer.click('#snf-run');
    await fixer.waitForSelector('#snf-report:not([hidden])');
    const [download] = await Promise.all([fixer.waitForEvent('download'), fixer.click('#snf-download')]);
    const smf = parseSmf(new Uint8Array(readFileSync(await download.path())));
    const notes = extractNotes(smf);
    ok(`${label} fixer: repaired file is valid and every note ends`, download.suggestedFilename() === 'stuck-notes-sample-fixed.mid' && !smf.warnings.length && notes.length === 13 && notes.every((n) => !n.unterminated), `${download.suggestedFilename()}: ${notes.length} notes`);
  }
  ok(`${label} fixer flow: no page errors`, !fixer.errors.length, fixer.errors.join(' | '));
  await fixer.close();

  // Damaged file: one empty track, four stray zero bytes, then a track header cut off after four letters. No notes.
  // The warning has to show when the file is chosen and when another tool hands it over, in every tool that takes one.
  const letters = (t) => [...Buffer.from(t, 'ascii')];
  const head = (tracks) => [...letters('MThd'), 0, 0, 0, 6, 0, 1, 0, tracks, 1, 0xe0];
  const emptyTrack = [...letters('MTrk'), 0, 0, 0, 4, 0, 0xff, 0x2f, 0];
  const damagedFile = { name: 'empty-cut-off.mid', mimeType: 'audio/midi', buffer: Buffer.from([...head(2), ...emptyTrack, 0, 0, 0, 0, ...letters('MTrk')]) };
  const intactFile = { name: 'empty-intact.mid', mimeType: 'audio/midi', buffer: Buffer.from([...head(1), ...emptyTrack]) };
  const FAULT = /is damaged[^]*The file ends inside the header of track 2: it has only 4 of the 8 bytes needed/;
  const visibleNotice = (page) => page.waitForFunction(() => [...document.querySelectorAll('.file-notice')].filter((n) => n.getClientRects().length).map((n) => n.textContent).join(' | '), null, { timeout: 10000 }).then((h) => h.jsonValue(), () => 'no notice');
  // Tools with their own wording above the list of faults (the repair tool, for one) count by the fault itself.
  for (const tool of MIDI_TOOLS) {
    const from = tool.path === '/tools/midi-file-analyzer/' ? '/tools/midi-player/' : '/tools/midi-file-analyzer/';
    const page = await open(from);
    await page.setInputFiles('main input[type="file"]', damagedFile);
    const chosen = await visibleNotice(page);
    await page.click(`.handoff-links a[href="${tool.path}"]`);
    await page.waitForURL(`**${tool.path}`);
    const passed = await visibleNotice(page);
    // On a phone the notice is far below the top of the page, so the page has to scroll to it.
    const onScreen = await page.waitForFunction(() => { const n = [...document.querySelectorAll('.file-notice')].find((x) => x.getClientRects().length); const top = n?.getBoundingClientRect().top; return top >= 0 && top < innerHeight * 0.7; }, null, { timeout: 5000 }).then(() => true, () => false);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(`${label} damaged file handed to ${tool.path}: warning shown`, FAULT.test(chosen) && FAULT.test(passed) && onScreen && wide <= 0 && !page.errors.length, `${onScreen ? '' : 'not on screen: '}${passed}${wide > 0 ? ` || overflow ${wide}px` : ''} ${page.errors.join(' | ')}`);
    if (tool.path === '/tools/midi-compare/') {
      await page.setInputFiles('#cmp-b-file', intactFile);
      await page.waitForFunction(() => /empty-intact/.test(document.getElementById('cmp-b-name').textContent));
      await page.waitForTimeout(300);
      const kept = await visibleNotice(page);
      ok(`${label} damaged file in compare: the warning for file A stays when an intact file B is chosen`, /empty-cut-off\.mid is damaged/.test(kept) && !/empty-intact/.test(kept), kept);
    }
    if (tool.path === '/tools/midi-cleanup/') {
      await page.setInputFiles('#mcl-file', intactFile);
      const cleared = await page.waitForFunction(() => !document.querySelector('.file-notice:not([hidden])'), null, { timeout: 5000 }).then(() => true, () => false);
      await page.setInputFiles('#mcl-file', damagedFile);
      const again = await visibleNotice(page);
      await page.click('#mcl-sample');
      const sampled = await page.waitForFunction(() => /cleanup-sample/.test(document.getElementById('mcl-status').textContent) && !document.querySelector('.file-notice:not([hidden])'), null, { timeout: 5000 }).then(() => true, () => false);
      ok(`${label} damaged file in cleanup: the warning follows the open file`, cleared && FAULT.test(again) && sampled, `cleared by an intact file ${cleared}, shown for a chosen file ${FAULT.test(again)}, cleared by the sample ${sampled}`);
    }
    await page.close();
  }

  // On-screen piano: every key is at least 24 px wide (WCAG 2.2 target size).
  const piano = await open('/tools/chord-identifier/');
  const narrow = await piano.$$eval('.piano button', (keys) => keys.filter((k) => k.getBoundingClientRect().width < 24).length);
  ok(`${label} piano keys at least 24 px wide`, narrow === 0, `${narrow} narrower`);
  await piano.close();
  await context.close();
}
await browser.close();
server?.close();

const counts = { PASS: 0, FAIL: 0, SKIP: 0 };
for (const r of results) { counts[r.status]++; console.log(`${r.status}  ${r.name}${r.info ? `  ${r.info}` : ''}`); }
const line = `${engineName} against ${/^https?:/.test(target) ? base : 'the local build'}: ${counts.PASS} passed, ${counts.FAIL} failed, ${counts.SKIP} skipped`;
console.log(line);
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ${line}\n\n| Result | Check | Details |\n| --- | --- | --- |\n${results.map((r) => `| ${r.status} | ${r.name.replace(/\|/g, '\\|')} | ${r.info.replace(/\|/g, '\\|')} |`).join('\n')}\n`);
}
process.exitCode = counts.FAIL ? 1 : 0;
