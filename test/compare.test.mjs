import assert from 'node:assert/strict';
import test from 'node:test';
import { compareMidi, matchNotes, differencesCsv } from '../src/tools/compare-core.mjs';
import { writeSmf, channelBytes, tempoMeta } from '../src/lib/smf.mjs';
import downloads from '../site/downloads.mjs';

const file = (name) => downloads.find((d) => d.file === name).bytes;
const note = (t, len, p, ch = 0, v = 100) => [{ tick: t, bytes: channelBytes('noteOn', ch, p, v) }, { tick: t + len, bytes: channelBytes('noteOff', ch, p, 0) }];

test('the documented compare pair: every change is found and nothing else', () => {
  const r = compareMidi(file('compare-original.mid'), file('compare-edited.mid'));
  assert.equal(r.basis, 'beats');
  assert.equal(r.identical, false);
  assert.deepEqual(r.notes, { a: 12, b: 12, matched: 11, identical: 8, changed: 3, added: 1, removed: 1 });
  assert.deepEqual(r.differences.map((d) => [d.kind, d.channel, d.pitch, d.detail]), [
    ['velocity', 1, 64, 'velocity 90 → 60'],
    ['moved', 1, 65, 'later by 0.5 beats'],
    ['removed', 1, 69, 'only in file A (velocity 90, length 1 beat)'],
    ['length', 2, 36, 'shorter by 1 beat (2 → 1)'],
    ['added', 1, 74, 'only in file B (velocity 90, length 1 beat)'],
  ]);
  assert.equal(r.differences[1].a, 'bar 1, beat 4');
  assert.equal(r.differences[1].b, 'bar 1, beat 4 + 240 ticks');
  const what = Object.fromEntries(r.metadata.map((m) => [m.what, [m.a, m.b]]));
  assert.deepEqual(what.Tempo, ['120 at 0 beats', '126 at 0 beats']);
  assert.deepEqual(what['Program changes, channel 2'], ['32 Acoustic Bass', '33 Electric Bass (finger)']);
  assert.deepEqual(r.controllers, [{ channel: 1, controller: 64, a: 0, b: 2 }]);
  assert.match(differencesCsv(r), /^change,channel,note,position in A,position in B,details\nvelocity,1,E4 \(64\),"bar 1, beat 3","bar 1, beat 3",velocity 90 → 60\n/, 'positions with commas are quoted');
});

test('a file compared with itself, or re-saved at another PPQ and tempo, is identical in beats', () => {
  const same = compareMidi(file('tempo-changes.mid'), file('tempo-changes.mid'));
  assert.equal(same.identical, true);
  assert.equal(same.notes.identical, 12);
  const at480 = writeSmf({ format: 0, division: 480, tracks: [[{ tick: 0, bytes: tempoMeta(100) }, ...note(0, 480, 60), ...note(480, 240, 64)]] });
  const at96 = writeSmf({ format: 0, division: 96, tracks: [[{ tick: 0, bytes: tempoMeta(100) }, ...note(0, 96, 60), ...note(96, 48, 64)]] });
  const r = compareMidi(at480, at96);
  assert.equal(r.notes.identical, 2);
  assert.equal(r.differences.length, 0);
  assert.deepEqual(r.metadata.map((m) => m.what), ['Time division'], 'only the header differs');
});

test('seconds basis catches a tempo change that beats ignore', () => {
  const slow = writeSmf({ format: 0, division: 480, tracks: [[{ tick: 0, bytes: tempoMeta(60) }, ...note(0, 480, 60), ...note(480, 480, 62)]] });
  const fast = writeSmf({ format: 0, division: 480, tracks: [[{ tick: 0, bytes: tempoMeta(120) }, ...note(0, 480, 60), ...note(480, 480, 62)]] });
  assert.equal(compareMidi(slow, fast).differences.length, 0, 'same beats');
  const secs = compareMidi(slow, fast, { basis: 'seconds' });
  assert.deepEqual(secs.differences.map((d) => d.kind), ['length', 'moved', 'length']);
  assert.throws(() => compareMidi(file('smpte-division-25fps.mid'), slow, { basis: 'beats' }), /SMPTE/);
  assert.equal(compareMidi(file('smpte-division-25fps.mid'), slow).basis, 'seconds');
});

test('matching: nearest note in the window wins, tolerance hides tiny shifts', () => {
  const n = (start, pitch = 60, channel = 0) => ({ start, pitch, channel, length: 1, velocity: 100 });
  const m = matchNotes([n(0), n(1)], [n(1.05), n(0.02)], 0.5);
  assert.deepEqual(m.pairs.map(([a, b]) => [a.start, b.start]), [[0, 0.02], [1, 1.05]]);
  assert.deepEqual(matchNotes([n(0)], [n(2)], 0.5), { pairs: [], removed: [n(0)], added: [n(2)] });
  assert.deepEqual(matchNotes([n(0, 60, 0)], [n(0, 60, 1)], 0.5).pairs, [], 'different channel never matches');
  const jitter = writeSmf({ format: 0, division: 480, tracks: [[...note(0, 480, 60), ...note(485, 480, 62)]] });
  const clean = writeSmf({ format: 0, division: 480, tracks: [[...note(0, 480, 60), ...note(480, 480, 62)]] });
  assert.equal(compareMidi(clean, jitter).differences.length, 0, '5 ticks is within the default tolerance of 1/32 beat');
  assert.deepEqual(compareMidi(clean, jitter, { tolerance: 0 }).differences.map((d) => [d.kind, d.detail]), [['moved', 'later by 0.01 beats']], 'exact tolerance reports the 5-tick shift; length is unchanged');
});
