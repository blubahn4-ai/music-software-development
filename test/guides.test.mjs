// Tests for the code shown on the guide pages (src/examples). If a test here fails, a guide shows broken code.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { parseSmf, tempoMap, writeSmf, tempoMeta } from '../src/lib/smf.mjs';
import { createStreamParser, dataLength, describeMessage, toHex } from '../src/examples/midi-message.mjs';
import { readMidiFile, readVlq, tempoEvent, writeMidiFile, writeVlq } from '../src/examples/smf-mini.mjs';
import { firstMidiProgram } from '../src/examples/first-midi-program.mjs';
import {
  MidiUnavailableError, explainMidiError, formatMessage, getMidiAccess, listPorts, panic, playNote, watchInputs,
} from '../src/examples/web-midi-monitor.mjs';
import { audioTimeToPerformanceTime, click, createScheduler, startMetronome } from '../src/examples/lookahead-scheduler.mjs';
import { compareEvents, createTempoMap, notesInRange, pairNotes, quantizeNotes, quantizeTick, toEvents } from '../src/examples/timeline.mjs';
import { chooseDivisions, midiToPitch, noteType, noteXml, splitAtBarlines, toMusicXml } from '../src/examples/musicxml.mjs';
import { C_VLQ, PY_DESCRIBE, PY_WRITE_MIDI } from '../src/examples/other-languages.mjs';
import { region } from '../src/examples/source.mjs';

const hex = (s) => Uint8Array.from(s.trim().split(/\s+/).map((b) => parseInt(b, 16)));
const MIDDLE_C = hex(`4D 54 68 64 00 00 00 06 00 00 00 01 01 E0 4D 54 72 6B 00 00 00 14
  00 FF 51 03 07 A1 20 00 90 3C 64 83 60 80 3C 00 00 FF 2F 00`);
const has = (cmd) => {
  try {
    execFileSync(cmd, ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};

// ---------------------------------------------------------------- fakes for Web MIDI

function fakePort(type, name, extra = {}) {
  return {
    type, name, id: name, manufacturer: 'Test', state: 'connected', connection: 'closed', sent: [], onmidimessage: null,
    send(data, at) { this.sent.push({ data: [...data], at }); },
    close() { this.connection = 'closed'; },
    ...extra,
  };
}
function fakeAccess(inputs = [], outputs = []) {
  return { inputs: new Map(inputs.map((p) => [p.id, p])), outputs: new Map(outputs.map((p) => [p.id, p])), onstatechange: null };
}
const midiEvent = (bytes, timeStamp = 0) => ({ data: Uint8Array.from(bytes), timeStamp });

// ---------------------------------------------------------------- /midi-messages/

test('describeMessage decodes every channel voice message', () => {
  assert.deepEqual(describeMessage([0x90, 60, 100]), { type: 'noteOn', channel: 1, note: 60, velocity: 100 });
  assert.deepEqual(describeMessage([0x80, 60, 64]), { type: 'noteOff', channel: 1, note: 60, velocity: 64 });
  assert.deepEqual(describeMessage([0x95, 60, 0]), { type: 'noteOff', channel: 6, note: 60, velocity: 0, zeroVelocityNoteOn: true });
  assert.deepEqual(describeMessage([0xa0, 60, 30]), { type: 'polyPressure', channel: 1, note: 60, pressure: 30 });
  assert.deepEqual(describeMessage([0xbf, 74, 127]), { type: 'controlChange', channel: 16, controller: 74, value: 127 });
  assert.deepEqual(describeMessage([0xc9, 0]), { type: 'programChange', channel: 10, program: 0 });
  assert.deepEqual(describeMessage([0xd0, 90]), { type: 'channelPressure', channel: 1, pressure: 90 });
  assert.equal(describeMessage([0xe0, 0x00, 0x40]).bend, 0);
  assert.equal(describeMessage([0xe0, 0x00, 0x40]).value, 8192);
  assert.equal(describeMessage([0xe0, 0x00, 0x00]).bend, -8192);
  assert.equal(describeMessage([0xe0, 0x7f, 0x7f]).bend, 8191);
  assert.deepEqual(describeMessage([0xf2, 0x10, 0x01]), { type: 'songPosition', status: 0xf2, beats: 144 });
  for (const [b, t] of [[0xf8, 'clock'], [0xfa, 'start'], [0xfb, 'continue'], [0xfc, 'stop'], [0xfe, 'activeSensing'], [0xff, 'reset']]) {
    assert.equal(describeMessage([b]).type, t);
  }
  assert.equal(dataLength(0xc0), 1);
  assert.equal(dataLength(0xe3), 2);
  assert.equal(dataLength(0xf0), -1);
  assert.equal(dataLength(0xf4), null);
  assert.equal(toHex([0x90, 0x3c, 0x64]), '90 3C 64');
});

test('stream parser: running status, interleaved real-time, sysex, system common', () => {
  const out = [];
  const push = createStreamParser((m) => out.push(toHex(m)));
  for (const b of hex('90 3C 64 40 64 3C 00 40 F8 00 B0 40 7F F0 7E 7F 09 01 F7 C0 05 06 F2 00 08 01 F6 FA')) push(b);
  assert.deepEqual(out, [
    '90 3C 64', '90 40 64', '90 3C 00', 'F8', '90 40 00', 'B0 40 7F', 'F0 7E 7F 09 01 F7', 'C0 05', 'C0 06', 'F2 00 08', 'F6', 'FA',
  ]);
  // A data byte after system common is not running status: it is ignored.
  out.length = 0;
  for (const b of hex('F3 02 40 90 3C 64')) push(b);
  assert.deepEqual(out, ['F3 02', '90 3C 64']);
});

test('Python message decoder prints what the page says', { skip: !has('python3') && 'python3 not installed' }, () => {
  const lines = execFileSync('python3', ['-I', '-c', PY_DESCRIBE], { encoding: 'utf8' }).trim().split('\n');
  assert.deepEqual(lines, ['Note On ch1 note=60 vel=100', 'Note Off ch2 note=60', 'Pitch Bend ch1 bend=0', 'Pitch Bend ch1 bend=8191']);
});

// ---------------------------------------------------------------- /midi-files/

test('mini SMF writer produces the guide’s one-beat middle C byte for byte', () => {
  const bytes = writeMidiFile({
    ppq: 480,
    tracks: [[{ tick: 0, bytes: tempoEvent(120) }, { tick: 0, bytes: [0x90, 60, 100] }, { tick: 480, bytes: [0x80, 60, 0] }]],
  });
  assert.deepEqual(bytes, MIDDLE_C);
});

test('mini SMF reader reads the example, running status and format 1 files from the full library', () => {
  const file = readMidiFile(MIDDLE_C);
  assert.equal(file.format, 0);
  assert.equal(file.ppq, 480);
  assert.deepEqual(file.tracks[0].map((e) => e.tick), [0, 0, 480, 480]);
  assert.deepEqual(file.tracks[0][2], { tick: 480, status: 0x80, data: [60, 0] });
  // Running status: the second note's status byte is omitted.
  const running = hex('4D 54 68 64 00 00 00 06 00 00 00 01 00 60 4D 54 72 6B 00 00 00 0B 00 90 3C 64 60 3C 00 00 FF 2F 00');
  const r = readMidiFile(running);
  assert.deepEqual(r.tracks[0].slice(0, 2), [{ tick: 0, status: 0x90, data: [60, 100] }, { tick: 96, status: 0x90, data: [60, 0] }]);
  const lib = writeSmf({ format: 1, division: 96, tracks: [[{ tick: 0, bytes: tempoMeta(90) }], [{ tick: 10, bytes: [0xc1, 5] }, { tick: 20, bytes: [0x91, 64, 80] }, { tick: 300, bytes: [0x81, 64, 0] }]] });
  const read = readMidiFile(lib);
  assert.equal(read.format, 1);
  assert.equal(read.tracks.length, 2);
  assert.deepEqual(read.tracks[1].map((e) => e.tick), [10, 20, 300, 300]);
  // And the library can read what the mini writer writes, as format 1.
  const two = writeMidiFile({ ppq: 96, tracks: [[{ tick: 0, bytes: tempoEvent(100) }], [{ tick: 0, bytes: [0x90, 1, 2] }, { tick: 5, bytes: [0x80, 1, 0] }]] });
  const parsed = parseSmf(two);
  assert.equal(parsed.format, 1);
  assert.deepEqual(parsed.warnings, []);
  assert.throws(() => readMidiFile(hex('4D 54 68 64 00 00 00 06 00 00 00 01 E7 28')), /SMPTE/);
});

test('mini VLQ matches the specification table', () => {
  const cases = [[0, '00'], [0x7f, '7F'], [0x80, '81 00'], [480, '83 60'], [0x3fff, 'FF 7F'], [0x4000, '81 80 00'], [0x0fffffff, 'FF FF FF 7F']];
  for (const [value, enc] of cases) {
    assert.equal(toHex(writeVlq(value)), enc);
    assert.deepEqual(readVlq(hex(enc), 0), [value, enc.split(' ').length]);
  }
  assert.throws(() => writeVlq(0x10000000), RangeError);
  assert.throws(() => readVlq(hex('81 81 81 81 00'), 0), /longer than 4/);
});

test('C VLQ functions compile and match the table', { skip: !has('gcc') && 'gcc not installed' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'msd-c-'));
  const main = `#include <stdio.h>
int main(void) {
  uint32_t values[] = {0, 0x7F, 0x80, 480, 0x3FFF, 0x4000, 0x0FFFFFFF};
  for (int i = 0; i < 7; i++) {
    uint8_t b[4]; uint32_t back = 0;
    size_t n = vlq_write(values[i], b);
    for (size_t j = 0; j < n; j++) printf("%02X%s", b[j], j + 1 < n ? " " : "");
    printf(" | %u %zu\\n", vlq_read(b, n, &back) == n ? back : 999999999u, n);
  }
  uint8_t bad[] = {0x81, 0x81, 0x81, 0x81, 0x00}; uint32_t v;
  printf("bad %zu\\n", vlq_read(bad, 5, &v));
  return 0;
}`;
  writeFileSync(join(dir, 'vlq.c'), C_VLQ + main);
  execFileSync('gcc', ['-std=c99', '-Wall', '-Wextra', '-Werror', '-o', join(dir, 'vlq'), join(dir, 'vlq.c')]);
  const out = execFileSync(join(dir, 'vlq'), { encoding: 'utf8' }).trim().split('\n');
  assert.deepEqual(out, ['00 | 0 1', '7F | 127 1', '81 00 | 128 2', '83 60 | 480 2', 'FF 7F | 16383 2', '81 80 00 | 16384 3', 'FF FF FF 7F | 268435455 4', 'bad 0']);
});

test('Python writer produces the same middle C file', { skip: !has('python3') && 'python3 not installed' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'msd-py-'));
  writeFileSync(join(dir, 'write.py'), PY_WRITE_MIDI);
  execFileSync('python3', ['-I', join(dir, 'write.py')], { cwd: dir });
  assert.deepEqual(new Uint8Array(readFileSync(join(dir, 'middle-c-one-beat.mid'))), MIDDLE_C);
});

// ---------------------------------------------------------------- /midi-tutorial/ and /web-midi-api/

test('first MIDI program reads notes and schedules an arpeggio with timestamps', async () => {
  const input = fakePort('input', 'Keys');
  const output = fakePort('output', 'Synth');
  const lines = [];
  await firstMidiProgram((l) => lines.push(l), { requestMIDIAccess: async () => fakeAccess([input], [output]) });
  input.onmidimessage(midiEvent([0x92, 62, 90]));
  input.onmidimessage(midiEvent([0x92, 62, 0]));
  input.onmidimessage(midiEvent([0xb0, 64, 127]));
  assert.deepEqual(lines, ['Sent 6 messages to Synth', 'Note On  ch 3 note 62 velocity 90', 'Note Off ch 3 note 62']);
  assert.deepEqual(output.sent.map((s) => s.data), [[0x90, 60, 100], [0x80, 60, 0], [0x90, 64, 100], [0x80, 64, 0], [0x90, 67, 100], [0x80, 67, 0]]);
  const t0 = output.sent[0].at;
  assert.deepEqual(output.sent.map((s) => Math.round(s.at - t0)), [0, 350, 400, 750, 800, 1150]);
  const none = [];
  await firstMidiProgram((l) => none.push(l), { requestMIDIAccess: async () => fakeAccess() });
  assert.match(none[0], /No MIDI output/);
});

test('Web MIDI helpers: missing API, permission errors, ports, hot-plug, sending, panic', async () => {
  await assert.rejects(getMidiAccess({ nav: {} }), MidiUnavailableError);
  let options;
  const access = fakeAccess([fakePort('input', 'A')], [fakePort('output', 'Out')]);
  assert.equal(await getMidiAccess({ sysex: true, nav: { requestMIDIAccess: async (o) => ((options = o), access) } }), access);
  assert.deepEqual(options, { sysex: true });
  for (const name of ['NotAllowedError', 'SecurityError']) assert.match(explainMidiError(new DOMException('x', name)), /blocked/);
  assert.match(explainMidiError(new DOMException('x', 'NotSupportedError')), /sysex/);
  assert.match(explainMidiError(new MidiUnavailableError('no api')), /no api/);
  assert.deepEqual(listPorts(access).outputs.map((p) => p.name), ['Out']);

  const got = [];
  const changes = [];
  const stop = watchInputs(access, (data, t, input) => got.push(`${input.name}:${toHex(data)}@${t}`), (p) => changes.push(`${p.name} ${p.state}`));
  access.inputs.get('A').onmidimessage(midiEvent([0x90, 60, 1], 5));
  const late = fakePort('input', 'B');
  access.inputs.set('B', late);
  access.onstatechange({ port: late });
  late.onmidimessage(midiEvent([0xf8], 7));
  assert.deepEqual(got, ['A:90 3C 01@5', 'B:F8@7']);
  assert.deepEqual(changes, ['B connected']);
  stop();
  assert.equal(late.onmidimessage, null);
  assert.equal(access.onstatechange, null);

  const out = access.outputs.get('Out');
  playNote(out, { note: 64, channel: 2, durationMs: 250, at: 1000 });
  assert.deepEqual(out.sent, [{ data: [0x91, 64, 100], at: 1000 }, { data: [0x81, 64, 0], at: 1250 }]);
  out.sent.length = 0;
  panic(out);
  assert.equal(out.sent.length, 48);
  assert.deepEqual(out.sent.slice(-3).map((s) => s.data), [[0xbf, 64, 0], [0xbf, 120, 0], [0xbf, 123, 0]]);
  assert.equal(formatMessage(Uint8Array.of(0x90, 60, 100)), '90 3C 64  noteOn channel=1 note=60 (C4) velocity=100');
  assert.equal(formatMessage(Uint8Array.of(0xf8)), 'F8  clock');
});

// ---------------------------------------------------------------- /web-audio-timing/

function fakeAudio() {
  const calls = [];
  const param = (name) => new Proxy({}, { get: (_, m) => (...a) => calls.push([name, m, ...a]) });
  const context = {
    currentTime: 0,
    destination: { name: 'destination' },
    resumed: false,
    async resume() { this.resumed = true; },
    createOscillator: () => ({ frequency: { value: 0 }, connect: (g) => g, start: (t) => calls.push(['start', t]), stop: (t) => calls.push(['stop', t]) }),
    createGain: () => ({ gain: param('gain'), connect: (d) => d, disconnect() {} }),
    getOutputTimestamp: () => ({ contextTime: 2, performanceTime: 10_000 }),
  };
  return { context, calls };
}
function fakeTimers() {
  const t = { fn: null, setInterval(fn) { t.fn = fn; return 1; }, clearInterval() { t.fn = null; } };
  return t;
}

test('look-ahead scheduler schedules every step once, ahead of time, and skips late steps', () => {
  const { context } = fakeAudio();
  const timers = fakeTimers();
  const steps = [];
  const s = createScheduler({ context, bpm: 120, stepsPerBeat: 4, lookahead: 0.1, onStep: (i, t) => steps.push([i, t]), timers });
  s.start(0.05);
  for (let now = 0.025; now <= 1.0; now += 0.025) {
    context.currentTime = now;
    timers.fn();
  }
  const indexes = steps.map(([i]) => i);
  assert.deepEqual(indexes, [...indexes.keys()]); // 0, 1, 2… with no gaps or repeats
  for (const [i, t] of steps) assert.ok(Math.abs(t - (0.05 + i * 0.125)) < 1e-9, `step ${i} at ${t}`);
  assert.ok(steps.length >= 8);
  // A timer that wakes 2 s late skips the past steps instead of bursting them.
  context.currentTime = 3;
  const before = steps.length;
  timers.fn();
  assert.ok(steps.slice(before).every(([, t]) => t >= 3 && t < 3.1));
  s.stop();
  assert.equal(s.running, false);
});

test('click has a ramped envelope; metronome accents beat 1; audio-to-performance time', async () => {
  const { context, calls } = fakeAudio();
  click(context, 1, { duration: 0.05 });
  assert.deepEqual(calls.slice(0, 3), [['gain', 'setValueAtTime', 0, 1], ['gain', 'linearRampToValueAtTime', 0.3, 1.002], ['gain', 'exponentialRampToValueAtTime', 0.0001, 1.05]]);
  assert.deepEqual(calls.slice(3), [['start', 1], ['stop', 1.06]]);
  const timers = globalThis.setInterval;
  const m = await startMetronome(context, 120, 4);
  assert.equal(context.resumed, true);
  m.stop();
  assert.equal(typeof timers, 'function');
  assert.equal(audioTimeToPerformanceTime(context, 2.5), 10_500);
});

// ---------------------------------------------------------------- /music-data-structures/

test('tempo map with several changes agrees with the SMF library and inverts', () => {
  const ppq = 480;
  const changes = [{ tick: 0, bpm: 100 }, { tick: 1920, bpm: 150 }, { tick: 3840, bpm: 75 }];
  const map = createTempoMap(ppq, changes);
  assert.ok(Math.abs(map.ticksToSeconds(1920) - 2.4) < 1e-12); // 4 beats at 100 BPM
  assert.ok(Math.abs(map.ticksToSeconds(3840) - 4.0) < 1e-12); // + 4 beats at 150 BPM
  assert.ok(Math.abs(map.ticksToSeconds(4320) - 4.8) < 1e-12); // + 1 beat at 75 BPM
  const file = writeSmf({ format: 0, division: ppq, tracks: [changes.map((c) => ({ tick: c.tick, bytes: tempoMeta(c.bpm) }))] });
  const lib = tempoMap(parseSmf(file));
  for (const tick of [0, 100, 1919, 1920, 2500, 3840, 9999]) {
    assert.ok(Math.abs(map.ticksToSeconds(tick) - lib.ticksToSeconds(tick)) < 1e-9, `tick ${tick}`);
    assert.ok(Math.abs(map.secondsToTicks(map.ticksToSeconds(tick)) - tick) < 1e-6);
  }
  assert.equal(createTempoMap(480).ticksToSeconds(480), 0.5); // default 120 BPM
});

test('note pairing, same-tick ordering, quantizing and range queries', () => {
  const ev = (tick, type, pitch, velocity = 100, channel = 0) => ({ tick, type, pitch, velocity, channel });
  const { notes, unterminated, orphanOffs } = pairNotes([
    ev(0, 'noteOn', 60), ev(0, 'noteOn', 64), ev(240, 'noteOn', 60, 0), ev(480, 'noteOff', 64),
    ev(480, 'noteOn', 67), ev(500, 'noteOff', 70), ev(600, 'noteOff', 67, 0, 1),
  ]);
  assert.deepEqual(notes.map((n) => [n.tick, n.duration, n.pitch]), [[0, 240, 60], [0, 480, 64]]);
  assert.deepEqual(unterminated.map((e) => e.pitch), [67]); // its Note Off arrived on another channel
  assert.deepEqual(orphanOffs.map((e) => e.pitch), [70, 67]);

  const events = toEvents([{ tick: 0, duration: 240, pitch: 60, velocity: 90, channel: 0 }, { tick: 240, duration: 240, pitch: 60, velocity: 90, channel: 0 }, { tick: 5, duration: 0, pitch: 1, velocity: 1, channel: 0 }]);
  assert.deepEqual(events.map((e) => `${e.tick}${e.type}`), ['0noteOn', '240noteOff', '240noteOn', '480noteOff']);
  assert.ok(compareEvents({ tick: 0, type: 'programChange' }, { tick: 0, type: 'noteOn' }) < 0);
  assert.ok(compareEvents({ tick: 0, type: 'tempo' }, { tick: 0, type: 'controlChange' }) < 0);

  assert.equal(quantizeTick(130, 120), 120);
  assert.equal(quantizeTick(170, 120), 120);
  assert.equal(quantizeTick(190, 120), 240);
  assert.equal(quantizeTick(100, 120, 0.5), 110);
  assert.deepEqual(quantizeNotes([{ tick: 115, duration: 100 }], 120), [{ tick: 120, duration: 100 }]);
  assert.deepEqual(quantizeNotes([{ tick: 115, duration: 3 }], 120, { ends: true }), [{ tick: 120, duration: 1 }]);

  const sorted = [{ tick: 0, duration: 1920 }, { tick: 480, duration: 120 }, { tick: 960, duration: 480 }, { tick: 2000, duration: 10 }];
  assert.deepEqual(notesInRange(sorted, 1000, 1500, 1920).map((n) => n.tick), [0, 960]);
  assert.deepEqual(notesInRange(sorted, 1920, 2010, 1920).map((n) => n.tick), [2000]);
  assert.deepEqual(notesInRange(sorted, 600, 601, 1920).map((n) => n.tick), [0]);
});

// ---------------------------------------------------------------- /musicxml-basics/

test('MusicXML helpers: divisions, pitch spelling, types, element order, ties', () => {
  assert.equal(chooseDivisions(480, [480, 240]), 2);
  assert.equal(chooseDivisions(480, [480, 160]), 3); // eighth-note triplets
  assert.equal(chooseDivisions(480, [480, 120, 160]), 12);
  assert.deepEqual(midiToPitch(60), { step: 'C', alter: 0, octave: 4 });
  assert.deepEqual(midiToPitch(61), { step: 'C', alter: 1, octave: 4 });
  assert.deepEqual(midiToPitch(61, true), { step: 'D', alter: -1, octave: 4 });
  assert.deepEqual(midiToPitch(70, true), { step: 'B', alter: -1, octave: 4 });
  assert.deepEqual(midiToPitch(21), { step: 'A', alter: 0, octave: 0 });
  assert.deepEqual(noteType(1.5), { type: 'quarter', dots: 1 });
  assert.deepEqual(noteType(0.25), { type: '16th', dots: 0 });
  assert.equal(noteType(1 / 3), null);
  assert.equal(
    noteXml({ pitch: midiToPitch(61), duration: 3, type: 'quarter', dots: 1, chord: true, tie: ['start'], accidental: 'sharp' }),
    '<note><chord/><pitch><step>C</step><alter>1</alter><octave>4</octave></pitch><duration>3</duration><tie type="start"/><voice>1</voice><type>quarter</type><dot/><accidental>sharp</accidental><notations><tied type="start"/></notations></note>',
  );
  assert.deepEqual(splitAtBarlines(1680, 480, 1920), [{ tick: 1680, duration: 240, tie: ['start'] }, { tick: 1920, duration: 240, tie: ['stop'] }]);
  assert.deepEqual(splitAtBarlines(0, 4000, 1920).map((p) => p.tie), [['start'], ['stop', 'start'], ['stop']]);
});

test('toMusicXml builds a well-formed two-measure score with a chord, rests and a tie', () => {
  const xml = toMusicXml({
    ppq: 480,
    title: 'Test & tie',
    notes: [
      { tick: 0, duration: 480, pitch: 60 },
      { tick: 480, duration: 480, pitch: 64 },
      { tick: 480, duration: 480, pitch: 67 },
      { tick: 1680, duration: 480, pitch: 72 },
    ],
  });
  assert.match(xml, /<divisions>2<\/divisions>/);
  assert.match(xml, /<work-title>Test &amp; tie<\/work-title>/);
  assert.equal((xml.match(/<measure /g) ?? []).length, 2);
  assert.equal((xml.match(/<chord\/>/g) ?? []).length, 1);
  assert.match(xml, /<note><chord\/><pitch><step>G<\/step><octave>4<\/octave><\/pitch><duration>2<\/duration>/);
  assert.match(xml, /<note><rest\/><duration>3<\/duration><voice>1<\/voice><type>quarter<\/type><dot\/><\/note>/); // 1.5 beats rest
  assert.match(xml, /<tie type="start"\/>[\s\S]*<\/measure>\n<measure number="2"><note><pitch><step>C<\/step><octave>5<\/octave><\/pitch><duration>1<\/duration><tie type="stop"\/>/);
  // Each measure adds up to 4 quarters = 8 divisions.
  for (const m of xml.match(/<measure [\s\S]*?<\/measure>/g)) {
    const total = [...m.matchAll(/<note>(<chord\/>)?[\s\S]*?<duration>(\d+)<\/duration>/g)].filter((x) => !x[1]).reduce((s, x) => s + Number(x[2]), 0);
    assert.equal(total, 8);
  }
  // Tags balance (a cheap well-formedness check without an XML parser).
  const stack = [];
  for (const [, close, name, self] of xml.replace(/<\?xml[^>]*>|<!DOCTYPE[^>]*>/g, '').matchAll(/<(\/?)([a-z-]+)[^>]*?(\/?)>/g)) {
    if (self) continue;
    if (close) assert.equal(stack.pop(), name);
    else stack.push(name);
  }
  assert.deepEqual(stack, []);
});

test('every region the guides embed exists', () => {
  for (const [file, names] of Object.entries({
    'midi-message.mjs': ['describe', 'hex', 'stream'],
    'smf-mini.mjs': ['vlq', 'write', 'read'],
    'web-midi-monitor.mjs': ['access', 'ports', 'send'],
    'first-midi-program.mjs': ['program'],
    'lookahead-scheduler.mjs': ['scheduler', 'click', 'metronome', 'bridge'],
    'timeline.mjs': ['tempo-map', 'pair-notes', 'event-order', 'quantize', 'visible'],
    'musicxml.mjs': ['divisions', 'pitch', 'note-type', 'note-xml', 'split', 'convert'],
  })) for (const name of names) assert.ok(region(file, name).length > 20, `${file}#${name}`);
});
