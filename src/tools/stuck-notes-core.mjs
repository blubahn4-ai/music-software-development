// MIDI stuck-note repair. No DOM: runs in browsers and in Node tests.
//
// Finds and fixes the four problems in a Standard MIDI File that leave notes hanging:
//   missing  – a Note On that is never released in its track (Note On with velocity 0 counts as a release);
//   repeated – a Note On for a key that is already sounding on that channel in that track (On, On, Off, Off);
//   pedal    – sustain (CC 64) still held down (value ≥ 64) at the end of the file;
//   zero     – a note whose Note Off is on the same tick as its Note On, which some players sort first.
// Notes are paired per track, channel and key, first in, first out, the way extractNotes() and most sequencers
// read them. Every other event is kept byte for byte. Inserted Note Offs use status 0x8n with release velocity 64.
import { parseSmf, eventBytes, writeSmf, channelBytes, tempoMap, lastTickOf, writableFormat } from '../lib/smf.mjs';
import { stuckNoteReport } from './midi-file-analyzer.mjs';

/** Longest length for a note whose Note Off is missing, in quarter notes (Infinity: until the end of the file). */
export const MISSING_LENGTHS = { '1/16': 0.25, '1/8': 0.5, '1/4': 1, '1/2': 2, 'bar': 4, 'end': Infinity };
export const DEFAULTS = { missingLength: '1/4', fixRepeated: true, releasePedal: true, fixZeroLength: true, resetAtEnd: false };
const RELEASE_VELOCITY = 64;
const isOn = (e) => e.kind === 'channel' && e.type === 'noteOn' && e.velocity > 0;
const isOff = (e) => e.kind === 'channel' && (e.type === 'noteOff' || (e.type === 'noteOn' && e.velocity === 0));

/** Ticks in a quarter note; SMPTE files use half a second (a quarter note at 120 BPM). */
function quarterTicks(division) {
  return division.type === 'ppq' ? division.ticksPerQuarter : Math.max(1, Math.round(division.framesPerSecond * division.ticksPerFrame / 2));
}

/**
 * Pairs the notes of one track. Returns { notes, orphans } where each note is { on, off, onIndex, offIndex }
 * (off/offIndex null when never released) and orphans counts releases that ended nothing.
 */
export function pairTrack(events) {
  const open = new Map();
  const notes = [];
  let orphans = 0;
  events.forEach((e, index) => {
    if (e.kind !== 'channel') return;
    const key = e.channel * 128 + e.note;
    if (isOn(e)) {
      const n = { on: e, onIndex: index, off: null, offIndex: null, key };
      notes.push(n);
      if (!open.has(key)) open.set(key, []);
      open.get(key).push(n);
    } else if (isOff(e)) {
      const n = open.get(key)?.shift();
      if (n) { n.off = e; n.offIndex = index; } else orphans++;
    }
  });
  return { notes, orphans };
}

/**
 * Lists what is wrong without changing anything. Each problem: { kind, track (1-based), channel (1-based),
 * note, tick, seconds }. `orphans` counts Note Offs that end nothing (harmless; reported, never changed).
 * `damage` lists structural damage (cut-off data, wrong track lengths) that parseSmf's recover mode worked around;
 * writing the file again always repairs the structure, so a damaged file is never `ok`.
 */
export function diagnoseStuckNotes(input) {
  const smf = input?.tracks ? input : parseSmf(input, { recover: true });
  const map = tempoMap(smf);
  const problems = [];
  let orphans = 0;
  let notes = 0;
  smf.tracks.forEach((track, t) => {
    const paired = pairTrack(track.events);
    orphans += paired.orphans;
    notes += paired.notes.length;
    const byKey = new Map();
    for (const n of paired.notes) {
      const where = { track: t + 1, channel: n.on.channel + 1, note: n.on.note, tick: n.on.tick, seconds: map.ticksToSeconds(n.on.tick) };
      if (!n.off) problems.push({ kind: 'missing', ...where });
      else if (n.off.tick === n.on.tick) problems.push({ kind: 'zero', ...where });
      // Notes come in start order, so an earlier note on this key still sounds if the latest release so far is later.
      const releasedAt = byKey.get(n.key) ?? -1;
      if (releasedAt > n.on.tick) problems.push({ kind: 'repeated', ...where });
      byKey.set(n.key, Math.max(releasedAt, n.off ? n.off.tick : Infinity));
    }
  });
  // Sustain: the last CC 64 per channel across the file, in time order.
  const pedals = smf.tracks
    .flatMap((track, t) => track.events.map((e, i) => ({ e, t, i })))
    .filter(({ e }) => e.kind === 'channel' && e.type === 'controlChange' && e.controller === 64)
    .sort((a, b) => a.e.tick - b.e.tick || a.t - b.t || a.i - b.i);
  const lastPedal = new Map();
  for (const p of pedals) lastPedal.set(p.e.channel, p);
  for (const [channel, p] of lastPedal) {
    if (p.e.value >= 64) problems.push({ kind: 'pedal', track: p.t + 1, channel: channel + 1, note: null, tick: p.e.tick, seconds: map.ticksToSeconds(p.e.tick) });
  }
  problems.sort((a, b) => a.tick - b.tick || a.track - b.track || a.channel - b.channel);
  const count = (kind) => problems.filter((p) => p.kind === kind).length;
  const damage = smf.damage ?? [];
  return { problems, notes, orphans, damage, counts: { missing: count('missing'), repeated: count('repeated'), pedal: count('pedal'), zero: count('zero') }, ok: problems.length === 0 && damage.length === 0 };
}

/**
 * Repairs a MIDI file. options (see DEFAULTS):
 *   missingLength: key of MISSING_LENGTHS. A missing Note Off is added after this length, but never after the next
 *                  Note On of the same key and channel in that track, and never past the end of the file
 *                  (unless the note starts on the very last tick, when it gets the minimum length).
 *   fixRepeated:   end the earlier note where the same key starts again (its own Note Off then ends the later note).
 *   releasePedal:  add CC 64 = 0 where the last held note on that channel ends (or at the pedal event if later).
 *   fixZeroLength: lengthen zero-length notes to a 1/64 note (or to the next Note On of the key, if sooner);
 *                  remove them when another Note On of the same key falls on the same tick.
 *   resetAtEnd:    add sustain off (CC 64 = 0) and All Notes Off (CC 123) on every channel used, at the end.
 * Returns { bytes, changes, before, after } where `changes` lists every edit with its position, and
 * `before` / `after` are diagnoseStuckNotes() results (after also includes the analyzer's file-wide check).
 */
export function repairStuckNotes(input, options = {}) {
  const opts = { ...DEFAULTS, ...options };
  if (!(opts.missingLength in MISSING_LENGTHS)) throw new RangeError(`Unknown length ${opts.missingLength}`);
  const smf = parseSmf(input, { recover: true });
  const before = diagnoseStuckNotes(smf);
  const map = tempoMap(smf);
  const q = quarterTicks(smf.division);
  const maxLength = MISSING_LENGTHS[opts.missingLength] === Infinity ? Infinity : Math.max(1, Math.round(q * MISSING_LENGTHS[opts.missingLength]));
  const minLength = Math.max(1, Math.round(q / 16)); // a 1/64 note
  const fileEnd = lastTickOf(smf);
  const changes = [];
  const at = (tick) => ({ tick, seconds: map.ticksToSeconds(tick) });
  const usedChannels = new Set();

  const tracks = smf.tracks.map((track, t) => {
    // Each output item keeps its original position (`seq` = 2 × index) so same-tick order is preserved;
    // inserted events get odd numbers to sit just before or after an original event.
    const items = track.events.map((e, i) => ({ tick: e.tick, seq: 2 * i, bytes: eventBytes(e), drop: false }));
    // Events are in tick order, so a binary search finds the insertion point even in files with many thousands of events.
    const firstIndexAtOrAfter = (tick) => {
      let lo = 0;
      let hi = track.events.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (track.events[mid].tick < tick) lo = mid + 1;
        else hi = mid;
      }
      return lo;
    };
    const firstIndexAfter = (tick) => firstIndexAtOrAfter(tick + 1);
    const insertOff = (tick, channel, note, placeBefore = true) => {
      items.push({ tick, seq: 2 * (placeBefore ? firstIndexAtOrAfter(tick) : firstIndexAfter(tick)) - 1, bytes: channelBytes('noteOff', channel, note, RELEASE_VELOCITY), drop: false });
    };
    const { notes } = pairTrack(track.events);
    for (const n of notes) usedChannels.add(n.on.channel);
    const nextOfKey = new Map();
    const latest = new Map();
    for (const n of notes) {
      if (latest.has(n.key)) nextOfKey.set(latest.get(n.key), n);
      latest.set(n.key, n);
    }
    const where = (n) => ({ track: t + 1, channel: n.on.channel + 1, note: n.on.note, start: at(n.on.tick) });

    // Notes are handled in start order; a note changed earlier never needs a second change.
    for (const n of notes) {
      const nextNote = nextOfKey.get(n);
      const next = nextNote?.on.tick;
      if (!n.off) {
        let end = fileEnd > n.on.tick ? Math.min(n.on.tick + maxLength, next ?? Infinity, fileEnd) : n.on.tick + minLength;
        if (end <= n.on.tick) end = n.on.tick + minLength;
        insertOff(end, n.on.channel, n.on.note);
        changes.push({ kind: 'missing', ...where(n), action: 'added Note Off', end: at(end) });
        continue;
      }
      if (opts.fixZeroLength && n.off.tick === n.on.tick) {
        items[n.offIndex].drop = true;
        if (next === n.on.tick) {
          items[n.onIndex].drop = true;
          changes.push({ kind: 'zero', ...where(n), action: 'removed (another note on the same key starts on the same tick)', end: at(n.on.tick) });
        } else {
          const end = Math.min(n.on.tick + minLength, next ?? Infinity);
          insertOff(end, n.on.channel, n.on.note);
          changes.push({ kind: 'zero', ...where(n), action: 'lengthened to a 1/64 note', end: at(end) });
        }
        continue;
      }
      if (opts.fixRepeated && next !== undefined && next < n.off.tick) {
        // The same key starts again while this note is still sounding: end this one there instead.
        insertOff(next, n.on.channel, n.on.note);
        if (nextNote.off) items[n.offIndex].drop = true;
        else { nextNote.off = n.off; nextNote.offIndex = n.offIndex; } // On, On, Off: the one Note Off now ends the later note
        changes.push({ kind: 'repeated', ...where(n), action: nextNote.off === n.off ? 'ended where the same key starts again; its Note Off now ends the later note' : 'ended where the same key starts again', end: at(next) });
      }
    }
    return items;
  });

  // Sustain held at the end: release it after the last note on that channel ends, in the pedal's own track.
  if (opts.releasePedal) {
    for (const p of before.problems.filter((x) => x.kind === 'pedal')) {
      const t = p.track - 1;
      const channel = p.channel - 1;
      const isRelease = (it) => !it.drop && (it.bytes[0] === (0x80 | channel) || (it.bytes[0] === (0x90 | channel) && it.bytes[2] === 0));
      let lastEnd = p.tick;
      for (const items of tracks) for (const it of items) if (it.tick > lastEnd && isRelease(it)) lastEnd = it.tick;
      const events = smf.tracks[t].events;
      const after = events.findIndex((e) => e.tick > lastEnd);
      tracks[t].push({ tick: lastEnd, seq: 2 * (after === -1 ? events.length : after) - 1, bytes: channelBytes('controlChange', channel, 64, 0), drop: false });
      changes.push({ kind: 'pedal', track: p.track, channel: p.channel, note: null, start: at(p.tick), action: 'added sustain off (CC 64 = 0)', end: at(lastEnd) });
    }
  }

  if (opts.resetAtEnd && usedChannels.size) {
    let end = fileEnd;
    for (const items of tracks) for (const it of items) if (it.tick > end) end = it.tick;
    const target = tracks[0];
    let seq = 2 * smf.tracks[0].events.length; // after every original event (End of Track is re-added by writeSmf)
    for (const channel of [...usedChannels].sort((a, b) => a - b)) {
      target.push({ tick: end, seq: seq++, bytes: channelBytes('controlChange', channel, 64, 0), drop: false });
      target.push({ tick: end, seq: seq++, bytes: channelBytes('controlChange', channel, 123, 0), drop: false });
    }
    changes.push({ kind: 'reset', track: 1, channel: null, note: null, start: at(end), action: `added sustain off and All Notes Off on ${usedChannels.size} channel(s)`, end: at(end) });
  }

  const bytes = writeSmf({
    format: writableFormat(smf),
    division: smf.division,
    tracks: tracks.map((items) => items.filter((it) => !it.drop).sort((a, b) => a.tick - b.tick || a.seq - b.seq).map(({ tick, bytes: b }) => ({ tick, bytes: b }))),
  });
  changes.sort((a, b) => a.start.tick - b.start.tick || a.track - b.track);
  const result = parseSmf(bytes);
  const after = { ...diagnoseStuckNotes(result), fileWide: stuckNoteReport(result) };
  return { bytes, changes, before, after };
}
