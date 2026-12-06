import assert from 'node:assert/strict';
import test from 'node:test';
import { parseSmf, writeSmf, channelBytes, tempoMeta, extractNotes } from '../src/lib/smf.mjs';
import { diagnoseStuckNotes, repairStuckNotes, pairTrack, MISSING_LENGTHS } from '../src/tools/stuck-notes-core.mjs';
import { stuckNoteReport } from '../src/tools/midi-file-analyzer.mjs';
import downloads from '../site/downloads.mjs';

const on = (tick, note, ch = 0, vel = 100) => ({ tick, bytes: channelBytes('noteOn', ch, note, vel) });
const off = (tick, note, ch = 0) => ({ tick, bytes: channelBytes('noteOff', ch, note, 0) });
const cc = (tick, controller, value, ch = 0) => ({ tick, bytes: channelBytes('controlChange', ch, controller, value) });
const eot = (tick) => ({ tick, bytes: [0xff, 0x2f, 0x00] });
const file = (tracks, { format = 1, division = 480 } = {}) => writeSmf({ format, division, tracks });
/** Notes as [track, channel, pitch, start, end] for easy comparison. */
const notesOf = (bytes) => extractNotes(parseSmf(bytes)).map((n) => [n.track, n.channel, n.pitch, n.startTick, n.endTick, n.unterminated]);
const valid = (bytes) => {
  const smf = parseSmf(bytes);
  assert.deepEqual(smf.warnings, []);
  for (const t of smf.tracks) { assert.deepEqual(t.warnings, []); assert.equal(t.events.at(-1).metaType, 0x2f, 'each track ends with End of Track'); }
  return smf;
};

test('a clean file has no problems and is left with the same notes', () => {
  const bytes = file([[{ tick: 0, bytes: tempoMeta(120) }, on(0, 60), off(480, 60), on(480, 62), off(960, 62), eot(960)]]);
  const r = repairStuckNotes(bytes);
  assert.equal(r.before.ok, true);
  assert.deepEqual(r.changes, []);
  assert.deepEqual(notesOf(r.bytes), notesOf(bytes));
  assert.deepEqual(Array.from(r.bytes), Array.from(bytes), 'byte-identical when nothing is wrong');
});

test('missing Note Off: added after the chosen length, never past the end of the file', () => {
  const bytes = file([[on(0, 60), on(240, 64), off(960, 64), eot(3840)]]);
  const d = diagnoseStuckNotes(bytes);
  assert.deepEqual(d.counts, { missing: 1, repeated: 0, pedal: 0, zero: 0 });
  assert.equal(d.problems[0].note, 60);
  const quarter = repairStuckNotes(bytes);
  assert.deepEqual(notesOf(quarter.bytes)[0], [0, 0, 60, 0, 480, false], 'default: a quarter note');
  assert.deepEqual(notesOf(repairStuckNotes(bytes, { missingLength: 'bar' }).bytes)[0], [0, 0, 60, 0, 1920, false]);
  const whole = repairStuckNotes(bytes, { missingLength: 'end' });
  assert.deepEqual(notesOf(whole.bytes)[0], [0, 0, 60, 0, 3840, false], '"until the end" stops at the last tick of the file');
  assert.equal(whole.after.ok, true);
  assert.equal(whole.after.fileWide.ok, true);
  valid(whole.bytes);
  assert.throws(() => repairStuckNotes(bytes, { missingLength: 'forever' }), RangeError);
  assert.ok(MISSING_LENGTHS.bar === 4);
});

test('a note on the very last tick gets a minimum length and the track is extended to hold its Note Off', () => {
  const bytes = file([[on(0, 60), off(480, 60), on(960, 67), eot(960)]]);
  const r = repairStuckNotes(bytes);
  assert.deepEqual(notesOf(r.bytes)[1], [0, 0, 67, 960, 990, false], '480 PPQ / 16 = 30 ticks (a 1/64 note)');
  const smf = valid(r.bytes);
  assert.equal(smf.tracks[0].events.at(-1).tick, 990);
});

test('a Note Off is paired with the earliest open note of its key: On … On, Off is a repeated note, and both end', () => {
  const bytes = file([[on(0, 60), on(1920, 60), off(2400, 60), eot(3840)]]);
  assert.deepEqual(diagnoseStuckNotes(bytes).counts, { missing: 1, repeated: 1, pedal: 0, zero: 0 });
  const r = repairStuckNotes(bytes);
  assert.deepEqual(notesOf(r.bytes), [[0, 0, 60, 0, 1920, false], [0, 0, 60, 1920, 2400, false]]);
  assert.equal(r.after.fileWide.ok, true);
});

test('repeated Note On (On, On, Off, Off): the first note ends where the key starts again; the second keeps its end', () => {
  const bytes = file([[on(0, 67), on(240, 67), off(360, 67), off(480, 67), eot(480)]]);
  assert.deepEqual(diagnoseStuckNotes(bytes).counts, { missing: 0, repeated: 1, pedal: 0, zero: 0 });
  assert.equal(stuckNoteReport(parseSmf(bytes)).repeated.length, 1, 'the analyzer agrees');
  const r = repairStuckNotes(bytes);
  assert.deepEqual(notesOf(r.bytes), [[0, 0, 67, 0, 240, false], [0, 0, 67, 240, 480, false]]);
  assert.equal(r.after.fileWide.ok, true);
});

test('On, On, Off: the single Note Off is kept for the later note, nothing is left hanging', () => {
  const bytes = file([[on(0, 72), on(480, 72), off(960, 72), eot(960)]]);
  const before = diagnoseStuckNotes(bytes);
  assert.deepEqual(before.counts, { missing: 1, repeated: 1, pedal: 0, zero: 0 });
  const r = repairStuckNotes(bytes);
  assert.deepEqual(notesOf(r.bytes), [[0, 0, 72, 0, 480, false], [0, 0, 72, 480, 960, false]]);
  assert.equal(r.changes.length, 1);
  assert.match(r.changes[0].action, /Note Off now ends the later note/);
  assert.equal(r.after.ok && r.after.fileWide.ok, true);
});

test('sustain left down: released where the last note on that channel ends, counting Note On velocity 0 as a release', () => {
  const bytes = file([[cc(0, 64, 127), on(0, 60), on(480, 60, 0, 0), on(480, 64), on(1440, 64, 0, 0), on(0, 70, 1), off(2000, 70, 1), eot(2400)]]);
  assert.deepEqual(diagnoseStuckNotes(bytes).counts, { missing: 0, repeated: 0, pedal: 1, zero: 0 });
  const r = repairStuckNotes(bytes);
  const pedalOff = parseSmf(r.bytes).tracks[0].events.find((e) => e.type === 'controlChange' && e.value === 0);
  assert.equal(pedalOff.tick, 1440, 'channel 2 notes do not delay the channel 1 release');
  assert.equal(r.after.fileWide.ok, true);
  assert.equal(repairStuckNotes(bytes, { releasePedal: false }).after.counts.pedal, 1, 'can be switched off');
  assert.equal(diagnoseStuckNotes(file([[cc(0, 64, 127), cc(400, 64, 0), eot(480)]])).ok, true, 'a released pedal is fine');
});

test('zero-length notes are lengthened, or removed when the key is struck again on the same tick', () => {
  const bytes = file([[on(0, 69), off(0, 69), on(480, 60), off(480, 60), on(480, 60), off(960, 60), eot(960)]]);
  assert.equal(diagnoseStuckNotes(bytes).counts.zero, 2);
  const r = repairStuckNotes(bytes);
  assert.deepEqual(notesOf(r.bytes), [[0, 0, 69, 0, 30, false], [0, 0, 60, 480, 960, false]]);
  assert.deepEqual(r.changes.map((c) => c.kind), ['zero', 'zero']);
  assert.equal(repairStuckNotes(bytes, { fixZeroLength: false }).changes.length, 0);
});

test('running status and Note On velocity 0 are read correctly (no false alarms)', () => {
  // Hand-written track: 90 3C 64, then running status 3C 00 (release), 3E 64, 3E 00.
  const body = [0x00, 0x90, 0x3c, 0x64, 0x83, 0x60, 0x3c, 0x00, 0x00, 0x3e, 0x64, 0x83, 0x60, 0x3e, 0x00, 0x00, 0xff, 0x2f, 0x00];
  const bytes = Uint8Array.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xe0, 0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, body.length, ...body]);
  const r = repairStuckNotes(bytes);
  assert.equal(r.before.ok, true);
  assert.deepEqual(r.changes, []);
  assert.deepEqual(notesOf(r.bytes), [[0, 0, 60, 0, 480, false], [0, 0, 62, 480, 960, false]]);
});

test('format 0 with drums, and channels kept apart', () => {
  const bytes = file([[on(0, 36, 9), on(0, 60, 0), off(480, 60, 0), on(480, 60, 1), off(960, 60, 1), eot(960)]], { format: 0 });
  const r = repairStuckNotes(bytes);
  assert.equal(parseSmf(r.bytes).format, 0);
  assert.deepEqual(r.changes.map((c) => [c.kind, c.channel, c.note]), [['missing', 10, 36]]);
  assert.deepEqual(notesOf(r.bytes).find((n) => n[1] === 9), [0, 9, 36, 0, 480, false]);
});

test('SMPTE time: lengths use half a second per "quarter note"', () => {
  const division = { type: 'smpte', framesPerSecond: 25, ticksPerFrame: 40 }; // 1000 ticks per second
  const bytes = file([[on(0, 60), on(100, 62), off(200, 62), eot(2000)]], { division });
  const r = repairStuckNotes(bytes);
  assert.deepEqual(notesOf(r.bytes)[0], [0, 0, 60, 0, 500, false]);
  assert.equal(parseSmf(r.bytes).division.type, 'smpte');
});

test('optional reset adds sustain off and All Notes Off on each channel used, at the very end', () => {
  const bytes = file([[on(0, 60), off(480, 60), on(0, 40, 3), off(240, 40, 3), eot(960)]]);
  const r = repairStuckNotes(bytes, { resetAtEnd: true });
  const tail = parseSmf(r.bytes).tracks[0].events.filter((e) => e.type === 'controlChange');
  assert.deepEqual(tail.map((e) => [e.tick, e.channel, e.controller, e.value]), [[960, 0, 64, 0], [960, 0, 123, 0], [960, 3, 64, 0], [960, 3, 123, 0]]);
});

test('notes shared across tracks on one channel are reported by the file-wide check, never rewritten', () => {
  const bytes = file([[on(0, 60), off(480, 60), eot(480)], [on(240, 60), off(720, 60), eot(720)]]);
  const r = repairStuckNotes(bytes);
  assert.deepEqual(r.changes, []);
  assert.equal(r.after.fileWide.repeated.length, 1, 'the analyzer still sees two tracks playing one key on one channel');
});

test('the sample file: every problem found and repaired, other events untouched, and repairing twice changes nothing', () => {
  const sample = downloads.find((d) => d.file === 'stuck-notes-sample.mid');
  const r = repairStuckNotes(sample.bytes);
  assert.deepEqual(r.before.counts, { missing: 3, repeated: 2, pedal: 1, zero: 1 });
  const analyzer = stuckNoteReport(parseSmf(sample.bytes));
  assert.deepEqual([analyzer.missing.length, analyzer.repeated.length, analyzer.pedal.length], [3, 2, 1], 'matches the description and the analyzer');
  assert.deepEqual(r.changes.map((c) => c.kind), ['missing', 'repeated', 'zero', 'repeated', 'pedal', 'missing']);
  assert.equal(r.after.ok, true);
  assert.equal(r.after.fileWide.ok, true);
  assert.ok(notesOf(r.bytes).every((n) => !n[5]), 'every note ends');
  const kept = (bytes) => parseSmf(bytes).tracks.map((t) => t.events.filter((e) => e.kind === 'meta' && e.metaType !== 0x2f || e.type === 'programChange').map((e) => [e.tick, e.label]));
  assert.deepEqual(kept(r.bytes), kept(sample.bytes), 'names, tempo, time signature and programs are kept');
  valid(r.bytes);
  assert.deepEqual(repairStuckNotes(r.bytes).changes, [], 'idempotent');
});

test('pairTrack counts Note Offs that end nothing, and diagnosis reports them without changing them', () => {
  const bytes = file([[off(0, 50), on(0, 60), off(480, 60), eot(480)]]);
  assert.equal(pairTrack(parseSmf(bytes).tracks[0].events).orphans, 1);
  const r = repairStuckNotes(bytes);
  assert.equal(r.before.orphans, 1);
  assert.equal(r.before.ok, true);
  assert.deepEqual(r.changes, []);
});
