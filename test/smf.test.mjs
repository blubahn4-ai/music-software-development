import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SmfError, decodeVlq, encodeVlq, extractNotes, noteName, parseSmf, rewriteSmf, summarize, tempoMap, tempoMeta,
  timeSignatureMeta, writeSmf, channelBytes, textMeta, GM_PROGRAMS,
} from '../src/lib/smf.mjs';
import { makeMidi } from '../src/midi.mjs';

const hex = (s) => Uint8Array.from(s.trim().split(/\s+/).map((b) => parseInt(b, 16)));

// The worked example on /midi-files/: one-beat middle C at 120 BPM, 480 ticks per quarter.
const GUIDE_EXAMPLE = hex(`
4D 54 68 64 00 00 00 06 00 00 00 01 01 E0
4D 54 72 6B 00 00 00 14
00 FF 51 03 07 A1 20
00 90 3C 64
83 60 80 3C 00
00 FF 2F 00`);

test('VLQ: spec examples encode and decode both ways', () => {
  // Values and encodings from the SMF specification's variable-length quantity table.
  const cases = [
    [0x00, '00'], [0x40, '40'], [0x7f, '7f'], [0x80, '81 00'], [0x2000, 'c0 00'], [0x3fff, 'ff 7f'],
    [0x4000, '81 80 00'], [0x100000, 'c0 80 00'], [0x1fffff, 'ff ff 7f'], [0x200000, '81 80 80 00'],
    [0x8000000, 'c0 80 80 00'], [0xfffffff, 'ff ff ff 7f'],
  ];
  for (const [value, encoded] of cases) {
    const bytes = hex(encoded);
    assert.deepEqual(encodeVlq(value), Array.from(bytes), `encode ${value}`);
    assert.deepEqual(decodeVlq(bytes, 0), { value, length: bytes.length }, `decode ${encoded}`);
  }
  assert.throws(() => encodeVlq(0x10000000), RangeError);
  assert.throws(() => encodeVlq(-1), RangeError);
  assert.throws(() => decodeVlq(hex('81 81 81 81 00'), 0), SmfError);
});

test('parses the guide example: header, tempo, one note of exactly half a second', () => {
  const smf = parseSmf(GUIDE_EXAMPLE);
  assert.equal(smf.format, 0);
  assert.deepEqual(smf.division, { type: 'ppq', ticksPerQuarter: 480 });
  assert.equal(smf.tracks.length, 1);
  assert.deepEqual(smf.warnings, []);
  const [tempo, on, off, end] = smf.tracks[0].events;
  assert.equal(tempo.label, 'Set tempo');
  assert.equal(tempo.microsecondsPerQuarter, 500000);
  assert.equal(tempo.bpm, 120);
  assert.equal(on.type, 'noteOn');
  assert.equal(on.note, 60);
  assert.equal(on.velocity, 100);
  assert.equal(off.type, 'noteOff');
  assert.equal(off.tick, 480);
  assert.equal(off.delta, 480);
  assert.equal(end.label, 'End of track');
  const notes = extractNotes(smf);
  assert.equal(notes.length, 1);
  assert.equal(notes[0].start, 0);
  assert.equal(notes[0].end, 0.5);
  assert.equal(noteName(notes[0].pitch), 'C4');
});

test('running status and zero-velocity Note On are read correctly', () => {
  const bytes = hex(`
4D 54 68 64 00 00 00 06 00 00 00 01 00 60
4D 54 72 6B 00 00 00 11
00 90 3C 64
00 40 64
60 3C 00
00 40 00
00 FF 2F 00`);
  const smf = parseSmf(bytes);
  const ons = smf.tracks[0].events.filter((e) => e.type === 'noteOn');
  assert.equal(ons.length, 4, 'running status repeats Note On');
  assert.deepEqual(ons.map((e) => [e.note, e.velocity, e.tick]), [[60, 100, 0], [64, 100, 0], [60, 0, 96], [64, 0, 96]]);
  const notes = extractNotes(smf);
  assert.deepEqual(notes.map((n) => [n.pitch, n.startTick, n.endTick]), [[60, 0, 96], [64, 0, 96]]);
});

test('tempo map: a tempo change halfway through changes later note times', () => {
  const file = writeSmf({
    format: 1,
    division: 480,
    tracks: [
      [{ tick: 0, bytes: tempoMeta(120) }, { tick: 960, bytes: tempoMeta(60) }],
      [
        { tick: 0, bytes: channelBytes('noteOn', 0, 60, 90) },
        { tick: 960, bytes: channelBytes('noteOff', 0, 60, 0) },
        { tick: 960, bytes: channelBytes('noteOn', 0, 62, 90) },
        { tick: 1440, bytes: channelBytes('noteOff', 0, 62, 0) },
      ],
    ],
  });
  const smf = parseSmf(file);
  const map = tempoMap(smf);
  assert.equal(map.ticksToSeconds(960), 1); // two quarters at 120 BPM
  assert.equal(map.ticksToSeconds(1440), 2); // then one quarter at 60 BPM
  const notes = extractNotes(smf, map);
  assert.deepEqual(notes.map((n) => [n.pitch, n.start, n.end, n.track]), [[60, 0, 1, 1], [62, 1, 2, 1]]);
  assert.deepEqual(map.changes.map((c) => c.bpm), [120, 60]);
});

test('SMPTE division: 25 fps × 40 ticks per frame is 1000 ticks per second', () => {
  const bytes = hex(`
4D 54 68 64 00 00 00 06 00 00 00 01 E7 28
4D 54 72 6B 00 00 00 0D
00 90 3C 64
87 68 80 3C 00
00 FF 2F 00`);
  const smf = parseSmf(bytes);
  assert.deepEqual(smf.division, { type: 'smpte', framesPerSecond: 25, ticksPerFrame: 40 });
  const notes = extractNotes(smf);
  assert.equal(notes[0].end, 1); // 1000 ticks
});

test('format 1 multi-track metadata: names, time signature, key signature, program, controllers, pitch bend, sysex', () => {
  const file = writeSmf({
    format: 1,
    division: 96,
    tracks: [
      [{ tick: 0, bytes: textMeta(0x03, 'Conductor') }, { tick: 0, bytes: timeSignatureMeta(6, 8) }, { tick: 0, bytes: [0xff, 0x59, 0x02, 0xfd, 0x01] }, { tick: 0, bytes: tempoMeta(90) }],
      [
        { tick: 0, bytes: textMeta(0x03, 'Bass ♭') },
        { tick: 0, bytes: [0xf0, 0x05, 0x7e, 0x7f, 0x09, 0x01, 0xf7] },
        { tick: 0, bytes: channelBytes('programChange', 1, 33) },
        { tick: 0, bytes: channelBytes('controlChange', 1, 7, 100) },
        { tick: 10, bytes: channelBytes('pitchBend', 1, 0, 0x40) },
        { tick: 20, bytes: channelBytes('pitchBend', 1, 0x7f, 0x7f) },
      ],
    ],
  });
  const smf = parseSmf(file);
  assert.equal(smf.format, 1);
  const meta = smf.tracks[0].events;
  assert.equal(meta[0].text, 'Conductor');
  assert.equal(meta[1].numerator, 6);
  assert.equal(meta[1].denominator, 8);
  assert.equal(meta[2].key, 'C minor'); // three flats, minor: relative minor of E♭ major
  assert.equal(meta[3].bpm.toFixed(3), '90.000');
  const t2 = smf.tracks[1].events;
  assert.equal(t2[0].text, 'Bass ♭');
  assert.equal(t2[1].kind, 'sysex');
  assert.deepEqual(Array.from(t2[1].data), [0x7e, 0x7f, 0x09, 0x01, 0xf7]);
  assert.equal(t2[2].program, 33);
  assert.equal(GM_PROGRAMS[t2[2].program], 'Electric Bass (finger)');
  assert.deepEqual([t2[3].controller, t2[3].value], [7, 100]);
  assert.equal(t2[4].bend, 0);
  assert.equal(t2[5].bend, 8191);
  const s = summarize(smf);
  assert.deepEqual(s.channels.map((c) => [c.channel, c.events, c.programs]), [[1, 4, [33]]]);
});

test('malformed files fail with a clear error and byte offset', () => {
  assert.throws(() => parseSmf(hex('00 01 02')), /too short/);
  assert.throws(() => parseSmf(new TextEncoder().encode('This is not a MIDI file at all.')), /Missing MThd/);
  const noStatus = hex(`4D 54 68 64 00 00 00 06 00 00 00 01 00 60 4D 54 72 6B 00 00 00 04 00 3C 64 00`);
  assert.throws(() => parseSmf(noStatus), (e) => e instanceof SmfError && /no running status/.test(e.message) && e.offset === 23);
  const badData = hex(`4D 54 68 64 00 00 00 06 00 00 00 01 00 60 4D 54 72 6B 00 00 00 08 00 90 3C 80 00 FF 2F 00`);
  assert.throws(() => parseSmf(badData), /data byte above 127/);
});

test('truncated track and missing End of Track are warnings, not crashes', () => {
  const full = writeSmf({ format: 0, division: 480, tracks: [[{ tick: 0, bytes: channelBytes('noteOn', 0, 60, 90) }, { tick: 480, bytes: channelBytes('noteOff', 0, 60, 0) }]] });
  // Drop the End of Track bytes (last 4) but keep the declared length: the file now ends early.
  const truncated = full.slice(0, full.length - 4);
  const smf = parseSmf(truncated);
  assert.ok(smf.warnings.some((w) => /ends 4 bytes early/.test(w)));
  assert.ok(smf.tracks[0].warnings.some((w) => /no End of Track/.test(w)));
  assert.equal(extractNotes(smf).length, 1);
});

test('unknown chunks are skipped; RIFF-wrapped .rmi files are read', () => {
  const smf = writeSmf({ format: 0, division: 480, tracks: [[{ tick: 0, bytes: tempoMeta(100) }]] });
  const alien = Uint8Array.from([...smf.slice(0, 14), 0x58, 0x46, 0x49, 0x48, 0, 0, 0, 2, 1, 2, ...smf.slice(14)]);
  const parsed = parseSmf(alien);
  assert.deepEqual(parsed.unknownChunks.map((c) => c.id), ['XFIH']);
  assert.equal(parsed.tracks[0].events[0].bpm, 100);
  const riffBody = [...new TextEncoder().encode('RMID'), ...new TextEncoder().encode('data'), smf.length & 0xff, (smf.length >> 8) & 0xff, 0, 0, ...smf];
  const riff = Uint8Array.from([...new TextEncoder().encode('RIFF'), riffBody.length & 0xff, (riffBody.length >> 8) & 0xff, 0, 0, ...riffBody]);
  assert.equal(parseSmf(riff).tracks[0].events[0].bpm, 100);
});

test('round trip: parse then rewrite reproduces a valid, equivalent file', () => {
  const original = parseSmf(GUIDE_EXAMPLE);
  const rewritten = rewriteSmf(original);
  assert.deepEqual(Array.from(rewritten), Array.from(GUIDE_EXAMPLE), 'byte-identical for a canonical file');
  // The site's existing sequencer export also survives a round trip with identical events.
  const steps = [60, null, 64, null, 67, null, 69, null, 60, null, 67, null, 64, null, 62, null];
  const seq = parseSmf(makeMidi(steps, 110));
  const again = parseSmf(rewriteSmf(seq));
  const strip = (s) => s.tracks.map((t) => t.events.map((e) => [e.tick, e.kind, e.status ?? e.metaType, Array.from(e.data)]));
  assert.deepEqual(strip(again), strip(seq));
  assert.equal(extractNotes(seq).length, 8);
});

test('writer: stable same-tick order, End of Track appended once, large deltas use 4-byte VLQ', () => {
  const file = writeSmf({
    format: 0,
    division: 480,
    tracks: [[
      { tick: 0, bytes: channelBytes('noteOn', 0, 60, 90) },
      { tick: 0x200000, bytes: channelBytes('noteOff', 0, 60, 0) },
      { tick: 0x200000, bytes: [0xff, 0x2f, 0x00] },
    ]],
  });
  const smf = parseSmf(file);
  const ev = smf.tracks[0].events;
  assert.equal(ev.length, 3);
  assert.equal(ev[1].tick, 0x200000);
  assert.equal(ev[2].label, 'End of track');
  assert.deepEqual(smf.warnings, []);
  assert.throws(() => writeSmf({ format: 0, tracks: [[], []] }), RangeError);
  assert.throws(() => channelBytes('noteOn', 16, 60, 90), RangeError);
  assert.throws(() => channelBytes('noteOn', 0, 128, 90), RangeError);
});
