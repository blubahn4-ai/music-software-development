import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SmfError, channelBytes, parseSmf, summarize, tempoMeta, textMeta, timeSignatureMeta, writeSmf,
} from '../src/lib/smf.mjs';
import {
  analyze, barStartTicks, describeEvent, describeFormat, errorMessage, eventRows, filterEvents, formatBytes, formatPosition,
  formatTime, makeBarCounter, makeSampleMidi, rowCells, timeSignatures, toCsv,
} from '../src/tools/midi-file-analyzer.mjs';
import {
  KEY_WIDTH, clampScroll, followScroll, makeView, pitchRange, pitchToY, prepareSong, timeToX, visibleSlice, xToTime,
} from '../src/tools/midi-player.mjs';
import {
  MAX_VOICES, drumVoice, lowerBoundByStart, midiToHz, notesInWindow, pickVoiceToSteal, sustainedAt, velocityGain, waveformFor,
} from '../src/tools/synth.mjs';

// A second file, built independently of the sample: 96 PPQ, 3/4 then 6/8, a tempo change, a sysex and a pitch bend.
function makeTestFile() {
  const conductor = [
    { tick: 0, bytes: textMeta(0x03, 'Conductor') },
    { tick: 0, bytes: tempoMeta(90) },
    { tick: 0, bytes: timeSignatureMeta(3, 4) },
    { tick: 288 * 2, bytes: timeSignatureMeta(6, 8) },
    { tick: 288 * 2, bytes: tempoMeta(150) },
  ];
  const part = [
    { tick: 0, bytes: [0xf0, 0x03, 0x7e, 0x09, 0xf7] },
    { tick: 0, bytes: channelBytes('programChange', 3, 40) },
    { tick: 48, bytes: channelBytes('pitchBend', 3, 0, 0x50) },
  ];
  for (let i = 0; i < 10; i++) {
    part.push({ tick: i * 96, bytes: channelBytes('noteOn', 3, 60 + i, 80) });
    part.push({ tick: i * 96 + 90, bytes: channelBytes('noteOff', 3, 60 + i, 0) });
  }
  return writeSmf({ format: 1, division: 96, tracks: [conductor, part] });
}

test('sample file: structure, counts and duration agree with summarize()', () => {
  const bytes = makeSampleMidi();
  const smf = parseSmf(bytes);
  const stats = summarize(smf);
  const a = analyze(smf);
  assert.equal(smf.format, 1);
  assert.equal(a.foundTracks, 3);
  assert.equal(a.declaredTracks, 3);
  assert.equal(a.noteCount, stats.notes.length);
  assert.equal(a.noteCount, 15 + 8 + 48); // melody, bass, drums (hat 32, kick 8, snare 8)
  assert.deepEqual(a.tracks.map((t) => t.notes), [0, 15, 56]);
  assert.deepEqual(a.tracks.map((t) => t.name), ['Tempo map', 'Melody', 'Bass and drums']);
  assert.deepEqual(a.tracks[2].channels, [1, 9]);
  assert.deepEqual(a.tracks[1].programs, [{ channel: 0, program: 11 }]);
  assert.equal(a.durationSeconds, stats.durationSeconds);
  // Two bars at 100 BPM then two at 120 BPM: 4.8 s + 4 s.
  assert.ok(Math.abs(a.durationSeconds - 8.8) < 1e-9, String(a.durationSeconds));
  assert.equal(formatTime(a.durationSeconds), '0:08.800');
  assert.deepEqual(a.tempos.map((t) => [t.bpm.toFixed(2), t.where]), [['100.00', 'bar 1, beat 1 (tick 0)'], ['120.00', 'bar 3, beat 1 (tick 3840)']]);
  assert.deepEqual(a.timeSigs.map((t) => t.text), ['4/4']);
  assert.deepEqual(a.keySigs.map((k) => k.text), ['C major']);
  assert.deepEqual(a.warnings, []);
  const ch = new Map(a.channels.map((c) => [c.channel, c]));
  assert.deepEqual(ch.get(0).programs, [11]);
  assert.equal(ch.get(9).notes, 48);
  assert.equal(ch.get(0).lowest, 64);
  assert.equal(ch.get(0).highest, 76);
});

test('independent writeSmf file: notes, duration, bars and events', () => {
  const smf = parseSmf(makeTestFile());
  const stats = summarize(smf);
  const a = analyze(smf);
  assert.equal(a.noteCount, 10);
  assert.equal(a.noteCount, stats.notes.length);
  // 576 ticks at 90 BPM (6 quarters = 4 s), then 330 ticks (last Note Off at 9*96+90 = 954) at 150 BPM.
  const expected = 4 + ((954 - 576) / 96) * 0.4;
  assert.ok(Math.abs(a.durationSeconds - expected) < 1e-5); // tempo is stored in whole microseconds
  assert.equal(a.durationSeconds, stats.durationSeconds);
  assert.deepEqual(a.timeSigs.map((t) => [t.text, t.where]), [['3/4', 'bar 1, beat 1 (tick 0)'], ['6/8', 'bar 3, beat 1 (tick 576)']]);
  const counter = makeBarCounter(timeSignatures(smf), 96);
  assert.equal(formatPosition(counter(96 + 30)), 'bar 1, beat 2 + 30 ticks');
  assert.equal(formatPosition(counter(576 + 48 * 6)), 'bar 4, beat 1'); // 6/8 bar = 6 eighths of 48 ticks
  assert.deepEqual(barStartTicks(timeSignatures(smf), 96, 954).map((b) => [b.bar, b.tick]), [[1, 0], [2, 288], [3, 576], [4, 864]]);
  const rows = eventRows(smf, 1);
  const sysex = rows.find((r) => r.event.kind === 'sysex');
  assert.equal(describeEvent(sysex.event), '3 data bytes: F0 7E 09 F7');
  const bend = rows.find((r) => r.event.type === 'pitchBend');
  assert.equal(describeEvent(bend.event), 'Bend 2048 (centre 0, range −8192 to 8191)');
  const program = rows.find((r) => r.event.type === 'programChange');
  assert.equal(describeEvent(program.event), 'Program 40 · Violin');
  assert.equal(rowCells(program, a.seconds).channel, '4');
});

test('mid-bar time signature changes start a new bar', () => {
  const counter = makeBarCounter([{ tick: 0, numerator: 4, denominator: 4 }, { tick: 600, numerator: 3, denominator: 4 }], 480);
  assert.deepEqual(counter(600), { bar: 2, beat: 1, ticks: 0 });
  assert.deepEqual(counter(600 + 1440), { bar: 3, beat: 1, ticks: 0 });
  assert.deepEqual(counter(0), { bar: 1, beat: 1, ticks: 0 });
});

test('event filters, merged rows and CSV', () => {
  const smf = parseSmf(makeSampleMidi());
  const all = eventRows(smf, -1);
  assert.equal(all.length, summarize(smf).eventCount);
  for (let i = 1; i < all.length; i++) assert.ok(all[i - 1].event.tick <= all[i].event.tick);
  const drums = filterEvents(all, { type: 'notes', channel: 9 });
  assert.equal(drums.length, 96);
  assert.equal(filterEvents(all, { type: 'controlChange' }).length, 1);
  assert.equal(filterEvents(all, { type: 'programChange' }).length, 2);
  assert.equal(filterEvents(all, { type: 'timing' }).length, 4);
  assert.equal(filterEvents(all, { type: 'meta', channel: 0 }).length, 0, 'channel filter drops meta events');
  const seconds = analyze(smf).seconds;
  const csv = toCsv(filterEvents(all, { type: 'text' }), seconds).trim().split('\r\n');
  assert.equal(csv[0], 'track,tick,delta,time_seconds,byte_offset,type,channel_1_16,details');
  assert.equal(csv.length, 1 + 4);
  assert.match(csv[1], /^1,0,0,0\.000,0x000016,Meta: Track name,,"""Tempo map"""$/);
  // Text from the file is quoted, so a formula-like text event cannot become a spreadsheet formula.
  const evil = { track: 0, event: { kind: 'meta', metaType: 1, label: 'Text', text: '=1+1', data: [], tick: 0, delta: 0, offset: 0 } };
  assert.match(toCsv([evil], () => 0), /,"""=1\+1"""\r\n$/);
});

test('formatting helpers', () => {
  assert.equal(formatTime(0), '0:00.000');
  assert.equal(formatTime(61.2345), '1:01.235');
  assert.equal(formatTime(59.9996), '1:00.000');
  assert.equal(formatTime(125.04, 1), '2:05.0');
  assert.equal(formatTime(NaN), '0:00.000');
  assert.equal(formatBytes(1), '1 byte');
  assert.equal(formatBytes(2048), '2.0 KB (2,048 bytes)');
  assert.match(describeFormat(0), /one track/);
  assert.match(describeFormat(7), /not defined/);
});

test('parse errors carry a byte offset in decimal and hex', () => {
  const bytes = makeSampleMidi();
  bytes[0] = 0x58;
  let error;
  try {
    parseSmf(bytes);
  } catch (e) {
    error = e;
  }
  assert.ok(error instanceof SmfError);
  assert.equal(errorMessage(error), 'This is not a readable MIDI file: Missing MThd header: this is not a Standard MIDI File (at byte 0, 0x0000).');
  assert.equal(errorMessage(new Error('Nope')), 'Nope');
});

test('player: prepared song matches summarize() and the tempo map', () => {
  const bytes = makeSampleMidi();
  const song = prepareSong(bytes);
  const stats = summarize(parseSmf(bytes));
  assert.equal(song.notes.length, stats.notes.length);
  assert.equal(song.duration, stats.durationSeconds);
  assert.deepEqual(song.channels.map((c) => c.channel), [0, 1, 9]);
  assert.deepEqual(song.channels.map((c) => c.programs), [[11], [33], [0]]);
  assert.deepEqual(song.bars.map((b) => +b.time.toFixed(6)), [0, 2.4, 4.8, 6.8, 8.8]); // the last line marks the end of bar 4
  assert.equal(song.low, 36 - 2);
  assert.equal(song.high, 76 + 2);
  for (let i = 1; i < song.notes.length; i++) assert.ok(song.notes[i - 1].start <= song.notes[i].start);
});

test('piano roll layout math', () => {
  assert.deepEqual(pitchRange([]), { low: 48, high: 71 });
  assert.deepEqual(pitchRange([{ pitch: 60 }], 2, 24), { low: 48, high: 71 });
  assert.deepEqual(pitchRange([{ pitch: 0 }, { pitch: 127 }]), { low: 0, high: 127 });
  assert.deepEqual(pitchRange([{ pitch: 1 }], 2, 24), { low: 0, high: 23 });
  const view = makeView({ width: 846, height: 240, low: 60, high: 71, pxPerSecond: 100, scroll: 2 });
  assert.equal(view.rowHeight, 20);
  assert.equal(pitchToY(view, 71), 0);
  assert.equal(pitchToY(view, 60), 220);
  assert.equal(timeToX(view, 2), KEY_WIDTH);
  assert.equal(timeToX(view, 3.5), KEY_WIDTH + 150);
  assert.equal(xToTime(view, timeToX(view, 7.25)), 7.25);
  // Follow: stays put while the playhead is in view, turns the page near the right edge.
  assert.equal(followScroll(5, 2, 8, 100), 2);
  assert.ok(Math.abs(followScroll(9.5, 2, 8, 100) - 8.7) < 1e-9);
  assert.ok(Math.abs(followScroll(1, 2, 8, 100) - 0.2) < 1e-9);
  assert.equal(clampScroll(-3, 8, 100), 0);
  assert.equal(clampScroll(500, 8, 100), 96);
  const notes = [{ start: 0, end: 10 }, { start: 1, end: 1.5 }, { start: 5, end: 6 }, { start: 12, end: 13 }];
  const [from, to] = visibleSlice(notes, 7, 11, 10);
  assert.deepEqual(notes.slice(from, to).filter((n) => n.end >= 7), [notes[0]]);
});

test('scheduler window helpers', () => {
  const notes = [0, 0.1, 0.15, 0.3, 0.5].map((start) => ({ start, end: start + 0.4 }));
  assert.equal(lowerBoundByStart(notes, 0.12), 2);
  assert.equal(lowerBoundByStart(notes, 9), 5);
  let { due, next } = notesInWindow(notes, 0, 0.2);
  assert.equal(due.length, 3);
  ({ due, next } = notesInWindow(notes, next, 0.4));
  assert.deepEqual(due, [notes[3]]);
  assert.equal(next, 4);
  ({ due, next } = notesInWindow(notes, next, 0.45));
  assert.deepEqual(due, []);
  assert.deepEqual(sustainedAt(notes, 0.36, 0.4), [notes[1], notes[2], notes[3]]);
  assert.deepEqual(sustainedAt(notes, 0.52, 0.4), [notes[3], notes[4]]);
});

test('voice stealing picks the oldest sounding voice only at the limit', () => {
  const voices = Array.from({ length: MAX_VOICES }, (_, i) => ({ start: i * 0.01, end: 10 }));
  assert.equal(pickVoiceToSteal(voices.slice(1), 1), null);
  assert.equal(pickVoiceToSteal(voices, 1), voices[0]);
  voices[0].end = 0.5; // already finished at t = 1, so there is room again
  assert.equal(pickVoiceToSteal(voices, 1), null);
  assert.equal(pickVoiceToSteal([{ start: 0, end: 2 }, { start: 0.5, end: 2 }], 1, 2).start, 0);
});

test('synth parameter helpers', () => {
  assert.equal(midiToHz(69), 440);
  assert.ok(Math.abs(midiToHz(60) - 261.6256) < 1e-3);
  assert.ok(velocityGain(127) > velocityGain(64) && velocityGain(64) > velocityGain(1));
  assert.ok(velocityGain(127) * 64 < 10, 'a full chord stays bounded before the limiter');
  assert.equal(waveformFor(33).type, 'sawtooth');
  assert.equal(waveformFor(0).type, 'triangle');
  assert.equal(drumVoice(36).kind, 'kick');
  assert.equal(drumVoice(42).kind, 'hat');
  assert.equal(drumVoice(81).kind, 'click');
});

test('analyzer chunk layout and JSON export', async () => {
  const { chunkLayout, toJson } = await import('../src/tools/midi-file-analyzer.mjs');
  const { default: downloads } = await import('../site/downloads.mjs');
  const { parseSmf: parse } = await import('../src/lib/smf.mjs');
  const bytes = downloads.find((d) => d.file === 'format-1-two-tracks.mid').bytes;
  const smf = parse(bytes);
  const layout = chunkLayout(bytes, smf);
  assert.deepEqual(layout.rows.map((r) => [r.id, r.offset]), [['MThd', 0], ['MTrk', 14], ['MTrk', 14 + 8 + smf.tracks[0].length]]);
  assert.equal(layout.headerHex, '4D 54 68 64 00 00 00 06 00 01 00 02 01 E0');
  assert.match(layout.rows[2].contents, /Melody/);
  const json = JSON.parse(toJson(smf, { fileName: 'x.mid' }));
  assert.equal(json.format, 1);
  assert.equal(json.division.ticksPerQuarter, 480);
  assert.equal(json.tracks[1].events.filter((e) => e.type === 'noteOn').length, 4);
  assert.ok(Array.isArray(json.tracks[0].events[0].data));
});

test('analyzer deep links accept only plain .mid test-file names', async () => {
  const { exampleName } = await import('../src/tools/midi-file-analyzer.mjs');
  assert.equal(exampleName('tempo-changes.mid'), 'tempo-changes.mid');
  for (const bad of [null, '', '../tempo-changes.mid', '/downloads/tempo-changes.mid', 'https://x.test/a.mid', 'a.mid?x', 'Tempo.mid', 'a.musicxml', 'a%2F.mid']) assert.equal(exampleName(bad), null, String(bad));
  const { default: downloads } = await import('../site/downloads.mjs');
  assert.ok(downloads.some((d) => d.file === 'tempo-changes.mid'), 'the walkthrough sample exists');
});

test('analyzer decodes pasted hex and Base64 into the same bytes', async () => {
  const { parsePastedBytes } = await import('../src/tools/midi-file-analyzer.mjs');
  const { default: downloads } = await import('../site/downloads.mjs');
  const bytes = downloads.find((d) => d.file === 'middle-c-one-beat.mid').bytes;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(' ');
  const b64 = Buffer.from(bytes).toString('base64');
  for (const text of [hex, hex.toUpperCase(), hex.replace(/ /g, ''), hex.split(' ').map((h) => `0x${h}`).join(', '), b64, `data:audio/midi;base64,${b64}`, b64.match(/.{1,20}/g).join('\n')]) {
    assert.deepEqual(parsePastedBytes(text), bytes, text.slice(0, 30));
  }
  assert.throws(() => parsePastedBytes(''), /Paste the bytes/);
  assert.throws(() => parsePastedBytes('4D 5'), /odd number/);
  assert.throws(() => parsePastedBytes('zz top!'), /neither hex nor/);
});
