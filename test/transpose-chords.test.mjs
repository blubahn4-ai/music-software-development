import assert from 'node:assert/strict';
import test from 'node:test';
import { eventBytes, extractNotes, parseSmf } from '../src/lib/smf.mjs';
import { keyName, transposeKeySignature, transposeSmf, transposedFileName } from '../src/tools/transpose-core.mjs';
import { PRESETS, buildChord, chordsToMidi, diatonicQuality, makeKey } from '../src/tools/chords-core.mjs';

// ---------------------------------------------------------------- transposer fixture

const ascii = (s) => Array.from(s, (c) => c.charCodeAt(0));
function smfBytes(format, division, tracks) {
  const out = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, format, 0, tracks.length, division >> 8, division & 0xff];
  for (const body of tracks) out.push(0x4d, 0x54, 0x72, 0x6b, 0, 0, body.length >> 8, body.length & 0xff, ...body);
  return Uint8Array.from(out);
}

// Format 1, hand-encoded with running status, Note On velocity 0 releases and notes at both ends of the range.
const FIXTURE = smfBytes(1, 480, [
  [
    0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20, // tempo 120
    0x00, 0xff, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08, // 4/4
    0x00, 0xff, 0x59, 0x02, 0x02, 0x00, // D major
    0x87, 0x40, 0xff, 0x59, 0x02, 0x00, 0x01, // tick 960: A minor
    0x00, 0xff, 0x2f, 0x00,
  ],
  [
    0x00, 0xff, 0x03, 0x04, ...ascii('Lead'),
    0x00, 0xc0, 0x05, // program 5
    0x00, 0xb0, 0x07, 0x64, // CC 7
    0x00, 0x90, 0x3c, 0x64, // C4 on
    0x00, 0x40, 0x64, // running status: E4 on
    0x78, 0xa0, 0x3c, 0x30, // tick 120: poly aftertouch on C4
    0x00, 0xe0, 0x00, 0x50, // pitch bend
    0x81, 0x70, 0x90, 0x3c, 0x00, // tick 360: C4 released by Note On velocity 0
    0x00, 0x40, 0x00, // running status: E4 released
    0x00, 0x43, 0x64, // running status: G4 on
    0x83, 0x60, 0x80, 0x43, 0x40, // tick 840: G4 Note Off
    0x00, 0xff, 0x2f, 0x00,
  ],
  [
    0x00, 0x99, 0x24, 0x64, // channel 10: bass drum
    0x00, 0x26, 0x64, // running status: snare
    0x83, 0x60, 0x89, 0x24, 0x40, // tick 480: Note Off bass drum
    0x00, 0x26, 0x40, // running status: Note Off snare
    0x00, 0xff, 0x2f, 0x00,
  ],
  [
    0x00, 0x91, 0x00, 0x64, // channel 2: note 0
    0x00, 0x7f, 0x64, // running status: note 127
    0x3c, 0xa1, 0x7f, 0x20, // tick 60: poly aftertouch on 127
    0x83, 0x24, 0x81, 0x00, 0x40, // tick 480: Note Off 0
    0x00, 0x7f, 0x40, // running status: Note Off 127
    0x00, 0xff, 0x2f, 0x00,
  ],
]);

const NOTE_TYPES = new Set(['noteOn', 'noteOff', 'polyAftertouch']);
const isNoteEvent = (e) => e.kind === 'channel' && NOTE_TYPES.has(e.type);

/** Checks every event of `output` against `input`: notes moved by `map` (null = dropped), everything else byte-identical. */
function assertTransposed(input, output, map, { keyMap = (e) => Array.from(e.data) } = {}) {
  assert.equal(output.format, input.format);
  assert.deepEqual(output.division, input.division);
  assert.equal(output.tracks.length, input.tracks.length);
  input.tracks.forEach((track, t) => {
    const expected = track.events.filter((e) => !(isNoteEvent(e) && map(e) === null));
    const actual = output.tracks[t].events;
    assert.equal(actual.length, expected.length, `track ${t + 1} event count`);
    expected.forEach((e, i) => {
      const a = actual[i];
      assert.equal(a.tick, e.tick, `track ${t + 1} event ${i} tick`);
      if (isNoteEvent(e)) {
        assert.equal(a.status, e.status, 'status byte unchanged');
        assert.equal(a.note, map(e), `track ${t + 1} event ${i} pitch`);
        assert.equal(a.data[1], e.data[1], 'velocity/pressure unchanged');
      } else if (e.kind === 'meta' && e.metaType === 0x59) {
        assert.deepEqual(Array.from(a.data), keyMap(e));
      } else {
        assert.deepEqual(eventBytes(a), eventBytes(e), `track ${t + 1} event ${i} bytes unchanged`);
      }
    });
  });
}

const fold = (n) => {
  while (n > 127) n -= 12;
  while (n < 0) n += 12;
  return n;
};

test('fixture parses with running status, as intended', () => {
  const smf = parseSmf(FIXTURE);
  assert.deepEqual(smf.warnings, []);
  assert.equal(smf.format, 1);
  assert.equal(smf.tracks.length, 4);
  assert.equal(extractNotes(smf).length, 7);
});

test('transposer: +3, drums skipped, out-of-range notes folded by octaves', () => {
  const input = parseSmf(FIXTURE);
  const { bytes, report } = transposeSmf(FIXTURE, { semitones: 3 });
  const output = parseSmf(bytes);
  assert.deepEqual(output.warnings, []);
  assertTransposed(input, output, (e) => (e.channel === 9 ? e.note : fold(e.note + 3)), {
    keyMap: (e) => (e.data[1] === 0 ? [0xff, 0] : [0xfd, 1]), // D major -> F major (1 flat); A minor -> C minor (3 flats)
  });
  assert.equal(report.notesTransposed, 5);
  assert.equal(report.notesMovedByOctave, 1); // 127 + 3 = 130 -> 118
  assert.equal(report.notesDropped, 0);
  assert.equal(report.drumNotesSkipped, 2);
  assert.deepEqual(report.before, { low: 0, high: 127 });
  assert.deepEqual(report.after, { low: 3, high: 118 });
  assert.deepEqual(report.keyChanges.map((k) => `${k.from} -> ${k.to}`), ['D major -> F major', 'A minor -> C minor']);
  // Note On/Off pairs still match: same notes, same timing, nothing left hanging.
  const before = extractNotes(input);
  const after = extractNotes(output);
  assert.equal(after.length, before.length);
  assert.ok(after.every((n) => !n.unterminated));
  const shift = (n) => (n.channel === 9 ? n.pitch : fold(n.pitch + 3));
  const sig = (n, pitch) => `${n.track}:${n.channel}:${pitch}:${n.startTick}-${n.endTick}`;
  assert.deepEqual(after.map((n) => sig(n, n.pitch)).sort(), before.map((n) => sig(n, shift(n))).sort());
});

test('transposer: −3 folds note 0 up to 9; key signatures go to B major and F♯ minor', () => {
  const input = parseSmf(FIXTURE);
  const { bytes, report } = transposeSmf(FIXTURE, { semitones: -3 });
  assertTransposed(input, parseSmf(bytes), (e) => (e.channel === 9 ? e.note : fold(e.note - 3)), {
    keyMap: (e) => (e.data[1] === 0 ? [0x05, 0] : [0x03, 1]),
  });
  assert.equal(report.notesMovedByOctave, 1);
  assert.deepEqual(report.after, { low: 9, high: 124 });
});

test('transposer: drop policy removes out-of-range notes with their Note Off and aftertouch', () => {
  const input = parseSmf(FIXTURE);
  for (const [semitones, lost] of [[3, 127], [-3, 0]]) {
    const { bytes, report } = transposeSmf(FIXTURE, { semitones, outOfRange: 'drop' });
    const output = parseSmf(bytes);
    const map = (e) => (e.channel === 9 ? e.note : e.channel === 1 && e.note === lost ? null : e.note + semitones);
    assertTransposed(input, output, map, { keyMap: (e) => Array.from(transposeKeySignatureBytes(e, semitones)) });
    assert.equal(report.notesDropped, 1);
    assert.equal(report.eventsDropped, lost === 127 ? 3 : 2); // On + aftertouch + Off for 127; On + Off for 0
    const notes = extractNotes(output);
    assert.equal(notes.length, 6);
    assert.ok(notes.every((n) => !n.unterminated));
  }
});

function transposeKeySignatureBytes(e, semitones) {
  const sf = e.data[0] > 127 ? e.data[0] - 256 : e.data[0];
  const next = transposeKeySignature(sf, e.data[1] === 1, semitones);
  return [next.sharpsFlats & 0xff, e.data[1]];
}

test('transposer: drums can be included, key signatures can be left alone, 0 semitones changes nothing', () => {
  const input = parseSmf(FIXTURE);
  const withDrums = transposeSmf(FIXTURE, { semitones: 2, skipDrums: false, keySignatures: false });
  assertTransposed(input, parseSmf(withDrums.bytes), (e) => fold(e.note + 2));
  assert.equal(withDrums.report.drumNotesSkipped, 0);
  assert.equal(withDrums.report.notesTransposed, 7);
  assert.deepEqual(withDrums.report.keyChanges, []);
  const same = transposeSmf(FIXTURE, { semitones: 0 });
  assertTransposed(input, parseSmf(same.bytes), (e) => e.note);
  // Up and back down restores every event except the note that was folded (127 -> 120 -> 115).
  const back = parseSmf(transposeSmf(transposeSmf(FIXTURE, { semitones: 5 }).bytes, { semitones: -5 }).bytes);
  assertTransposed(input, back, (e) => (e.channel === 1 && e.note === 127 ? 115 : e.note));
});

test('transposer: octave folding that lands on a sounding pitch is reported as an overlap', () => {
  // Notes 108 and 120 sound together; +24 sends them to 132 -> 120 and 144 -> 120.
  const bytes = smfBytes(0, 96, [[0x00, 0x90, 108, 100, 0x00, 120, 100, 0x60, 0x80, 108, 0, 0x00, 120, 0, 0x00, 0xff, 0x2f, 0x00]]);
  const { report } = transposeSmf(bytes, { semitones: 24 });
  assert.equal(report.notesMovedByOctave, 2);
  assert.equal(report.overlaps, 1);
});

test('transposer: rejects bad options and non-MIDI input', () => {
  assert.throws(() => transposeSmf(FIXTURE, { semitones: 1.5 }), RangeError);
  assert.throws(() => transposeSmf(FIXTURE, { semitones: 3, outOfRange: 'clip' }), RangeError);
  assert.throws(() => transposeSmf(new TextEncoder().encode('not a midi file at all')), /MThd/);
});

test('key signatures: fewest accidentals, mode kept', () => {
  const t = (key, minor, semitones) => {
    const sf = minor ? ['A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯', 'G♯', 'D♯', 'A♯'].indexOf(key) - 7 : ['C♭', 'G♭', 'D♭', 'A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯'].indexOf(key) - 7;
    const r = transposeKeySignature(sf, minor, semitones);
    return keyName(r.sharpsFlats, r.minor);
  };
  assert.equal(t('D', false, 3), 'F major');
  assert.equal(t('A', true, 2), 'B minor');
  assert.equal(t('F♯', false, 1), 'G major');
  assert.equal(t('C', false, 1), 'D♭ major');
  assert.equal(t('C', false, 6), 'F♯ major'); // tie, moving up: sharps
  assert.equal(t('C', false, -6), 'G♭ major'); // tie, moving down: flats
  assert.equal(t('F', false, 1), 'G♭ major'); // tie, original uses flats
  assert.equal(t('G', false, -1), 'F♯ major'); // tie, original uses sharps
  assert.equal(t('B', false, 1), 'C major');
  assert.equal(t('C♯', true, -1), 'C minor');
  assert.equal(t('E', true, -1), 'D♯ minor'); // tie, original uses sharps
  assert.equal(t('F', true, -2), 'E♭ minor'); // tie, original uses flats
  assert.equal(t('C♭', false, 2), 'D♭ major');
  assert.equal(t('C♯', false, 12), 'C♯ major'); // whole octaves keep the original spelling
  assert.equal(t('E♭', true, -24), 'E♭ minor');
  // Exhaustive: the tonic moves by the interval and no result needs more than six accidentals.
  for (let sf = -7; sf <= 7; sf++) {
    for (const minor of [false, true]) {
      for (let s = -24; s <= 24; s++) {
        const r = transposeKeySignature(sf, minor, s);
        const tonic = (sf2) => (((sf2 * 7 + (minor ? 9 : 0)) % 12) + 12) % 12;
        assert.equal(tonic(r.sharpsFlats), (((tonic(sf) + s) % 12) + 12) % 12);
        assert.equal(r.minor, minor);
        if (s % 12 !== 0) assert.ok(Math.abs(r.sharpsFlats) <= 6);
      }
    }
  }
});

test('output file name', () => {
  assert.equal(transposedFileName('Song.mid', 3), 'Song-transposed-+3.mid');
  assert.equal(transposedFileName('take 2.MIDI', -12), 'take 2-transposed--12.mid');
  assert.equal(transposedFileName('', 0), 'midi-file-transposed-+0.mid');
});

// ---------------------------------------------------------------- chords

const chord = (tonic, mode, spec) => buildChord(makeKey(tonic, mode), spec);
const names = (c) => c.notes.map((n) => n.octaveName).join(' ');

test('keys: scales and key signatures', () => {
  const cases = [
    ['C', 'major', 'C D E F G A B', 0], ['G', 'major', 'G A B C D E F♯', 1], ['F', 'major', 'F G A B♭ C D E', -1],
    ['E♭', 'major', 'E♭ F G A♭ B♭ C D', -3], ['F♯', 'major', 'F♯ G♯ A♯ B C♯ D♯ E♯', 6],
    ['B♭', 'minor', 'B♭ C D♭ E♭ F G♭ A♭', -5], ['C♯', 'minor', 'C♯ D♯ E F♯ G♯ A B', 4],
  ];
  for (const [tonic, mode, scale, sf] of cases) {
    const key = makeKey(tonic, mode);
    assert.equal(key.scale.map((n) => n.name).join(' '), scale, `${tonic} ${mode}`);
    assert.equal(key.sharpsFlats, sf);
  }
  assert.equal(makeKey(1, 'major').name, 'D♭ major');
  assert.equal(makeKey(1, 'minor').name, 'C♯ minor');
  assert.equal(makeKey(6, 'major').name, 'F♯ major');
  assert.equal(makeKey(3, 'minor').name, 'E♭ minor');
});

test('diatonic triads and sevenths: qualities and Roman numerals', () => {
  const romans = (tonic, mode, quality) => Array.from({ length: 7 }, (_, d) => chord(tonic, mode, { degree: d, quality }).roman).join(' ');
  assert.equal(romans('C', 'major'), 'I ii iii IV V vi vii°');
  assert.equal(romans('B♭', 'minor'), 'i ii° III iv v VI VII');
  assert.equal(romans('G', 'major', 'diatonic7'), 'Imaj7 ii7 iii7 IVmaj7 V7 vi7 viiø7');
  assert.equal(romans('C♯', 'minor', 'diatonic7'), 'i7 iiø7 IIImaj7 iv7 v7 VImaj7 VII7');
  assert.equal(diatonicQuality(makeKey('E♭', 'major'), 4, true), '7');
});

test('chord spelling and MIDI numbers in several keys', () => {
  const cases = [
    ['C', 'major', 0, 'C', 'C4 E4 G4', [60, 64, 67]],
    ['C', 'major', 6, 'B°', 'B4 D5 F5', [71, 74, 77]],
    ['G', 'major', 4, 'D', 'D4 F♯4 A4', [62, 66, 69]],
    ['G', 'major', 6, 'F♯°', 'F♯4 A4 C5', [66, 69, 72]],
    ['F', 'major', 3, 'B♭', 'B♭4 D5 F5', [70, 74, 77]],
    ['E♭', 'major', 3, 'A♭', 'A♭4 C5 E♭5', [68, 72, 75]],
    ['F♯', 'major', 6, 'E♯°', 'E♯4 G♯4 B4', [65, 68, 71]],
    ['F♯', 'major', 0, 'F♯', 'F♯4 A♯4 C♯5', [66, 70, 73]],
    ['B♭', 'minor', 0, 'B♭m', 'B♭4 D♭5 F5', [70, 73, 77]],
    ['B♭', 'minor', 1, 'C°', 'C4 E♭4 G♭4', [60, 63, 66]],
    ['B♭', 'minor', 5, 'G♭', 'G♭4 B♭4 D♭5', [66, 70, 73]],
    ['C♯', 'minor', 0, 'C♯m', 'C♯4 E4 G♯4', [61, 64, 68]],
    ['C♯', 'minor', 6, 'B', 'B4 D♯5 F♯5', [71, 75, 78]],
  ];
  for (const [tonic, mode, degree, symbol, spelled, midi] of cases) {
    const c = chord(tonic, mode, { degree });
    assert.equal(c.symbol, symbol, `${tonic} ${mode} degree ${degree + 1}`);
    assert.equal(names(c), spelled);
    assert.deepEqual(c.midi, midi);
  }
  const eSharp = chord('F♯', 'major', { degree: 6 });
  assert.equal(eSharp.name, 'E♯ diminished');
  assert.equal(eSharp.spelling.join('–'), 'E♯–G♯–B');
  assert.equal(chord('E♭', 'major', { degree: 3 }).name, 'A♭ major');
  // Overriding v in C♯ minor to major gives the harmonic-minor dominant, spelled with B♯.
  const dominant = chord('C♯', 'minor', { degree: 4, quality: 'major' });
  assert.equal(dominant.roman, 'V');
  assert.equal(names(dominant), 'G♯4 B♯4 D♯5');
  assert.deepEqual(dominant.midi, [68, 72, 75]);
  assert.equal(names(chord('E♭', 'major', { degree: 4, quality: '7' })), 'B♭4 D5 F5 A♭5');
});

test('all chord qualities on C', () => {
  const expected = {
    major: ['C', 'C E G', [60, 64, 67]], minor: ['Cm', 'C E♭ G', [60, 63, 67]], dim: ['C°', 'C E♭ G♭', [60, 63, 66]],
    aug: ['C+', 'C E G♯', [60, 64, 68]], sus2: ['Csus2', 'C D G', [60, 62, 67]], sus4: ['Csus4', 'C F G', [60, 65, 67]],
    6: ['C6', 'C E G A', [60, 64, 67, 69]], m6: ['Cm6', 'C E♭ G A', [60, 63, 67, 69]], 7: ['C7', 'C E G B♭', [60, 64, 67, 70]],
    maj7: ['Cmaj7', 'C E G B', [60, 64, 67, 71]], m7: ['Cm7', 'C E♭ G B♭', [60, 63, 67, 70]],
    dim7: ['C°7', 'C E♭ G♭ B♭♭', [60, 63, 66, 69]], m7b5: ['Cm7♭5', 'C E♭ G♭ B♭', [60, 63, 66, 70]],
    9: ['C9', 'C E G B♭ D', [60, 64, 67, 70, 74]], add9: ['Cadd9', 'C E G D', [60, 64, 67, 74]],
  };
  for (const [quality, [symbol, spelling, midi]] of Object.entries(expected)) {
    const c = chord('C', 'major', { degree: 0, quality });
    assert.equal(c.symbol, symbol);
    assert.equal(c.spelling.join(' '), spelling, quality);
    assert.deepEqual(c.midi, midi, quality);
  }
});

test('inversions, voicings and octaves', () => {
  assert.deepEqual(chord('C', 'major', { degree: 0, inversion: 1 }).midi, [64, 67, 72]);
  assert.equal(chord('C', 'major', { degree: 0, inversion: 1 }).symbol, 'C/E');
  assert.deepEqual(chord('C', 'major', { degree: 0, inversion: 2 }).midi, [67, 72, 76]);
  assert.equal(chord('C', 'major', { degree: 0, inversion: 2 }).symbol, 'C/G');
  const g7 = chord('C', 'major', { degree: 4, quality: '7', inversion: 3 });
  assert.equal(g7.symbol, 'G7/F');
  assert.equal(names(g7), 'F5 G5 B5 D6');
  assert.deepEqual(g7.midi, [77, 79, 83, 86]);
  assert.equal(chord('F♯', 'major', { degree: 6, inversion: 1 }).symbol, 'E♯°/G♯');
  assert.throws(() => chord('C', 'major', { degree: 0, inversion: 3 }), RangeError);
  assert.deepEqual(chord('C', 'major', { degree: 0, voicing: 'open' }).midi, [60, 67, 76]);
  assert.deepEqual(chord('C', 'major', { degree: 0, voicing: 'bass', inversion: 1 }).midi, [52, 64, 67, 72]);
  assert.deepEqual(chord('C', 'major', { degree: 0, octave: 2 }).midi, [36, 40, 43]);
  // C♭ and B♯ belong to the octave of their letter: C♭4 is MIDI 59.
  assert.equal(chord('C♭', 'major', { degree: 0 }).notes[0].octaveName, 'C♭4');
  assert.equal(chord('C♭', 'major', { degree: 0 }).midi[0], 59);
});

test('chord export: format 1, conductor track, sustained chords, offs before ons', () => {
  const key = makeKey('E♭', 'major');
  const preset = PRESETS.find((p) => p.id === 'pop');
  const chords = preset.degrees.map((degree, i) => buildChord(key, { degree, inversion: i === 3 ? 2 : 0 }));
  const bytes = chordsToMidi(chords, { key, bpm: 120, beatsPerChord: 2, velocity: 80, title: 'E♭ major: I–V–vi–IV' });
  const smf = parseSmf(bytes);
  assert.deepEqual(smf.warnings, []);
  assert.equal(smf.format, 1);
  assert.equal(smf.tracks.length, 2);
  assert.deepEqual(smf.division, { type: 'ppq', ticksPerQuarter: 480 });
  const conductor = smf.tracks[0].events;
  assert.equal(conductor.find((e) => e.metaType === 0x03).text, 'Eb major: I-V-vi-IV');
  assert.equal(conductor.find((e) => e.metaType === 0x51).bpm, 120);
  assert.equal(conductor.find((e) => e.metaType === 0x58).numerator, 4);
  assert.equal(conductor.find((e) => e.metaType === 0x59).key, 'E♭ major');
  assert.deepEqual(conductor.filter((e) => e.metaType === 0x06).map((e) => `${e.tick}:${e.text}`), ['0:Eb', '960:Bb', '1920:Cm', '2880:Ab/Eb']);
  assert.equal(conductor.at(-1).tick, 3840);
  assert.ok(smf.tracks[1].events.some((e) => e.type === 'programChange' && e.program === 0));
  const notes = extractNotes(smf);
  assert.equal(notes.length, 12);
  const expected = [[63, 67, 70], [70, 74, 77], [60, 63, 67], [75, 80, 84]];
  expected.forEach((pitches, i) => {
    const group = notes.filter((n) => n.startTick === i * 960);
    assert.deepEqual(group.map((n) => n.pitch), pitches, `chord ${i + 1} pitches`);
    for (const n of group) {
      assert.equal(n.endTick, (i + 1) * 960);
      assert.equal(n.velocity, 80);
      assert.equal(n.channel, 0);
      assert.equal(n.track, 1);
      assert.equal(n.unterminated, false);
    }
  });
  assert.equal(notes.at(-1).end, 4); // 8 beats at 120 BPM
  // At each chord change every Note Off precedes every Note On at that tick (B♭4 repeats from I to V).
  for (let tick = 960; tick < 3840; tick += 960) {
    const at = smf.tracks[1].events.filter((e) => e.tick === tick && e.kind === 'channel');
    const lastOff = at.findLastIndex((e) => e.type === 'noteOff');
    const firstOn = at.findIndex((e) => e.type === 'noteOn');
    assert.ok(lastOff >= 0 && firstOn > lastOff, `tick ${tick}`);
  }
});

test('chord export rejects bad settings', () => {
  const key = makeKey('C');
  const c = [buildChord(key, { degree: 0 })];
  assert.throws(() => chordsToMidi([], { key }), RangeError);
  assert.throws(() => chordsToMidi(c, { key, velocity: 0 }), RangeError);
  assert.throws(() => chordsToMidi(c, { key, beatsPerChord: 0 }), RangeError);
  assert.throws(() => chordsToMidi(c, { key, bpm: 500 }), RangeError);
});
