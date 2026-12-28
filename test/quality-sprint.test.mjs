// Regression tests for the December 27 fixes: each fails on the code before it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { channelBytes, extractNotes, parseSmf, rewriteSmf, tempoMap, writeSmf } from '../src/lib/smf.mjs';
import { applyPlayback, bendTimelines, bendsFor } from '../src/tools/player-core.mjs';
import { PreviewSynth } from '../src/tools/synth.mjs';
import { matchNotes } from '../src/tools/compare-core.mjs';
import { convertMidi } from '../src/tools/midi-to-musicxml-core.mjs';
import { splitMidi } from '../src/tools/split-core.mjs';
import { errorMessage } from '../src/tools/midi-error.mjs';

const ev = (tick, ...bytes) => ({ tick, bytes });
const cc = (tick, n, v, ch = 0) => ev(tick, 0xb0 | ch, n, v);
const bend = (tick, value, ch = 0) => ev(tick, 0xe0 | ch, (value + 8192) & 127, (value + 8192) >> 7);
const note = (start, length, pitch, ch = 0) => [ev(start, ...channelBytes('noteOn', ch, pitch, 90)), ev(start + length, ...channelBytes('noteOff', ch, pitch, 0))];
const song = (...events) => { const smf = parseSmf(writeSmf({ format: 0, division: 480, tracks: [events.flat()] })); return { smf, map: tempoMap(smf) }; };

test('pitch bend: two semitones by default, the range set with RPN 0, and centred by CC 121', () => {
  const { smf, map } = song(bend(0, 8191), bend(480, -8192), [cc(960, 101, 0), cc(960, 100, 0), cc(960, 6, 12), cc(960, 38, 50)], cc(1440, 121, 0), note(0, 1920, 69));
  assert.deepEqual(bendTimelines(smf, map)[0], [{ time: 0, cents: 200 }, { time: 0.5, cents: -200 }, { time: 1, cents: -1250 }, { time: 1.5, cents: 0 }]);
});

test('pitch bend: NRPN data entry does not change the range; drums and unbent channels have no timeline', () => {
  const nrpn = song([cc(0, 101, 0), cc(0, 100, 0), cc(0, 99, 1), cc(0, 98, 8), cc(0, 6, 24)], bend(0, 8191), note(0, 480, 69));
  assert.equal(bendTimelines(nrpn.smf, nrpn.map)[0][0].cents, 200);
  const drums = song(bend(0, 8191, 9), bend(0, 0, 1), note(0, 480, 36, 9), note(0, 480, 60, 1));
  assert.deepEqual(bendTimelines(drums.smf, drums.map).filter(Boolean), []);
});

test('pitch bend: a note takes the bend in force and the changes while it sounds', () => {
  const line = [{ time: 1, cents: 100 }, { time: 2, cents: 200 }, { time: 3, cents: 0 }];
  assert.deepEqual(bendsFor(line, 0, 1), { cents: 0, changes: [] });
  assert.deepEqual(bendsFor(line, 1.5, 3), { cents: 100, changes: [{ time: 2, cents: 200 }] });
  assert.deepEqual(bendsFor(line, 9, 10), { cents: 0, changes: [] });
});

test('pitch bend: the synth schedules it on the audio clock, also at half speed and from the middle of a note', () => {
  const detune = [];
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
  const node = () => ({ gain: param(), threshold: param(), ratio: param(), frequency: param(), detune: { setValueAtTime: (v, t) => detune.push([Math.round(v), t]) }, connect: (x) => x, disconnect() {}, start() {}, stop() {} });
  const ctx = { currentTime: 10, sampleRate: 8000, destination: {}, createGain: node, createDynamicsCompressor: node, createOscillator: node, createBiquadFilter: node, createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }) };
  const { smf, map } = song(bend(480, 8191), bend(960, 0), note(0, 1920, 69));
  const notes = extractNotes(smf, map);
  applyPlayback(smf, notes, map);
  const synth = new PreviewSynth(ctx);
  synth.startRun();
  // Playing from song time 0.25 s at half speed, heard from context time 10.
  synth.play(notes[0], 10, 13.5, { song: 0.25, context: 10, rate: 0.5 });
  assert.deepEqual(detune, [[0, 10], [200, 10.5], [0, 11.5]]);
});

test('a System Exclusive message of 131,072 bytes survives rewriting and splitting', () => {
  const bytes = writeSmf({ format: 0, division: 480, tracks: [note(0, 480, 60)] });
  const smf = parseSmf(bytes);
  smf.tracks[0].events.unshift({ kind: 'sysex', tick: 0, delta: 0, status: 0xf0, data: new Uint8Array(131072).fill(1) });
  const big = rewriteSmf(smf);
  assert.equal(parseSmf(big).tracks[0].events[0].data.length, 131072);
  assert.equal(splitMidi(big, { by: 'channel' }).parts.length, 1);
});

test('compare: 60,000 repeats of one key are matched in well under a second', () => {
  const notes = Array.from({ length: 60000 }, (_, i) => ({ start: i / 4, pitch: 60, channel: 0 }));
  const started = performance.now();
  assert.equal(matchNotes(notes, notes.map((n) => ({ ...n })), 1).pairs.length, 60000);
  assert.ok(performance.now() - started < 1000, `${Math.round(performance.now() - started)} ms`); // about 9 s before
});

test('MIDI to MusicXML: a file with 150,000 notes no longer overflows the stack', () => {
  const events = [];
  for (let i = 0; i < 150000; i++) events.push(ev(i * 24, 0x90, 60 + (i % 5), 80), ev(i * 24 + 20, 0x80, 60 + (i % 5), 0));
  assert.equal(convertMidi(writeSmf({ format: 0, division: 96, tracks: [events] })).parts[0].notes > 0, true);
});

test('a text file is called a text file', () => {
  let message = '';
  try { parseSmf(new TextEncoder().encode('4D 54 68 64 00 00 00 06\n')); } catch (e) { message = errorMessage(e); }
  assert.match(message, /It is a text file, not MIDI\. If it lists MIDI bytes as hex, paste them/);
});
