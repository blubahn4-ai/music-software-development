import assert from 'node:assert/strict';
import test from 'node:test';
import { CONTROLLERS, RPNS, TYPES, GROUPS, pitchBendRangeMessages } from '../site/data/midi-cc.mjs';
import { parseQuery, rowMatches, messageFor } from '../src/tools/midi-cc-chart.mjs';
import * as bpm from '../src/tools/bpm-core.mjs';
import * as mt from '../src/tools/metronome-core.mjs';
import ccPage from '../site/pages/tools--midi-cc-chart.mjs';
import bpmPage from '../site/pages/tools--bpm-delay-calculator.mjs';
import mtPage from '../site/pages/tools--metronome.mjs';

const cc = (n) => CONTROLLERS[n];
const close = (actual, expected, eps = 1e-9) => assert.ok(Math.abs(actual - expected) < eps, `${actual} ≈ ${expected}`);

// ---------- MIDI CC data ----------

test('CC data covers 0–127 in order with valid types and groups', () => {
  assert.equal(CONTROLLERS.length, 128);
  CONTROLLERS.forEach((c, i) => {
    assert.equal(c.number, i);
    assert.equal(c.hex, i.toString(16).toUpperCase().padStart(2, '0'));
    assert.ok(c.type in TYPES, `${i} type ${c.type}`);
    assert.ok(c.group in GROUPS, `${i} group ${c.group}`);
    assert.ok(c.name && c.notes, `${i} has name and notes`);
  });
});

test('CC standard MIDI 1.0 assignments', () => {
  const names = {
    0: /^Bank Select \(MSB\)/, 1: /^Modulation/, 2: /^Breath/, 4: /^Foot/, 5: /^Portamento Time/, 6: /^Data Entry \(MSB\)/,
    7: /^Channel Volume/, 8: /^Balance/, 10: /^Pan/, 11: /^Expression/, 12: /^Effect Control 1/, 13: /^Effect Control 2/,
    16: /^General Purpose Controller 1/, 19: /^General Purpose Controller 4/, 32: /^Bank Select \(LSB\)/, 38: /^Data Entry \(LSB\)/,
    39: /^Channel Volume \(LSB\)/, 64: /Sustain/, 65: /^Portamento On\/Off/, 66: /^Sostenuto/, 67: /^Soft Pedal/,
    68: /^Legato Footswitch/, 69: /^Hold 2/, 70: /^Sound Controller 1 /, 71: /Timbre/, 72: /Release Time/, 73: /Attack Time/,
    74: /Brightness/, 79: /^Sound Controller 10/, 80: /^General Purpose Controller 5/, 83: /^General Purpose Controller 8/,
    84: /^Portamento Control/, 88: /^High Resolution Velocity Prefix/, 91: /^Effects 1 Depth.*Reverb/, 92: /Tremolo/,
    93: /Chorus/, 94: /Celeste/, 95: /Phaser/, 96: /^Data Increment/, 97: /^Data Decrement/, 98: /NRPN\) LSB/, 99: /NRPN\) MSB/,
    100: /RPN\) LSB/, 101: /RPN\) MSB/, 120: /^All Sound Off/, 121: /^Reset All Controllers/, 122: /^Local Control/,
    123: /^All Notes Off/, 124: /^Omni Mode Off/, 125: /^Omni Mode On/, 126: /^Mono Mode On/, 127: /^Poly Mode On/,
  };
  for (const [n, re] of Object.entries(names)) assert.match(cc(n).name, re, `CC ${n}`);
  for (const n of [64, 65, 66, 67, 68, 69]) assert.equal(cc(n).type, 'switch', `CC ${n} is a switch`);
  for (const n of [120, 121, 122, 123, 124, 125, 126, 127]) assert.equal(cc(n).type, 'channel-mode');
  for (const n of [70, 71, 72, 73, 74, 75, 76, 77, 78, 91, 92, 93, 94, 95]) assert.match(cc(n).name, /default/i, `CC ${n} marked as a default`);
  assert.equal(cc(96).type, 'inc-dec');
  assert.equal(cc(97).type, 'inc-dec');
  assert.equal(cc(6).type, 'data-entry');
  assert.equal(cc(38).type, 'data-entry');
});

test('CC undefined numbers and LSB pairs', () => {
  const undefinedNumbers = [3, 9, 14, 15, ...Array.from({ length: 12 }, (_, i) => 20 + i), 85, 86, 87, 89, 90, ...Array.from({ length: 18 }, (_, i) => 102 + i)];
  for (const n of undefinedNumbers) assert.equal(cc(n).type, 'undefined', `CC ${n} undefined`);
  assert.equal(CONTROLLERS.filter((c) => c.type === 'undefined').length, undefinedNumbers.length);
  for (let n = 32; n <= 63; n++) {
    assert.equal(cc(n).pair, n - 32, `CC ${n} pairs with ${n - 32}`);
    assert.match(cc(n).name, /LSB/);
    if (cc(n - 32).type === 'undefined') assert.equal(cc(n).group, 'undefined');
    else assert.equal(cc(n).group, cc(n - 32).group);
  }
});

test('RPN table and pitch bend range example bytes', () => {
  const key = (r) => r.msb + ',' + r.lsb;
  assert.deepEqual(RPNS.map(key), ['0,0', '0,1', '0,2', '0,5', '127,127']);
  assert.deepEqual(pitchBendRangeMessages(12, 0, 1), ['B0 65 00', 'B0 64 00', 'B0 06 0C', 'B0 26 00', 'B0 65 7F', 'B0 64 7F']);
  assert.equal(pitchBendRangeMessages(2, 0, 16)[2], 'BF 06 02');
});

test('CC search parsing and matching', () => {
  assert.deepEqual(parseQuery(''), {});
  assert.deepEqual(parseQuery(' 74 '), { number: 74 });
  assert.deepEqual(parseQuery('0x4A'), { number: 74 });
  assert.deepEqual(parseQuery('0x40'), { number: 64 });
  assert.deepEqual(parseQuery('4Ah'), { number: 74 });
  assert.deepEqual(parseQuery('CC 7'), { number: 7 });
  assert.deepEqual(parseQuery('200'), { number: -1 });
  assert.deepEqual(parseQuery('Sustain pedal'), { tokens: ['sustain', 'pedal'] });
  const rows = CONTROLLERS.map((c) => ({ number: c.number, text: [c.number, c.hex, c.name, TYPES[c.type], c.notes].join(' ') }));
  const hits = (q) => rows.filter((r) => rowMatches(r, parseQuery(q))).map((r) => r.number);
  assert.deepEqual(hits('74'), [74]);
  assert.deepEqual(hits('0x40'), [64]);
  assert.deepEqual(hits('sustain'), [64]);
  assert.deepEqual(hits('cutoff'), [74]);
  assert.equal(hits('').length, 128);
});

test('CC copy messages', () => {
  assert.equal(messageFor(74, 1, 64), 'B0 4A 40');
  assert.equal(messageFor(7, 16, 127), 'BF 07 7F');
  assert.equal(messageFor(1, 3, 200), 'B2 01 7F');
  assert.equal(messageFor(123, 1, 99), 'B0 7B 00', 'All Notes Off always sends 0');
});

test('CC page renders every row with an id and the RPN example', () => {
  const html = ccPage.content;
  for (let n = 0; n < 128; n++) assert.ok(html.includes(`<tr id="cc-${n}" data-cc="${n}"`), `row cc-${n}`);
  assert.match(html, /B0 65 00.*B0 64 00.*B0 06 0C.*B0 26 00.*B0 65 7F.*B0 64 7F/s);
  assert.equal((html.match(/<h1[\s>]/g) ?? []).length, 1);
});

// ---------- BPM core ----------

test('BPM formulas at 120 BPM', () => {
  assert.equal(bpm.quarterMs(120), 500);
  const t = Object.fromEntries(bpm.delayTable(120).map((r) => [r.key, r]));
  assert.equal(t['whole-straight'].ms, 2000);
  assert.equal(t['half-straight'].ms, 1000);
  assert.equal(t['eighth-straight'].ms, 250);
  assert.equal(t['sixteenth-straight'].ms, 125);
  assert.equal(t['thirty-second-straight'].ms, 62.5);
  assert.equal(t['sixty-fourth-straight'].ms, 31.25);
  assert.equal(t['eighth-dotted'].ms, 375);
  assert.equal(t['quarter-dotted'].ms, 750);
  close(t['eighth-triplet'].ms, 500 / 3);
  close(t['quarter-triplet'].ms, 1000 / 3);
  assert.equal(t['quarter-straight'].hz, 2);
  assert.deepEqual(t['quarter-straight'].samples, { 44100: 22050, 48000: 24000, 96000: 48000 });
  assert.equal(t['eighth-triplet'].samples[44100], 7350);
  assert.equal(t['sixty-fourth-triplet'].samples[44100], Math.round((125 / 6) * 44.1));
  assert.equal(bpm.delayTable(120).length, 21);
});

test('BPM display rounding, bar length and reverse calculation', () => {
  const v = bpm.displayValues(120);
  assert.equal(v['quarter-straight.ms'], '500.00');
  assert.equal(v['eighth-dotted.ms'], '375.00');
  assert.equal(v['eighth-triplet.ms'], '166.67');
  assert.equal(v['quarter-straight.s44100'], '22050');
  assert.equal(bpm.displayValues(90)['quarter-straight.ms'], '666.67');
  assert.equal(bpm.fmt2(1.005), '1.01');
  assert.equal(bpm.barMs(120, 4, 4), 2000);
  assert.equal(bpm.barMs(120, 6, 8), 1500);
  assert.equal(bpm.barMs(90, 3, 4), 2000);
  assert.equal(bpm.bpmFromMs(500, 1), 120);
  assert.equal(bpm.bpmFromMs(375, 0.5, 1.5), 120);
  close(bpm.bpmFromMs(500 / 3, 0.5, 2 / 3), 120);
});

test('BPM parsing enforces 20–999 and allows decimals', () => {
  assert.equal(bpm.parseBpm('120'), 120);
  assert.equal(bpm.parseBpm('92.5'), 92.5);
  assert.equal(bpm.parseBpm('92,5'), 92.5);
  assert.equal(bpm.parseBpm('20'), 20);
  assert.equal(bpm.parseBpm('999'), 999);
  for (const bad of ['19.9', '1000', '', 'abc', '-120', '1e3']) assert.equal(bpm.parseBpm(bad), null, bad);
});

test('BPM page renders the 120 BPM values statically', () => {
  const html = bpmPage.content;
  assert.match(html, /data-v="quarter-straight\.ms">500\.00</);
  assert.match(html, /data-v="eighth-dotted\.ms">375\.00</);
  assert.match(html, /data-v="eighth-triplet\.ms">166\.67</);
  assert.match(html, /href="\/tools\/metronome\/"/);
});

// ---------- Metronome core ----------

test('metronome clamps tempo and beats', () => {
  assert.equal(mt.clampBpm(120), 120);
  assert.equal(mt.clampBpm('10'), 20);
  assert.equal(mt.clampBpm(500), 300);
  assert.equal(mt.clampBpm(119.6), 120);
  assert.equal(mt.clampBpm(''), null);
  assert.equal(mt.clampBpm('x'), null);
  assert.equal(mt.clampBeats(0), 1);
  assert.equal(mt.clampBeats(13), 12);
  assert.equal(mt.clampBeats('7'), 7);
});

test('tap tempo averages recent intervals and resets after 2 s', () => {
  let s = mt.createTaps();
  let r = mt.tap(s, 1000);
  assert.equal(r.bpm, null);
  assert.equal(r.count, 1);
  for (const t of [1500, 2000, 2500]) r = mt.tap(r.state, t);
  assert.equal(r.count, 4);
  assert.equal(r.bpm, 120);
  // Uneven taps average out: 480 and 520 ms → 500 ms → 120 BPM.
  s = mt.createTaps();
  r = mt.tap(s, 0);
  for (const t of [480, 1000, 1480, 2000]) r = mt.tap(r.state, t);
  assert.equal(r.bpm, 120);
  // A gap longer than 2 s starts a new run.
  r = mt.tap(r.state, 4001);
  assert.equal(r.count, 1);
  assert.equal(r.bpm, null);
  r = mt.tap(r.state, 4601);
  assert.equal(r.bpm, 100);
  // Exactly 2 s is still part of the run (30 BPM).
  r = mt.tap(mt.tap(mt.createTaps(), 0).state, 2000);
  assert.equal(r.bpm, 30);
});

test('tap tempo uses only the last 8 intervals', () => {
  let r = { state: mt.createTaps() };
  let t = 0;
  for (let i = 0; i < 5; i++) { r = mt.tap(r.state, t); t += 1000; } // 60 BPM taps
  for (let i = 0; i < 8; i++) { r = mt.tap(r.state, t); t += 500; } // then 120 BPM taps
  // The first 500 ms tap closes a 1000 ms gap; after 8 more taps only 500 ms gaps remain in the window.
  assert.notEqual(r.bpm, 120);
  r = mt.tap(r.state, t);
  assert.equal(r.state.times.length, 9);
  assert.equal(r.bpm, 120);
  assert.equal(r.count, 14);
});

test('accent pattern and click levels', () => {
  assert.deepEqual(mt.accentPattern(4), ['accent', 'beat', 'beat', 'beat']);
  assert.deepEqual(mt.accentPattern(3, false), ['beat', 'beat', 'beat']);
  assert.deepEqual(mt.accentPattern(1), ['accent']);
  assert.equal(mt.clickLevel(0, 1), 'sub');
  assert.equal(mt.clickLevel(2, 0), 'beat');
});

test('bar schedule times for each subdivision at 120 BPM', () => {
  const times = (subdivision) => mt.barSchedule({ bpm: 120, beats: 4, subdivision, start: 10 }).map((e) => e.time);
  assert.deepEqual(times('none'), [10, 10.5, 11, 11.5]);
  assert.deepEqual(times('eighths'), [10, 10.25, 10.5, 10.75, 11, 11.25, 11.5, 11.75]);
  assert.deepEqual(times('sixteenths').slice(0, 5), [10, 10.125, 10.25, 10.375, 10.5]);
  const triplets = times('triplets');
  assert.equal(triplets.length, 12);
  [10, 10 + 1 / 6, 10 + 2 / 6, 10.5].forEach((x, i) => close(triplets[i], x));
  const levels = mt.barSchedule({ bpm: 60, beats: 3, subdivision: 'eighths' }).map((e) => e.level);
  assert.deepEqual(levels, ['accent', 'sub', 'beat', 'sub', 'beat', 'sub']);
});

test('look-ahead scheduler matches the bar schedule and wraps bars', () => {
  const settings = { bpm: 120, beats: 3, subdivision: 'eighths', accent: true };
  const pos = mt.startPosition(1, settings);
  const { events, pos: next } = mt.scheduleUntil(pos, 1 + 1.5, settings);
  const expected = mt.barSchedule({ ...settings, start: 1 });
  assert.deepEqual(events.map((e) => [e.beat, e.sub, e.level]), expected.map((e) => [e.beat, e.sub, e.level]));
  events.forEach((e, i) => close(e.time, expected[i].time));
  assert.equal(next.beat, 0, 'wraps to beat 1 of the next bar');
  close(mt.positionTime(next), 2.5);
  // Successive small windows give the same clicks as one big window.
  let p = mt.startPosition(0, settings);
  const collected = [];
  for (let now = 0; now < 1.5; now += 0.025) {
    const r = mt.scheduleUntil(p, now + 0.1, settings);
    collected.push(...r.events);
    p = r.pos;
  }
  assert.deepEqual(collected.slice(0, 6).map((e) => e.level), ['accent', 'sub', 'beat', 'sub', 'beat', 'sub']);
  collected.slice(0, 6).forEach((e, i) => close(e.time, i * 0.25));
});

test('tempo changes apply from the next beat', () => {
  const settings = { bpm: 120, beats: 4, subdivision: 'eighths', accent: true };
  let r = mt.scheduleUntil(mt.startPosition(0, settings), 0.01, settings); // books beat 1 only
  assert.equal(r.events.length, 1);
  settings.bpm = 60;
  r = mt.scheduleUntil(r.pos, 2, settings);
  const times = r.events.map((e) => e.time);
  // The off-beat of beat 1 keeps the old tempo (0.25 s); beat 2 starts at 0.5 s and lasts 1 s.
  close(times[0], 0.25);
  close(times[1], 0.5);
  close(times[2], 1.0);
  close(times[3], 1.5);
});

test('metronome page wires its script and links', () => {
  assert.deepEqual(mtPage.scripts, ['/assets/tools/metronome.mjs']);
  assert.match(mtPage.content, /href="\/web-audio-timing\/"/);
  assert.match(mtPage.content, /href="\/tools\/bpm-delay-calculator\/"/);
  for (const page of [ccPage, bpmPage, mtPage]) {
    assert.ok(page.title.length <= 50, page.title);
    assert.ok(page.description.length >= 50 && page.description.length <= 170, page.path + ' ' + page.description.length);
  }
});
