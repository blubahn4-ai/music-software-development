// Standard MIDI File to MusicXML (score-partwise 4.0). No DOM: runs in browsers and in Node tests.
// MIDI stores performance timing, not notation, so the converter quantizes to a grid, groups notes into chords,
// gives overlapping notes their own voices (up to 4 per part), splits notes at barlines and into printable values
// with ties, and takes time signatures, the key signature and tempos from the file's meta events.
import { parseSmf, extractNotes, GM_PROGRAMS } from '../lib/smf.mjs';
import { midiToPitch, noteXml, chooseDivisions } from '../examples/musicxml.mjs';

const MAX_VOICES = 4;
const escapeXml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// #region values
/** Note values in quarters, longest first: [quarters, type, dots]. */
const VALUES = [[4, 'whole', 0], [3, 'half', 1], [2, 'half', 0], [1.5, 'quarter', 1], [1, 'quarter', 0], [0.75, 'eighth', 1], [0.5, 'eighth', 0],
  [0.375, '16th', 1], [0.25, '16th', 0], [0.1875, '32nd', 1], [0.125, '32nd', 0], [0.0625, '64th', 0]];

/** Splits a length in ticks into printable note values (greedy, longest first). Leftovers get no <type>. */
export function splitValue(ticks, ppq) {
  const out = [];
  let left = ticks;
  while (left > 0) {
    const v = VALUES.find(([q]) => q * ppq <= left && Number.isInteger(q * ppq));
    if (!v) { out.push({ ticks: left }); break; }
    out.push({ ticks: v[0] * ppq, type: v[1], dots: v[2] });
    left -= v[0] * ppq;
  }
  return out;
}
// #endregion values

// #region measures
/** Measure boundaries from time signature events. Changes take effect at the next barline. */
export function measureGrid(timeSigs, ppq, endTick) {
  const sigs = [...timeSigs].sort((a, b) => a.tick - b.tick);
  const measures = [];
  let tick = 0, sig = { beats: 4, beatType: 4 }, k = 0;
  while (tick < endTick || measures.length === 0) {
    while (k < sigs.length && sigs[k].tick <= tick) sig = sigs[k++];
    const length = (ppq * 4 * sig.beats) / sig.beatType;
    measures.push({ start: tick, length, beats: sig.beats, beatType: sig.beatType });
    tick += length;
    if (measures.length > 20000) break;
  }
  return measures;
}
// #endregion measures

// #region voices
/** Quantizes notes and groups them into chords, then assigns each chord to the lowest free voice. */
export function assignVoices(notes, grid) {
  const q = (t) => Math.round(t / grid) * grid;
  const chords = new Map();
  for (const n of notes) {
    const start = q(n.startTick);
    const end = Math.max(start + grid, q(n.endTick));
    const key = `${start}:${end}`;
    if (!chords.has(key)) chords.set(key, { start, end, pitches: [] });
    if (!chords.get(key).pitches.includes(n.pitch)) chords.get(key).pitches.push(n.pitch);
  }
  const sorted = [...chords.values()].sort((a, b) => a.start - b.start || b.end - a.end);
  const voices = [];
  for (const c of sorted) {
    c.pitches.sort((a, b) => a - b);
    let v = voices.findIndex((voice) => voice[voice.length - 1].end <= c.start);
    if (v === -1 && voices.length < MAX_VOICES) { voices.push([]); v = voices.length - 1; }
    if (v === -1) {
      // Too many simultaneous lines: shorten the voice that frees up soonest, or merge into a chord starting together.
      v = voices.reduce((best, voice, i) => (voice[voice.length - 1].end < voices[best][voices[best].length - 1].end ? i : best), 0);
      const last = voices[v][voices[v].length - 1];
      if (last.start === c.start) { for (const p of c.pitches) if (!last.pitches.includes(p)) last.pitches.push(p); continue; }
      last.end = c.start;
    }
    voices[v].push(c);
  }
  return voices;
}
// #endregion voices

const clefFor = (notes, drums) => {
  if (drums) return '<clef><sign>percussion</sign></clef>';
  const pitches = notes.map((n) => n.pitch).sort((a, b) => a - b);
  const median = pitches[Math.floor(pitches.length / 2)] ?? 60;
  return median < 57 ? '<clef><sign>F</sign><line>4</line></clef>' : '<clef><sign>G</sign><line>2</line></clef>';
};

// #region convert
/**
 * Converts MIDI bytes to MusicXML text.
 * options: grid (quarters per grid step, default 0.25 = sixteenth), splitBy ('auto' | 'track' | 'channel'), includeDrums (true).
 * Returns { xml, parts: [{ name, channel, notes, voices }], measures, divisions, warnings }.
 */
export function convertMidi(input, { grid = 0.25, splitBy = 'auto', includeDrums = true, title } = {}) {
  const smf = parseSmf(input);
  const warnings = [...smf.warnings];
  if (smf.division.type !== 'ppq') throw new RangeError('This file uses SMPTE time (frames, not beats), so it has no bars to notate.');
  const ppq = smf.division.ticksPerQuarter;
  const gridTicks = Math.max(1, Math.round(ppq * grid));
  if (Math.abs(gridTicks - ppq * grid) > 1e-9) warnings.push(`The grid does not divide ${ppq} ticks per quarter evenly; it was rounded to ${gridTicks} ticks.`);
  if (smf.format === 2) warnings.push('Format 2 patterns were laid out as if they played together.');

  const metas = smf.tracks.flatMap((t) => t.events.filter((e) => e.kind === 'meta'));
  const timeSigs = metas.filter((e) => e.metaType === 0x58 && e.numerator).map((e) => ({ tick: e.tick, beats: e.numerator, beatType: e.denominator }));
  const keySig = metas.find((e) => e.metaType === 0x59 && typeof e.sharpsFlats === 'number');
  const tempos = metas.filter((e) => e.metaType === 0x51 && e.bpm).map((e) => ({ tick: Math.round(e.tick / gridTicks) * gridTicks, bpm: e.bpm }));
  const names = smf.tracks.map((t) => t.events.find((e) => e.kind === 'meta' && e.metaType === 0x03)?.text?.trim());
  const programs = new Map();
  for (const t of smf.tracks) for (const e of t.events) if (e.type === 'programChange' && !programs.has(e.channel)) programs.set(e.channel, e.program);

  const all = extractNotes(smf).filter((n) => includeDrums || n.channel !== 9);
  // MusicXML octaves start at 0, so MIDI notes 0–11 (below C0) cannot be written.
  const notes = all.filter((n) => n.pitch >= 12);
  if (notes.length < all.length) warnings.push(`${all.length - notes.length} note(s) below C0 (MIDI 0–11) cannot be written in MusicXML and were left out.`);
  if (!notes.length) throw new RangeError('The file has no notes to notate.');
  const byTrack = splitBy === 'track' || (splitBy === 'auto' && smf.format !== 0);
  const groups = new Map();
  for (const n of notes) {
    // Drums always get their own part; otherwise group by track or by channel.
    const key = n.channel === 9 ? 'drums' : byTrack ? `t${n.track}` : `c${n.channel}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(n);
  }
  const endTick = notes.reduce((max, n) => Math.max(max, Math.round(n.endTick / gridTicks) * gridTicks), 0);
  const measures = measureGrid(timeSigs, ppq, endTick);
  const fifths = keySig ? Math.max(-7, Math.min(7, keySig.sharpsFlats)) : 0;
  const flats = fifths < 0;

  const partData = [...groups.entries()].sort(([a], [b]) => (a === 'drums') - (b === 'drums') || a.localeCompare(b, 'en', { numeric: true })).map(([key, list], i) => {
    const drums = key === 'drums';
    const channel = drums ? 9 : list[0].channel;
    const program = programs.get(channel);
    const trackName = byTrack && !drums ? names[list[0].track] : null;
    const name = drums ? 'Drums' : trackName || (program !== undefined ? GM_PROGRAMS[program] : `Channel ${channel + 1}`);
    return { id: `P${i + 1}`, key, drums, channel, program, name, notes: list, voices: assignVoices(list, gridTicks) };
  });

  // Every printed length is a multiple of the grid, so divisions = ppq / gcd(ppq, grid) keeps all durations whole.
  const pieces = [gridTicks, ...measures.map((m) => m.length), ...partData.flatMap((p) => p.voices.flatMap((v) => v.flatMap((c) => [c.start, c.end])))];
  const divisions = chooseDivisions(ppq, pieces.map((t) => t || ppq));
  const d = (ticks) => (ticks * divisions) / ppq;

  const partXml = partData.map((part) => {
    const body = measures.map((m, index) => {
      const mEnd = m.start + m.length;
      let xml = '';
      const prev = measures[index - 1];
      if (index === 0 || prev.beats !== m.beats || prev.beatType !== m.beatType) {
        xml += '<attributes>' + (index === 0 ? `<divisions>${divisions}</divisions><key><fifths>${fifths}</fifths>${keySig?.minor ? '<mode>minor</mode>' : ''}</key>` : '') +
          `<time><beats>${m.beats}</beats><beat-type>${m.beatType}</beat-type></time>` + (index === 0 ? clefFor(part.notes, part.drums) : '') + '</attributes>';
      }
      if (part === partData[0]) {
        for (const t of tempos.filter((t) => t.tick >= m.start && t.tick < mEnd)) {
          const bpm = Math.round(t.bpm * 100) / 100;
          xml += `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${bpm}</per-minute></metronome></direction-type>` +
            (t.tick > m.start ? `<offset>${d(t.tick - m.start)}</offset>` : '') + `<sound tempo="${bpm}"/></direction>`;
        }
      }
      const active = part.voices.map((v, i) => ({ number: i + 1, chords: v.filter((c) => c.start < mEnd && c.end > m.start) })).filter((v, i) => i === 0 || v.chords.length);
      active.forEach((voice, vi) => {
        if (!voice.chords.length) {
          xml += `<note><rest measure="yes"/><duration>${d(m.length)}</duration><voice>${voice.number}</voice></note>`;
        } else {
          let cursor = m.start;
          const rest = (from, to) => { for (const p of splitValue(to - from, ppq)) xml += noteXml({ rest: true, duration: d(p.ticks), type: p.type, dots: p.dots, voice: voice.number }); };
          for (const c of voice.chords) {
            const s = Math.max(c.start, m.start), e = Math.min(c.end, mEnd);
            if (s > cursor) rest(cursor, s);
            const parts = splitValue(e - s, ppq);
            parts.forEach((p, pi) => {
              const tie = [];
              if (pi > 0 || c.start < m.start) tie.push('stop');
              if (pi < parts.length - 1 || c.end > mEnd) tie.push('start');
              c.pitches.forEach((pitch, ci) => {
                if (part.drums) {
                  const pt = midiToPitch(pitch);
                  const note = noteXml({ pitch: pt, duration: d(p.ticks), type: p.type, dots: p.dots, chord: ci > 0, tie, voice: voice.number });
                  // Unpitched notes: a staff position, plus <instrument> pointing at the drum's <midi-unpitched> number.
                  xml += note
                    .replace(/<pitch><step>(\w)<\/step>(?:<alter>-?\d<\/alter>)?<octave>(-?\d+)<\/octave><\/pitch>/, '<unpitched><display-step>$1</display-step><display-octave>$2</display-octave></unpitched>')
                    .replace(/(<\/duration>(?:<tie type="\w+"\/>)*)/, `$1<instrument id="${part.id}-X${pitch}"/>`);
                } else {
                  xml += noteXml({ pitch: midiToPitch(pitch, flats), duration: d(p.ticks), type: p.type, dots: p.dots, chord: ci > 0, tie, voice: voice.number });
                }
              });
            });
            cursor = e;
          }
          if (cursor < mEnd) rest(cursor, mEnd);
        }
        if (vi < active.length - 1) xml += `<backup><duration>${d(m.length)}</duration></backup>`;
      });
      return `<measure number="${index + 1}">${xml}</measure>`;
    }).join('\n');
    return `<part id="${part.id}">\n${body}\n</part>`;
  });

  const partList = partData.map((p) => {
    if (p.drums) {
      const drums = [...new Set(p.notes.map((n) => n.pitch))].sort((a, b) => a - b);
      return `<score-part id="${p.id}"><part-name>${escapeXml(p.name)}</part-name>` +
        drums.map((n) => `<score-instrument id="${p.id}-X${n}"><instrument-name>Drum note ${n}</instrument-name></score-instrument>`).join('') +
        drums.map((n) => `<midi-instrument id="${p.id}-X${n}"><midi-channel>10</midi-channel><midi-unpitched>${n + 1}</midi-unpitched></midi-instrument>`).join('') + '</score-part>';
    }
    return `<score-part id="${p.id}"><part-name>${escapeXml(p.name)}</part-name><score-instrument id="${p.id}-I1"><instrument-name>${escapeXml(p.name)}</instrument-name></score-instrument>` +
      `<midi-instrument id="${p.id}-I1"><midi-channel>${p.channel + 1}</midi-channel>${p.program !== undefined ? `<midi-program>${p.program + 1}</midi-program>` : ''}</midi-instrument></score-part>`;
  }).join('\n');
  const workTitle = title ?? names[0] ?? '';
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0">
${workTitle ? `<work><work-title>${escapeXml(workTitle)}</work-title></work>\n` : ''}<identification><encoding><software>music-software-development.com MIDI to MusicXML converter</software></encoding></identification>
<part-list>
${partList}
</part-list>
${partXml.join('\n')}
</score-partwise>
`;
  return {
    xml, divisions, measures: measures.length, warnings,
    parts: partData.map((p) => ({ name: p.name, channel: p.channel, notes: p.notes.length, voices: p.voices.length })),
  };
}
// #endregion convert
