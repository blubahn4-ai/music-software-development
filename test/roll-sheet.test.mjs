import assert from 'node:assert/strict';
import test from 'node:test';
import demos from '../site/demo-songs.mjs';
import downloads from '../site/downloads.mjs';
import { channelBytes, parseSmf, tempoMeta, timeSignatureMeta, writeSmf } from '../src/lib/smf.mjs';
import { notesToCsv } from '../src/tools/midi-file-analyzer.mjs';
import { layoutSheet, pageToSvg, sheetBars } from '../src/tools/roll-sheet.mjs';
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
