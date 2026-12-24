import assert from 'node:assert/strict';
import test from 'node:test';
import { SmfError, extractNotes, parseSmf, rewriteSmf, summarize, tempoMap } from '../src/lib/smf.mjs';
import { analyze } from '../src/tools/midi-file-analyzer.mjs';
import { errorMessage } from '../src/tools/midi-error.mjs';
import { prepareSong } from '../src/tools/midi-player.mjs';
import { convertFormat } from '../src/tools/midi-format-core.mjs';
import { splitMidi, splitPatterns } from '../src/tools/split-core.mjs';
import { diagnoseStuckNotes, repairStuckNotes } from '../src/tools/stuck-notes-core.mjs';
import { changeTempo } from '../src/tools/tempo-change-core.mjs';
import { transposeSmf } from '../src/tools/transpose-core.mjs';
import downloads from '../site/downloads.mjs';
import { documentTitle } from '../build.mjs';

// Byte fixtures: one test note (middle C, one beat of 480 ticks) repeated. Nothing here is music.
const chars = (s) => Array.from(s, (c) => c.charCodeAt(0));
const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const header = (format, tracks, division = [0x01, 0xe0]) => [...chars('MThd'), ...u32(6), 0, format, 0, tracks, ...division];
const track = (body, length = body.length) => [...chars('MTrk'), ...u32(length), ...body];
const BEAT = [0, 0x90, 60, 90, 0x83, 0x60, 0x80, 60, 0]; // 9 bytes
const beats = (n) => Array.from({ length: n }, () => BEAT).flat();
const END = [0, 0xff, 0x2f, 0];
const tempo = (us) => [0, 0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255];
const file = (...parts) => Uint8Array.from(parts.flat());
const recover = (bytes) => parseSmf(bytes, { recover: true });
const count = (bytes) => extractNotes(recover(bytes)).length;

test('recover mode changes nothing for intact files and reports no damage', () => {
  for (const d of downloads.filter((x) => x.file.endsWith('.mid'))) {
    const a = parseSmf(d.bytes);
    const b = recover(d.bytes);
    assert.deepEqual(b.damage, [], d.file);
    assert.deepEqual(b.tracks, a.tracks, d.file);
  }
});

test('a file cut off in the middle of an event keeps everything before the cut', () => {
  const whole = file(header(0, 1), track([...beats(8), ...END]));
  const cut = whole.slice(0, whole.length - 6); // End of Track and the last two bytes of the last Note Off are gone
  assert.throws(() => parseSmf(cut), (e) => e instanceof SmfError && e.recoverable === true && /cut off/.test(e.message));
  const smf = recover(cut);
  assert.equal(smf.tracks[0].events.length, 15);
  assert.ok(smf.damage.some((d) => /ends 6 bytes early/.test(d)));
  assert.ok(smf.damage.some((d) => /Note Off is cut off at byte \d+; the 15 event/.test(d)));
});

test('wrong track lengths: zero, too long and too short are corrected from the next MTrk', () => {
  const zero = file(header(0, 1), track([...beats(8), ...END], 0));
  assert.equal(extractNotes(parseSmf(zero)).length, 0); // what a reader that trusts the length sees
  assert.equal(count(zero), 8);
  const tooLong = file(header(1, 2), track([...beats(4), ...END], 60), track([...beats(8), ...END]));
  assert.equal(count(tooLong), 12);
  assert.equal(recover(tooLong).tracks.length, 2);
  const tooShort = file(header(1, 2), track([...beats(4), ...END], 9), track([...beats(8), ...END]));
  assert.equal(count(tooShort), 12);
  for (const bytes of [zero, tooLong, tooShort]) assert.match(recover(bytes).damage[0], /stored length \(\d+ bytes\) is wrong/);
});

test('one unreadable byte costs only the rest of its own track', () => {
  const bytes = file(header(1, 2), track([...beats(4), 0, 0x90, 60, 0x90, ...beats(2), ...END]), track([...beats(8), ...END]));
  assert.throws(() => parseSmf(bytes), /data byte above 127/);
  const smf = recover(bytes);
  assert.deepEqual(smf.tracks.map((t) => t.events.length), [8, 17]);
  assert.equal(smf.damage.length, 1);
});

test('extra bytes before the header, stray bytes between tracks and padding at the end', () => {
  const junk = file(new Array(128).fill(0), header(0, 1), track([...beats(4), ...END]));
  assert.throws(() => parseSmf(junk), (e) => /Missing MThd/.test(e.message) && e.recoverable);
  assert.equal(count(junk), 4);
  assert.equal(count(file(header(1, 2), track([...beats(4), ...END]), [0, 0, 0], track([...beats(2), ...END]))), 6);
  assert.deepEqual(recover(file(header(0, 1), track([...beats(4), ...END]), new Array(16).fill(0))).damage, []);
});

// Files with empty tracks only: a track that holds nothing but its End of Track event. No notes at all.
const EMPTY = track(END);
const ZEROS = [0, 0, 0, 0];
const emptyTrack = (smf) => smf.tracks[0].events.length === 1 && smf.tracks[0].events[0].metaType === 0x2f;

test('a track header cut off by the end of the file (1 to 7 bytes) is reported and keeps the track before it', () => {
  for (const zeros of [[], ZEROS, [0], new Array(9).fill(0)]) {
    for (let n = 1; n <= 7; n++) {
      const name = `${zeros.length} stray zero(s), ${n} header byte(s)`;
      const bytes = file(header(1, 2), EMPTY, zeros, EMPTY.slice(0, n));
      const smf = recover(bytes);
      assert.equal(smf.tracks.length, 1, name);
      assert.ok(emptyTrack(smf), name);
      const text = `it has only ${n} of the 8 bytes needed (byte ${bytes.length - n})`;
      assert.equal(smf.damage.filter((d) => d.startsWith('The file ends inside the header of track 2:') && d.includes(text)).length, 1, `${name}: ${smf.damage}`);
      assert.ok(parseSmf(bytes).warnings.some((w) => w.includes(text)), `${name}, strict`);
    }
  }
});

test('a cut-off header is reported even when the file header does not count that track; plain padding is not one', () => {
  for (const n of [4, 5, 6, 7]) assert.match(recover(file(header(0, 1), EMPTY, ZEROS, EMPTY.slice(0, n))).damage.join(), /ends inside the header of track 2/);
  for (const padding of [ZEROS, [0x4d], [...ZEROS, 0x4d, 0x54]]) assert.deepEqual(recover(file(header(0, 1), EMPTY, padding)).damage, []);
  // The eight-byte header is complete and only its data is missing: the track is there, empty.
  const smf = recover(file(header(1, 2), EMPTY, ZEROS, EMPTY.slice(0, 8)));
  assert.equal(smf.tracks.length, 2);
  assert.match(smf.damage.join(), /4 stray byte.*Track 2 says it is 4 bytes but the file ends 4 bytes early/);
});

test('a cut-off header after a wrong file header length or a wrong track length is reported too', () => {
  const wrongHeader = header(1, 2);
  wrongHeader[7] = 200;
  for (const bytes of [file(wrongHeader, EMPTY, ZEROS, EMPTY.slice(0, 4)), file(header(1, 2), track(END, 0), EMPTY.slice(0, 4)), file(header(1, 2), track(END, 99), ZEROS, EMPTY.slice(0, 6))]) {
    const smf = recover(bytes);
    assert.ok(emptyTrack(smf));
    assert.match(smf.damage.join(), /is wrong.*ends inside the header of track 2/);
  }
  assert.throws(() => recover(file(wrongHeader, ZEROS, EMPTY.slice(0, 4))), SmfError); // no track at all
});

test('a length past the end of the file does not hide the tracks after it', () => {
  const first = recover(file(header(1, 2), track(END, 0xffffffff), EMPTY));
  assert.equal(first.tracks.length, 2);
  assert.match(first.damage.join(), /stored length \(4294967295 bytes\) is wrong/);
  const last = recover(file(header(1, 2), EMPTY, track(END, 0xffffffff)));
  assert.equal(last.tracks.length, 2);
  assert.match(last.damage.join(), /Track 2 says it is 4294967295 bytes/);
  const unknown = recover(file(header(1, 2), EMPTY, chars('XFIH'), u32(99), EMPTY));
  assert.equal(unknown.tracks.length, 2);
  assert.match(unknown.damage.join(), /The XFIH block at byte 26 says it is 99 bytes/);
});

test('any cut or changed byte in a file of empty tracks gives a result or an SmfError, never another error', () => {
  const whole = file(header(1, 3), EMPTY, ZEROS, EMPTY, chars('XFIH'), u32(2), [1, 2], EMPTY);
  const check = (bytes, name) => {
    for (const options of [{}, { recover: true }]) {
      try { parseSmf(bytes, options); } catch (e) { assert.ok(e instanceof SmfError, `${name}: ${e.name} ${e.message}`); }
    }
  };
  for (let end = 0; end <= whole.length; end++) {
    check(whole.slice(0, end), `cut at ${end}`);
    for (let at = 0; at < end; at++) for (const value of [0, 0x4d, 0x7f, 0xf2, 0xff]) {
      const changed = whole.slice(0, end);
      changed[at] = value;
      check(changed, `cut at ${end}, byte ${at} = ${value}`);
    }
  }
});

test('running status survives a meta event; a live clock byte is skipped only in recover mode', () => {
  const running = file(header(0, 1), track([0, 0x90, 60, 90, 0x60, 60, 0, 0, 0xff, 0x01, 1, 65, 0, 60, 90, 0x60, 60, 0, ...END]));
  assert.equal(extractNotes(parseSmf(running)).length, 2);
  const clock = file(header(0, 1), track([...beats(1), 0, 0xf8, ...beats(1), ...END]));
  assert.throws(() => parseSmf(clock), /unexpected status byte 0xf8/);
  assert.equal(count(clock), 2);
});

test('a time division of 0 is refused, and recovered at 480 ticks per quarter note', () => {
  for (const division of [[0, 0], [0xe7, 0]]) {
    const bytes = file(header(0, 1, division), track([...beats(2), ...END]));
    assert.throws(() => parseSmf(bytes), /Time division is 0/);
    const smf = recover(bytes);
    assert.equal(summarize(smf).durationSeconds, 1); // 2 beats at 120 BPM
    assert.match(smf.damage[0], /480 ticks/);
  }
  const odd = file(header(0, 1, [0x9c, 40]), track([...beats(1), ...END])); // 100 frames per second
  assert.ok(parseSmf(odd).warnings.some((w) => /100 frames per second/.test(w)));
});

test('files that are not MIDI are named, not only refused', () => {
  const message = (bytes) => {
    try { recover(Uint8Array.from(bytes)); } catch (e) { return errorMessage(e); }
    return '';
  };
  const pad = new Array(40).fill(1);
  assert.match(message([...chars('ID3'), ...pad]), /MP3/);
  assert.match(message([...chars('RIFF'), 1, 1, 1, 1, ...chars('WAVE'), ...pad]), /WAV recording/);
  assert.match(message([...chars('PK\u0003\u0004'), ...pad]), /ZIP archive/);
  assert.match(message(chars('<!DOCTYPE html><html><title>Not found</title>')), /web page/);
  assert.match(message(chars('<?xml version="1.0"?><score-partwise/>')), /MusicXML/);
  assert.match(message(new Array(64).fill(0)), /zero bytes/);
  assert.match(message([]), /empty/);
  assert.doesNotMatch(message([...chars('ID3'), ...pad]), /at byte|still be read/);
});

test('repair: every damaged fixture becomes a file that parses strictly with no warnings, and stays repaired', () => {
  const whole = file(header(0, 1), track([...beats(8), ...END]));
  const damaged = {
    cut: whole.slice(0, whole.length - 6),
    zero: file(header(0, 1), track([...beats(8), ...END], 0)),
    badByte: file(header(1, 2), track([...beats(4), 0, 0x90, 60, 0x90, ...END]), track([...beats(8), ...END])),
    junk: file([1, 2, 3], header(0, 1), track([...beats(4), ...END])),
  };
  const expected = { cut: 8, zero: 8, badByte: 12, junk: 4 };
  for (const [name, bytes] of Object.entries(damaged)) {
    assert.equal(diagnoseStuckNotes(bytes).ok, false, name);
    const r = repairStuckNotes(bytes);
    const smf = parseSmf(r.bytes);
    assert.equal(extractNotes(smf).length, expected[name], name);
    assert.ok(extractNotes(smf).every((n) => !n.unterminated), name);
    assert.deepEqual([smf.warnings, smf.tracks.flatMap((t) => t.warnings)], [[], []], name);
    assert.ok(r.after.ok, name);
    assert.deepEqual(Array.from(repairStuckNotes(r.bytes).bytes), Array.from(r.bytes), name);
  }
});

// Pattern 1: 2 beats at 120 BPM = 1 s. Pattern 2: 4 beats at 60 BPM = 4 s.
const patterns = file(header(2, 2), track([...tempo(500000), ...beats(2), ...END]), track([...tempo(1000000), ...beats(4), ...END]));

test('format 2: every pattern is timed by its own tempo', () => {
  const smf = parseSmf(patterns);
  assert.equal(tempoMap(smf, 1).ticksToSeconds(480), 1);
  assert.deepEqual(extractNotes(smf).filter((n) => n.track === 1).map((n) => n.start), [0, 1, 2, 3]);
  const a = analyze(smf);
  assert.equal(a.durationSeconds, 4);
  assert.deepEqual(a.patterns.map((p) => [p.notes, p.seconds]), [[2, 1], [4, 4]]);
  assert.equal(a.seconds(480, 0), 0.5);
  assert.equal(a.seconds(480, 1), 1);
});

test('format 2: the player prepares one pattern at a time, and patterns save as format 0 files', () => {
  const one = prepareSong(patterns);
  const two = prepareSong(patterns, { pattern: 1 });
  assert.deepEqual([one.patternCount, one.notes.length, one.duration], [2, 2, 1]);
  assert.deepEqual([two.notes.length, two.duration], [4, 4]);
  const { parts } = splitPatterns(patterns, { baseName: 'test.mid' });
  assert.deepEqual(parts.map((p) => [p.file, p.notes]), [['test-01-pattern.mid', 2], ['test-02-pattern.mid', 4]]);
  assert.deepEqual(parts.map((p) => [parseSmf(p.bytes).format, summarize(parseSmf(p.bytes)).durationSeconds]), [[0, 1], [0, 4]]);
  assert.throws(() => splitPatterns(file(header(0, 1), track(END))), /Only format 2/);
});

test('a "format 0" file with two tracks can still be edited: it is written as format 1', () => {
  const bytes = file(header(0, 2), track([...beats(1), ...END]), track([...beats(2), ...END]));
  assert.equal(parseSmf(rewriteSmf(parseSmf(bytes))).format, 1);
  assert.equal(parseSmf(repairStuckNotes(bytes).bytes).format, 1);
  assert.equal(parseSmf(changeTempo(bytes, { mode: 'set', bpm: 90 }).bytes).format, 1);
  assert.equal(parseSmf(transposeSmf(bytes, { semitones: 1 }).bytes).format, 1);
  assert.equal(convertFormat(bytes, 0).to.format, 0);
});

test('very large files: 75,000 notes are checked, repaired, converted and split without overflowing the stack', () => {
  const body = new Uint8Array(75_000 * 9 + 4);
  for (let i = 0; i < 75_000; i++) body.set(BEAT, i * 9);
  body.set(END, body.length - 4);
  const bytes = new Uint8Array(22 + body.length);
  bytes.set([...header(0, 1), ...chars('MTrk'), ...u32(body.length)]);
  bytes.set(body, 22);
  assert.equal(diagnoseStuckNotes(bytes).notes, 75_000);
  assert.equal(repairStuckNotes(bytes, { resetAtEnd: true }).after.ok, true);
  assert.equal(convertFormat(bytes, 1).to.channelEvents, 150_000);
  assert.equal(splitMidi(bytes, { by: 'channel' }).parts.length, 1);
});

test('titles: the site name is added only while the whole title fits in 60 characters', () => {
  assert.equal(documentTitle('About'), 'About | Music Software Development');
  const long = 'MIDI File Analyzer Online | Tracks, Notes & Events';
  assert.equal(documentTitle(long), long);
});

test('handoff: every module that calls a shared browser helper also imports it', async () => {
  const { readdir, readFile } = await import('node:fs/promises');
  const helpers = ['sendFile', 'takeFile', 'toolLinks', 'addPlayResultLink', 'damageNotice', 'warnIfDamaged', 'reveal', 'revealProblem', 'errorMessage', 'parseSmf'];
  for (const name of (await readdir('src/tools')).filter((f) => f.endsWith('.mjs'))) {
    const code = await readFile(`src/tools/${name}`, 'utf8');
    for (const h of helpers) {
      if (!new RegExp(`(?<![.\\w])${h}\\(`).test(code)) continue;
      const known = new RegExp(`import \\{[^}]*\\b${h}\\b[^}]*\\}|(?:function|const) (?:\\{[^}]*)?\\b${h}\\b`).test(code);
      assert.ok(known, `${name} calls ${h}() without importing it`);
    }
  }
});
