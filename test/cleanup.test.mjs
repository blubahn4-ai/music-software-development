import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanMidi, newVelocity, quantizeTick, channelSummary } from '../src/tools/cleanup-core.mjs';
import { compareMidi } from '../src/tools/compare-core.mjs';
import { parseSmf, summarize, extractNotes, writeSmf, channelBytes } from '../src/lib/smf.mjs';
import { stuckNoteReport } from '../src/tools/midi-file-analyzer.mjs';
import downloads from '../site/downloads.mjs';

const sample = downloads.find((d) => d.file === 'cleanup-sample.mid').bytes;
const notesOf = (bytes) => extractNotes(parseSmf(bytes));

test('velocity modes stay within 1–127 and never produce a Note Off', () => {
  assert.equal(newVelocity(100, { mode: 'keep' }), 100);
  assert.equal(newVelocity(100, { mode: 'scale', percent: 50 }), 50);
  assert.equal(newVelocity(100, { mode: 'scale', percent: 200 }), 127);
  assert.equal(newVelocity(3, { mode: 'scale', percent: 10 }), 1, 'never 0');
  assert.equal(newVelocity(40, { mode: 'set', value: 80 }), 80);
  assert.equal(newVelocity(40, { mode: 'compress', target: 90, amount: 50 }), 65);
  assert.equal(newVelocity(1, { mode: 'range', min: 40, max: 110 }), 40);
  assert.equal(newVelocity(127, { mode: 'range', min: 40, max: 110 }), 110);
});

test('quantizeTick: grid, strength and swing', () => {
  assert.equal(quantizeTick(250, 240), 240);
  assert.equal(quantizeTick(250, 240, 0.5), 245);
  assert.equal(quantizeTick(0, 240), 0);
  assert.equal(quantizeTick(-5, 240), 0);
  assert.equal(quantizeTick(250, 240, 1, 0.5 * 0.5), 300, '50% swing delays the off-beat eighth by a quarter of the grid');
  assert.equal(quantizeTick(470, 240, 1, 0.25), 480, 'on-beat lines are not swung');
});

test('the cleanup sample: remove drums, even velocities, quantize to 1/8', () => {
  const summary = channelSummary(sample);
  assert.deepEqual(summary.channels.map((c) => [c.channel, c.notes]), [[0, 16], [1, 4], [9, 24]]);
  const { bytes, report } = cleanMidi(sample, { remove: [9], velocity: { mode: 'compress', target: 90, amount: 100 }, quantize: { grid: '1/8', strength: 100 } });
  const notes = notesOf(bytes);
  assert.equal(notes.length, 20);
  assert.ok(notes.every((n) => n.channel !== 9), 'drums removed');
  assert.ok(notes.every((n) => n.velocity === 90), 'velocities evened');
  assert.ok(notes.every((n) => n.startTick % 240 === 0), 'every start on the eighth-note grid');
  const lengths = (list) => list.map((n) => `${n.channel}:${n.pitch}:${n.endTick - n.startTick}`).sort();
  assert.deepEqual(lengths(notes), lengths(notesOf(sample).filter((n) => n.channel !== 9)), 'every note keeps its length');
  assert.equal(report.removedNotes, 24);
  assert.equal(report.notes, 20);
  assert.ok(report.notesMoved >= 17 && report.velocityChanged === 20, JSON.stringify(report));
  const smf = parseSmf(bytes);
  assert.ok(smf.tracks[0].events.some((e) => e.metaType === 0x51), 'tempo kept');
  assert.equal(smf.tracks[1].events.filter((e) => e.type === 'programChange').length, 1, 'program kept');
  assert.equal(stuckNoteReport(smf).ok, true, 'no hanging notes');
  assert.equal(summarize(smf).durationSeconds, 4.8);
});

test('before/after comparison shows exactly what cleanup changed', () => {
  const { bytes } = cleanMidi(sample, { quantize: { grid: '1/8', strength: 100 } });
  const r = compareMidi(sample, bytes, { tolerance: 0 });
  assert.equal(r.notes.removed + r.notes.added, 0, 'quantizing moves notes; it never deletes or adds them');
  assert.ok(r.differences.every((d) => d.kind === 'moved' && d.channel !== 10), 'drums are skipped by default');
  const half = cleanMidi(sample, { quantize: { grid: '1/8', strength: 50 } });
  const moved = notesOf(half.bytes).filter((n) => n.channel === 0).map((n) => n.startTick);
  const original = notesOf(sample).filter((n) => n.channel === 0).map((n) => n.startTick);
  moved.forEach((t, i) => assert.ok(Math.abs(t - Math.round(i * 240)) <= Math.ceil(Math.abs(original[i] - i * 240) / 2), `50% strength halves the error for note ${i}`));
});

test('100% swing gives the triplet shuffle', () => {
  const straight = writeSmf({ format: 0, division: 480, tracks: [[0, 240, 480, 720].flatMap((t) => [{ tick: t, bytes: channelBytes('noteOn', 0, 60, 100) }, { tick: t + 100, bytes: channelBytes('noteOff', 0, 60, 0) }])] });
  const { bytes } = cleanMidi(straight, { quantize: { grid: '1/8', strength: 100, swing: 100 } });
  assert.deepEqual(notesOf(bytes).map((n) => n.startTick), [0, 320, 480, 800], 'off-beats at two thirds of each beat');
});

test('ends: quantize option, repeated notes and the same-tick release order', () => {
  const repeat = writeSmf({ format: 0, division: 480, tracks: [[
    { tick: 0, bytes: channelBytes('noteOn', 0, 60, 100) }, { tick: 470, bytes: channelBytes('noteOff', 0, 60, 0) },
    { tick: 490, bytes: channelBytes('noteOn', 0, 60, 100) }, { tick: 950, bytes: channelBytes('noteOff', 0, 60, 0) },
  ]] });
  const { bytes } = cleanMidi(repeat, { quantize: { grid: '1/4', strength: 100, ends: 'quantize' } });
  const notes = notesOf(bytes);
  assert.deepEqual(notes.map((n) => [n.startTick, n.endTick]), [[0, 480], [480, 960]], 'the first note ends before the second starts');
  assert.equal(stuckNoteReport(parseSmf(bytes)).ok, true);
  assert.throws(() => cleanMidi(downloads.find((d) => d.file === 'smpte-division-25fps.mid').bytes, { quantize: { grid: '1/8' } }), /SMPTE/);
  const untouched = cleanMidi(sample, {});
  assert.deepEqual(notesOf(untouched.bytes).map((n) => [n.startTick, n.pitch, n.velocity]), notesOf(sample).map((n) => [n.startTick, n.pitch, n.velocity]), 'no options: same notes');
});
