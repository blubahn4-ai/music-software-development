// MusicXML (.musicxml, .xml or compressed .mxl) to a Standard MIDI File. No DOM: runs in browsers and in Node tests.
// Follows the MIDI-relevant part of MusicXML: divisions and durations, pitch and transposition, chords, voices
// (backup/forward), ties, tempo and dynamics, part instruments, and repeats with first/second endings.
import { parseXml, child, children, childText } from '../lib/xml.mjs';
import { listZip, readZipEntry } from '../lib/zip.mjs';
import { channelBytes, metaBytes, textMeta, writeSmf } from '../lib/smf.mjs';

export const PPQ = 480;
const STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** Velocities for dynamics marks (MusicXML's own scale: 100% = forte = velocity 90, so f ≈ 90). */
export const DYNAMICS = { pppppp: 5, ppppp: 8, pppp: 12, ppp: 20, pp: 31, p: 45, mp: 58, mf: 72, f: 90, ff: 105, fff: 117, ffff: 127, fp: 90, sf: 100, sfz: 100, sffz: 110, sfp: 100, fz: 100, rf: 95, rfz: 95 };

export class MusicXmlError extends Error {
  constructor(message) { super(message); this.name = 'MusicXmlError'; }
}

// #region read
/** Returns the MusicXML text of a file: plain XML (UTF-8 or UTF-16) or a compressed .mxl ZIP archive. */
export async function readMusicXmlBytes(input, inflate) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const entries = listZip(bytes);
    let target;
    const container = entries.find((e) => e.name === 'META-INF/container.xml');
    if (container) {
      const xml = parseXml(new TextDecoder().decode(await readZipEntry(bytes, container, inflate)));
      const rootfile = child(child(xml, 'rootfiles'), 'rootfile');
      target = entries.find((e) => e.name === rootfile?.attrs['full-path']);
    }
    target ??= entries.find((e) => !e.name.startsWith('META-INF/') && /\.(musicxml|xml)$/i.test(e.name));
    if (!target) throw new MusicXmlError('This ZIP file has no MusicXML score in it.');
    return decodeText(await readZipEntry(bytes, target, inflate));
  }
  return decodeText(bytes);
}

function decodeText(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  return new TextDecoder().decode(bytes);
}
// #endregion read

// #region pitch
/** Sounding MIDI note of a <pitch> (step, alter, octave), plus any transposition in semitones. */
export function pitchToMidi(step, alter = 0, octave = 4, transpose = 0) {
  if (!(step in STEPS)) throw new MusicXmlError(`Unknown pitch step "${step}"`);
  return (octave + 1) * 12 + STEPS[step] + Math.round(alter) + transpose;
}
// #endregion pitch

// #region repeats
const endingNumbers = (text) =>
  String(text ?? '').split(/[,\s]+/).filter(Boolean).flatMap((t) => {
    const r = t.match(/^(\d+)-(\d+)$/);
    return r ? Array.from({ length: Number(r[2]) - Number(r[1]) + 1 }, (_, i) => Number(r[1]) + i) : [Number(t)];
  }).filter(Number.isFinite);

/** Reads repeat barlines and endings for each measure of one part. */
export function repeatMarks(measures) {
  let active = null;
  return measures.map((m) => {
    const mark = { forward: false, backward: false, times: 2, ending: null, endingStops: false };
    for (const b of children(m, 'barline')) {
      const repeat = child(b, 'repeat');
      if (repeat?.attrs.direction === 'forward') mark.forward = true;
      if (repeat?.attrs.direction === 'backward') { mark.backward = true; mark.times = Number(repeat.attrs.times) || 2; }
      const ending = child(b, 'ending');
      if (ending?.attrs.type === 'start') active = endingNumbers(ending.attrs.number);
      if (ending && (ending.attrs.type === 'stop' || ending.attrs.type === 'discontinue')) mark.endingStops = true;
    }
    mark.ending = active;
    if (mark.endingStops) active = null;
    return mark;
  });
}

/** Order in which measures are played when repeats and first/second endings are followed. */
export function playOrder(marks) {
  const order = [];
  const done = new Set();
  let i = 0, start = 0, pass = 1;
  while (i < marks.length && order.length < 100000) {
    const m = marks[i];
    if (m.forward && start !== i) { start = i; pass = 1; }
    if (m.ending && !m.ending.includes(pass)) { i++; continue; }
    order.push(i);
    if (m.backward && !done.has(i)) {
      if (pass < m.times) { pass++; i = start; continue; }
      done.add(i);
    }
    if (m.ending && m.endingStops && !m.backward) pass = 1; // the last ending has been played
    i++;
  }
  return order;
}
// #endregion repeats

// #region convert
/**
 * Converts MusicXML text to MIDI. Options: unfoldRepeats (default true), velocity (default 72, mf).
 * Returns { bytes, title, parts: [{ id, name, channel, program, notes }], measures, playedMeasures, notes, warnings }.
 */
export function convertMusicXml(text, { unfoldRepeats = true, velocity: defaultVelocity = 72 } = {}) {
  const root = parseXml(text);
  if (root.name === 'score-timewise') throw new MusicXmlError('This is a timewise MusicXML file. Open it in a notation program and export it again; programs export partwise files by default.');
  if (root.name !== 'score-partwise') throw new MusicXmlError(`Not a MusicXML score: the root element is <${root.name}>.`);
  const warnings = [];
  const title = childText(child(root, 'work'), 'work-title') || childText(root, 'movement-title') || '';

  // Part list: names, MIDI channels, programs, volume, pan, and unpitched (percussion) instrument notes.
  const info = new Map();
  for (const sp of children(child(root, 'part-list'), 'score-part')) {
    const midi = children(sp, 'midi-instrument');
    const first = midi[0];
    const unpitched = new Map(midi.filter((m) => child(m, 'midi-unpitched')).map((m) => [m.attrs.id, Number(childText(m, 'midi-unpitched')) - 1]));
    info.set(sp.attrs.id, {
      name: childText(sp, 'part-name') || sp.attrs.id,
      channel: first && childText(first, 'midi-channel') ? Number(childText(first, 'midi-channel')) - 1 : null,
      program: first && childText(first, 'midi-program') ? Number(childText(first, 'midi-program')) - 1 : null,
      volume: first && childText(first, 'volume') ? Number(childText(first, 'volume')) : null,
      pan: first && childText(first, 'pan') ? Number(childText(first, 'pan')) : null,
      unpitched,
    });
  }
  const parts = children(root, 'part');
  if (!parts.length) throw new MusicXmlError('The score has no <part> elements.');
  const marks = repeatMarks(children(parts[0], 'measure'));
  const order = unfoldRepeats ? playOrder(marks) : marks.map((_, i) => i);
  if (/<sound\b[^>]*\b(dacapo|dalsegno|tocoda)=/.test(text)) warnings.push('D.C., D.S. and coda jumps are not followed; repeats and endings are.');

  // Measure start ticks come from the first part; every part must fit the same measures.
  const conductor = [];
  const tracks = [];
  const used = new Set([...info.values()].map((p) => p.channel).filter((c) => c !== null));
  let nextChannel = 0;
  const freeChannel = () => {
    while (used.has(nextChannel) || nextChannel === 9) nextChannel++;
    used.add(nextChannel);
    return Math.min(nextChannel, 15);
  };
  let measureStarts = null;
  let lastMeasureLength = 0;
  let skippedGrace = 0;
  const summaryParts = [];

  parts.forEach((part, partIndex) => {
    const p = info.get(part.attrs.id) ?? { name: part.attrs.id, channel: null, program: null, unpitched: new Map() };
    const measures = children(part, 'measure');
    const isConductor = partIndex === 0;
    let divisions = 1, transpose = 0, velocity = defaultVelocity, percussion = false;
    const notes = [];
    const tied = new Map(); // `${voice}:${pitch}` -> note awaiting a tie stop
    const starts = [];
    let tick = 0;
    const toTicks = (d) => Math.round((Number(d) * PPQ) / divisions);

    order.forEach((index, k) => {
      const measure = measures[index];
      const measureTick = measureStarts ? measureStarts[k] : tick;
      starts.push(measureTick);
      let cursor = 0, longest = 0, lastStart = 0;
      for (const el of measure?.children ?? []) {
        if (el.name === 'attributes') {
          if (childText(el, 'divisions')) divisions = Number(childText(el, 'divisions')) || 1;
          const tr = child(el, 'transpose');
          if (tr) transpose = Number(childText(tr, 'chromatic') || 0) + 12 * Number(childText(tr, 'octave-change') || 0);
          if (children(el, 'clef').some((c) => childText(c, 'sign') === 'percussion')) percussion = true;
          const time = child(el, 'time');
          if (isConductor && time && childText(time, 'beats')) {
            const beats = Number(String(childText(time, 'beats')).split('+').reduce((a, b) => a + Number(b), 0));
            const beatType = Number(childText(time, 'beat-type'));
            if (beats > 0 && [1, 2, 4, 8, 16, 32, 64].includes(beatType)) conductor.push({ tick: measureTick + cursor, bytes: metaBytes(0x58, [beats, Math.log2(beatType), 24, 8]) });
          }
          const key = child(el, 'key');
          if (isConductor && key && childText(key, 'fifths') !== undefined) {
            const fifths = Math.max(-7, Math.min(7, Number(childText(key, 'fifths'))));
            conductor.push({ tick: measureTick + cursor, bytes: metaBytes(0x59, [fifths & 0xff, childText(key, 'mode') === 'minor' ? 1 : 0]) });
          }
        } else if (el.name === 'backup') cursor -= toTicks(childText(el, 'duration'));
        else if (el.name === 'forward') { cursor += toTicks(childText(el, 'duration')); longest = Math.max(longest, cursor); }
        else if (el.name === 'direction' || el.name === 'sound') {
          const sound = el.name === 'sound' ? el : child(el, 'sound');
          const offset = el.name === 'direction' && childText(el, 'offset') ? toTicks(childText(el, 'offset')) : 0;
          if (isConductor && sound?.attrs.tempo && Number(sound.attrs.tempo) > 0) {
            const us = Math.round(60_000_000 / Number(sound.attrs.tempo));
            conductor.push({ tick: Math.max(0, measureTick + cursor + offset), bytes: metaBytes(0x51, [(us >> 16) & 0xff, (us >> 8) & 0xff, us & 0xff]) });
          }
          if (sound?.attrs.dynamics) velocity = clampVelocity(Number(sound.attrs.dynamics) * 0.9);
          const dynamics = children(el, 'direction-type').map((dt) => child(dt, 'dynamics')).find(Boolean);
          const mark = dynamics?.children[0]?.name;
          if (mark && DYNAMICS[mark] && !sound?.attrs.dynamics) velocity = DYNAMICS[mark];
        } else if (el.name === 'note') {
          if (child(el, 'grace')) { skippedGrace++; continue; }
          if (child(el, 'cue')) continue;
          const isChord = !!child(el, 'chord');
          const duration = toTicks(childText(el, 'duration') ?? 0);
          const start = isChord ? lastStart : cursor;
          if (!isChord) { lastStart = cursor; cursor += duration; longest = Math.max(longest, cursor); }
          if (child(el, 'rest')) continue;
          let pitch = null;
          const pe = child(el, 'pitch');
          if (pe) pitch = pitchToMidi(childText(pe, 'step'), Number(childText(pe, 'alter') || 0), Number(childText(pe, 'octave')), transpose);
          const un = child(el, 'unpitched');
          if (un) {
            const instrument = child(el, 'instrument')?.attrs.id;
            pitch = p.unpitched.has(instrument) ? p.unpitched.get(instrument) : pitchToMidi(childText(un, 'display-step') || 'E', 0, Number(childText(un, 'display-octave') || 4));
            percussion = true;
          }
          if (pitch === null || pitch < 0 || pitch > 127) continue;
          const voice = childText(el, 'voice') || '1';
          const ties = children(el, 'tie').map((t) => t.attrs.type);
          const vel = el.attrs.dynamics ? clampVelocity(Number(el.attrs.dynamics) * 0.9) : velocity;
          const key = `${voice}:${pitch}`;
          const absolute = measureTick + start;
          const held = ties.includes('stop') ? tied.get(key) : null;
          let note;
          if (held && held.end === absolute) { held.end = absolute + duration; note = held; }
          else { note = { pitch, start: absolute, end: absolute + duration, velocity: vel }; notes.push(note); }
          if (ties.includes('start')) tied.set(key, note); else tied.delete(key);
        }
      }
      if (!measureStarts) {
        const declared = measureLengthFromConductor(conductor, measureTick);
        lastMeasureLength = longest > 0 ? longest : declared;
        tick = measureTick + lastMeasureLength;
      }
    });
    if (!measureStarts) measureStarts = starts;

    const channel = p.channel ?? (percussion ? 9 : freeChannel());
    used.add(channel);
    const events = [{ tick: 0, bytes: textMeta(0x03, p.name), order: 0 }];
    if (p.program !== null && channel !== 9 && p.program >= 0 && p.program <= 127) events.push({ tick: 0, bytes: channelBytes('programChange', channel, p.program), order: 0 });
    if (p.volume !== null) events.push({ tick: 0, bytes: channelBytes('controlChange', channel, 7, Math.round(Math.max(0, Math.min(100, p.volume)) * 1.27)), order: 0 });
    if (p.pan !== null) events.push({ tick: 0, bytes: channelBytes('controlChange', channel, 10, Math.round(((Math.max(-90, Math.min(90, p.pan)) + 90) / 180) * 127)), order: 0 });
    for (const n of notes) {
      if (n.end <= n.start) continue;
      events.push({ tick: n.end, bytes: channelBytes('noteOff', channel, n.pitch, 0), order: 1 });
      events.push({ tick: n.start, bytes: channelBytes('noteOn', channel, n.pitch, n.velocity), order: 2 });
    }
    events.sort((a, b) => a.tick - b.tick || a.order - b.order);
    tracks.push(events);
    summaryParts.push({ id: part.attrs.id, name: p.name, channel, program: p.program, notes: notes.filter((n) => n.end > n.start).length });
  });

  if (skippedGrace) warnings.push(`${skippedGrace} grace note(s) were left out; they have no written duration.`);
  // End every track at the final barline, so trailing rests keep their length.
  const finalTick = measureStarts.length ? measureStarts[measureStarts.length - 1] + lastMeasureLength : 0;
  const head = [{ tick: finalTick, bytes: [0xff, 0x2f, 0x00] }];
  if (title) head.push({ tick: 0, bytes: textMeta(0x03, title) });
  const bytes = writeSmf({ format: 1, division: PPQ, tracks: [[...head, ...conductor.sort((a, b) => a.tick - b.tick)], ...tracks.map((t) => [...t.map(({ tick, bytes }) => ({ tick, bytes })), { tick: finalTick, bytes: [0xff, 0x2f, 0x00] }])] });
  return {
    bytes, title, parts: summaryParts, measures: marks.length, playedMeasures: order.length,
    notes: summaryParts.reduce((n, p) => n + p.notes, 0), warnings,
  };
}

const clampVelocity = (v) => Math.max(1, Math.min(127, Math.round(v)));

/** Length of a measure with no notes, from the latest time signature written so far (default 4/4). */
function measureLengthFromConductor(conductor, tick) {
  const sig = conductor.filter((e) => e.bytes[1] === 0x58 && e.tick <= tick).pop();
  if (!sig) return PPQ * 4;
  const [, , , beats, power] = sig.bytes;
  return (PPQ * 4 * beats) / 2 ** power;
}
// #endregion convert
