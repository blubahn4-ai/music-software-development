// MIDI tempo changer. No DOM: runs in browsers and in Node tests.
// Three modes, because "change the tempo" means different things:
//   scale     – multiply every tempo by a factor: the whole song gets faster or slower, tempo changes keep their shape.
//   set       – replace the tempo map with one BPM: notes stay on their beats, so their timing in seconds changes.
//   keep-time – replace the tempo map with one BPM but move every event so it still happens at the same second
//               (useful before importing into a DAW that ignores tempo maps, or for click-free editing at one tempo).
import { parseSmf, tempoMap, eventBytes, writeSmf, tempoMeta, summarize, writableFormat } from '../lib/smf.mjs';

const isTempo = (e) => e.kind === 'meta' && e.metaType === 0x51;
const MIN_BPM = 4, MAX_BPM = 1000;

/** Rounds to 2 decimals for display. */
const r2 = (n) => Math.round(n * 100) / 100;

/**
 * Changes the tempo of a MIDI file. options: { mode: 'scale' | 'set' | 'keep-time', factor, bpm }.
 * factor: speed multiplier for 'scale' (1.1 = 10% faster). bpm: the new constant tempo for 'set' and 'keep-time'.
 * Returns { bytes, before: { durationSeconds, tempos }, after: { durationSeconds, tempos } }.
 */
export function changeTempo(input, { mode = 'scale', factor = 1, bpm = 120 } = {}) {
  const smf = parseSmf(input);
  if (smf.division.type !== 'ppq') throw new RangeError('This file uses SMPTE time, where tempo events do not affect timing, so there is no tempo to change.');
  const ppq = smf.division.ticksPerQuarter;
  const map = tempoMap(smf);
  const before = summarize(smf);
  const tempoTrack = Math.max(0, smf.tracks.findIndex((t) => t.events.some(isTempo)));
  let tracks;
  if (mode === 'scale') {
    if (!(factor > 0)) throw new RangeError('The speed factor must be greater than 0.');
    const hasTempo = smf.tracks.some((t) => t.events.some(isTempo));
    tracks = smf.tracks.map((t, i) => {
      const events = t.events.map((e) => {
        if (!isTempo(e) || !e.bpm) return { tick: e.tick, bytes: eventBytes(e) };
        return { tick: e.tick, bytes: tempoMeta(check(e.bpm * factor)) };
      });
      // No tempo events means 120 BPM; write the scaled default explicitly at the start of the first track.
      if (!hasTempo && i === 0) events.unshift({ tick: 0, bytes: tempoMeta(check(120 * factor)) });
      return events;
    });
  } else if (mode === 'set') {
    check(bpm);
    tracks = smf.tracks.map((t, i) => {
      const events = t.events.filter((e) => !isTempo(e)).map((e) => ({ tick: e.tick, bytes: eventBytes(e) }));
      if (i === tempoTrack) events.unshift({ tick: 0, bytes: tempoMeta(bpm) });
      return events;
    });
  } else if (mode === 'keep-time') {
    check(bpm);
    // New tick = the event's time in seconds, measured in beats of the new tempo.
    const retime = (tick) => Math.round(((map.ticksToSeconds(tick) * bpm) / 60) * ppq);
    tracks = smf.tracks.map((t, i) => {
      const events = t.events.filter((e) => !isTempo(e)).map((e) => ({ tick: retime(e.tick), bytes: eventBytes(e) }));
      if (i === tempoTrack) events.unshift({ tick: 0, bytes: tempoMeta(bpm) });
      return events;
    });
  } else throw new RangeError(`Unknown mode ${mode}`);
  const bytes = writeSmf({ format: writableFormat(smf), division: ppq, tracks });
  const after = summarize(parseSmf(bytes));
  const tempos = (s) => s.tempoChanges.map((c) => r2(c.bpm));
  return {
    bytes,
    before: { durationSeconds: before.durationSeconds, tempos: tempos(before), notes: before.notes.length },
    after: { durationSeconds: after.durationSeconds, tempos: tempos(after), notes: after.notes.length },
  };
}

function check(bpm) {
  if (!(bpm >= MIN_BPM && bpm <= MAX_BPM)) throw new RangeError(`The resulting tempo (${r2(bpm)} BPM) is outside ${MIN_BPM}–${MAX_BPM} BPM.`);
  return bpm;
}
