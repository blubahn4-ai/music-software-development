// Tick-based sequencer data structures, shown on /music-data-structures/.

// #region tempo-map
/**
 * ppq: ticks per quarter note. changes: [{ tick, bpm }] in any order.
 * The tempo is 120 BPM until the first change (the MIDI file default).
 */
export function createTempoMap(ppq, changes = []) {
  const segments = [{ tick: 0, seconds: 0, secondsPerTick: 60 / 120 / ppq }];
  for (const { tick, bpm } of [...changes].sort((a, b) => a.tick - b.tick)) {
    const prev = segments[segments.length - 1];
    const segment = { tick, seconds: prev.seconds + (tick - prev.tick) * prev.secondsPerTick, secondsPerTick: 60 / bpm / ppq };
    if (tick === prev.tick) segments[segments.length - 1] = segment; // the later change at one tick wins
    else segments.push(segment);
  }
  // Binary search: the last segment whose start (in `key` units) is <= value.
  const find = (key, value) => {
    let lo = 0;
    let hi = segments.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (segments[mid][key] <= value) lo = mid;
      else hi = mid - 1;
    }
    return segments[lo];
  };
  return {
    ticksToSeconds(tick) {
      const s = find('tick', tick);
      return s.seconds + (tick - s.tick) * s.secondsPerTick;
    },
    secondsToTicks(seconds) {
      const s = find('seconds', seconds);
      return s.tick + (seconds - s.seconds) / s.secondsPerTick;
    },
  };
}
// #endregion tempo-map

// #region pair-notes
/**
 * events: note events sorted by tick, { tick, type: 'noteOn' | 'noteOff', channel, pitch, velocity }.
 * A Note On with velocity 0 is a Note Off. Overlapping notes of one pitch close first-in, first-out.
 */
export function pairNotes(events) {
  const open = new Map(); // channel * 128 + pitch -> queue of Note Ons still sounding
  const notes = [];
  const orphanOffs = [];
  for (const e of events) {
    const key = e.channel * 128 + e.pitch;
    if (e.type === 'noteOn' && e.velocity > 0) {
      if (!open.has(key)) open.set(key, []);
      open.get(key).push(e);
    } else if (e.type === 'noteOn' || e.type === 'noteOff') {
      const on = open.get(key)?.shift();
      if (on) notes.push({ tick: on.tick, duration: e.tick - on.tick, pitch: e.pitch, velocity: on.velocity, channel: e.channel });
      else orphanOffs.push(e); // a release with nothing to release: usually a channel mismatch
    }
  }
  notes.sort((a, b) => a.tick - b.tick || a.pitch - b.pitch);
  return { notes, unterminated: [...open.values()].flat(), orphanOffs };
}
// #endregion pair-notes

// #region event-order
// Same-tick order: setup before sound, releases before new attacks.
const RANK = { tempo: 0, timeSignature: 0, keySignature: 0, programChange: 1, controlChange: 2, pitchBend: 2, noteOff: 3, noteOn: 4 };
export const compareEvents = (a, b) => a.tick - b.tick || (RANK[a.type] ?? 2) - (RANK[b.type] ?? 2);

/** Expands note records into sorted Note On/Off events. Zero-length notes are dropped: they would stick. */
export function toEvents(notes) {
  return notes
    .filter((n) => n.duration > 0)
    .flatMap((n) => [
      { tick: n.tick, type: 'noteOn', channel: n.channel, pitch: n.pitch, velocity: n.velocity },
      { tick: n.tick + n.duration, type: 'noteOff', channel: n.channel, pitch: n.pitch, velocity: 0 },
    ])
    .sort(compareEvents);
}
// #endregion event-order

// #region quantize
/** Moves a tick toward the nearest grid line; strength 1 snaps fully, 0.5 moves halfway. */
export function quantizeTick(tick, grid, strength = 1) {
  const target = Math.round(tick / grid) * grid;
  return Math.round(tick + (target - tick) * strength);
}

/** Quantizes note starts. Durations are kept unless `ends` is true; no note becomes shorter than 1 tick. */
export function quantizeNotes(notes, grid, { strength = 1, ends = false } = {}) {
  return notes.map((n) => {
    const tick = quantizeTick(n.tick, grid, strength);
    const duration = ends ? quantizeTick(n.tick + n.duration, grid, strength) - tick : n.duration;
    return { ...n, tick, duration: Math.max(1, duration) };
  });
}
// #endregion quantize

// #region visible
/**
 * Notes overlapping [from, to) from an array sorted by start tick, in O(log n + k).
 * maxDuration is the longest note in the track (keep it updated as notes are edited).
 */
export function notesInRange(notes, from, to, maxDuration) {
  let lo = 0;
  let hi = notes.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (notes[mid].tick <= from - maxDuration) lo = mid + 1;
    else hi = mid;
  }
  const visible = [];
  for (let i = lo; i < notes.length && notes[i].tick < to; i++) {
    if (notes[i].tick + notes[i].duration > from) visible.push(notes[i]);
  }
  return visible;
}
// #endregion visible
