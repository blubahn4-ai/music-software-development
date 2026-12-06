import assert from 'node:assert/strict';
import test from 'node:test';
import { GM_PROGRAMS, decodeVlq, extractNotes, parseSmf, summarize } from '../src/lib/smf.mjs';
import downloads, { GM_PERCUSSION } from '../site/downloads.mjs';

const byFile = new Map(downloads.map((d) => [d.file, d]));
const parsed = (file) => parseSmf(byFile.get(file).bytes);
const hex = (s) => Uint8Array.from(s.trim().split(/\s+/).map((b) => parseInt(b, 16)));
const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} vs ${b}`);
const channelEvents = (smf) => smf.tracks.flatMap((t) => t.events).filter((e) => e.kind === 'channel');
const metas = (smf, type) => smf.tracks.flatMap((t) => t.events).filter((e) => e.kind === 'meta' && e.metaType === type);

function divisionText(division) {
  return division.type === 'ppq'
    ? `${division.ticksPerQuarter.toLocaleString('en')} ticks per quarter note`
    : `SMPTE: ${division.framesPerSecond} frames per second, ${division.ticksPerFrame} ticks per frame`;
}

test('download list is well formed and deterministic', async () => {
  assert.ok(downloads.length >= 15);
  const names = new Set();
  for (const d of downloads) {
    assert.match(d.file, /^[a-z0-9-]+\.mid$/);
    assert.ok(!names.has(d.file), `duplicate ${d.file}`);
    names.add(d.file);
    assert.ok(d.bytes instanceof Uint8Array && d.bytes.length > 14);
    assert.ok(d.title && d.description.length > 80, d.file);
  }
  const again = (await import('../site/downloads.mjs?again')).default;
  assert.deepEqual(again.map((d) => Array.from(d.bytes)), downloads.map((d) => Array.from(d.bytes)));
});

test('every file parses cleanly and matches its stated format, tracks, division, notes and duration', () => {
  for (const d of downloads) {
    const smf = parseSmf(d.bytes);
    const e = d.expect;
    assert.deepEqual(smf.warnings, [], d.file);
    assert.equal(smf.format, e.format, `${d.file} format`);
    assert.equal(smf.tracks.length, e.tracks, `${d.file} tracks`);
    assert.equal(smf.trackCount, e.tracks, `${d.file} header track count`);
    assert.equal(divisionText(smf.division), e.division, `${d.file} division`);
    const summary = summarize(smf);
    assert.equal(summary.notes.length, e.notes, `${d.file} notes`);
    // Only files documented as broken (the stuck-notes sample) may leave notes without a Note Off.
    assert.equal(summary.notes.filter((n) => n.unterminated).length, e.unterminated ?? 0, `${d.file} notes without a Note Off`);
    close(summary.durationSeconds, e.durationSeconds, `${d.file} duration`);
    for (const track of smf.tracks) assert.equal(track.events.at(-1).metaType, 0x2f, `${d.file} ends each track with End of Track`);
  }
});

test('middle-c-one-beat.mid is byte-for-byte the /midi-files/ example', () => {
  const expected = hex(`4D 54 68 64 00 00 00 06 00 00 00 01 01 E0
    4D 54 72 6B 00 00 00 14
    00 FF 51 03 07 A1 20
    00 90 3C 64
    83 60 80 3C 00
    00 FF 2F 00`);
  assert.deepEqual(byFile.get('middle-c-one-beat.mid').bytes, expected);
  assert.equal(byFile.get('middle-c-one-beat.mid').bytes.length, 42);
});

test('format-1-two-tracks.mid: conductor track has no channel events; notes start every half second', () => {
  const smf = parsed('format-1-two-tracks.mid');
  assert.equal(smf.tracks[0].events.filter((e) => e.kind === 'channel').length, 0);
  assert.equal(smf.tracks[1].events.find((e) => e.metaType === 0x03).text, 'Melody');
  assert.deepEqual(extractNotes(smf).map((n) => [n.pitch, n.start]), [[60, 0], [62, 0.5], [64, 1], [65, 1.5]]);
});

test('format-2-two-patterns.mid: each pattern has its own tempo and ends at tick 1,920', () => {
  const smf = parsed('format-2-two-patterns.mid');
  for (const [i, pitches] of [[0, [60, 64, 67, 72]], [1, [72, 67, 64, 60]]]) {
    const track = smf.tracks[i];
    assert.equal(track.events.at(-1).tick, 1920);
    assert.equal(track.events.filter((e) => e.metaType === 0x51).map((e) => e.bpm).join(), '120');
    assert.deepEqual(extractNotes(smf).filter((n) => n.track === i).map((n) => n.pitch), pitches);
  }
});

test('running-status.mid: 12 channel events, only 3 status bytes, two triads', () => {
  const { bytes } = byFile.get('running-status.mid');
  const smf = parseSmf(bytes);
  const events = channelEvents(smf);
  assert.equal(events.length, 12);
  const withoutStatus = events.filter((e) => bytes[e.offset + decodeVlq(bytes, e.offset).length] < 0x80);
  assert.equal(withoutStatus.length, 9);
  const notes = extractNotes(smf);
  assert.deepEqual(notes.map((n) => [n.pitch, n.start, n.end]), [[60, 0, 0.5], [64, 0, 0.5], [67, 0, 0.5], [65, 0.5, 1], [69, 0.5, 1], [72, 0.5, 1]]);
  assert.equal(events.filter((e) => e.type === 'noteOff').length, 3);
  assert.equal(events.filter((e) => e.type === 'noteOn' && e.velocity === 0).length, 3);
});

test('zero-velocity-note-off.mid: releases are Note On velocity 0, no 8n events', () => {
  const events = channelEvents(parsed('zero-velocity-note-off.mid'));
  assert.equal(events.filter((e) => e.type === 'noteOn').length, 8);
  assert.equal(events.filter((e) => e.type === 'noteOn' && e.velocity === 0).length, 4);
  assert.equal(events.filter((e) => e.type === 'noteOff').length, 0);
  assert.ok(extractNotes(parsed('zero-velocity-note-off.mid')).every((n) => n.end - n.start === 0.5));
});

test('tempo-changes.mid: 120, 60 and 240 BPM; bars of 2, 4 and 1 seconds; stated note starts', () => {
  const smf = parsed('tempo-changes.mid');
  const summary = summarize(smf);
  assert.deepEqual(summary.tempoChanges.map((c) => [c.tick, c.bpm]), [[0, 120], [1920, 60], [3840, 240]]);
  assert.equal(summary.lastTick, 5760);
  const starts = extractNotes(smf).map((n) => n.start);
  assert.deepEqual(starts, [0, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 6.25, 6.5, 6.75]);
  assert.ok(byFile.get('tempo-changes.mid').description.includes('0, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 6.25, 6.5 and 6.75 seconds'));
});

test('smpte-division-25fps.mid: division bytes E7 28, no tempo event, 1 ms ticks', () => {
  const { bytes } = byFile.get('smpte-division-25fps.mid');
  assert.deepEqual(Array.from(bytes.slice(12, 14)), [0xe7, 0x28]);
  const smf = parseSmf(bytes);
  assert.equal(metas(smf, 0x51).length, 0);
  assert.deepEqual(extractNotes(smf).map((n) => [n.startTick, n.start, n.end - n.start]), [[0, 0, 0.5], [500, 0.5, 0.5], [1000, 1, 0.5], [1500, 1.5, 0.5]]);
});

test('all-128-notes.mid: every note 0–127 once, rising, 0.125 s each', () => {
  const notes = extractNotes(parsed('all-128-notes.mid'));
  assert.deepEqual(notes.map((n) => n.pitch), Array.from({ length: 128 }, (_, i) => i));
  assert.ok(notes.every((n) => n.end - n.start === 0.125 && n.channel === 0 && n.velocity === 100));
});

test('gm-percussion-35-81.mid: notes 35–81 on channel 10 with Text names', () => {
  const smf = parsed('gm-percussion-35-81.mid');
  const notes = extractNotes(smf);
  assert.deepEqual(notes.map((n) => n.pitch), Array.from({ length: 47 }, (_, i) => 35 + i));
  assert.ok(notes.every((n) => n.channel === 9));
  assert.ok(channelEvents(smf).every((e) => e.status === 0x99 || e.status === 0x89));
  const texts = metas(smf, 0x01).map((e) => e.text);
  assert.equal(texts.length, 47);
  assert.equal(texts[0], '35 Acoustic Bass Drum');
  assert.equal(texts.at(-1), '81 Open Triangle');
  assert.equal(GM_PERCUSSION.length, 47);
});

test('cc-mod-wheel-sweep.mid: 129 CC 1 events, 0 to 127 then 0', () => {
  const cc = channelEvents(parsed('cc-mod-wheel-sweep.mid')).filter((e) => e.type === 'controlChange');
  assert.equal(cc.length, 129);
  assert.ok(cc.every((e) => e.controller === 1));
  assert.deepEqual(cc.slice(0, 128).map((e) => [e.tick, e.value]), Array.from({ length: 128 }, (_, v) => [v * 15, v]));
  assert.deepEqual([cc[128].tick, cc[128].value], [1920, 0]);
});

test('pitch-bend-sweep.mid: RPN 0 = 2 semitones, 34 bends from −8192 to +8191, then 0', () => {
  const events = channelEvents(parsed('pitch-bend-sweep.mid'));
  assert.deepEqual(events.filter((e) => e.type === 'controlChange').map((e) => [e.controller, e.value]), [[101, 0], [100, 0], [6, 2], [38, 0], [101, 127], [100, 127]]);
  const bends = events.filter((e) => e.type === 'pitchBend');
  assert.equal(bends.length, 34);
  assert.equal(bends[0].bend, -8192);
  assert.deepEqual(bends[0].data, [0, 0]);
  assert.equal(bends[32].bend, 8191);
  assert.deepEqual(bends[32].data, [0x7f, 0x7f]);
  assert.equal(bends[32].tick, 1920);
  assert.equal(bends[33].bend, 0);
  assert.deepEqual(bends[33].data, [0x00, 0x40]);
  for (let i = 1; i < 32; i++) assert.equal(bends[i].bend - bends[i - 1].bend, 512);
  assert.equal(extractNotes(parsed('pitch-bend-sweep.mid'))[0].pitch, 69);
});

test('program-changes-gm.mid: five programs, one note each', () => {
  const smf = parsed('program-changes-gm.mid');
  const programs = channelEvents(smf).filter((e) => e.type === 'programChange');
  assert.deepEqual(programs.map((e) => [e.program, e.tick]), [[0, 0], [24, 960], [40, 1920], [56, 2880], [73, 3840]]);
  const { description } = byFile.get('program-changes-gm.mid');
  for (const p of [0, 24, 40, 56, 73]) assert.ok(description.includes(`${p} ${GM_PROGRAMS[p]}`));
  assert.ok(extractNotes(smf).every((n) => n.pitch === 60 && n.end - n.start === 1));
});

test('sysex-gm-system-on.mid: one F0 event with 7E 7F 09 01 F7', () => {
  const smf = parsed('sysex-gm-system-on.mid');
  const sysex = smf.tracks[0].events.filter((e) => e.kind === 'sysex');
  assert.equal(sysex.length, 1);
  assert.equal(sysex[0].status, 0xf0);
  assert.deepEqual(Array.from(sysex[0].data), [0x7e, 0x7f, 0x09, 0x01, 0xf7]);
  assert.deepEqual(extractNotes(smf).map((n) => [n.pitch, n.start, n.end]), [[60, 0.25, 0.75]]);
});

test('long-delta.mid: a four-byte delta 81 80 80 00 = 2,097,152 ticks = 32 s', () => {
  const { bytes } = byFile.get('long-delta.mid');
  const smf = parseSmf(bytes);
  const noteOff = smf.tracks[0].events.find((e) => e.type === 'noteOff');
  assert.equal(noteOff.delta, 0x200000);
  assert.deepEqual(Array.from(bytes.slice(noteOff.offset, noteOff.offset + 4)), [0x81, 0x80, 0x80, 0x00]);
  assert.deepEqual(smf.division, { type: 'ppq', ticksPerQuarter: 16384 });
  assert.equal(metas(smf, 0x51)[0].bpm, 240);
  const [n] = extractNotes(smf);
  assert.equal(n.endTick - n.startTick, 2097152);
  assert.equal(n.end, 32);
});

test('meta-events.mid: every stated meta event is present with the stated values', () => {
  const smf = parsed('meta-events.mid');
  assert.equal(metas(smf, 0x03)[0].text, 'Meta event test');
  assert.equal(metas(smf, 0x02).length, 1);
  assert.equal(metas(smf, 0x01).length, 1);
  const ts = metas(smf, 0x58)[0];
  assert.deepEqual([ts.numerator, ts.denominator], [3, 4]);
  const ks = metas(smf, 0x59)[0];
  assert.deepEqual(Array.from(ks.data), [0xfe, 0x00]);
  assert.equal(ks.key, 'B♭ major');
  assert.equal(metas(smf, 0x51)[0].bpm, 120);
  assert.deepEqual(metas(smf, 0x06).map((e) => e.text), ['Start', 'End']);
  assert.deepEqual(metas(smf, 0x05).map((e) => [e.text, e.tick]), [['Do', 0], ['re', 480], ['mi', 960]]);
  assert.deepEqual(extractNotes(smf).map((n) => n.pitch), [58, 62, 65]);
});

test('every download is listed on /midi-test-files/ with a working link and its stated values', async () => {
  const page = (await import('../site/pages/midi-test-files.mjs')).default;
  for (const d of downloads) {
    assert.ok(page.content.includes(`href="/downloads/${d.file}"`), d.file);
    assert.ok(page.content.includes(`<dt>Notes</dt><dd>${d.expect.notes}</dd>`), `${d.file} note count shown`);
  }
});
