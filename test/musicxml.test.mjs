import assert from 'node:assert/strict';
import test from 'node:test';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { parseXml, child, children, XmlError } from '../src/lib/xml.mjs';
import { listZip, readZipEntry } from '../src/lib/zip.mjs';
import { parseSmf, summarize, extractNotes, writeSmf, channelBytes, tempoMeta, textMeta, timeSignatureMeta, metaBytes } from '../src/lib/smf.mjs';
import { convertMusicXml, readMusicXmlBytes, playOrder, repeatMarks, pitchToMidi } from '../src/tools/musicxml-to-midi-core.mjs';
import { convertMidi, splitValue, measureGrid, assignVoices } from '../src/tools/midi-to-musicxml-core.mjs';
import { convertFormat, toFormat0, toFormat1 } from '../src/tools/midi-format-core.mjs';
import samples, { storedZip } from '../site/musicxml-samples.mjs';
import downloads from '../site/downloads.mjs';

const note = (start, length, pitch, channel = 0, velocity = 100) => [
  { tick: start, bytes: channelBytes('noteOn', channel, pitch, velocity) },
  { tick: start + length, bytes: channelBytes('noteOff', channel, pitch, 0) },
];

test('XML reader: entities, CDATA, comments, DOCTYPE, self-closing tags and errors', () => {
  const root = parseXml('<?xml version="1.0"?><!DOCTYPE a [ <!ENTITY x "y"> ]><!-- c --><a k=\'1 &amp; 2\'><b>&lt;&#65;&#x42;&gt;</b><c/><![CDATA[<raw>]]></a>');
  assert.equal(root.name, 'a');
  assert.equal(root.attrs.k, '1 & 2');
  assert.equal(child(root, 'b').text, '<AB>');
  assert.equal(children(root, 'c').length, 1);
  assert.ok(root.text.includes('<raw>'));
  assert.throws(() => parseXml('<a><b></a>'), XmlError);
  assert.throws(() => parseXml('<a>'), XmlError);
  assert.throws(() => parseXml('<a/><b/>'), XmlError);
});

test('ZIP reader: stored and deflated entries, platform and injected inflate', async () => {
  const stored = storedZip([['a.txt', 'hello'], ['dir/b.xml', '<x/>']]);
  const entries = listZip(stored);
  assert.deepEqual(entries.map((e) => e.name), ['a.txt', 'dir/b.xml']);
  assert.equal(new TextDecoder().decode(await readZipEntry(stored, entries[1])), '<x/>');
  // Build a deflated archive by hand: same layout, method 8.
  const text = new TextEncoder().encode('<score-partwise/>'.repeat(20));
  const zipped = storedZip([['s.musicxml', '<score-partwise/>'.repeat(20)]]);
  const deflated = deflateRawSync(text);
  const e = listZip(zipped)[0];
  const head = zipped.slice(0, 30 + 's.musicxml'.length);
  head[8] = 8; // method
  new DataView(head.buffer).setUint32(18, deflated.length, true);
  const tail = zipped.slice(30 + 's.musicxml'.length + text.length);
  const dirView = new DataView(tail.buffer, tail.byteOffset);
  dirView.setUint16(10, 8, true);
  dirView.setUint32(20, deflated.length, true);
  const eocd = tail.length - 22;
  dirView.setUint32(eocd + 16, head.length + deflated.length, true);
  const archive = Uint8Array.from([...head, ...deflated, ...tail]);
  const entry = listZip(archive)[0];
  assert.equal(entry.method, 8);
  assert.deepEqual(await readZipEntry(archive, entry, async (d) => new Uint8Array(inflateRawSync(d))), text);
  assert.deepEqual(await readZipEntry(archive, entry), text, 'DecompressionStream path');
  assert.equal(e.method, 0);
});

test('MusicXML pitch and repeat helpers', () => {
  assert.equal(pitchToMidi('C', 0, 4), 60);
  assert.equal(pitchToMidi('B', 1, 3), 60);
  assert.equal(pitchToMidi('D', 0, 4, -2), 60);
  const m = (o) => ({ forward: false, backward: false, times: 2, ending: null, endingStops: false, ...o });
  assert.deepEqual(playOrder([m({ forward: true }), m({}), m({ ending: [1], endingStops: true, backward: true }), m({ ending: [2], endingStops: true }), m({})]), [0, 1, 2, 0, 1, 3, 4]);
  assert.deepEqual(playOrder([m({}), m({ backward: true, times: 3 }), m({})]), [0, 1, 0, 1, 0, 1, 2]);
  assert.deepEqual(playOrder([m({}), m({ backward: true }), m({ forward: true }), m({ backward: true })]), [0, 1, 0, 1, 2, 3, 2, 3]);
});

test('every MusicXML sample converts to the documented MIDI', async () => {
  assert.equal(samples.length, 6);
  for (const s of samples) {
    const text = await readMusicXmlBytes(s.bytes);
    assert.equal(text, s.xml, `${s.file} reads back`);
    const result = convertMusicXml(text);
    const smf = parseSmf(result.bytes);
    const sum = summarize(smf);
    assert.equal(result.parts.length, s.expect.parts, `${s.file} parts`);
    assert.equal(sum.notes.length, s.expect.notes, `${s.file} notes`);
    assert.equal(result.playedMeasures, s.expect.playedMeasures, `${s.file} measures`);
    assert.ok(Math.abs(sum.durationSeconds - s.expect.durationSeconds) < 1e-6, `${s.file} duration ${sum.durationSeconds}`);
    const first = extractNotes(smf).filter((n) => n.track === 1).slice(0, s.expect.pitches.length).map((n) => n.pitch);
    assert.deepEqual(first, s.expect.pitches, `${s.file} pitches`);
    assert.ok(/^[a-z0-9-]+\.(musicxml|mxl)$/.test(s.file));
  }
});

test('MusicXML conversion details: ties, chords, programs, pan, dynamics, drums, voices', () => {
  const by = (f) => convertMusicXml(samples.find((s) => s.file === f).xml);
  const scale = parseSmf(by('scale-and-chords.musicxml').bytes);
  const tempo = scale.tracks[0].events.find((e) => e.metaType === 0x51);
  assert.equal(Math.round(tempo.bpm), 100);
  const notes = extractNotes(scale);
  const tiedD = notes.filter((n) => n.pitch === 74 && n.startTick >= 1920 * 2);
  assert.equal(tiedD.length, 1);
  assert.equal(tiedD[0].endTick - tiedD[0].startTick, 960 + 480, 'tied half + quarter = 1.5 beats... as ticks');
  const chord = notes.filter((n) => n.startTick === 3840);
  assert.deepEqual(chord.map((n) => n.pitch), [60, 64, 67]);
  const two = parseSmf(by('two-parts-repeat.musicxml').bytes);
  const program = (t) => two.tracks[t].events.find((e) => e.type === 'programChange')?.program;
  assert.equal(program(1), 73);
  assert.equal(program(2), 0);
  assert.equal(two.tracks[1].events.find((e) => e.controller === 7).value, Math.round(80 * 1.27));
  assert.equal(two.tracks[2].events.find((e) => e.controller === 10).value, Math.round((45 / 180) * 127));
  const flute = extractNotes(two).filter((n) => n.track === 1);
  assert.equal(flute[0].velocity, 45, 'p');
  assert.equal(flute[flute.length - 1].velocity, 90, 'f in the second ending');
  assert.equal(flute[flute.length - 1].pitch, 79);
  const key = two.tracks[0].events.find((e) => e.metaType === 0x59);
  assert.equal(key.key, 'G major');
  const piano = extractNotes(two).filter((n) => n.track === 2 && n.startTick === 0).map((n) => n.pitch);
  assert.deepEqual(piano, [43, 55], 'two voices start together after <backup>');
  const drums = parseSmf(by('drum-beat-unpitched.musicxml').bytes);
  assert.ok(extractNotes(drums).every((n) => n.channel === 9));
  const noRepeat = convertMusicXml(samples[2].xml, { unfoldRepeats: false });
  assert.equal(noRepeat.playedMeasures, 4);
  assert.throws(() => convertMusicXml('<score-timewise/>'), /timewise/);
  assert.throws(() => convertMusicXml('<html/>'), /Not a MusicXML/);
});

test('note value splitting and measure grid', () => {
  assert.deepEqual(splitValue(480 * 5, 480).map((p) => [p.type, p.dots]), [['whole', 0], ['quarter', 0]]);
  assert.deepEqual(splitValue(480 * 1.75, 480).map((p) => [p.type, p.dots]), [['quarter', 1], ['16th', 0]]);
  const grid = measureGrid([{ tick: 0, beats: 3, beatType: 4 }, { tick: 1500, beats: 6, beatType: 8 }], 480, 5000);
  assert.deepEqual(grid.slice(0, 3).map((m) => [m.start, m.length]), [[0, 1440], [1440, 1440], [2880, 1440]]);
  assert.equal(grid[1].beats, 3, 'change at 1500 waits for the barline at 2880');
  assert.equal(grid[2].beats, 6);
  const voices = assignVoices([{ startTick: 0, endTick: 1920, pitch: 48 }, { startTick: 0, endTick: 480, pitch: 64 }, { startTick: 480, endTick: 960, pitch: 65 }], 120);
  assert.equal(voices.length, 2);
  assert.deepEqual(voices[0].map((c) => c.pitches), [[48]]);
  assert.deepEqual(voices[1].map((c) => c.pitches), [[64], [65]]);
});

test('MIDI to MusicXML: measures add up, round trip keeps the notes', () => {
  for (const name of ['format-1-two-tracks.mid', 'tempo-changes.mid', 'gm-percussion-35-81.mid', 'all-128-notes.mid', 'running-status.mid']) {
    const d = downloads.find((x) => x.file === name);
    const result = convertMidi(d.bytes, { grid: 0.25 });
    const doc = parseXml(result.xml);
    for (const part of children(doc, 'part')) {
      for (const measure of children(part, 'measure')) {
        // Every voice must fill the measure exactly: sum of non-chord durations minus backups is the measure length.
        let cursor = 0, longest = 0;
        for (const el of measure.children) {
          const dur = Number(child(el, 'duration')?.text ?? 0);
          if (el.name === 'note' && !child(el, 'chord')) cursor += dur;
          if (el.name === 'backup') cursor -= dur;
          longest = Math.max(longest, cursor);
        }
        assert.equal(cursor, longest, `${name} measure ${measure.attrs.number} ends at its longest point`);
      }
    }
    const back = parseSmf(convertMusicXml(result.xml).bytes);
    const before = extractNotes(parseSmf(d.bytes)).map((n) => n.pitch).filter((p) => p >= 12).sort((a, b) => a - b);
    const after = extractNotes(back).map((n) => n.pitch).sort((a, b) => a - b);
    assert.deepEqual(after, before, `${name} round trip keeps every pitch`);
  }
  assert.match(convertMidi(downloads.find((x) => x.file === 'all-128-notes.mid').bytes).warnings.join(' '), /12 note\(s\) below C0/);
  const twoTracks = convertMidi(downloads.find((x) => x.file === 'format-1-two-tracks.mid').bytes);
  assert.deepEqual(twoTracks.parts.map((p) => p.name), ['Melody']);
  assert.match(twoTracks.xml, /<midi-program>1<\/midi-program>/);
  const tempo = convertMidi(downloads.find((x) => x.file === 'tempo-changes.mid').bytes).xml;
  assert.match(tempo, /<sound tempo="/);
  const drums = convertMidi(downloads.find((x) => x.file === 'gm-percussion-35-81.mid').bytes).xml;
  assert.match(drums, /<sign>percussion<\/sign>/);
  assert.match(drums, /<unpitched><display-step>/);
  assert.throws(() => convertMidi(downloads.find((x) => x.file === 'smpte-division-25fps.mid').bytes), /SMPTE/);
});

test('MIDI to MusicXML: key signature spelling and time signature changes', () => {
  const bytes = writeSmf({ format: 0, division: 480, tracks: [[
    { tick: 0, bytes: metaBytes(0x59, [0xfd, 0]) }, // 3 flats
    { tick: 0, bytes: timeSignatureMeta(3, 4) },
    { tick: 1440, bytes: timeSignatureMeta(2, 4) },
    ...note(0, 480, 63), ...note(480, 960, 68), ...note(1440, 960, 70),
  ]] });
  const xml = convertMidi(bytes).xml;
  assert.match(xml, /<fifths>-3<\/fifths>/);
  assert.match(xml, /<step>E<\/step><alter>-1<\/alter>/, 'E flat, not D sharp');
  assert.match(xml, /<measure number="2"><attributes><time><beats>2<\/beats>/);
});

test('format converter: 1 to 0 and 0 to 1 keep every channel event', () => {
  const f1 = downloads.find((x) => x.file === 'format-1-two-tracks.mid').bytes;
  const r0 = convertFormat(f1, 0);
  assert.equal(r0.to.format, 0);
  assert.equal(r0.to.tracks, 1);
  assert.equal(r0.to.channelEvents, r0.from.channelEvents);
  const merged = parseSmf(r0.bytes);
  assert.equal(merged.tracks[0].events.filter((e) => e.metaType === 0x03).length, 1, 'one track name');
  assert.ok(merged.tracks[0].events.findIndex((e) => e.metaType === 0x51) < merged.tracks[0].events.findIndex((e) => e.kind === 'channel'), 'tempo first');
  const multi = writeSmf({ format: 0, division: 480, tracks: [[{ tick: 0, bytes: tempoMeta(90) }, { tick: 0, bytes: channelBytes('programChange', 1, 33) }, ...note(0, 480, 40, 1), ...note(0, 480, 72, 0), ...note(240, 240, 36, 9)]] });
  const r1 = convertFormat(multi, 1);
  const split = parseSmf(r1.bytes);
  assert.equal(split.format, 1);
  assert.equal(split.tracks.length, 4, 'conductor + 3 channels');
  assert.deepEqual(split.tracks.slice(1).map((t) => t.events.find((e) => e.metaType === 0x03).text), ['Channel 1', 'Channel 2 (Electric Bass (finger))', 'Channel 10 (drums)']);
  assert.ok(split.tracks[0].events.some((e) => e.metaType === 0x51));
  assert.equal(r1.to.channelEvents, r1.from.channelEvents);
  const roundTrip = toFormat0(parseSmf(toFormat1(parseSmf(multi))));
  assert.deepEqual(extractNotes(parseSmf(roundTrip)).map((n) => [n.startTick, n.pitch, n.channel]), extractNotes(parseSmf(multi)).map((n) => [n.startTick, n.pitch, n.channel]));
  assert.throws(() => convertFormat(downloads.find((x) => x.file === 'format-2-two-patterns.mid').bytes, 0), /Format 2/);
  assert.ok(textMeta);
});
