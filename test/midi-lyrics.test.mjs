import assert from 'node:assert/strict';
import test from 'node:test';
import samples from '../site/lyrics-samples.mjs';
import { parseSmf, textMeta, writeSmf, metaBytes, tempoMeta } from '../src/lib/smf.mjs';
import { ENCODINGS, extractLyrics, lineAt, lrcTime, srtTime, toLrc, toSrt, toText } from '../src/tools/lyrics-core.mjs';

const read = (file) => extractLyrics(parseSmf(samples.find((s) => s.file === file).bytes));
/** One track at 120 BPM, one event per quarter note (0.5 s), starting at tick 0. */
const song = (type, texts, name = '') => parseSmf(writeSmf({ format: 0, tracks: [[
  { tick: 0, bytes: tempoMeta(120) }, { tick: 0, bytes: textMeta(0x03, name) },
  ...texts.map((t, i) => ({ tick: i * 480, bytes: typeof t === 'string' ? textMeta(type, t) : metaBytes(type, t) })),
]] }));

test('karaoke sample: lines, verses, times and title', () => {
  const r = read('lyrics-karaoke-sample.mid');
  assert.deepEqual(r.titles, ['Karaoke format example']);
  assert.deepEqual(r.lines.map((l) => l.text), ['This line starts a verse', 'Each syllable has a time', 'The slash starts a line', 'The backslash starts a verse', 'This is the last line']);
  // 28 syllables, one per beat from beat 2, at 120 BPM: syllables 1, 6, 13, 18 and 24 start the lines.
  assert.deepEqual(r.lines.map((l) => l.start), [0.5, 3, 6.5, 9, 12]);
  assert.deepEqual(r.lines.map((l) => l.verse), [false, false, false, true, false]);
  assert.equal(r.guessed, false);
  assert.equal(toLrc(r).split('\n')[2], '[00:03.00]Each syllable has a time');
  assert.equal(toLrc(r, { words: true }).split('\n')[2], '[00:03.00]<00:03.00>Each <00:03.50>syl<00:04.00>la<00:04.50>ble <00:05.00>has <00:05.50>a <00:06.00>time');
  assert.ok(toSrt(r).startsWith('1\n00:00:00,500 --> 00:00:03,000\nThis line starts a verse\n\n2\n'));
  assert.ok(toText(r).includes('The slash starts a line\n\nThe backslash'));
});

test('notation sample: hyphens join, spaces are added and lines are guessed', () => {
  const r = read('lyrics-notation-sample.mid');
  assert.equal(r.guessed, true);
  assert.equal(r.lines.map((l) => l.text).join(' '), 'Words from a notation program have no line marks so the tool guesses them');
  assert.ok(r.lines.every((l) => l.text.length <= 40));
});

test('the rarer of the two slashes is the verse break, whichever it is', () => {
  const swapped = extractLyrics(song(0x01, ['/a ', '\\b ', '\\c ', '/d '], 'Words'));
  assert.deepEqual(swapped.lines.map((l) => [l.text, l.verse]), [['a', false], ['b', false], ['c', false], ['d', true]]);
  const only = extractLyrics(song(0x01, ['\\a ', '\\b ', '\\c '], 'Words'));
  assert.ok(only.lines.every((l) => !l.verse), 'one kind of mark: lines only');
});

test('lyric events: CR and LF end lines, doubled marks start a verse, slashes stay text', () => {
  const r = extractLyrics(song(0x05, ['one ', 'two\r', 'and/or ', 'three\r\n', '\r\n', 'four']));
  assert.deepEqual(r.lines.map((l) => [l.text, l.verse]), [['one two', false], ['and/or three', false], ['four', true]]);
});

test('remarks are not lyrics, and a file without words gives none', () => {
  assert.deepEqual(extractLyrics(song(0x01, ['Sequenced by me', 'Version 2'])).lines, []);
  assert.deepEqual(extractLyrics(parseSmf(writeSmf({ format: 0, tracks: [[]] }))).lines, []);
  assert.deepEqual(extractLyrics(song(0x05, [' ', '\r'])).lines, []);
});

test('text encodings: a chosen one is applied, and scripts without spaces get none', () => {
  const cyrillic = [0xcf, 0xf0, 0xe8, 0xe2, 0xe5, 0xf2]; // "Привет" in Windows-1251
  assert.equal(extractLyrics(song(0x05, [cyrillic]), { encoding: 'windows-1251' }).lines[0].text, 'Привет');
  assert.equal(extractLyrics(song(0x05, [[0x83, 0x65], [0x83, 0x58], [0x83, 0x67]]), { encoding: 'shift_jis' }).lines[0].text, 'テスト');
  for (const [id] of ENCODINGS.slice(1)) assert.doesNotThrow(() => new TextDecoder(id), id);
});

test('format 2: the first pattern is read with its own tempo', () => {
  const file = parseSmf(writeSmf({ format: 2, tracks: [
    [{ tick: 0, bytes: tempoMeta(60) }, { tick: 480, bytes: textMeta(0x05, 'slow') }],
    [{ tick: 0, bytes: tempoMeta(240) }, { tick: 480, bytes: textMeta(0x05, 'fast') }],
  ] }));
  assert.deepEqual(extractLyrics(file).lines.map((l) => [l.text, l.start]), [['slow', 1]]);
});

test('times round without overflowing, and lineAt finds the current line', () => {
  assert.equal(lrcTime(59.999), '01:00.00');
  assert.equal(lrcTime(6000), '100:00.00');
  assert.equal(srtTime(3599.9996), '01:00:00,000');
  const lines = [{ start: 1 }, { start: 2 }];
  assert.deepEqual([0, 1, 1.9, 2, 9].map((t) => lineAt(lines, t)), [-1, 0, 0, 1, 1]);
});
