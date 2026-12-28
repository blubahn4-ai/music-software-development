// DOM-free helpers for the MIDI player: playback accuracy (programs, sustain pedal, channel volume and expression),
// parts (one per track and channel, with names and instruments), the keyboard layout for the falling-notes view and
// keyboard shortcuts. Every function here is tested in Node (test/player-core.test.mjs).
import { GM_PROGRAMS } from '../lib/smf.mjs';

export const DRUM_CHANNEL = 9;
/** A part is one track's notes on one channel: `track * 16 + channel`. */
export const partKey = (track, channel) => track * 16 + channel;

/**
 * Controller timelines per channel, gathered from every track and sorted by tick (stable, so the order inside a
 * track is kept). MIDI channel state is shared by all tracks, which is why tracks are merged here.
 */
export function channelTimelines(smf) {
  const lists = Array.from({ length: 16 }, () => ({ program: [], pedal: [], volume: [], expression: [] }));
  for (const t of smf.tracks) {
    for (const e of t.events) {
      if (e.kind !== 'channel') continue;
      const l = lists[e.channel];
      if (e.type === 'programChange') l.program.push({ tick: e.tick, value: e.program });
      else if (e.type === 'controlChange') {
        if (e.controller === 64) l.pedal.push({ tick: e.tick, value: e.value });
        else if (e.controller === 7) l.volume.push({ tick: e.tick, value: e.value });
        else if (e.controller === 11) l.expression.push({ tick: e.tick, value: e.value });
        else if (e.controller === 121) {
          // Reset All Controllers: expression and pedal return to their defaults (volume is not reset, per RP-015).
          l.pedal.push({ tick: e.tick, value: 0 });
          l.expression.push({ tick: e.tick, value: 127 });
        }
      }
    }
  }
  for (const l of lists) for (const k of Object.keys(l)) l[k].sort((a, b) => a.tick - b.tick);
  return lists;
}

/** Pedal-down intervals [{ down, up }] in ticks from CC64 values (64 or more is down). `up` is Infinity if never released. */
export function pedalIntervals(events) {
  const out = [];
  let down = null;
  for (const e of events) {
    if (e.value >= 64 && down === null) down = e.tick;
    else if (e.value < 64 && down !== null) {
      out.push({ down, up: e.tick });
      down = null;
    }
  }
  if (down !== null) out.push({ down, up: Infinity });
  return out;
}

/**
 * Pitch bend per channel, in cents: [[{ time, cents }]] with times in seconds, or null for a channel that never bends.
 * The bend range is 2 semitones until the file sets another with RPN 0 (CC 101 and 100 both 0, then CC 6 semitones and
 * CC 38 cents). Reset All Controllers (CC 121) centres the bend and deselects the RPN but keeps the range (RP-015).
 */
export function bendTimelines(smf, map) {
  const lists = Array.from({ length: 16 }, () => []);
  for (const t of smf.tracks) for (const e of t.events) {
    if (e.type === 'pitchBend' || (e.type === 'controlChange' && [6, 38, 98, 99, 100, 101, 121].includes(e.controller))) lists[e.channel].push(e);
  }
  return lists.map((events, channel) => {
    if (channel === DRUM_CHANNEL || !events.some((e) => e.type === 'pitchBend' && e.bend !== 0)) return null;
    events.sort((a, b) => a.tick - b.tick);
    let bend = 0;
    let semitones = 2;
    let fine = 0;
    let msb = 127;
    let lsb = 127;
    let last = 0;
    const out = [];
    for (const e of events) {
      if (e.type === 'pitchBend') bend = e.bend;
      else if (e.controller === 101) msb = e.value;
      else if (e.controller === 100) lsb = e.value;
      else if (e.controller === 98 || e.controller === 99) msb = lsb = 127; // data entry now belongs to an NRPN
      else if (e.controller === 121) { bend = 0; msb = lsb = 127; }
      else if (msb === 0 && lsb === 0) { if (e.controller === 6) semitones = e.value; else fine = e.value; }
      const cents = (bend / (bend < 0 ? 8192 : 8191)) * (semitones * 100 + fine);
      if (cents === last) continue;
      last = cents;
      const time = map.ticksToSeconds(e.tick);
      if (out.length && out[out.length - 1].time === time) out[out.length - 1].cents = cents;
      else out.push({ time, cents });
    }
    return out;
  });
}

/** The bend in force at `time` and the changes after it, before `until`: { cents, changes: [{ time, cents }] }. */
export function bendsFor(timeline, time, until) {
  let lo = 0;
  let hi = timeline.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (timeline[mid].time <= time + 1e-9) lo = mid + 1;
    else hi = mid;
  }
  let to = lo;
  while (to < timeline.length && timeline[to].time < until) to++;
  return { cents: lo ? timeline[lo - 1].cents : 0, changes: timeline.slice(lo, to) };
}

/** Amplitude for channel volume (CC7) and expression (CC11), using the General MIDI curve: 40·log10(value/127) dB each. */
export const controllerGain = (volume, expression) => ((volume / 127) * (expression / 127)) ** 2;

/**
 * Adds what the player needs to hear each note as the file intends. For every note (sorted by start tick):
 * - `program`: the Program Change in force on its channel when it starts (same tick counts);
 * - `part`: partKey(track, channel);
 * - `bend`: the pitch bend timeline of its channel, only on channels that bend (bendTimelines);
 * - `level`: relative loudness from CC7 × CC11 at the note's start, scaled so the loudest note in the file is 1;
 * - `soundEnd`: when the sound stops. A note released while the sustain pedal is down keeps sounding until the
 *   pedal is lifted, or until the same key is struck again on that channel, never earlier than its written end.
 *   Drums are not sustained. `end` (the written length) is left unchanged for drawing.
 * Returns { pedalled } — how many notes the pedal lengthened.
 */
export function applyPlayback(smf, notes, map) {
  const lists = channelTimelines(smf);
  const lastTick = Math.max(0, ...smf.tracks.map((t) => (t.events.length ? t.events[t.events.length - 1].tick : 0)));
  // Cursor per channel and controller: notes are sorted by start tick, so each list is walked once (O(notes + events)).
  const cursors = lists.map(() => ({ program: 0, volume: 0, expression: 0 }));
  const state = lists.map(() => ({ program: 0, volume: 100, expression: 127 }));
  const advance = (ch, key, tick) => {
    const list = lists[ch][key];
    const c = cursors[ch];
    while (c[key] < list.length && list[c[key]].tick <= tick) state[ch][key] = list[c[key]++].value;
  };
  const pedals = lists.map((l) => pedalIntervals(l.pedal));
  let maxGain = 0;
  for (const n of notes) {
    const ch = n.channel;
    advance(ch, 'program', n.startTick);
    advance(ch, 'volume', n.startTick);
    advance(ch, 'expression', n.startTick);
    n.program = state[ch].program;
    n.part = partKey(n.track, ch);
    n.level = controllerGain(state[ch].volume, state[ch].expression);
    if (n.level > maxGain) maxGain = n.level;
  }
  // Pedal: a note whose release (end tick) falls while the pedal is down sounds until the pedal comes up.
  // Release ticks are not sorted, so search the (sorted, non-overlapping) intervals with a binary search.
  const pedalUpAt = (ch, tick) => {
    const list = pedals[ch];
    let lo = 0;
    let hi = list.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (list[mid].down >= tick) hi = mid - 1; // released as the pedal goes down: not caught (re-pedalling)
      else if (list[mid].up <= tick) lo = mid + 1;
      else return list[mid].up;
    }
    return null;
  };
  const bends = bendTimelines(smf, map);
  const songEnd = map.ticksToSeconds(lastTick);
  const lastOnKey = new Map(); // channel*128+pitch → previous note, for re-strikes
  for (const n of notes) {
    n.level = maxGain > 0 ? n.level / maxGain : 0;
    n.soundEnd = n.end;
    if (bends[n.channel]) n.bend = bends[n.channel];
    if (n.channel !== DRUM_CHANNEL) {
      const up = pedalUpAt(n.channel, n.endTick);
      if (up !== null) {
        const until = up === Infinity ? Math.max(songEnd, n.end) : map.ticksToSeconds(up);
        if (until > n.end) n.soundEnd = until;
      }
    }
    // Striking the same key again on the channel cuts the sustained earlier note (a piano re-strikes the string).
    const key = n.channel * 128 + n.pitch;
    const before = lastOnKey.get(key);
    if (before && before.soundEnd > n.start && before.channel !== DRUM_CHANNEL) {
      const cut = Math.max(before.end, n.start);
      if (cut < before.soundEnd) before.soundEnd = cut;
    }
    lastOnKey.set(key, n);
  }
  let pedalled = 0;
  for (const n of notes) if (n.soundEnd > n.end) pedalled++;
  return { pedalled };
}

/** Track names from the first Track Name (FF 03) event of each track, trimmed to 40 characters ('' if none). */
export function trackNames(smf) {
  return smf.tracks.map((t) => {
    const e = t.events.find((ev) => ev.kind === 'meta' && ev.metaType === 0x03 && typeof ev.text === 'string');
    const name = (e?.text ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
    return name.length > 40 ? name.slice(0, 39) + '…' : name;
  });
}

/** The instrument heard on a part: drum kit on channel 10, otherwise the General MIDI name of its first program. */
export function instrumentName(channel, programs) {
  if (channel === DRUM_CHANNEL) return 'Drum kit';
  const first = GM_PROGRAMS[programs[0] ?? 0];
  return programs.length > 1 ? `${first} + ${programs.length - 1} more` : first;
}

/**
 * Parts in track order, then channel: [{ key, index, track, channel, trackName, instrument, label, detail, notes, low, high }].
 * `label` is what a person recognises: the track name when the file has one that is not shared by several parts of
 * a format 0 file, otherwise the instrument. Notes must already have `part` and `program` (applyPlayback).
 */
export function buildParts(smf, notes) {
  const names = trackNames(smf);
  const byKey = new Map();
  for (const n of notes) {
    let p = byKey.get(n.part);
    if (!p) {
      p = { key: n.part, track: n.track, channel: n.channel, programs: [], notes: 0, low: 127, high: 0 };
      byKey.set(n.part, p);
    }
    p.notes++;
    if (!p.programs.includes(n.program)) p.programs.push(n.program);
    if (n.pitch < p.low) p.low = n.pitch;
    if (n.pitch > p.high) p.high = n.pitch;
  }
  const parts = [...byKey.values()].sort((a, b) => a.key - b.key);
  const partsPerTrack = new Map();
  for (const p of parts) partsPerTrack.set(p.track, (partsPerTrack.get(p.track) ?? 0) + 1);
  parts.forEach((p, index) => {
    p.index = index;
    p.trackName = names[p.track] ?? '';
    p.instrument = instrumentName(p.channel, p.programs);
    const ownName = p.trackName && partsPerTrack.get(p.track) === 1;
    p.label = ownName ? p.trackName : p.trackName ? `${p.trackName}: ${p.instrument}` : p.instrument;
    p.detail = `${p.instrument} · channel ${p.channel + 1}${smf.tracks.length > 1 ? ` · track ${p.track + 1}` : ''}`;
  });
  return parts;
}

/**
 * Piano keyboard geometry for `low`..`high`, widened to start and end on white keys, filling `width` pixels.
 * Returns { low, high, whiteWidth, keys } where keys[pitch - low] = { pitch, x, width, black }.
 */
export function keyboardLayout(low, high, width) {
  const black = (p) => [1, 3, 6, 8, 10].includes(((p % 12) + 12) % 12);
  let lo = Math.max(0, low);
  let hi = Math.min(127, high);
  while (lo > 0 && black(lo)) lo--;
  while (hi < 127 && black(hi)) hi++;
  let whites = 0;
  for (let p = lo; p <= hi; p++) if (!black(p)) whites++;
  const whiteWidth = width / Math.max(1, whites);
  const blackWidth = whiteWidth * 0.62;
  const keys = [];
  let w = 0;
  for (let p = lo; p <= hi; p++) {
    if (black(p)) keys.push({ pitch: p, x: w * whiteWidth - blackWidth / 2, width: blackWidth, black: true });
    else keys.push({ pitch: p, x: w++ * whiteWidth, width: whiteWidth, black: false });
  }
  return { low: lo, high: hi, whiteWidth, keys };
}

/** Indexes of notes sounding (by written length) at time t, for lighting keys. Notes are sorted by start. */
export function activeNotes(notes, t, maxDuration, lowerBound) {
  const out = [];
  for (let i = lowerBound(notes, t - maxDuration - 1e-9); i < notes.length && notes[i].start <= t; i++) {
    if (notes[i].end > t) out.push(i);
  }
  return out;
}

/**
 * Keyboard shortcut for a keydown event, or null. Ignores modified keys (other than Shift) and auto-repeat for
 * toggles. Returns an action name: play, back, forward, prevBar, nextBar, start, end, zoomIn, zoomOut, fullscreen,
 * view, loop, loopStart, loopEnd, slower, faster, help.
 */
export function shortcutFor(e) {
  if (e.altKey || e.ctrlKey || e.metaKey) return null;
  const k = e.key;
  if (k === ' ' || e.code === 'Space' || k === 'k' || k === 'K') return e.repeat ? null : 'play';
  if (k === 'ArrowLeft') return e.shiftKey ? 'prevBar' : 'back';
  if (k === 'ArrowRight') return e.shiftKey ? 'nextBar' : 'forward';
  if (k === 'Home') return 'start';
  if (k === 'End') return 'end';
  if (k === '+' || k === '=') return 'zoomIn';
  if (k === '-' || k === '_') return 'zoomOut';
  if (e.repeat) return null;
  if (k === 'f' || k === 'F') return 'fullscreen';
  if (k === 'v' || k === 'V') return 'view';
  if (k === 'l' || k === 'L') return 'loop';
  if (k === '[') return 'loopStart';
  if (k === ']') return 'loopEnd';
  if (k === '<' || k === ',') return 'slower';
  if (k === '>' || k === '.') return 'faster';
  if (k === '?') return 'help';
  return null;
}

/** The next speed in `speeds` (sorted) below or above `rate`, staying at the ends. */
export function stepSpeed(speeds, rate, direction) {
  if (direction < 0) {
    for (let i = speeds.length - 1; i >= 0; i--) if (speeds[i] < rate - 1e-9) return speeds[i];
    return speeds[0];
  }
  for (const s of speeds) if (s > rate + 1e-9) return s;
  return speeds[speeds.length - 1];
}

/** Two-finger pinch: the new zoom from the distance between the fingers at the start and now, within [min, max]. */
export function pinchZoom(startZoom, startDistance, distance, min, max) {
  if (!(startDistance > 0) || !(distance > 0)) return startZoom;
  return Math.max(min, Math.min(max, startZoom * (distance / startDistance)));
}

/**
 * A coarse index for drawing and seeking on files with long notes: cover[b] is the smallest note index whose
 * note (sorted by start) is still sounding at second b, by `endOf(note)`. Built in O(notes + seconds covered).
 */
export function buildCoverIndex(notes, endOf = (n) => n.end, bucket = 1) {
  let last = 0;
  for (const n of notes) if (endOf(n) > last) last = endOf(n);
  const size = Math.min(Math.ceil(last / bucket) + 1, 1 << 22);
  const cover = new Int32Array(size).fill(notes.length);
  // Notes are sorted by start, so every second from this note's start up to `done` already has an earlier note.
  let done = -1;
  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    const to = Math.min(size - 1, Math.floor(endOf(n) / bucket));
    for (let b = Math.max(done + 1, Math.floor(n.start / bucket)); b <= to; b++) cover[b] = i;
    if (to > done) done = to;
  }
  return { cover, bucket };
}

/** First note index that can still sound at time t, given a cover index and lowerBoundByStart. */
export function firstSoundingIndex(index, notes, t, lowerBound) {
  const at = lowerBound(notes, t);
  if (!index || t < 0) return at;
  const b = Math.floor(t / index.bucket);
  if (b >= index.cover.length) return at;
  return Math.min(at, index.cover[b]);
}
