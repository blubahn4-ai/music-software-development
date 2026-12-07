import assert from 'node:assert/strict';
import test from 'node:test';
import { encodeHandoff, decodeHandoff, sendFile, takeFile, MAX_HANDOFF_BYTES, HANDOFF_TTL_MS, MIDI_TOOLS } from '../src/tools/handoff.mjs';
import { soundingPitch, snapToBar, loopRange, barAt, SPEEDS, TRANSPOSE_RANGE } from '../src/tools/midi-player.mjs';


function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), size: () => m.size };
}
const bytes = Uint8Array.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 96, 255, 0, 128]);

test('hand-off: round trip, path check, expiry and damage', () => {
  const now = 1_000_000;
  const raw = encodeHandoff(bytes, 'song.mid', '/tools/midi-cleanup', now);
  assert.deepEqual(decodeHandoff(raw, '/tools/midi-cleanup/', now + 1000), { name: 'song.mid', bytes });
  assert.equal(decodeHandoff(raw, '/tools/midi-player/', now), null, 'a file for another tool is not taken');
  assert.equal(decodeHandoff(raw, '/tools/midi-cleanup/', now + HANDOFF_TTL_MS), null, 'expired');
  assert.equal(decodeHandoff('{not json', '/tools/midi-cleanup/', now), null);
  assert.equal(decodeHandoff(null, '/tools/midi-cleanup/', now), null);
  assert.throws(() => encodeHandoff(new Uint8Array(MAX_HANDOFF_BYTES + 1), 'big.mid', '/tools/midi-player/'), RangeError);
});

test('hand-off: large files survive base64 chunking', () => {
  const big = new Uint8Array(300_000).map((_, i) => (i * 7) & 255);
  const out = decodeHandoff(encodeHandoff(big, 'b.mid', '/tools/midi-player/', 0), '/tools/midi-player/', 1);
  assert.deepEqual(out.bytes, big);
});

test('hand-off: the receiving tool takes the file once and removes it', () => {
  const s = memoryStorage();
  assert.equal(sendFile(bytes, 'a.mid', '/tools/midi-transposer/', s), true);
  assert.equal(takeFile('/tools/midi-player/', s), null, 'wrong page: not returned');
  assert.equal(s.size(), 0, 'a stale entry is cleared by any tool that looks');
  sendFile(bytes, 'a.mid', '/tools/midi-transposer/', s);
  assert.equal(takeFile('/tools/midi-transposer/', s).name, 'a.mid');
  assert.equal(takeFile('/tools/midi-transposer/', s), null);
  assert.equal(sendFile(new Uint8Array(MAX_HANDOFF_BYTES + 1), 'big.mid', '/tools/midi-player/', s), false);
  const blocked = { setItem() { throw new Error('denied'); }, getItem() { throw new Error('denied'); } };
  assert.equal(sendFile(bytes, 'a.mid', '/tools/midi-player/', blocked), false);
  assert.equal(takeFile('/tools/midi-player/', blocked), null);
});

test('hand-off: every listed tool is a real page that loads the shared hand-off code', async () => {
  const { loadPages } = await import('../build.mjs');
  const pages = await loadPages();
  for (const t of MIDI_TOOLS) assert.ok(pages.some((p) => p.path === t.path), `${t.path} exists`);
});

test('player practice: transposition never moves drums or leaves the MIDI range', () => {
  assert.equal(soundingPitch({ pitch: 60, channel: 0 }, 3), 63);
  assert.equal(soundingPitch({ pitch: 36, channel: 9 }, 5), 36);
  assert.equal(soundingPitch({ pitch: 125, channel: 0 }, 5), null);
  assert.equal(soundingPitch({ pitch: 2, channel: 0 }, -5), null);
  assert.equal(soundingPitch({ pitch: 60, channel: 0 }, 0), 60);
  assert.ok(SPEEDS.includes(1) && Math.min(...SPEEDS) === 0.25 && TRANSPOSE_RANGE === 12);
});

test('player practice: bar snapping, loop ranges and bar labels', () => {
  const bars = [{ bar: 1, time: 0 }, { bar: 2, time: 2 }, { bar: 3, time: 4 }, { bar: 4, time: 6 }];
  assert.equal(snapToBar(bars, 3.1, 'down'), 2);
  assert.equal(snapToBar(bars, 3.1, 'up', 7), 4);
  assert.equal(snapToBar(bars, 6.5, 'up', 7), 7, 'past the last bar line: the end of the song');
  assert.equal(snapToBar(bars, 4, 'down'), 4);
  assert.equal(snapToBar([], 3.3, 'down'), 3.3);
  assert.deepEqual(loopRange(5, 2, 7), { start: 2, end: 5 }, 'marks in either order');
  assert.deepEqual(loopRange(1, 99, 7), { start: 1, end: 7 }, 'clipped to the song');
  assert.equal(loopRange(2, 2.1, 7), null, 'too short');
  assert.equal(loopRange(null, 2, 7), null);
  assert.equal(barAt(bars, 0), 1);
  assert.equal(barAt(bars, 4.5), 3);
  assert.equal(barAt([], 4), 1);
});
