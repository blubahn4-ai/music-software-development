import assert from 'node:assert/strict';
import test from 'node:test';
import { makeMidi, noteInfo } from '../src/midi.mjs';

test('note names and octave frequencies', () => {
  assert.deepEqual(noteInfo(69), { name: 'A4', hz: 440 });
  assert.equal(noteInfo(81).hz, 880);
  assert.equal(noteInfo(0).name, 'C-1');
  assert.throws(() => noteInfo(128), RangeError);
});

test('format 0 export with tempo, leading rest and full bar duration', () => {
  const steps = Array(16).fill(null);
  steps[2] = 60;
  const bytes = Buffer.from(makeMidi(steps, 120));
  assert.equal(bytes.subarray(0, 4).toString(), 'MThd');
  assert.equal(bytes.readUInt16BE(8), 0);
  assert.equal(bytes.readUInt16BE(10), 1);
  assert.equal(bytes.readUInt16BE(12), 480);
  assert.equal(bytes.subarray(14, 18).toString(), 'MTrk');
  assert.equal(bytes.readUInt32BE(18), bytes.length - 22);
  assert.equal(bytes.subarray(22).toString('hex'), '00ff510307a1208170903c5a5a803c008c36ff2f00');
});
