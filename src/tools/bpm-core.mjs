// Tempo arithmetic shared by the BPM delay calculator page (build time) and its browser script.
// The beat is a quarter note: quarter note ms = 60000 / BPM.

export const MIN_BPM = 20;
export const MAX_BPM = 999;
export const SAMPLE_RATES = [44100, 48000, 96000];

/** Note values with their length in quarter notes. */
export const NOTE_VALUES = [
  { id: 'whole', label: 'Whole note', short: '1/1', quarters: 4 },
  { id: 'half', label: 'Half note', short: '1/2', quarters: 2 },
  { id: 'quarter', label: 'Quarter note', short: '1/4', quarters: 1 },
  { id: 'eighth', label: 'Eighth note', short: '1/8', quarters: 1 / 2 },
  { id: 'sixteenth', label: 'Sixteenth note', short: '1/16', quarters: 1 / 4 },
  { id: 'thirty-second', label: 'Thirty-second note', short: '1/32', quarters: 1 / 8 },
  { id: 'sixty-fourth', label: 'Sixty-fourth note', short: '1/64', quarters: 1 / 16 },
];

/** Straight, dotted (× 1.5) and triplet (× 2/3) variants. */
export const VARIANTS = [
  { id: 'straight', label: 'Straight', factor: 1 },
  { id: 'dotted', label: 'Dotted', factor: 3 / 2 },
  { id: 'triplet', label: 'Triplet', factor: 2 / 3 },
];

/** Parses a BPM string or number; returns a number in range or null. */
export function parseBpm(value) {
  const text = String(value ?? '').trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(text)) return null;
  const bpm = Number(text);
  return bpm >= MIN_BPM && bpm <= MAX_BPM ? bpm : null;
}

export const quarterMs = (bpm) => 60000 / bpm;

/** Length in ms of a note value (quarters) and variant factor at a tempo. */
export const noteMs = (bpm, quarters, factor = 1) => quarterMs(bpm) * quarters * factor;

/** Repetition rate in Hz of an event with the given period in ms (an LFO synced to that note). */
export const msToHz = (ms) => 1000 / ms;

/** Whole samples in a duration at a sample rate (rounded to the nearest sample). */
export const msToSamples = (ms, rate) => Math.round((ms * rate) / 1000);

/** Bar length in ms for a time signature such as 6/8, counting BPM in quarter notes. */
export const barMs = (bpm, numerator, denominator) => quarterMs(bpm) * numerator * (4 / denominator);

/** Reverse calculation: the BPM at which a note value (quarters × factor) lasts `ms` milliseconds. */
export const bpmFromMs = (ms, quarters, factor = 1) => (60000 * quarters * factor) / ms;

/** Two-decimal display string; avoids "-0.00" and binary rounding surprises such as 1.005. */
export function fmt2(x) {
  const rounded = Math.round((x + Number.EPSILON) * 100) / 100;
  return (Object.is(rounded, -0) ? 0 : rounded).toFixed(2);
}

/** Every note value × variant at a tempo: { key, note, variant, ms, hz, samples: { 44100, 48000, 96000 } }. */
export function delayTable(bpm) {
  const rows = [];
  for (const note of NOTE_VALUES) {
    for (const variant of VARIANTS) {
      const ms = noteMs(bpm, note.quarters, variant.factor);
      rows.push({
        key: note.id + '-' + variant.id,
        note,
        variant,
        ms,
        hz: msToHz(ms),
        samples: Object.fromEntries(SAMPLE_RATES.map((rate) => [rate, msToSamples(ms, rate)])),
      });
    }
  }
  return rows;
}

/** Display strings for every cell, keyed "<note>-<variant>.<field>", used to fill the page. */
export function displayValues(bpm) {
  const out = {};
  for (const row of delayTable(bpm)) {
    out[row.key + '.ms'] = fmt2(row.ms);
    out[row.key + '.hz'] = fmt2(row.hz);
    for (const rate of SAMPLE_RATES) out[row.key + '.s' + rate] = String(row.samples[rate]);
  }
  return out;
}
