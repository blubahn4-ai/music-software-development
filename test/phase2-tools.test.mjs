// Tests for the phase 2 tools (pitch bend, SysEx checksum, ticks, decoder, chord identifier) and the synth tutorial code.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as pb from '../src/tools/pitch-bend-core.mjs';
import { parseHex, hex, rolandChecksum, buildRolandDt1, buildRolandRq1, checkRoland, manufacturer, sysexProblems } from '../src/tools/sysex-core.mjs';
import * as tk from '../src/tools/ticks-core.mjs';
import { decodeHex } from '../src/tools/decoder-core.mjs';
import { identifyText, parseNotes } from '../src/tools/chord-id-core.mjs';
import { pitchBendRangeMessages } from '../site/data/midi-cc.mjs';
import { midiToFrequency, createVoicePool, startEnvelope, releaseEnvelope, createSynth, handleMidi } from '../src/examples/poly-synth.mjs';

test('pitch bend: semitones ↔ 14-bit value, byte order, ends of range and clamping', () => {
  assert.deepEqual(pb.semitonesToValue(0), { value: 8192, clamped: false });
  assert.equal(pb.semitonesToValue(2).value, 16383);
  assert.equal(pb.semitonesToValue(-2).value, 0);
  assert.equal(pb.semitonesToValue(1).value, 12288);
  assert.equal(pb.semitonesToValue(-1).value, 4096);
  assert.equal(pb.semitonesToValue(1, 12).value, 8875);           // +1 semitone on a ±12 receiver
  assert.deepEqual(pb.semitonesToValue(3), { value: 16383, clamped: true });
  for (const v of [0, 1, 4096, 8191, 8192, 8193, 12000, 16383]) assert.equal(pb.semitonesToValue(pb.valueToSemitones(v, 2), 2).value, v, String(v));
  assert.deepEqual(pb.toBytes(8192), [0x00, 0x40]);
  assert.deepEqual(pb.toBytes(16383), [0x7f, 0x7f]);
  assert.equal(pb.fromBytes(0x00, 0x40), 8192);
  assert.deepEqual(pb.bendMessage(8192, 3), [0xe2, 0x00, 0x40]);
  assert.throws(() => pb.bendMessage(8192, 17), RangeError);
  assert.ok(Math.abs(pb.resolutionCents(2) - 0.0244) < 0.0001);
  assert.ok(Math.abs(pb.bentFrequency(69, 12) - 880) < 1e-9);
});

test('pitch bend: RPN 0 sequence matches the CC chart helper byte for byte', () => {
  for (const [semis, cents, ch] of [[2, 0, 1], [12, 0, 1], [24, 50, 10]]) {
    assert.deepEqual(pb.sensitivityMessages(semis, cents, ch).map(pb.hex), pitchBendRangeMessages(semis, cents, ch));
  }
});

test('SysEx: hex parsing, Roland checksum, DT1/RQ1 building and checking', () => {
  assert.deepEqual(parseHex('F0 41 10'), [0xf0, 0x41, 0x10]);
  assert.deepEqual(parseHex('f04110'), [0xf0, 0x41, 0x10]);
  assert.deepEqual(parseHex('0xF0, 0x41 $10'), [0xf0, 0x41, 0x10]);
  assert.throws(() => parseHex('F0 4G'), SyntaxError);
  assert.equal(rolandChecksum([0x1f, 0x00, 0x20, 0x55, 0x0f]), 0x5d);   // the worked example: 163 % 128 = 35 → 93
  assert.equal(rolandChecksum([0x40, 0x00, 0x7f, 0x00, 0x41]), 0x00);   // the GS Reset message: sum is a multiple of 128
  assert.equal(rolandChecksum([0x40, 0x00, 0x04, 0x7f]), 0x3d);         // GS master volume 127
  assert.throws(() => rolandChecksum([0x80]), RangeError);
  const gsReset = buildRolandDt1({ device: 0x10, model: [0x42], address: [0x40, 0x00, 0x7f], data: [0x00] });
  assert.equal(hex(gsReset), 'F0 41 10 42 12 40 00 7F 00 41 F7');
  const checked = checkRoland(gsReset, { modelLength: 1, addressLength: 3 });
  assert.equal(checked.ok, true);
  assert.equal(checked.commandName, 'DT1 (data set)');
  const broken = [...gsReset]; broken[9] = 0x42;
  assert.equal(checkRoland(broken, { modelLength: 1, addressLength: 3 }).ok, false);
  assert.throws(() => checkRoland(gsReset, { modelLength: 2, addressLength: 3 }), /not a Roland command/);
  const rq = buildRolandRq1({ device: 0x10, model: [0x00, 0x00, 0x64], address: [0x19, 0x00, 0x00, 0x00], size: [0x00, 0x00, 0x00, 0x40] });
  assert.equal(checkRoland(rq, { modelLength: 3, addressLength: 4 }).ok, true);
  assert.deepEqual(manufacturer(gsReset), { id: '41', length: 1, name: 'Roland' });
  assert.equal(manufacturer(parseHex('F0 00 20 29 02 F7')).name, 'Focusrite / Novation');
  assert.deepEqual(sysexProblems(gsReset), []);
  assert.equal(sysexProblems([0xf0, 0x41, 0x90, 0xf7]).length, 1);
});

test('ticks: tempo conversions, ms ↔ ticks, bar:beat:tick, tempo maps and SMPTE division', () => {
  assert.equal(tk.bpmToTempo(120), 500000);
  assert.equal(tk.tempoToBpm(500000), 120);
  assert.equal(tk.ticksToMs(480, 480, 500000), 500);
  assert.ok(Math.abs(tk.ticksToMs(1, 480, 500000) - 1.0416666) < 1e-6);   // ≈1.04 ms per tick at 480 PPQ, 120 BPM
  assert.equal(tk.msToTicks(500, 480, 500000), 480);
  assert.deepEqual(tk.barGeometry(480, 6, 8), { ticksPerBeat: 240, ticksPerBar: 1440 });
  assert.deepEqual(tk.ticksToBbt(0, 480), { bar: 1, beat: 1, tick: 0 });
  assert.deepEqual(tk.ticksToBbt(2000, 480), { bar: 2, beat: 1, tick: 80 });
  assert.equal(tk.bbtToTicks(2, 1, 80, 480), 2000);
  assert.equal(tk.ticksToMsWithMap(960, 480, [{ tick: 0, tempoUs: 500000 }, { tick: 480, tempoUs: 1000000 }]), 1500);
  assert.equal(tk.ticksToMsWithMap(480, 480, []), 500);                    // no tempo event: the 120 BPM default
  assert.deepEqual(tk.decodeDivision(480), { type: 'ppq', ppq: 480 });
  assert.deepEqual(tk.decodeDivision(0xe728), { type: 'smpte', fps: 25, ticksPerFrame: 40, ticksPerSecond: 1000 });
  assert.deepEqual(tk.tempoMetaBytes(120), [0xff, 0x51, 0x03, 0x07, 0xa1, 0x20]);
  const at96 = tk.noteTicks(96).find((n) => n.id === 'sixteenth');
  assert.deepEqual([at96.straight, at96.dotted, at96.triplet], [24, 36, 16]);
});

test('decoder: running status, real-time bytes, RPN annotation, SysEx and leftovers', () => {
  const r = decodeHex('90 3C 64 40 7F F8 3C 00 B0 65 00 64 00 06 0C F0 41 10 F7 90', { 6: 'Data Entry (MSB)' });
  const texts = r.messages.map((m) => m.text);
  assert.equal(r.messages.length, 8);
  assert.match(texts[0], /Note on C4 \(60\), velocity 100/);
  assert.equal(r.messages[1].runningStatus, true);
  assert.equal(r.messages[2].message.type, 'clock');
  assert.match(texts[3], /note on with velocity 0/);
  assert.equal(r.messages[5].runningStatus, true);
  assert.match(texts[6], /CC 6 Data Entry \(MSB\) = 12 → sets pitch bend sensitivity/);
  assert.equal(r.messages[7].message.type, 'sysex');
  assert.deepEqual(r.leftover, [0x90]);
  assert.match(r.notes[0], /trailing/);
  assert.match(decodeHex('3C 64 90 3C 64').notes.join(' '), /starts with a data byte/);
});

test('chord identifier: names, inversions, slash chords, missing fifths and enharmonic spelling', () => {
  const first = (text) => identifyText(text)[0];
  assert.equal(first('C E G').symbol, 'C');
  assert.equal(first('E G C').symbol, 'C/E');
  assert.equal(first('E G C').inversion, 'first inversion');
  assert.equal(first('E3 C4 G4').symbol, 'C/E');                        // octaves decide the bass, not typing order
  assert.equal(first('C4 E4 G4 B4').symbol, 'Cmaj7');
  assert.equal(first('G B D F').symbol, 'G7');
  assert.equal(first('A C E G').symbol, 'Am7');
  assert.ok(identifyText('A C E G').some((r) => r.symbol === 'C6/A'));   // the relative 6th chord is offered too
  assert.equal(first('C E B♭').symbol, 'C7');                             // fifth omitted
  assert.equal(first('C E B♭').exact, false);
  assert.deepEqual(first('C E B♭').missing, ['G']);
  assert.equal(first('Bb D F A C').symbol, 'B♭maj9');
  assert.equal(first('F# A# C#').tones.join(' '), 'F♯ A♯ C♯');
  assert.equal(first('Cb Eb Gb').tones.join(' '), 'C♭ E♭ G♭');
  assert.equal(first('60 63 67').symbol, 'Cm');
  assert.equal(first('C G').symbol, 'C5');
  assert.deepEqual(identifyText('C D E F G A B'), []);
  assert.throws(() => parseNotes('H7'), SyntaxError);
  assert.throws(() => parseNotes('200'), RangeError);
});

/** A fake Web Audio graph that records what the synth schedules. */
function fakeContext() {
  const log = [];
  const param = (name) => ({
    value: 0, name,
    setValueAtTime(v, t) { log.push([name, 'set', v, t]); this.value = v; },
    linearRampToValueAtTime(v, t) { log.push([name, 'ramp', v, t]); },
    cancelScheduledValues(t) { log.push([name, 'cancel', t]); },
    cancelAndHoldAtTime(t) { log.push([name, 'hold', t]); },
  });
  const node = (kind) => ({ kind, connect(next) { return next; } });
  const ctx = {
    currentTime: 1, destination: node('destination'), log,
    createGain: () => ({ ...node('gain'), gain: param('gain') }),
    createBiquadFilter: () => ({ ...node('filter'), frequency: param('cutoff') }),
    createOscillator: () => ({ ...node('osc'), frequency: param('freq'), start(t) { log.push(['osc', 'start', t]); }, stop(t) { log.push(['osc', 'stop', t]); } }),
  };
  return ctx;
}

test('synth tutorial: pitch, voice stealing, ADSR scheduling, sustain pedal and MIDI routing', () => {
  assert.equal(midiToFrequency(69), 440);
  assert.ok(Math.abs(midiToFrequency(60) - 261.6256) < 1e-4);
  const pool = createVoicePool(2);
  pool.allocate(60); pool.allocate(64);
  assert.equal(pool.allocate(67).stolen.note, 60);                        // oldest stolen when full
  assert.equal(pool.allocate(64).stolen.note, 64);                        // re-pressed note replaces itself
  assert.deepEqual(pool.notes(), [67, 64]);

  const calls = [];
  const p = { value: 0.3, setValueAtTime: (...a) => calls.push(['set', ...a]), linearRampToValueAtTime: (...a) => calls.push(['ramp', ...a]), cancelScheduledValues: (...a) => calls.push(['cancel', ...a]) };
  startEnvelope(p, 2, { attack: 0.1, decay: 0.2, sustain: 0.5 }, 0.8);
  assert.deepEqual(calls, [['cancel', 2], ['set', 0, 2], ['ramp', 0.8, 2.1], ['ramp', 0.4, 2.3000000000000003]]);
  calls.length = 0;
  assert.equal(releaseEnvelope(p, 3, 0.5), 3.5);                           // no cancelAndHoldAtTime: hold the current value
  assert.deepEqual(calls, [['cancel', 3], ['set', 0.3, 3], ['ramp', 0, 3.5]]);

  const ctx = fakeContext();
  const synth = createSynth(ctx, { maxVoices: 4, release: 0.5 });
  handleMidi(synth, [0x90, 69, 127]);
  assert.deepEqual(synth.notes(), [69]);
  assert.ok(ctx.log.some(([n, op, v]) => n === 'freq' && op === 'set' && v === 440));
  handleMidi(synth, [0xb0, 64, 127]);                                       // pedal down
  handleMidi(synth, [0x90, 69, 0]);                                         // velocity 0 = note off, held by the pedal
  assert.deepEqual(synth.notes(), [69]);
  handleMidi(synth, [0xb0, 64, 0]);                                         // pedal up releases it
  assert.deepEqual(synth.notes(), []);
  assert.ok(ctx.log.some(([n, op, t]) => n === 'osc' && op === 'stop' && Math.abs(t - 1.52) < 1e-9));
  handleMidi(synth, [0x91, 60, 100], 1);                                    // other channel ignored when filtering
  assert.deepEqual(synth.notes(), []);
  handleMidi(synth, [0x90, 60, 100]); handleMidi(synth, [0x90, 64, 100]);
  handleMidi(synth, [0xb0, 123, 0]);
  assert.deepEqual(synth.notes(), []);
});

test('chord identifier names the bass by degree, not by position in the template', () => {
  const sixth = identifyText('A3 C4 E4 G4').find((r) => r.symbol === 'C6/A');
  assert.equal(sixth.inversion, 'sixth in the bass');
  assert.equal(identifyText('E3 G3 C4')[0].inversion, 'first inversion');
  assert.equal(identifyText('F3 G3 B3 D4')[0].inversion, 'third inversion');
  const sus = identifyText('D3 C4 G4').find((r) => r.symbol.startsWith('Csus2'));
  if (sus) assert.equal(sus.inversion, 'second in the bass');
});
