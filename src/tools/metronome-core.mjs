// Pure metronome logic: tempo clamping, tap tempo, accent pattern and click scheduling math.
// Times are in seconds on the audio clock unless a name says ms.

export const MIN_BPM = 20;
export const MAX_BPM = 300;
export const MIN_BEATS = 1;
export const MAX_BEATS = 12;

/** Clicks per beat for each subdivision setting. */
export const SUBDIVISIONS = { none: 1, eighths: 2, triplets: 3, sixteenths: 4 };

/** Rounds to a whole BPM inside 20–300; returns null for anything that is not a number. */
export function clampBpm(value, min = MIN_BPM, max = MAX_BPM) {
  const n = typeof value === 'number' ? value : Number(String(value ?? '').trim());
  if (String(value ?? '').trim() === '' || !Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/** Clamps beats per bar to 1–12; returns null for non-numbers. */
export function clampBeats(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || String(value ?? '').trim() === '') return null;
  return Math.min(MAX_BEATS, Math.max(MIN_BEATS, Math.round(n)));
}

// ---------- Tap tempo ----------

export const TAP_RESET_MS = 2000;
export const TAP_MAX_INTERVALS = 8;

/** A fresh tap-tempo state. */
export const createTaps = () => ({ times: [], count: 0 });

/**
 * Registers a tap at `timeMs` (any monotonic millisecond clock). A tap more than 2 s after the
 * previous one (or earlier than it) starts a new run. Returns { state, count, bpm }: count is the
 * number of taps in the current run and bpm the average of its last (up to 8) intervals, or null
 * after a single tap. bpm is neither rounded nor clamped.
 */
export function tap(state, timeMs, { resetMs = TAP_RESET_MS, maxIntervals = TAP_MAX_INTERVALS } = {}) {
  const last = state.times[state.times.length - 1];
  const fresh = last === undefined || timeMs - last > resetMs || timeMs < last;
  const times = fresh ? [timeMs] : [...state.times, timeMs].slice(-(maxIntervals + 1));
  const count = fresh ? 1 : state.count + 1;
  return { state: { times, count }, count, bpm: tapBpm(times) };
}

/** Average BPM of a list of tap times in ms, or null if there are fewer than two. */
export function tapBpm(times) {
  if (times.length < 2) return null;
  const span = times[times.length - 1] - times[0];
  return span > 0 ? (60000 * (times.length - 1)) / span : null;
}

// ---------- Accents and scheduling ----------

/** Click level for a beat and subdivision index: 'accent', 'beat' or 'sub'. */
export function clickLevel(beat, sub, accent = true) {
  if (sub > 0) return 'sub';
  return accent && beat === 0 ? 'accent' : 'beat';
}

/** Levels for each beat of a bar, e.g. accentPattern(4) → ['accent', 'beat', 'beat', 'beat']. */
export const accentPattern = (beats, accent = true) => Array.from({ length: beats }, (_, i) => clickLevel(i, 0, accent));

/** Click times and levels for one bar starting at `start` seconds. */
export function barSchedule({ bpm, beats, subdivision = 'none', accent = true, start = 0 }) {
  const perBeat = SUBDIVISIONS[subdivision] ?? 1;
  const beatLength = 60 / bpm;
  const events = [];
  for (let beat = 0; beat < beats; beat++) {
    for (let sub = 0; sub < perBeat; sub++) {
      events.push({ time: start + beat * beatLength + (sub * beatLength) / perBeat, beat, sub, level: clickLevel(beat, sub, accent) });
    }
  }
  return events;
}

/**
 * Scheduler position: the start time of the current beat, its length and subdivision, and the next
 * click to play. Settings are read only when a new beat begins, so a tempo, meter or subdivision
 * change takes effect from the next beat without disturbing the beat in progress.
 */
export function startPosition(start, settings) {
  return { beat: 0, sub: 0, beatStart: start, beatLength: 60 / settings.bpm, perBeat: SUBDIVISIONS[settings.subdivision] ?? 1 };
}

/** Time of the click the position points at. */
export const positionTime = (pos) => pos.beatStart + (pos.sub * pos.beatLength) / pos.perBeat;

/** Moves to the next click, reading `settings` ({ bpm, beats, subdivision }) when a new beat begins. */
export function advance(pos, settings) {
  if (pos.sub + 1 < pos.perBeat) return { ...pos, sub: pos.sub + 1 };
  const beats = clampBeats(settings.beats) ?? 4;
  return {
    beat: (pos.beat + 1) % beats,
    sub: 0,
    beatStart: pos.beatStart + pos.beatLength,
    beatLength: 60 / settings.bpm,
    perBeat: SUBDIVISIONS[settings.subdivision] ?? 1,
  };
}

/**
 * Collects every click due before `until` (now + look-ahead). Returns { events, pos } where pos is
 * the first click not yet scheduled. This is what the timer calls every ~25 ms.
 */
export function scheduleUntil(pos, until, settings) {
  const events = [];
  let p = pos;
  while (positionTime(p) < until) {
    events.push({ time: positionTime(p), beat: p.beat, sub: p.sub, level: clickLevel(p.beat, p.sub, settings.accent !== false) });
    p = advance(p, settings);
  }
  return { events, pos: p };
}
