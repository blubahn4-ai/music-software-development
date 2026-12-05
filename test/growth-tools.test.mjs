import assert from 'node:assert/strict';
import test from 'node:test';
import { parseSmf, summarize, extractNotes, writeSmf, channelBytes, tempoMeta, timeSignatureMeta, textMeta } from '../src/lib/smf.mjs';
import { listZip, readZipEntry, crc32 } from '../src/lib/zip.mjs';
import { encodeWav, planRender, normalize, MAX_SECONDS, TAIL_SECONDS } from '../src/tools/wav-core.mjs';
import { changeTempo } from '../src/tools/tempo-change-core.mjs';
import { listParts, splitMidi, partFileName } from '../src/tools/split-core.mjs';
import { stuckNoteReport } from '../src/tools/midi-file-analyzer.mjs';
import { prepareSong } from '../src/tools/midi-player.mjs';
import downloads from '../site/downloads.mjs';

const file = (name) => downloads.find((d) => d.file === name).bytes;
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} vs ${b}`);
const on = (tick, note, ch = 0, v = 100) => ({ tick, bytes: channelBytes('noteOn', ch, note, v) });
const off = (tick, note, ch = 0) => ({ tick, bytes: channelBytes('noteOff', ch, note, 0) });

test('WAV encoder writes a valid 16-bit PCM header and clamps samples', () => {
  const wav = encodeWav([Float32Array.from([0, 1, -1, 2, -2, 0.5])], 22050);
  const v = new DataView(wav.buffer);
  const ascii = (at) => String.fromCharCode(...wav.slice(at, at + 4));
  assert.equal(ascii(0), 'RIFF'); assert.equal(ascii(8), 'WAVE'); assert.equal(ascii(12), 'fmt '); assert.equal(ascii(36), 'data');
  assert.equal(v.getUint32(4, true), wav.length - 8);
  assert.equal(v.getUint16(20, true), 1); assert.equal(v.getUint16(22, true), 1);
  assert.equal(v.getUint32(24, true), 22050); assert.equal(v.getUint32(28, true), 44100);
  assert.equal(v.getUint16(34, true), 16); assert.equal(v.getUint32(40, true), 12);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((i) => v.getInt16(44 + i * 2, true)), [0, 32767, -32768, 32767, -32768, 16384]);
  const stereo = encodeWav([new Float32Array(3), new Float32Array(3)], 44100);
  assert.equal(new DataView(stereo.buffer).getUint16(32, true), 4);
  assert.equal(stereo.length, 44 + 12);
});

test('render plan follows mute and solo, adds a tail and caps the length', () => {
  const song = prepareSong(file('format-0-three-channels.mid'));
  const all = planRender(song);
  assert.equal(all.notes.length, 38);
  near(all.seconds, song.duration + TAIL_SECONDS, 'tail');
  const noDrums = planRender(song, (ch) => ch !== 9);
  assert.equal(noDrums.notes.length, 14);
  const long = planRender({ duration: 4000, notes: [{ start: 0, end: 4000, channel: 0 }] });
  assert.equal(long.seconds, MAX_SECONDS);
  assert.equal(long.truncated, true);
  const samples = Float32Array.from([0.1, -0.5, 0.25]);
  near(normalize(samples), 0.89 / 0.5, 'gain');
  near(Math.max(...samples.map(Math.abs)), 0.89, 'peak');
  assert.equal(normalize(new Float32Array(4)), 1);
});

test('tempo changer: scale, set and keep-time on the tempo test file', () => {
  const bytes = file('tempo-changes.mid'); // 120, 60, 240 BPM; 7 s
  const faster = changeTempo(bytes, { mode: 'scale', factor: 2 });
  assert.deepEqual(faster.before.tempos, [120, 60, 240]);
  assert.deepEqual(faster.after.tempos, [240, 120, 480]);
  near(faster.after.durationSeconds, 3.5, 'twice as fast');
  const set = changeTempo(bytes, { mode: 'set', bpm: 60 });
  assert.deepEqual(set.after.tempos, [60]);
  near(set.after.durationSeconds, 12, '12 beats at 60 BPM');
  const kept = changeTempo(bytes, { mode: 'keep-time', bpm: 100 });
  assert.deepEqual(kept.after.tempos, [100]);
  near(kept.after.durationSeconds, 7, 'same length');
  const startsBefore = extractNotes(parseSmf(bytes)).map((n) => n.start);
  const startsAfter = extractNotes(parseSmf(kept.bytes)).map((n) => n.start);
  startsAfter.forEach((t, i) => assert.ok(Math.abs(t - startsBefore[i]) < 0.0013, `note ${i} keeps its time (${t} vs ${startsBefore[i]})`));
  assert.equal(kept.after.notes, 12);
  for (const r of [faster, set, kept]) assert.equal(parseSmf(r.bytes).tracks.length, 2);
});

test('tempo changer: files without tempo, SMPTE and bad input', () => {
  const plain = writeSmf({ format: 0, division: 480, tracks: [[on(0, 60), off(480, 60)]] });
  const r = changeTempo(plain, { mode: 'scale', factor: 1.5 });
  assert.deepEqual(r.before.tempos, []);
  assert.deepEqual(r.after.tempos, [180]);
  near(r.after.durationSeconds, 1 / 3, 'one beat at 180');
  assert.throws(() => changeTempo(file('smpte-division-25fps.mid'), { mode: 'scale', factor: 2 }), /SMPTE/);
  assert.throws(() => changeTempo(plain, { mode: 'scale', factor: 0 }), /greater than 0/);
  assert.throws(() => changeTempo(plain, { mode: 'set', bpm: 2000 }), /outside/);
  assert.throws(() => changeTempo(plain, { mode: 'nope' }), /Unknown mode/);
});

test('splitter: by channel keeps the tempo map in every part', () => {
  const bytes = file('format-0-three-channels.mid');
  const { parts, zip } = splitMidi(bytes, { by: 'channel', baseName: 'Band Song.mid' });
  assert.deepEqual(parts.map((p) => p.label), ['Channel 1 (Acoustic Grand Piano)', 'Channel 2 (Electric Bass (finger))', 'Channel 10 (Drums)']);
  assert.deepEqual(parts.map((p) => p.file), ['Band-Song-01-channel-1-acoustic-grand-piano.mid', 'Band-Song-02-channel-2-electric-bass-finger.mid', 'Band-Song-10-channel-10-drums.mid']);
  const counts = parts.map((p) => {
    const smf = parseSmf(p.bytes);
    const s = summarize(smf);
    assert.equal(smf.format, 1);
    assert.equal(smf.tracks.length, 2);
    assert.ok(smf.tracks[0].events.some((e) => e.metaType === 0x51), 'tempo in conductor');
    assert.ok(smf.tracks[0].events.some((e) => e.metaType === 0x58), 'time signature in conductor');
    near(s.durationSeconds, 4, `${p.file} keeps the song length`);
    assert.ok(s.notes.every((n) => n.channel === p.index));
    return s.notes.length;
  });
  assert.deepEqual(counts, [6, 8, 24]);
  const entries = listZip(zip);
  assert.deepEqual(entries.map((e) => e.name), parts.map((p) => p.file));
  return readZipEntry(zip, entries[1]).then((b) => assert.deepEqual(b, parts[1].bytes));
});

test('splitter: by track, chosen parts, format 2 and file names', () => {
  const smf = parseSmf(file('format-1-two-tracks.mid'));
  assert.deepEqual(listParts(smf, 'track').map((p) => p.label), ['Track 2: Melody'], 'the conductor track has no part to split');
  const { parts } = splitMidi(file('format-1-two-tracks.mid'), { by: 'track' });
  const out = parseSmf(parts[0].bytes);
  assert.equal(out.tracks[1].events.find((e) => e.metaType === 0x03).text, 'Melody');
  assert.equal(out.tracks[1].events.filter((e) => e.type === 'programChange').length, 1);
  assert.equal(summarize(out).notes.length, 4);
  const one = splitMidi(file('format-0-three-channels.mid'), { by: 'channel', keys: ['c1'] });
  assert.equal(one.parts.length, 1);
  assert.throws(() => splitMidi(file('format-2-two-patterns.mid'), { by: 'track' }), /Format 2/);
  assert.equal(partFileName('../../x y.mid', { name: 'Lead / Vox', index: 0 }), 'x-y-01-lead-vox.mid');
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926, 'standard CRC-32 check value');
});

test('stuck-note report: missing Note Off, repeated Note On, pedal left down', () => {
  const clean = stuckNoteReport(parseSmf(file('zero-velocity-note-off.mid')));
  assert.equal(clean.ok, true, 'velocity-0 Note On counts as Note Off');
  const bad = writeSmf({ format: 1, division: 480, tracks: [
    [{ tick: 0, bytes: textMeta(0x03, 'c') }],
    [on(0, 60), on(240, 60), off(480, 60), on(0, 64, 1), { tick: 0, bytes: channelBytes('controlChange', 2, 64, 127) }, on(0, 67, 2), off(480, 67, 2)],
  ] });
  const r = stuckNoteReport(parseSmf(bad));
  assert.equal(r.ok, false);
  assert.deepEqual(r.missing.map((m) => [m.channel, m.note, m.tick]), [[2, 64, 0], [1, 60, 240]], 'the Note Off closes the first C4, so the repeat at 240 is the one left open');
  assert.deepEqual(r.repeated.map((m) => [m.channel, m.note, m.tick]), [[1, 60, 240]]);
  assert.deepEqual(r.pedal.map((p) => [p.channel, p.track]), [[3, 2]]);
  const released = writeSmf({ format: 0, division: 480, tracks: [[{ tick: 0, bytes: channelBytes('controlChange', 0, 64, 127) }, on(0, 60), off(480, 60), { tick: 960, bytes: channelBytes('controlChange', 0, 64, 0) }]] });
  assert.equal(stuckNoteReport(parseSmf(released)).ok, true);
  assert.ok(timeSignatureMeta && tempoMeta);
});
