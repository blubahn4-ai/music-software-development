import assert from 'node:assert/strict';
import test from 'node:test';
import { denseFile, hostileSmpteFile, lateNoteFile, lateSmpteFile, tinyBarsFile } from '../scripts/fixtures.mjs';
import demos from '../site/demo-songs.mjs';
import downloads from '../site/downloads.mjs';
import { writeStoredZip } from '../src/lib/zip.mjs';
import { buildCoverIndex } from '../src/tools/player-core.mjs';
import { channelBytes, parseSmf, tempoMeta, timeSignatureMeta, writeSmf } from '../src/lib/smf.mjs';
import { notesToCsv } from '../src/tools/midi-file-analyzer.mjs';
import { MAX_PAGES, MAX_PAGE_NOTES, SheetLimitError, barGrid, layoutSheet, pageToSvg, sheetBars } from '../src/tools/roll-sheet.mjs';
import { prepareSong } from '../src/tools/song-core.mjs';
import { oscillatorCode } from '../src/tools/osc-code.mjs';

const note = (start, length, pitch, channel = 0) => [{ tick: start, bytes: channelBytes('noteOn', channel, pitch, 90) }, { tick: start + length, bytes: channelBytes('noteOff', channel, pitch, 0) }];
const make = (events) => prepareSong(writeSmf({ format: 0, division: 480, tracks: [[{ tick: 0, bytes: tempoMeta(120) }, ...events]] }));
const noteShapes = (page) => page.shapes.filter((s) => s.fill === '#444444' && s.text === undefined);
const labels = (page) => page.shapes.filter((s) => s.text !== undefined).map((s) => s.text);

test('bars follow time signature changes and stop at the last note', () => {
  const song = make([{ tick: 0, bytes: timeSignatureMeta(3, 4) }, { tick: 1440, bytes: timeSignatureMeta(4, 4) }, ...note(0, 480, 60), ...note(1440, 1920, 64)]);
  assert.deepEqual(sheetBars(song).map((b) => [b.label, b.tick, b.end, b.beats.length]), [['1', 0, 1440, 2], ['2', 1440, 3360, 3]]);
});

test('a note that ends on a bar line adds no empty bar, and one across a row is drawn in both rows', () => {
  const song = make([...note(0, 1920, 60), ...note(1920, 3840, 62)]);
  const sheet = layoutSheet(song, { barsPerRow: 2, rowsPerPage: 2, colour: false });
  assert.equal(sheet.pages.length, 1);
  assert.equal(noteShapes(sheet.pages[0]).length, 3, 'three bars: the second note continues in row 2');
  assert.equal(labels(sheet.pages[0]).filter((t) => t === 'D4').length, 1, 'named only where it starts');
});

test('horizontal position and width are proportional to ticks', () => {
  const [a, b] = noteShapes(layoutSheet(make([...note(0, 480, 60), ...note(960, 960, 60)]), { barsPerRow: 1, rowsPerPage: 1, colour: false }).pages[0]);
  const usable = 1120 - 36 - 70; // page width less margins and the keyboard
  assert.ok(Math.abs(b.x - a.x - usable / 2) < 1e-6);
  assert.ok(Math.abs(a.w + 1 - usable / 4) < 1e-6 && Math.abs(b.w + 1 - usable / 2) < 1e-6);
});

test('drums are left out unless asked for', () => {
  const song = make([...note(0, 480, 60), ...note(0, 480, 36, 9)]);
  assert.equal(layoutSheet(song).notes, 1);
  assert.equal(layoutSheet(song, { drums: true }).notes, 2);
});

test('every shape of every demo and test file stays on its page, in both orientations', () => {
  for (const d of [...demos, ...downloads]) {
    const song = prepareSong(d.bytes);
    if (!song.notes.length) continue;
    for (const orientation of ['landscape', 'portrait']) for (const barsPerRow of [1, 16]) {
      const sheet = layoutSheet(song, { orientation, barsPerRow, drums: true, title: d.file });
      assert.ok(sheet.pages.length > 0);
      for (const page of sheet.pages) for (const s of page.shapes) {
        const ok = Object.values(s).every((v) => typeof v !== 'number' || Number.isFinite(v)) && s.x >= 0 && s.y >= 0 && s.x + (s.w ?? 0) <= sheet.width + 0.01 && s.y + (s.h ?? 0) <= sheet.height + 0.01;
        assert.ok(ok, `${d.file} ${JSON.stringify(s)}`);
      }
    }
  }
});

test('svg text is escaped', () => {
  const svg = pageToSvg(layoutSheet(make(note(0, 480, 60)), { title: 'a<b & "c"\u0001' }), 0);
  assert.ok(svg.includes('a&lt;b &amp; &quot;c&quot;</text>'));
});

test('notes CSV: one row per note with tempo applied', () => {
  const smf = parseSmf(writeSmf({ format: 0, division: 480, tracks: [[{ tick: 0, bytes: tempoMeta(120) }, { tick: 480, bytes: tempoMeta(60) }, ...note(0, 960, 61)]] }));
  assert.equal(notesToCsv(smf), 'Track,Channel,Note,MIDI number,Velocity,Start (s),Duration (s),Start tick,Duration (ticks)\r\n1,1,C#4,61,90,0.000,1.500,0,960\r\n');
});

test('oscillator code is valid JavaScript for every setting', () => {
  for (const s of [{}, { type: 'square', frequency: 55, detune: -100, level: 0.2 }]) assert.doesNotThrow(() => new Function(`return ${oscillatorCode(s)}`));
  assert.ok(!oscillatorCode().includes('detune') && oscillatorCode({ detune: 7 }).includes('osc.detune.value = 7;'));
});

// ---------------------------------------------------------------- nothing is dropped without saying so

/** Rectangles drawn for notes on the whole sheet, and shapes with a position or size that is not a number. */
const drawn = (sheet) => sheet.pages.reduce((sum, p) => sum + noteShapes(p).length, 0);
const broken = (sheet) => sheet.pages.flatMap((p) => p.shapes).filter((s) => Object.values(s).some((v) => typeof v === 'number' && !Number.isFinite(v))).length;
const plain = { colour: false };

test('a note past bar 10,000 is drawn, and the count matches the pages', () => {
  const sheet = layoutSheet(prepareSong(lateNoteFile(10500)), plain);
  assert.deepEqual([sheet.notes, drawn(sheet), sheet.pages.length, sheet.pages.at(-1).bars], [2, 2, 875, ['10489', '10500']]);
  assert.equal(noteShapes(sheet.pages.at(-1)).length, 1);
});

test('SMPTE time: a very late note is drawn, and an endless file is refused at once', () => {
  const sheet = layoutSheet(prepareSong(lateSmpteFile(30000)), plain);
  assert.deepEqual([sheet.notes, drawn(sheet), sheet.pages.length, sheet.pages.at(-1).bars], [2, 2, 1251, ['500:00', '500:00']]);
  const started = performance.now();
  const song = prepareSong(hostileSmpteFile());
  assert.equal(barGrid(song).total, 134_217_721);
  assert.throws(() => layoutSheet(song, plain), (e) => e instanceof SheetLimitError && /11,184,811 pages\. At most 10,000/.test(e.message));
  assert.ok(performance.now() - started < 5000);
  const end = layoutSheet(song, { ...plain, from: 134_217_720 });
  assert.deepEqual([end.notes, drawn(end), end.pages.length], [1, 1, 1], 'a range still shows the end');
});

test('a sheet holds MAX_PAGES pages and not one more', () => {
  assert.equal(layoutSheet(prepareSong(lateNoteFile(MAX_PAGES)), { barsPerRow: 1, rowsPerPage: 1 }).pages.length, MAX_PAGES);
  assert.throws(() => layoutSheet(prepareSong(lateNoteFile(MAX_PAGES + 1)), { barsPerRow: 1, rowsPerPage: 1 }), SheetLimitError);
});

test('a page with too many notes is refused, not thinned out', () => {
  const song = prepareSong(denseFile(MAX_PAGE_NOTES + 1920, 1920));
  const full = layoutSheet(song, { ...plain, barsPerRow: 16, rowsPerPage: 1 });
  assert.throws(() => full.pages[0].shapes, (e) => e instanceof SheetLimitError && /21,920 notes/.test(e.message));
  const split = layoutSheet(song, { ...plain, barsPerRow: 2, rowsPerPage: 1 });
  assert.equal(drawn(split), split.notes);
});

test('large file: 100,000 notes are all drawn, once each', () => {
  const sheet = layoutSheet(prepareSong(denseFile(100_000, 64)), plain);
  assert.deepEqual([sheet.notes, drawn(sheet)], [100_000, 100_000]);
});

test('a range draws the notes that sound in it and counts only those', () => {
  const song = make([...note(0, 480, 60), ...note(1920, 3840, 62), ...note(5760, 480, 64), ...note(5760, 480, 36, 9)]);
  const sheet = layoutSheet(song, { ...plain, from: 3, to: 4, barsPerRow: 1 });
  assert.deepEqual([sheet.notes, sheet.drums, sheet.bars, sheet.pages.length], [2, 1, [3, 4], 1]);
  assert.equal(drawn(sheet), 2, 'the held note from bar 2 and the one in bar 4');
  assert.deepEqual(sheet.pages[0].bars, ['3', '4']);
  assert.deepEqual(layoutSheet(song, { from: 9, to: 2 }).bars, [4, 4], 'out of order or past the end: one bar inside the song');
});

test('a note of no length at the very end is drawn', () => {
  const sheet = layoutSheet(make([...note(0, 1920, 60), ...note(1920, 0, 62)]), plain);
  assert.deepEqual([sheet.notes, drawn(sheet)], [2, 2]);
});

test('bars shorter than a tick, and a time signature change on every tick, give finite shapes', () => {
  const tiny = layoutSheet(prepareSong(tinyBarsFile()), { ...plain, barsPerRow: 16, rowsPerPage: 1 });
  assert.deepEqual([tiny.pages.length, tiny.notes, broken(tiny)], [16, 2, 0]);
  assert.equal(drawn(tiny), 16, 'each note crosses eight rows of 16 bars');
  const changes = Array.from({ length: 400 }, (_, i) => ({ tick: i, bytes: timeSignatureMeta(255 - (i % 200), 2 ** (i % 8)) }));
  const wild = layoutSheet(make([...changes, ...note(0, 400, 60)]), plain);
  assert.deepEqual([sheetBars(make([...changes, ...note(0, 400, 60)])).length, broken(wild)], [400, 0]);
});

test('files with many days-long notes open quickly, with the same index as before', () => {
  const notes = Array.from({ length: 300 }, (_, i) => ({ start: i, end: i % 7 ? i + 2 : 4_000_000 }));
  const started = performance.now();
  const { cover } = buildCoverIndex(notes);
  assert.ok(performance.now() - started < 1000);
  for (const t of [0, 1, 6, 299, 3_999_999]) assert.equal(cover[t], notes.findIndex((n) => Math.floor(n.start) <= t && Math.floor(n.end) >= t));
});

test('a ZIP that the format cannot hold is refused', () => {
  assert.throws(() => writeStoredZip(new Array(65535).fill(['a', ''])), /at most 65,534 files/);
});
