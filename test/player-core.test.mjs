import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { channelBytes, extractNotes, parseSmf, tempoMap, tempoMeta, textMeta, timeSignatureMeta, writeSmf } from '../src/lib/smf.mjs';
import {
  activeNotes, applyPlayback, buildCoverIndex, buildParts, controllerGain, firstSoundingIndex, instrumentName, keyboardLayout,
  partKey, pedalIntervals, pinchZoom, shortcutFor, stepSpeed, trackNames,
} from '../src/tools/player-core.mjs';
import { SPEEDS, fallingGeometry, fallY, prepareSong, stepBar, visibleSlice } from '../src/tools/midi-player.mjs';
import { lowerBoundByStart } from '../src/tools/synth.mjs';
import { planRender } from '../src/tools/wav-core.mjs';
import { parseUsage, FEATURE_ACTIONS } from '../src/usage-schema.mjs';
import demos from '../site/demo-songs.mjs';

const ev = (tick, bytes) => ({ tick, bytes });
const on = (tick, note, velocity = 100, channel = 0) => ev(tick, channelBytes('noteOn', channel, note, velocity));
const off = (tick, note, channel = 0) => ev(tick, channelBytes('noteOff', channel, note, 0));
const cc = (tick, controller, value, channel = 0) => ev(tick, channelBytes('controlChange', channel, controller, value));
const prog = (tick, p, channel = 0) => ev(tick, channelBytes('programChange', channel, p));

/** 120 BPM, 480 PPQ: one quarter note = 0.5 s. */
function song(tracks) {
  const bytes = writeSmf({ format: 1, division: 480, tracks: [[ev(0, tempoMeta(120)), ev(0, timeSignatureMeta(4, 4))], ...tracks] });
  const smf = parseSmf(bytes);
  const map = tempoMap(smf);
  const notes = extractNotes(smf, map);
  const result = applyPlayback(smf, notes, map);
  return { smf, notes, map, ...result };
}

test('player accuracy: sustain pedal holds released notes until it is lifted', () => {
  const { notes, pedalled } = song([[
    cc(0, 64, 127), on(0, 60), off(240, 60), // released while the pedal is down
    on(480, 64), off(720, 64),
    cc(960, 64, 0), // lifted at 0.5 s... at tick 960 = 1.0 s
    on(1200, 67), off(1440, 67), // after the pedal: unchanged
  ]]);
  const by = Object.fromEntries(notes.map((n) => [n.pitch, n]));
  assert.equal(by[60].end, 0.25);
  assert.equal(by[60].soundEnd, 1);
  assert.equal(by[64].soundEnd, 1);
  assert.equal(by[67].soundEnd, by[67].end);
  assert.equal(pedalled, 2);
});

test('player accuracy: re-striking a key cuts the pedalled note; re-pedalling at the release tick does not hold it', () => {
  const { notes } = song([[
    cc(0, 64, 127), on(0, 60), off(100, 60), on(480, 60), off(600, 60), cc(1920, 64, 0),
    // Re-pedal: lifted and pressed again on the tick the chord is released.
    cc(1920, 64, 127), on(1920, 72), off(2400, 72), cc(2400, 64, 0), cc(2400, 64, 127), cc(2880, 64, 0),
  ]]);
  const c4 = notes.filter((n) => n.pitch === 60);
  assert.equal(c4[0].soundEnd, 0.5, 'the first C4 rings until the key is struck again');
  assert.equal(c4[1].soundEnd, 2, 'the second rings until the pedal is lifted');
  const c5 = notes.find((n) => n.pitch === 72);
  assert.equal(c5.soundEnd, c5.end, 'a note released exactly when the pedal is pressed again is not caught');
});

test('player accuracy: pedal never held past the song; drums ignore it; never shorter than written', () => {
  const { notes } = song([
    [cc(0, 64, 127), on(0, 60), off(480, 60), on(0, 62), off(960, 62), ev(1920, [0xff, 0x2f, 0x00])], // pedal never released
    [cc(0, 64, 127, 9), on(0, 36, 100, 9), off(120, 36, 9)],
  ]);
  const by = Object.fromEntries(notes.map((n) => [n.pitch, n]));
  assert.equal(by[60].soundEnd, 2, 'held to the end of the song');
  assert.equal(by[36].soundEnd, by[36].end, 'drums are not sustained');
  for (const n of notes) assert.ok(n.soundEnd >= n.end);
  assert.deepEqual(pedalIntervals([{ tick: 0, value: 127 }, { tick: 5, value: 100 }, { tick: 10, value: 0 }, { tick: 20, value: 64 }]), [{ down: 0, up: 10 }, { down: 20, up: Infinity }]);
});

test('player accuracy: programs, channel volume and expression at each note start', () => {
  const { notes } = song([[
    prog(0, 33), cc(0, 7, 127), on(0, 40), off(480, 40),
    prog(480, 0), cc(480, 7, 64), on(480, 60), off(960, 60), // same tick as the changes: they apply
    cc(960, 11, 64), on(960, 62), off(1440, 62),
  ]]);
  assert.deepEqual(notes.map((n) => n.program), [33, 0, 0]);
  assert.equal(notes[0].level, 1, 'the loudest note is 1');
  assert.ok(Math.abs(notes[1].level - (64 / 127) ** 2) < 1e-9, 'CC7 64 is about −12 dB');
  assert.ok(Math.abs(notes[2].level - (64 / 127) ** 4) < 1e-9, 'CC7 64 and CC11 64');
  assert.ok(Math.abs(controllerGain(100, 127) - (100 / 127) ** 2) < 1e-12);
  const silent = song([[cc(0, 7, 0), on(0, 60), off(480, 60)]]);
  assert.equal(silent.notes[0].level, 0, 'volume 0 stays silent');
});

test('player parts: tracks on one channel are separate parts with names and instruments', () => {
  const { smf, notes } = song([
    [ev(0, textMeta(0x03, 'Right hand')), prog(0, 0), on(0, 72), off(480, 72)],
    [ev(0, textMeta(0x03, 'Left hand')), on(0, 48), off(480, 48), on(480, 43), off(960, 43)],
    [ev(0, textMeta(0x03, 'Drums')), on(0, 36, 100, 9), off(120, 36, 9)],
  ]);
  const parts = buildParts(smf, notes);
  assert.deepEqual(parts.map((p) => [p.key, p.label, p.instrument, p.notes, p.low, p.high]), [
    [partKey(1, 0), 'Right hand', 'Acoustic Grand Piano', 1, 72, 72],
    [partKey(2, 0), 'Left hand', 'Acoustic Grand Piano', 2, 43, 48],
    [partKey(3, 9), 'Drums', 'Drum kit', 1, 36, 36],
  ]);
  assert.match(parts[1].detail, /channel 1 · track 3/);
  assert.equal(instrumentName(0, [0, 33]), 'Acoustic Grand Piano + 1 more');
});

test('player parts: a format 0 track with several channels is labelled by instrument', () => {
  const bytes = writeSmf({ format: 0, division: 480, tracks: [[ev(0, textMeta(0x03, 'Song')), prog(0, 33, 1), on(0, 60), off(480, 60), on(0, 36, 90, 1), off(480, 36, 1)]] });
  const s = prepareSong(bytes);
  assert.deepEqual(s.parts.map((p) => p.label), ['Song: Acoustic Grand Piano', 'Song: Electric Bass (finger)']);
  assert.ok(!/track/.test(s.parts[0].detail), 'one-track files do not mention the track');
  const long = parseSmf(writeSmf({ format: 0, division: 480, tracks: [[ev(0, textMeta(0x03, `  A\u0001 ${'x'.repeat(60)}  `))]] }));
  assert.equal(trackNames(long)[0].length, 40);
  assert.ok(trackNames(long)[0].startsWith('A x'));
});

test('player falling notes: keyboard layout starts and ends on white keys and fills the width', () => {
  const kb = keyboardLayout(61, 66, 300); // C#4..F#4 widens to C4..G4
  assert.equal(kb.low, 60);
  assert.equal(kb.high, 67);
  const whites = kb.keys.filter((k) => !k.black);
  assert.equal(whites.length, 5);
  assert.equal(kb.whiteWidth, 60);
  assert.equal(whites[4].x + whites[4].width, 300);
  const cs = kb.keys.find((k) => k.pitch === 61);
  assert.ok(cs.black && Math.abs(cs.x + cs.width / 2 - 60) < 1e-9, 'C# sits on the C–D boundary');
  const full = keyboardLayout(21, 108, 1040);
  assert.equal(full.keys.filter((k) => !k.black).length, 52, '88 keys have 52 white keys');
  const g = fallingGeometry(400);
  assert.equal(g.hitY + g.keyboard, 400);
  assert.equal(fallY(g, 10, 10, 100), g.hitY, 'a note reaches the keys when it sounds');
  assert.equal(fallY(g, 10, 11, 100), g.hitY - 100);
});

test('player drawing index: long notes stay visible without scanning from the start', () => {
  const notes = [{ start: 0, end: 100 }, ...Array.from({ length: 1000 }, (_, i) => ({ start: i * 0.1, end: i * 0.1 + 0.05 }))].sort((a, b) => a.start - b.start);
  const cover = buildCoverIndex(notes);
  const from = firstSoundingIndex(cover, notes, 50, lowerBoundByStart);
  assert.equal(notes[from].end, 100, 'the long note that started at 0 is found at 50 s');
  const [a, b] = visibleSlice(notes, 50, 51, 100, cover);
  const shown = notes.slice(a, b).filter((n) => n.end >= 50);
  assert.equal(shown.length, 1 + 10);
  const short = buildCoverIndex([{ start: 0, end: 1 }, { start: 5, end: 6 }]);
  assert.equal(firstSoundingIndex(short, [{ start: 0, end: 1 }, { start: 5, end: 6 }], 3, lowerBoundByStart), 1);
  assert.deepEqual(activeNotes([{ start: 0, end: 1 }, { start: 0.5, end: 2 }, { start: 3, end: 4 }], 0.75, 2, lowerBoundByStart), [0, 1]);
});

test('player performance: a 200,000-note file prepares in well under two seconds', () => {
  const events = [];
  for (let i = 0; i < 200_000; i++) {
    const tick = i * 24;
    events.push(on(tick, 36 + (i % 60), 90, i % 3), off(tick + 96, 36 + (i % 60), i % 3));
    if (i % 500 === 0) events.push(cc(tick, 64, i % 1000 ? 0 : 127), prog(tick, i % 128, i % 3));
  }
  const bytes = writeSmf({ format: 0, division: 480, tracks: [events] });
  const started = performance.now();
  const s = prepareSong(bytes);
  const ms = performance.now() - started;
  assert.equal(s.notes.length, 200_000);
  assert.ok(ms < 2000, `prepared in ${ms.toFixed(0)} ms`);
  const plan = planRender(s); // used to spread every note end into Math.max and overflow the stack
  assert.ok(plan.seconds > 0);
});

test('player shortcuts, speeds and pinch zoom', () => {
  const k = (key, extra = {}) => shortcutFor({ key, code: '', repeat: false, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, ...extra });
  assert.equal(k(' ', { code: 'Space' }), 'play');
  assert.equal(k(' ', { code: 'Space', repeat: true }), null, 'holding Space does not toggle repeatedly');
  assert.equal(k('ArrowLeft'), 'back');
  assert.equal(k('ArrowRight', { shiftKey: true }), 'nextBar');
  assert.equal(k('f'), 'fullscreen');
  assert.equal(k('V'), 'view');
  assert.equal(k('['), 'loopStart');
  assert.equal(k('>', { shiftKey: true }), 'faster');
  assert.equal(k('f', { ctrlKey: true }), null, 'browser shortcuts are left alone');
  assert.equal(k('r'), null);
  assert.equal(stepSpeed(SPEEDS, 1, -1), 0.9);
  assert.equal(stepSpeed(SPEEDS, 1, 1), 1.1);
  assert.equal(stepSpeed(SPEEDS, 0.25, -1), 0.25);
  assert.equal(stepSpeed(SPEEDS, 2, 1), 2);
  assert.ok(SPEEDS[0] === 0.25 && SPEEDS.at(-1) === 2);
  assert.equal(pinchZoom(100, 50, 100, 10, 400), 200);
  assert.equal(pinchZoom(100, 50, 1000, 10, 400), 400);
  assert.equal(pinchZoom(100, 0, 100, 10, 400), 100);
  const bars = [{ bar: 1, time: 0 }, { bar: 2, time: 2 }, { bar: 3, time: 4 }];
  assert.equal(stepBar(bars, 0.5, 1, 6), 2);
  assert.equal(stepBar(bars, 2.1, -1, 6), 0, 'just after a bar line, back goes to the previous bar');
  assert.equal(stepBar(bars, 3, -1, 6), 2);
  assert.equal(stepBar(bars, 4.5, 1, 6), 6);
});

test('usage: player feature counts are allowed, values are not', () => {
  for (const action of FEATURE_ACTIONS) assert.ok(parseUsage(JSON.stringify({ tool: 'midi-player', action, source: 'demo' })), action);
  assert.equal(parseUsage('{"tool":"midi-player","action":"speed","source":"file","value":0.5}'), null, 'no setting values');
  assert.equal(parseUsage('{"tool":"midi-player","action":"speed:0.5","source":"file"}'), null);
});

test('demo songs: valid files whose facts match the page', () => {
  const page = readFileSync(new URL('../site/pages/tools--midi-player.mjs', import.meta.url), 'utf8');
  assert.ok(page.includes('demos.map'), 'the page lists every demo');
  for (const d of demos) {
    assert.match(d.file, /^demo-[a-z0-9-]+\.mid$/);
    const s = prepareSong(d.bytes);
    assert.equal(s.smf.warnings.length, 0, d.file);
    assert.ok(s.smf.tracks.every((t) => !t.warnings.length), d.file);
    assert.equal(s.smf.tracks.length, d.expect.tracks, d.file);
    assert.equal(s.parts.length, d.expect.parts, d.file);
    assert.equal(s.notes.length, d.expect.notes, d.file);
    assert.equal(s.bars.length - 1, d.expect.bars, d.file);
    assert.equal(+s.duration.toFixed(2), d.expect.seconds, d.file);
    assert.equal(s.pedalled, d.expect.pedalled, d.file);
    assert.equal(Math.round(s.tempos[0].bpm), d.expect.tempo, d.file);
    assert.ok(s.notes.every((n) => !n.unterminated), d.file);
    assert.ok(s.parts.every((p) => p.trackName), `${d.file}: every part is named`);
    assert.ok(d.description.length <= 200 && d.button.length <= 26);
  }
  // Bach: both hands on channel 1, separate parts; Ode to Joy: four channels with different volumes.
  const bach = prepareSong(demos[0].bytes);
  assert.deepEqual(bach.parts.map((p) => [p.label, p.channel]), [['Right hand', 0], ['Left hand', 0]]);
  const ode = prepareSong(demos[2].bytes);
  assert.deepEqual(ode.parts.map((p) => p.channel), [0, 1, 2, 9]);
  assert.ok(new Set(ode.notes.map((n) => n.level.toFixed(2))).size >= 3);
});
