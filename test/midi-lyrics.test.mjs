import assert from 'node:assert/strict';
import test from 'node:test';
import { karaokeFile, patternLyricsFile } from '../scripts/fixtures.mjs';
import samples from '../site/lyrics-samples.mjs';
import { parseSmf, textMeta, writeSmf, metaBytes, tempoMeta } from '../src/lib/smf.mjs';
import { ENCODINGS, extractLyrics, lineAt, lrcTime, patternsWithLyrics, srtTime, toLrc, toSrt, toText } from '../src/tools/lyrics-core.mjs';
import { prepareSong } from '../src/tools/song-core.mjs';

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

// ---------------------------------------------------------------- patterns of a format 2 file

const patternFile = parseSmf(patternLyricsFile());

test('format 2: words in a later pattern are found, with that pattern’s own tempo', () => {
  assert.deepEqual(patternsWithLyrics(patternFile), [false, true, true, false]);
  assert.deepEqual(extractLyrics(patternFile).lines, [], 'pattern 1 has only notes');
  const two = extractLyrics(patternFile, { pattern: 1 });
  assert.deepEqual(two.lines.map((l) => [l.text, l.start, l.words.at(-1).time]), [['pattern two lyric events', 0.25, 1]], '240 BPM: a beat is 0.25 s');
  const three = extractLyrics(patternFile, { pattern: 2 });
  assert.deepEqual(three.lines.map((l) => [l.text, l.start, l.words.at(-1).time]), [['pattern three', 1, 2]], '60 BPM: a beat is 1 s');
  assert.equal(toLrc(three), '[00:01.00]pattern three\n');
});

test('format 2: a pattern lists only its own words, under the track number of the file', () => {
  assert.deepEqual(extractLyrics(patternFile, { pattern: 1 }).sources.map((s) => [s.track, s.type, s.count]), [[1, 'lyric', 4], [1, 'text', 2]]);
  assert.deepEqual(extractLyrics(patternFile, { pattern: 1, index: 1 }).lines.map((l) => l.text), ['pattern two', 'text events']);
  assert.deepEqual(extractLyrics(patternFile, { pattern: 2 }).sources.map((s) => [s.track, s.type, s.count]), [[2, 'lyric', 2]]);
  assert.deepEqual(extractLyrics(patternFile, { pattern: 99 }).lines, [], 'past the end: the last pattern');
});

test('format 2: a karaoke mark in the first pattern counts for the words of the others', () => {
  const file = parseSmf(writeSmf({ format: 2, tracks: [
    [{ tick: 0, bytes: textMeta(0x01, '@KMIDI KARAOKE FILE') }],
    [{ tick: 480, bytes: textMeta(0x01, 'plain ') }, { tick: 960, bytes: textMeta(0x01, 'text') }],
  ] }));
  assert.deepEqual(patternsWithLyrics(file), [false, true]);
  assert.equal(extractLyrics(file, { pattern: 1 }).lines[0].text, 'plain text');
});

test('format 2: the player reads the words of the pattern it plays', () => {
  for (const [pattern, text] of [[0, undefined], [1, 'pattern two lyric events'], [2, 'pattern three']]) {
    const song = prepareSong(patternLyricsFile(), { pattern });
    assert.equal(extractLyrics(song.file, { pattern: song.pattern }).lines[0]?.text, text);
  }
  assert.equal(prepareSong(patternLyricsFile(), { pattern: 99 }).pattern, 3);
});

test('technical .kar file in every output format', () => {
  const file = parseSmf(karaokeFile());
  assert.deepEqual(patternsWithLyrics(file), [true], 'format 1 is one song');
  const r = extractLyrics(file, { pattern: 5 });
  assert.equal(toLrc(r), '[ti:Technical karaoke file]\n[00:00.50]First line\n[00:01.50]Second line\n[00:03.00]Third line\n[00:04.00]New verse\n[00:05.00]End\n');
  assert.equal(toLrc(r, { words: true }).split('\n')[2], '[00:01.50]<00:01.50>Sec<00:02.00>ond <00:02.50>line');
  assert.equal(toSrt(r).split('\n\n')[1], '2\n00:00:01,500 --> 00:00:03,000\nSecond line');
  assert.equal(toText(r), 'First line\nSecond line\nThird line\n\nNew verse\nEnd\n');
});
