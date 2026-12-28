// The MIDI merger, trimmer and instrument changer. A small separate model of a synth (soundsOf) says what every note
// sounds like, so the tests compare what is heard and not only which bytes were written.
import assert from 'node:assert/strict';
import test from 'node:test';
import { extractNotes, parseSmf, tempoMap, tempoMeta, textMeta, timeSignatureMeta, writeSmf } from '../src/lib/smf.mjs';
import { barToTick, timeSignatures } from '../src/tools/midi-file-common.mjs';
import { ChannelState } from '../src/tools/channel-state-core.mjs';
import { MAX_REPEATS, commonResolution, joinMidi, layerMidi, sectionLength } from '../src/tools/merge-core.mjs';
import { openForTrim, splitEvery, trimMidi } from '../src/tools/trim-core.mjs';
import { DRUM_KITS, GM_FAMILIES, changeInstruments, listInstruments } from '../src/tools/instrument-core.mjs';
import { listZip } from '../src/lib/zip.mjs';
import demos from '../site/demo-songs.mjs';
import downloads from '../site/downloads.mjs';

const Q = 480;
const BAR = 4 * Q;
const ev = (tick, ...bytes) => ({ tick, bytes });
const cc = (tick, n, v, ch = 0) => ev(tick, 0xb0 | ch, n, v);
const prog = (tick, p, ch = 0) => ev(tick, 0xc0 | ch, p);
const note = (start, length, pitch, ch = 0, v = 90) => [ev(start, 0x90 | ch, pitch, v), ev(start + length, 0x80 | ch, pitch, 0)];
const tempo = (tick, bpm) => ({ tick, bytes: tempoMeta(bpm) });
const meter = (tick, n, d) => ({ tick, bytes: timeSignatureMeta(n, d) });
const file = (tracks, { format = tracks.length > 1 ? 1 : 0, division = Q, name = 'a.mid' } = {}) => ({ name, bytes: writeSmf({ format, division, tracks: tracks.map((t) => t.flat()) }) });
const demo = (f) => ({ name: f, bytes: [...demos, ...downloads].find((d) => d.file === f).bytes });

/** Every note with its time in seconds and the program, volume, bend and pedal its channel has when it starts. */
function soundsOf(bytes) {
  const smf = parseSmf(bytes);
  assert.deepEqual([...smf.warnings, ...smf.tracks.flatMap((t) => t.warnings)], [], 'a clean file');
  const map = tempoMap(smf);
  const ends = new Map(extractNotes(smf, map).map((n) => [`${n.track}:${n.startTick}:${n.channel}:${n.pitch}`, n]));
  const state = Array.from({ length: 16 }, () => ({ program: 0, volume: 100, bend: 0, pedal: 0 }));
  const out = [];
  smf.tracks.flatMap((t, track) => t.events.map((e) => ({ e, track }))).sort((a, b) => a.e.tick - b.e.tick || a.track - b.track).forEach(({ e, track }) => {
    if (e.kind !== 'channel') return;
    const s = state[e.channel];
    if (e.type === 'programChange') s.program = e.program;
    else if (e.type === 'pitchBend') s.bend = e.bend;
    else if (e.controller === 7) s.volume = e.value;
    else if (e.controller === 64) s.pedal = e.value;
    else if (e.controller === 121) { s.bend = 0; s.pedal = 0; }
    else if (e.type === 'noteOn' && e.velocity) {
      const n = ends.get(`${track}:${e.tick}:${e.channel}:${e.note}`);
      assert.equal(n.unterminated, false, 'every note ends');
      out.push({ at: Number(map.ticksToSeconds(e.tick).toFixed(3)), length: Number((n.end - n.start).toFixed(3)), pitch: e.note, channel: e.channel, velocity: e.velocity, ...s });
    }
  });
  return out;
}

// ---------------------------------------------------------------- shared

test('bar numbers to ticks, through a change of time signature', () => {
  const smf = parseSmf(file([[meter(0, 3, 4), meter(3 * Q * 2, 4, 4), note(0, Q, 60)]]).bytes);
  assert.deepEqual([1, 2, 3, 4, 5].map((b) => barToTick(timeSignatures(smf), Q, b)), [0, 3 * Q, 6 * Q, 10 * Q, 14 * Q]);
});

test('channel state: restores bank before program, controllers, bend range and bend; CC 121 clears what it should', () => {
  const s = new ChannelState();
  const feed = (...list) => parseSmf(writeSmf({ format: 0, division: Q, tracks: [list.map((b) => ev(0, ...b))] })).tracks[0].events.forEach((e) => s.apply(e));
  feed([0xb2, 0, 8], [0xb2, 32, 1], [0xc2, 40], [0xb2, 7, 60], [0xb2, 1, 99], [0xb2, 101, 0], [0xb2, 100, 0], [0xb2, 6, 12], [0xb2, 101, 127], [0xb2, 100, 127], [0xe2, 1, 80]);
  assert.deepEqual(s.restore(2), [[0xb2, 0, 8], [0xb2, 32, 1], [0xc2, 40], [0xb2, 1, 99], [0xb2, 7, 60], [0xb2, 101, 0], [0xb2, 100, 0], [0xb2, 6, 12], [0xb2, 101, 127], [0xb2, 100, 127], [0xe2, 1, 80]]);
  feed([0xb2, 121, 0]);
  const after = s.restore(2).map(String);
  assert.ok(after.includes(String([0xb2, 7, 60])), 'volume is kept');
  assert.ok(!after.includes(String([0xb2, 1, 99])) && !after.some((b) => b.startsWith('226')), 'modulation and bend are gone');
  assert.deepEqual(s.restore(5), []);
});

// ---------------------------------------------------------------- merger

test('join: each song keeps its own tempo, meter and instruments, and the second starts on a bar line', () => {
  const a = file([[tempo(0, 60), meter(0, 3, 4), prog(0, 40), cc(0, 7, 20), cc(0, 64, 127), ev(0, 0xe0, 0, 80), note(0, 4 * Q, 60)]]); // 4 beats of 3/4: ends in bar 2
  const b = file([[note(0, Q, 72)]], { name: 'b.mid', division: 96 });
  const r = joinMidi([a, b]);
  assert.equal(r.ppq, 480);
  assert.deepEqual(r.sections.map((s) => [s.name, s.startTick, s.seconds]), [['a.mid', 0, 0], ['b.mid', 6 * Q, 6]]);
  assert.deepEqual(soundsOf(r.bytes), [
    { at: 0, length: 4, pitch: 60, channel: 0, velocity: 90, program: 40, volume: 20, bend: 2048, pedal: 127 },
    // b.mid says nothing about tempo or sound: 120 BPM, piano, volume 100, no pedal and no bend. 480 of its 96 ticks are 5 beats.
    { at: 6, length: 2.5, pitch: 72, channel: 0, velocity: 90, program: 0, volume: 100, bend: 0, pedal: 0 },
  ]);
  assert.deepEqual(timeSignatures(parseSmf(r.bytes)).map((s) => [s.tick, s.numerator]), [[0, 3], [6 * Q, 4]]);
});

test('join: the real demo songs sound the same as on their own, in both track layouts', () => {
  const songs = ['demo-bach-prelude-in-c.mid', 'demo-ode-to-joy-band.mid', 'demo-fur-elise.mid', 'smpte-division-25fps.mid', 'pitch-bend-sweep.mid'].map(demo);
  for (const tracks of ['channel', 'keep']) {
    const r = joinMidi(songs, { tracks });
    const heard = soundsOf(r.bytes);
    const key = (n) => JSON.stringify([n.pitch, n.channel, n.velocity, n.program, n.volume, n.bend, n.pedal]);
    const expected = songs.flatMap((s, i) => soundsOf(s.bytes).map((n) => ({ ...n, at: n.at + r.sections[i].seconds })));
    assert.equal(heard.length, expected.length);
    const order = (x, y) => key(x).localeCompare(key(y)) || x.at - y.at;
    heard.sort(order); expected.sort(order);
    heard.forEach((n, i) => { assert.equal(key(n), key(expected[i])); assert.ok(Math.abs(n.at - expected[i].at) < 0.002, `${n.at} ${expected[i].at}`); });
  }
});

test('join: repeats, gaps, songs that end mid-bar, and notes and pedals left hanging', () => {
  const a = { ...file([[cc(0, 64, 127), ev(0, 0x90, 60, 90), ev(Q, 0xff, 0x2f, 0)]]), repeat: 2 };
  const plain = joinMidi([a], { toBar: false });
  assert.deepEqual(plain.sections.map((s) => s.startTick), [0, Q]);
  assert.deepEqual(soundsOf(plain.bytes).map((n) => [n.at, n.length]), [[0, 0.5], [0.5, 0.5]], 'the missing Note Off is added at the end of each round');
  assert.deepEqual(joinMidi([a], { gapBars: 2 }).sections.map((s) => s.startTick), [0, 3 * BAR]);
  assert.equal(joinMidi([{ ...a, repeat: 999 }]).sections.length, MAX_REPEATS);
  const last = parseSmf(plain.bytes).tracks[1].events.filter((e) => e.controller === 64).at(-1);
  assert.deepEqual([last.tick, last.value], [2 * Q, 0]);
});

test('join: an end a few ticks past the bar line does not add an empty bar, unless a note starts there', () => {
  assert.equal(sectionLength(BAR, [], Q, true), BAR);
  assert.equal(sectionLength(BAR + 20, [], Q, true), BAR);
  assert.equal(sectionLength(BAR + 20, [], Q, true, BAR + 5), 2 * BAR);
  assert.equal(sectionLength(BAR + 100, [], Q, true), 2 * BAR);
  assert.equal(sectionLength(BAR + 100, [], Q, false), BAR + 100);
  assert.equal(sectionLength(10, [], Q, true), BAR);
});

test('merge: resolutions are combined exactly when a practical one exists', () => {
  assert.deepEqual(commonResolution([96, 480]), { ppq: 480, exact: true });
  assert.deepEqual(commonResolution([384, 480]), { ppq: 1920, exact: true });
  assert.deepEqual(commonResolution([1024, 960]), { ppq: 1024, exact: false });
  assert.match(joinMidi([file([[note(0, 1, 60)]], { division: 1024 }), file([[note(0, 1, 60)]], { division: 960 })]).warnings[0], /half a tick/);
});

test('layer: clashing channels move to free ones, drums stay, and the first file sets the tempo', () => {
  const a = file([[tempo(0, 90), prog(0, 32), note(0, Q, 40), note(0, 60, 36, 9)]]);
  const b = file([[tempo(0, 200), prog(0, 73), note(Q, Q, 72), note(0, 60, 38, 9)]], { name: 'b.mid' });
  const r = layerMidi([a, b]);
  assert.deepEqual(r.moves, [{ name: 'b.mid', from: 0, to: 1 }]);
  assert.match(r.warnings[0], /b\.mid has a different tempo/);
  assert.deepEqual(soundsOf(r.bytes).filter((n) => n.channel !== 9).map((n) => [n.at, n.pitch, n.channel, n.program]), [[0, 40, 0, 32], [0.667, 72, 1, 73]]);
  assert.equal(soundsOf(r.bytes).filter((n) => n.channel === 9).length, 2);
  const kept = layerMidi([a, b], { separate: false });
  assert.deepEqual(kept.moves, []);
  assert.match(kept.warnings.at(-1), /play on channel 1, so they share/);
});

test('layer: when all 15 channels are taken the parts share one, and that is said', () => {
  const full = file([Array.from({ length: 16 }, (_, c) => note(0, Q, 60, c))]);
  const r = layerMidi([full, file([[note(0, Q, 72)]], { name: 'b.mid' })]);
  assert.equal(r.notes, 17);
  assert.match(r.warnings.at(-1), /not enough free MIDI channels.*channel 1,/);
});

test('merge: format 2 and layered SMPTE files are refused with the file name; a damaged file is reported', () => {
  const two = demo('format-2-two-patterns.mid');
  assert.throws(() => joinMidi([two, two]), /format-2-two-patterns\.mid is a format 2 file/);
  assert.throws(() => layerMidi([demo('smpte-division-25fps.mid')]), /cannot be lined up/);
  const cut = demo('demo-ode-to-joy-band.mid');
  const r = joinMidi([{ name: 'cut.mid', bytes: cut.bytes.slice(0, 900) }, cut]);
  assert.match(r.damage[0], /^cut\.mid: /);
});

// ---------------------------------------------------------------- trimmer

const long = file([
  [tempo(0, 60), tempo(BAR, 120), meter(0, 4, 4)],
  [ev(0, ...textMeta(0x03, 'Lead')), prog(0, 73), cc(0, 7, 55), cc(BAR, 64, 127), ev(BAR, 0xe0, 0, 80), note(0, Q, 60), note(BAR + Q, 2 * BAR, 64), note(2 * BAR, Q, 65), note(2 * BAR - 20, Q, 67), note(3 * BAR, Q, 69)],
], { name: 'long.mid' });

test('trim: the cut keeps tempo, instrument, volume, pedal and bend, and restarts a held note', () => {
  const r = trimMidi(long.bytes, { unit: 'bars', from: 3, to: 3 });
  const state = { channel: 0, velocity: 90, program: 73, volume: 55, bend: 2048, pedal: 127 };
  assert.deepEqual(soundsOf(r.bytes).sort((a, b) => a.pitch - b.pitch), [
    { at: 0, length: 2, pitch: 64, ...state }, // held since bar 2 and cut at the end: a whole bar at 120 BPM
    { at: 0, length: 0.5, pitch: 65, ...state },
    { at: 0, length: 0.479, pitch: 67, ...state }, // played 20 ticks early, but meant for bar 3
  ]);
  assert.deepEqual([r.notes, r.restarted, r.shortened, r.durationSeconds], [3, 1, 1, 2]);
  assert.equal(trimMidi(long.bytes, { unit: 'bars', from: 3, to: 3 }, { held: 'drop' }).notes, 2);
  assert.deepEqual(soundsOf(trimMidi(long.bytes, { unit: 'bars', from: 2, to: 2 }).bytes).map((n) => n.pitch), [64], 'the early note is not also in bar 2');
  assert.equal(parseSmf(r.bytes).tracks[1].events[0].text, 'Lead');
  const lastPedal = parseSmf(r.bytes).tracks[1].events.filter((e) => e.controller === 64).at(-1);
  assert.deepEqual([lastPedal.tick, lastPedal.value], [BAR, 0]);
});

test('trim: a range from the start leaves everything before the cut as it was', () => {
  const song = demo('demo-ode-to-joy-band.mid').bytes;
  assert.deepEqual(soundsOf(trimMidi(song, { unit: 'bars', from: 1, to: 9 }).bytes), soundsOf(song));
  assert.deepEqual(soundsOf(trimMidi(song, { unit: 'bars', from: 1, to: 2 }).bytes), soundsOf(song).filter((n) => n.at < 8 * 60 / 116 - 1e-3));
});

test('trim: seconds, also for SMPTE files, and silence at the ends', () => {
  const quiet = file([[tempo(0, 120), note(2 * BAR + Q, Q, 60), ev(9 * BAR, 0xff, 0x2f, 0)]]).bytes;
  const s = openForTrim(quiet);
  assert.deepEqual([s.bars, s.firstBar, s.lastBar, s.firstSecond, s.lastSecond], [9, 3, 3, 4.5, 5]);
  const r = trimMidi(quiet, { unit: 'seconds', from: 4.5, to: 5 });
  assert.deepEqual([r.notes, r.durationSeconds, soundsOf(r.bytes)[0].at], [1, 0.5, 0]);
  const smpte = demo('smpte-division-25fps.mid').bytes;
  assert.equal(openForTrim(smpte).bars, null);
  assert.throws(() => trimMidi(smpte, { unit: 'bars', from: 1, to: 1 }), /no bars/);
  const whole = openForTrim(smpte);
  assert.equal(trimMidi(smpte, { unit: 'seconds', from: 0, to: whole.seconds }).notes, whole.notes.length);
});

test('trim: impossible ranges are explained', () => {
  const bad = (range) => { try { trimMidi(long.bytes, range); } catch (e) { return e.message; } return ''; };
  assert.match(bad({ unit: 'bars', from: 9, to: 10 }), /The song has 4 bars, so bar 9 is past its end/);
  assert.match(bad({ unit: 'bars', from: 3, to: 2 }), /must not come before/);
  assert.match(bad({ unit: 'bars', from: NaN, to: 2 }), /whole numbers/);
  assert.match(bad({ unit: 'seconds', from: 3, to: 3 }), /end must come after/);
  assert.match(bad({ unit: 'seconds', from: 999, to: 1000 }), /past its end/);
  assert.throws(() => openForTrim(demo('format-2-two-patterns.mid').bytes), /format 2/);
});

test('pieces: every note lands in exactly one piece, and the ZIP holds them all', () => {
  const song = demo('demo-ode-to-joy-band.mid');
  const r = splitEvery(song.bytes, 4, { baseName: 'My song.mid' });
  assert.deepEqual(r.pieces.map((p) => [p.file, p.notes]), [['My-song-bars-1-4.mid', 104], ['My-song-bars-5-8.mid', 104], ['My-song-bars-9-9.mid', 7]]);
  assert.deepEqual(listZip(r.zip).map((e) => e.name), r.pieces.map((p) => p.file));
  const cut = splitEvery(long.bytes, 1).pieces;
  assert.equal(cut.reduce((n, p) => n + p.notes - p.restarted, 0), 5);
  assert.throws(() => splitEvery(file([[note(0, Q, 60), note(600 * BAR, Q, 60)]]).bytes, 1), /601 pieces\. At most 500/);
  assert.throws(() => splitEvery(song.bytes, 0), /whole number/);
});

test('trim: a cut in seconds is exact, with none of the leeway that bar lines get', () => {
  // 120 BPM: the note runs from 0.979 to 1.5 s, across the cut at 1 s.
  const song = file([[tempo(0, 120), note(0, 100, 60), note(940, 500, 62), note(1920, Q, 64)]]).bytes;
  const cut = (range, held) => { const r = trimMidi(song, range, { held }); return extractNotes(parseSmf(r.bytes)).map((n) => [n.pitch, n.startTick, n.endTick]); };
  assert.deepEqual(cut({ unit: 'seconds', from: 0, to: 1 }), [[60, 0, 100], [62, 940, 960]], 'its first 20 ticks are inside the window');
  assert.deepEqual(cut({ unit: 'seconds', from: 1, to: 2 }), [[62, 0, 480]], 'the rest starts at the cut');
  assert.deepEqual(cut({ unit: 'seconds', from: 1, to: 2 }, 'drop'), [], 'or is left out when asked');
  assert.equal(trimMidi(song, { unit: 'seconds', from: 1, to: 2 }, { held: 'drop' }).dropped, 1);
  // A leftover of 10 ticks is short, but it is in the window that was asked for.
  assert.deepEqual(cut({ unit: 'seconds', from: 90 / 960, to: 1 }), [[60, 0, 10], [62, 850, 870]]);
  // At a bar line that was picked as a bar, a note played 20 ticks early still belongs to the bar it was meant for.
  const early = file([[tempo(0, 120), note(0, Q, 60), note(BAR - 20, Q, 62), note(2 * BAR, Q, 64)]]).bytes;
  const pitches = (range, held) => extractNotes(parseSmf(trimMidi(early, range, { held }).bytes)).map((n) => n.pitch);
  assert.deepEqual([pitches({ unit: 'bars', from: 1, to: 1 }), pitches({ unit: 'bars', from: 2, to: 2 }, 'drop')], [[60], [62]]);
  assert.deepEqual([pitches({ unit: 'seconds', from: 0, to: 2 }), pitches({ unit: 'seconds', from: 2, to: 4 }, 'drop')], [[60, 62], []]);
});

test('trim: a note that only the pedal still holds counts as sounding at the cut', () => {
  // 120 BPM. The key goes up at 0.5 s; the pedal holds the sound until 1.5 s.
  const song = (...more) => file([[tempo(0, 120), cc(0, 64, 127), note(0, Q, 60), cc(1440, 64, 0), ...more, note(4 * Q, Q, 72)]]).bytes;
  const cut = (bytes, from, to, held) => { const r = trimMidi(bytes, { unit: 'seconds', from, to }, { held }); return { ...r, list: soundsOf(r.bytes).map((n) => [n.pitch, n.at, n.length]) }; };
  const middle = cut(song(), 0.75, 1.25);
  assert.deepEqual([middle.list, middle.notes, middle.restarted, middle.shortened], [[[60, 0, 0.5]], 1, 1, 1]);
  assert.deepEqual(cut(song(), 0.75, 2).list, [[60, 0, 0.75]], 'it ends when the pedal comes up');
  assert.deepEqual(cut(song(), 0.5, 1).list, [[60, 0, 0.5]], 'also when the key goes up exactly at the cut');
  assert.deepEqual(cut(song(), 1.5, 2).list, [], 'not once the pedal is up');
  const dropped = cut(song(), 0.75, 1.25, 'drop');
  assert.deepEqual([dropped.list, dropped.dropped], [[], 1]);
  // Striking the key again ends the old sound: one restarted note, then the new one, and no Note Off that silences it.
  const again = cut(song(note(2 * Q, 60, 60)), 0.75, 1.5);
  assert.deepEqual(again.list.map(([pitch, at]) => [pitch, at]), [[60, 0], [60, 0.25]]);
  assert.ok(again.list[0][2] < 0.25 && again.list[0][2] > 0.24);
  assert.equal(again.list[1][2], 0.063);
  // The pedal and the notes may be on different tracks. Drums are not sustained.
  const split = file([[tempo(0, 120), cc(0, 64, 127), cc(0, 64, 127, 9)], [note(0, Q, 60)], [note(0, Q, 38, 9), note(4 * Q, Q, 60, 1)]]).bytes;
  assert.deepEqual(cut(split, 0.75, 1.25).list, [[60, 0, 0.5]]);
  // Reset All Controllers lifts the pedal.
  assert.deepEqual(cut(song(cc(700, 121, 0)), 0.75, 1.25).list, []);
});

test('trim: by bars, a pedal lifted just after the bar line does not repeat the old chord', () => {
  const song = (up) => file([[tempo(0, 120), cc(0, 64, 127), note(0, Q, 60), cc(BAR + up, 64, 0), note(BAR, Q, 64)]]).bytes;
  const bar2 = (up) => soundsOf(trimMidi(song(up), { unit: 'bars', from: 2, to: 2 }).bytes).map((n) => n.pitch).sort();
  assert.deepEqual([bar2(120), bar2(Q)], [[64], [60, 64]]);
});

// ---------------------------------------------------------------- instrument changer

test('instruments: listed per channel and program, with notes before any choice apart', () => {
  const smf = parseSmf(demo('demo-ode-to-joy-band.mid').bytes);
  assert.deepEqual(listInstruments(smf).map((c) => [c.channel, c.tracks[0], c.sounds]), [
    [0, 'Melody (flute)', [{ program: 73, notes: 31 }]], [1, 'Chords (strings)', [{ program: 48, notes: 51 }]],
    [2, 'Bass', [{ program: 33, notes: 33 }]], [9, 'Drums', [{ program: null, notes: 100 }]],
  ]);
});

test('instruments: only the chosen program changes, everywhere it is used', () => {
  const song = file([[note(0, Q, 60), prog(Q, 40), note(Q, Q, 62), prog(2 * Q, 73), note(2 * Q, Q, 64), prog(3 * Q, 40), note(3 * Q, Q, 65)]]).bytes;
  const programs = (options) => soundsOf(changeInstruments(song, options).bytes).map((n) => n.program);
  assert.deepEqual(programs({ programs: [{ channel: 0, from: 40, to: 41 }] }), [0, 41, 73, 41]);
  assert.deepEqual(programs({ programs: [{ channel: 0, from: null, to: 24 }] }), [24, 40, 73, 40]);
  assert.deepEqual(programs({ programs: [{ channel: 1, from: 40, to: 41 }] }), [0, 40, 73, 40]);
});

test('instruments: the bytes of the worked example, and nothing else, change', () => {
  const song = demo('demo-ode-to-joy-band.mid').bytes;
  const out = changeInstruments(song, { programs: [{ channel: 0, from: 73, to: 40 }] }).bytes;
  const at = song.findIndex((b, i) => b === 0xc0 && song[i + 1] === 73);
  const expected = Uint8Array.from(song);
  expected[at + 1] = 40;
  assert.deepEqual(out, expected);
});

test('instruments: the bank of a replaced sound goes back to 0; a kept one stays', () => {
  const song = file([[cc(0, 0, 8), cc(0, 32, 3), prog(0, 40), note(0, Q, 60), cc(Q, 0, 9), prog(Q, 50), note(Q, Q, 60)]]).bytes;
  const sent = parseSmf(changeInstruments(song, { programs: [{ channel: 0, from: 40, to: 1 }] }).bytes).tracks[0].events.filter((e) => e.type === 'controlChange' || e.type === 'programChange').map((e) => [e.controller ?? 'program', e.value ?? e.program]);
  assert.deepEqual(sent, [[0, 0], [32, 0], ['program', 1], [0, 9], [32, 3], ['program', 50]]);
});

test('instruments: a sound that was not picked keeps the bank it had, even if the file chose that bank only once', () => {
  /** The bank and program in force for every note, as a device that is sent these events hears them. */
  const heard = (bytes) => {
    const at = Array.from({ length: 16 }, () => ({ msb: 0, lsb: 0, sound: '0/0/0' }));
    const out = [];
    parseSmf(bytes).tracks.flatMap((t, track) => t.events.map((e) => ({ e, track }))).sort((a, b) => a.e.tick - b.e.tick || a.track - b.track).forEach(({ e }) => {
      if (e.kind === 'sysex') at.forEach((c) => { c.msb = c.lsb = 0; });
      if (e.kind !== 'channel') return;
      const c = at[e.channel];
      if (e.controller === 0) c.msb = e.value;
      else if (e.controller === 32) c.lsb = e.value;
      else if (e.type === 'programChange') c.sound = `${c.msb}/${c.lsb}/${e.program}`;
      else if (e.type === 'noteOn' && e.velocity) out.push(`${e.channel}:${e.note}=${c.sound}`);
    });
    return out;
  };
  const run = (tracks, options) => heard(changeInstruments(file(tracks).bytes, options).bytes);
  const swap = { programs: [{ channel: 0, from: 10, to: 40 }] };
  const bank = [cc(0, 0, 8), cc(0, 32, 4)];
  assert.deepEqual(run([[...bank, prog(0, 10), note(0, Q, 60), prog(Q, 20), note(Q, Q, 62)]], swap), ['0:60=0/0/40', '0:62=8/4/20']);
  // There and back, twice; on another channel after a move; and with the bank and programs on different tracks.
  const there = [...bank, prog(0, 10), note(0, Q, 60), prog(Q, 20), note(Q, Q, 62), prog(2 * Q, 10), note(2 * Q, Q, 64), prog(3 * Q, 20), note(3 * Q, Q, 65)];
  assert.deepEqual(run([there], swap), ['0:60=0/0/40', '0:62=8/4/20', '0:64=0/0/40', '0:65=8/4/20']);
  assert.deepEqual(run([there], { ...swap, moves: [{ channel: 0, to: 5 }] }), ['5:60=0/0/40', '5:62=8/4/20', '5:64=0/0/40', '5:65=8/4/20']);
  assert.deepEqual(run([bank, [prog(0, 10), note(0, Q, 60)], [prog(Q, 20), note(Q, Q, 62)]], swap), ['0:60=0/0/40', '0:62=8/4/20']);
  // Only half of the bank is chosen again; notes before any program; and another channel, which is left alone.
  assert.deepEqual(run([[...bank, prog(0, 10), note(0, Q, 60), cc(Q, 0, 9), prog(Q, 20), note(Q, Q, 62)]], swap), ['0:60=0/0/40', '0:62=9/4/20']);
  assert.deepEqual(run([[...bank, note(0, Q, 60), prog(Q, 20), note(Q, Q, 62)]], { programs: [{ channel: 0, from: null, to: 40 }] }), ['0:60=0/0/40', '0:62=8/4/20']);
  assert.deepEqual(run([[...bank, cc(0, 0, 3, 1), prog(0, 10), prog(0, 10, 1), note(0, Q, 60), note(Q, Q, 61, 1)]], swap), ['0:60=0/0/40', '1:61=3/0/10']);
  // GM System On between them already took the bank back to 0, so it is not brought back.
  assert.deepEqual(run([[...bank, prog(0, 10), note(0, Q, 60), ev(Q, 0xf0, 5, 0x7e, 0x7f, 9, 1, 0xf7), prog(Q, 20), note(Q, Q, 62)]], swap), ['0:60=0/0/40', '0:62=0/0/20']);
});

test('instruments: moving a channel takes everything along, and sharing one is reported', () => {
  const song = demo('demo-ode-to-joy-band.mid').bytes;
  const r = changeInstruments(song, { moves: [{ channel: 0, to: 4 }, { channel: 1, to: 2 }] });
  const strip = (n) => ({ ...n, channel: 0 });
  assert.deepEqual(soundsOf(r.bytes).filter((n) => n.channel === 4).map(strip), soundsOf(song).filter((n) => n.channel === 0));
  assert.deepEqual([r.moved, r.shared], [2, [{ to: 2, from: [1, 2] }]]);
  assert.throws(() => changeInstruments(song, { moves: [{ channel: 0, to: 16 }] }), /1 to 16/);
  assert.throws(() => changeInstruments(song, { programs: [{ channel: 0, from: 73, to: 128 }] }), /0 to 127/);
  assert.equal(GM_FAMILIES.length, 16);
  assert.ok(DRUM_KITS.every(([p]) => p >= 0 && p < 128));
});
