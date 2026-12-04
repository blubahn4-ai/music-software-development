// Pure MIDI timing maths for the MIDI tick calculator. No DOM: runs in browsers and in Node tests.
// A Standard MIDI File stores tempo as microseconds per quarter note (Set Tempo meta, FF 51 03 tt tt tt) and the
// header division as ticks per quarter note (PPQ) — or, when the top bit is set, SMPTE frames × ticks per frame.

export const DEFAULT_TEMPO_US = 500000; // 120 BPM: the SMF default when a file has no Set Tempo event

export const bpmToTempo = (bpm) => Math.round(60_000_000 / bpm);
export const tempoToBpm = (tempoUs) => 60_000_000 / tempoUs;

/** Milliseconds for a tick count at one tempo (µs per quarter) and PPQ. */
export function ticksToMs(ticks, ppq, tempoUs = DEFAULT_TEMPO_US) {
  if (!(ppq > 0)) throw new RangeError('PPQ must be greater than 0');
  return (ticks * tempoUs) / ppq / 1000;
}

/** Ticks for a duration in milliseconds (not rounded; files store whole ticks, so round when writing). */
export function msToTicks(ms, ppq, tempoUs = DEFAULT_TEMPO_US) {
  return (ms * 1000 * ppq) / tempoUs;
}

/** Ticks per beat and per bar for a time signature. The beat is the denominator's note value. */
export function barGeometry(ppq, numerator = 4, denominator = 4) {
  if (![1, 2, 4, 8, 16, 32].includes(denominator)) throw new RangeError('Denominator must be 1, 2, 4, 8, 16 or 32');
  const ticksPerBeat = (ppq * 4) / denominator;
  return { ticksPerBeat, ticksPerBar: ticksPerBeat * numerator };
}

/** Absolute tick → bar:beat:tick, counting from 1:1:0 like most sequencers. Assumes one time signature. */
export function ticksToBbt(ticks, ppq, numerator = 4, denominator = 4) {
  const { ticksPerBeat, ticksPerBar } = barGeometry(ppq, numerator, denominator);
  const bar = Math.floor(ticks / ticksPerBar);
  const rest = ticks - bar * ticksPerBar;
  const beat = Math.floor(rest / ticksPerBeat);
  return { bar: bar + 1, beat: beat + 1, tick: rest - beat * ticksPerBeat };
}

/** bar:beat:tick (1-based bar and beat) → absolute ticks. */
export function bbtToTicks(bar, beat, tick, ppq, numerator = 4, denominator = 4) {
  const { ticksPerBeat, ticksPerBar } = barGeometry(ppq, numerator, denominator);
  return (bar - 1) * ticksPerBar + (beat - 1) * ticksPerBeat + tick;
}

/** Note lengths in ticks at a PPQ (straight, dotted, triplet). Non-integers mean the PPQ cannot represent the value exactly. */
export const NOTE_LENGTHS = [
  { id: 'whole', label: 'Whole', quarters: 4 }, { id: 'half', label: 'Half', quarters: 2 }, { id: 'quarter', label: 'Quarter', quarters: 1 },
  { id: 'eighth', label: 'Eighth', quarters: 1 / 2 }, { id: 'sixteenth', label: 'Sixteenth', quarters: 1 / 4 },
  { id: 'thirty-second', label: '32nd', quarters: 1 / 8 }, { id: 'sixty-fourth', label: '64th', quarters: 1 / 16 },
];
export function noteTicks(ppq) {
  return NOTE_LENGTHS.map((n) => ({ ...n, straight: n.quarters * ppq, dotted: n.quarters * ppq * 1.5, triplet: (n.quarters * ppq * 2) / 3 }));
}

/**
 * Milliseconds for an absolute tick position through a tempo map: [{ tick, tempoUs }, …] sorted by tick.
 * Each segment uses the tempo in force from its start tick, the way players compute event times.
 */
export function ticksToMsWithMap(ticks, ppq, map) {
  const changes = [...map].sort((a, b) => a.tick - b.tick);
  if (!changes.length || changes[0].tick > 0) changes.unshift({ tick: 0, tempoUs: DEFAULT_TEMPO_US });
  let ms = 0;
  for (let i = 0; i < changes.length; i++) {
    const start = changes[i].tick;
    if (start >= ticks) break;
    const end = Math.min(ticks, changes[i + 1]?.tick ?? Infinity);
    ms += ticksToMs(end - start, ppq, changes[i].tempoUs);
  }
  return ms;
}

/** Decodes an SMF header division word: PPQ, or SMPTE fps × ticks per frame (top bit set). */
export function decodeDivision(word) {
  if (!Number.isInteger(word) || word <= 0 || word > 0xffff) throw new RangeError('Division must be a 16-bit value');
  if (word & 0x8000) {
    const fps = 256 - (word >> 8); // stored as a negative two's-complement byte: -24, -25, -29 (29.97 drop), -30
    const ticksPerFrame = word & 0xff;
    return { type: 'smpte', fps, ticksPerFrame, ticksPerSecond: (fps === 29 ? 29.97 : fps) * ticksPerFrame };
  }
  return { type: 'ppq', ppq: word };
}

/** Set Tempo meta event bytes for a BPM: FF 51 03 followed by the 24-bit tempo. */
export function tempoMetaBytes(bpm) {
  const t = bpmToTempo(bpm);
  return [0xff, 0x51, 0x03, (t >> 16) & 0xff, (t >> 8) & 0xff, t & 0xff];
}

export const fmt = (x, digits = 3) => (Number.isInteger(x) ? String(x) : x.toFixed(digits).replace(/0+$/, '').replace(/\.$/, ''));
