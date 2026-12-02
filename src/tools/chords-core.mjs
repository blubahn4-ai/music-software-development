// Pure chord logic for the MIDI chord generator: spelling, diatonic harmony, voicing and MIDI export.
// No DOM: runs in browsers and in Node tests.
import { channelBytes, metaBytes, tempoMeta, textMeta, timeSignatureMeta, writeSmf } from '../lib/smf.mjs';

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const NATURAL = [0, 2, 4, 5, 7, 9, 11];
const mod = (n, m) => ((n % m) + m) % m;
const ACCIDENTALS = { '-2': '♭♭', '-1': '♭', 0: '', 1: '♯', 2: '♯♯' };

export const MODES = {
  major: { name: 'major', steps: [0, 2, 4, 5, 7, 9, 11] },
  minor: { name: 'natural minor', steps: [0, 2, 3, 5, 7, 8, 10] },
};

/** Conventional tonic spelling for each pitch class (fewest accidentals; F♯ major and E♭ minor at the six-accidental tie). */
export const TONICS = {
  major: ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'],
  minor: ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'],
};

/** Chord qualities: tones are [semitones above the root, letter steps above the root]. `ext` tones sit above the chord. */
export const QUALITIES = {
  major: { name: 'major', symbol: '', roman: '', lower: false, tones: [[0, 0], [4, 2], [7, 4]] },
  minor: { name: 'minor', symbol: 'm', roman: '', lower: true, tones: [[0, 0], [3, 2], [7, 4]] },
  dim: { name: 'diminished', symbol: '°', roman: '°', lower: true, tones: [[0, 0], [3, 2], [6, 4]] },
  aug: { name: 'augmented', symbol: '+', roman: '+', lower: false, tones: [[0, 0], [4, 2], [8, 4]] },
  sus2: { name: 'suspended second', symbol: 'sus2', roman: 'sus2', lower: false, tones: [[0, 0], [2, 1], [7, 4]] },
  sus4: { name: 'suspended fourth', symbol: 'sus4', roman: 'sus4', lower: false, tones: [[0, 0], [5, 3], [7, 4]] },
  6: { name: 'major sixth', symbol: '6', roman: '6', lower: false, tones: [[0, 0], [4, 2], [7, 4], [9, 5]] },
  m6: { name: 'minor sixth', symbol: 'm6', roman: '6', lower: true, tones: [[0, 0], [3, 2], [7, 4], [9, 5]] },
  7: { name: 'dominant seventh', symbol: '7', roman: '7', lower: false, tones: [[0, 0], [4, 2], [7, 4], [10, 6]] },
  maj7: { name: 'major seventh', symbol: 'maj7', roman: 'maj7', lower: false, tones: [[0, 0], [4, 2], [7, 4], [11, 6]] },
  m7: { name: 'minor seventh', symbol: 'm7', roman: '7', lower: true, tones: [[0, 0], [3, 2], [7, 4], [10, 6]] },
  dim7: { name: 'diminished seventh', symbol: '°7', roman: '°7', lower: true, tones: [[0, 0], [3, 2], [6, 4], [9, 6]] },
  m7b5: { name: 'half-diminished seventh', symbol: 'm7♭5', roman: 'ø7', lower: true, tones: [[0, 0], [3, 2], [6, 4], [10, 6]] },
  9: { name: 'dominant ninth', symbol: '9', roman: '9', lower: false, tones: [[0, 0], [4, 2], [7, 4], [10, 6]], ext: [[14, 8]] },
  add9: { name: 'added ninth', symbol: 'add9', roman: 'add9', lower: false, tones: [[0, 0], [4, 2], [7, 4]], ext: [[14, 8]] },
};

/** Display order of the qualities (object keys such as '6' would otherwise sort first). */
export const QUALITY_ORDER = ['major', 'minor', 'dim', 'aug', 'sus2', 'sus4', '6', 'm6', '7', 'maj7', 'm7', 'dim7', 'm7b5', '9', 'add9'];

export const VOICINGS = {
  close: 'Close',
  open: 'Open (spread upper notes)',
  bass: 'Close + bass an octave lower',
};

export const PRESETS = [
  { id: 'single', label: 'Single chord: I', mode: null, degrees: [0] },
  { id: 'pop', label: 'I–V–vi–IV (major)', mode: 'major', degrees: [0, 4, 5, 3] },
  { id: 'doowop', label: 'I–vi–IV–V (major)', mode: 'major', degrees: [0, 5, 3, 4] },
  { id: 'two-five-one', label: 'ii–V–I (major)', mode: 'major', degrees: [1, 4, 0] },
  { id: 'two-five-one-7', label: 'ii7–V7–Imaj7 (major)', mode: 'major', degrees: [1, 4, 0], quality: 'diatonic7' },
  { id: 'aeolian', label: 'i–VI–III–VII (minor)', mode: 'minor', degrees: [0, 5, 2, 6] },
  { id: 'minor-cadence', label: 'i–iv–v–i (minor)', mode: 'minor', degrees: [0, 3, 4, 0] },
];

/** Parses a spelled note such as "E♭", "F#", "Bb" or "C♯♯" into { letter (0–6), accidental }. */
export function parseNote(text) {
  const m = /^([A-Ga-g])((?:♯|#|♭|b|x|𝄪|𝄫)*)$/u.exec(String(text).trim());
  if (!m) throw new RangeError(`Not a note name: ${text}`);
  let accidental = 0;
  for (const ch of m[2]) accidental += ch === '♯' || ch === '#' ? 1 : ch === 'x' || ch === '𝄪' ? 2 : ch === '𝄫' ? -2 : -1;
  return { letter: LETTERS.indexOf(m[1].toUpperCase()), accidental };
}

/** Spells pitch class `pc` on letter index `letter`, e.g. spell(2, 3) → { name: 'E♭' }. */
export function spell(letter, pc) {
  const l = mod(letter, 7);
  let accidental = mod(pc - NATURAL[l], 12);
  if (accidental > 6) accidental -= 12;
  if (Math.abs(accidental) > 2) throw new RangeError('Spelling needs more than two accidentals.');
  return { letter: l, accidental, pc: mod(pc, 12), name: LETTERS[l] + ACCIDENTALS[accidental] };
}

const pcOf = ({ letter, accidental }) => mod(NATURAL[letter] + accidental, 12);

/** A key from a tonic pitch class (0–11) or name, and a mode ('major' | 'minor'). */
export function makeKey(tonic, mode = 'major') {
  if (!MODES[mode]) throw new RangeError(`Unknown mode ${mode}`);
  const t = typeof tonic === 'number' ? parseNote(TONICS[mode][mod(tonic, 12)]) : parseNote(tonic);
  const tonicPc = pcOf(t);
  const scale = MODES[mode].steps.map((step, i) => spell(t.letter + i, tonicPc + step));
  const sharpsFlats = scale.reduce((n, s) => n + s.accidental, 0);
  return { tonic: scale[0].name, tonicPc, mode, scale, sharpsFlats, name: `${scale[0].name} ${mode === 'major' ? 'major' : 'minor'}` };
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

/** Quality of the triad (or seventh chord) stacked in thirds on a scale degree. */
export function diatonicQuality(key, degree, seventh = false) {
  const interval = (k) => mod(key.scale[(degree + k) % 7].pc - key.scale[degree].pc, 12);
  const third = interval(2);
  const fifth = interval(4);
  const triad = third === 4 && fifth === 7 ? 'major' : third === 3 && fifth === 7 ? 'minor' : third === 3 && fifth === 6 ? 'dim' : third === 4 && fifth === 8 ? 'aug' : null;
  if (!seventh) return triad;
  const s = interval(6);
  const table = { major: { 11: 'maj7', 10: '7' }, minor: { 10: 'm7' }, dim: { 10: 'm7b5', 9: 'dim7' } };
  return table[triad]?.[s] ?? null;
}

/** Roman numeral for a degree (0–6) and quality id, e.g. (4, '7') → 'V7', (6, 'dim') → 'vii°'. */
export function romanNumeral(degree, quality) {
  const q = QUALITIES[quality];
  const numeral = q.lower ? ROMAN[degree].toLowerCase() : ROMAN[degree];
  return numeral + q.roman;
}

const ORDINAL = ['root position', '1st inversion', '2nd inversion', '3rd inversion'];

/**
 * Builds one chord.
 * spec: { degree (0–6), quality ('diatonic' | 'diatonic7' | a QUALITIES id), inversion (0–3), octave (1–5), voicing }
 * The root is placed in `octave` by its letter name (octave 4 puts every root between C4 and B4).
 * Inversion k moves the k lowest chord tones up an octave; a ninth always stays above the other tones.
 */
export function buildChord(key, { degree = 0, quality = 'diatonic', inversion = 0, octave = 4, voicing = 'close' } = {}) {
  if (!Number.isInteger(degree) || degree < 0 || degree > 6) throw new RangeError('Degree must be 0 to 6.');
  const qualityId = quality === 'diatonic' ? diatonicQuality(key, degree) : quality === 'diatonic7' ? diatonicQuality(key, degree, true) : quality;
  const q = QUALITIES[qualityId];
  if (!q) throw new RangeError(`Unknown chord quality ${quality}`);
  if (!VOICINGS[voicing]) throw new RangeError(`Unknown voicing ${voicing}`);
  const maxInversion = q.tones.length - 1;
  if (!Number.isInteger(inversion) || inversion < 0 || inversion > maxInversion) throw new RangeError(`A ${q.name} chord has inversions 0 to ${maxInversion}.`);
  const root = key.scale[degree];
  const rootMidi = 12 * (octave + 1) + NATURAL[root.letter] + root.accidental;
  const tone = ([semis, steps], role) => ({ ...spell(root.letter + steps, root.pc + semis), midi: rootMidi + semis, role });
  const basic = q.tones.map((t, i) => tone(t, i));
  for (let i = 0; i < inversion; i++) basic[i].midi += 12;
  basic.sort((a, b) => a.midi - b.midi);
  const top = basic[basic.length - 1].midi;
  const ext = (q.ext ?? []).map((t) => {
    const n = tone(t, 'ext');
    while (n.midi <= top) n.midi += 12;
    return n;
  });
  let notes = [...basic, ...ext];
  if (voicing === 'open') {
    notes = notes.map((n, i) => (i % 2 === 1 ? { ...n, midi: n.midi + 12 } : n));
    // keep any ninth above the chord tones it was stacked on
    const highest = Math.max(...notes.filter((n) => n.role !== 'ext').map((n) => n.midi));
    for (const n of notes) while (n.role === 'ext' && n.midi <= highest) n.midi += 12;
  } else if (voicing === 'bass') {
    notes = [{ ...notes[0], midi: notes[0].midi - 12 }, ...notes];
  }
  notes.sort((a, b) => a.midi - b.midi);
  if (notes.some((n) => n.midi < 0 || n.midi > 127)) throw new RangeError('This voicing goes outside MIDI notes 0–127; choose another octave.');
  notes = notes.map((n) => ({ name: n.name, octaveName: n.name + (Math.floor((n.midi - n.accidental) / 12) - 1), midi: n.midi, pc: n.pc }));
  const bass = basic[0];
  const symbol = root.name + q.symbol + (inversion ? '/' + bass.name : '');
  return {
    degree,
    quality: qualityId,
    qualityName: q.name,
    inversion,
    inversionName: ORDINAL[inversion],
    roman: romanNumeral(degree, qualityId),
    root: root.name,
    bass: bass.name,
    name: `${root.name} ${q.name}`,
    symbol,
    notes,
    midi: notes.map((n) => n.midi),
    // chord tones in stacking order (root, third, fifth, …), without octave
    spelling: [...q.tones, ...(q.ext ?? [])].map(([semis, steps]) => spell(root.letter + steps, root.pc + semis).name),
  };
}

/** ASCII spelling for MIDI text events, which many programs read as Latin-1 or ASCII. */
export const asciiName = (s) => String(s).replace(/♯/g, '#').replace(/♭/g, 'b').replace(/°/g, 'dim').replace(/ø/g, 'hdim').replace(/[–—]/g, '-');

export const TICKS_PER_QUARTER = 480;

/**
 * Exports chords as a format 1 Standard MIDI File, 480 ticks per quarter note.
 * Track 1 (conductor): track name, tempo, 4/4 time signature, key signature, one marker per chord.
 * Track 2: track name, program 0 (Acoustic Grand Piano) on channel 1, then each chord held for its full length.
 * At each chord change every Note Off of the old chord comes before the Note Ons of the next chord at the same tick.
 */
export function chordsToMidi(chords, { key, bpm = 100, beatsPerChord = 4, velocity = 90, title } = {}) {
  if (!chords.length) throw new RangeError('Add at least one chord.');
  if (!Number.isInteger(beatsPerChord) || beatsPerChord < 1 || beatsPerChord > 16) throw new RangeError('Beats per chord must be 1 to 16.');
  if (!Number.isInteger(velocity) || velocity < 1 || velocity > 127) throw new RangeError('Velocity must be 1 to 127.');
  if (!(bpm >= 20 && bpm <= 300)) throw new RangeError('Tempo must be 20 to 300 BPM.');
  const length = beatsPerChord * TICKS_PER_QUARTER;
  const conductor = [
    { tick: 0, bytes: textMeta(0x03, asciiName(title ?? (key ? key.name : 'Chords'))) },
    { tick: 0, bytes: tempoMeta(bpm) },
    { tick: 0, bytes: timeSignatureMeta(4, 4) },
  ];
  if (key && key.sharpsFlats >= -7 && key.sharpsFlats <= 7) conductor.push({ tick: 0, bytes: metaBytes(0x59, [key.sharpsFlats & 0xff, key.mode === 'minor' ? 1 : 0]) });
  const track = [
    { tick: 0, bytes: textMeta(0x03, 'Chords') },
    { tick: 0, bytes: channelBytes('programChange', 0, 0) },
  ];
  chords.forEach((chord, i) => {
    const start = i * length;
    conductor.push({ tick: start, bytes: textMeta(0x06, asciiName(chord.symbol)) });
    for (const note of chord.midi) track.push({ tick: start, bytes: channelBytes('noteOn', 0, note, velocity) });
    for (const note of chord.midi) track.push({ tick: start + length, bytes: channelBytes('noteOff', 0, note, 0) });
  });
  const end = chords.length * length;
  conductor.push({ tick: end, bytes: [0xff, 0x2f, 0x00] });
  return writeSmf({ format: 1, division: TICKS_PER_QUARTER, tracks: [conductor, track] });
}

/** Frequency in Hz for a MIDI note (A4 = 69 = 440 Hz). */
export const frequency = (midi) => 440 * 2 ** ((midi - 69) / 12);
