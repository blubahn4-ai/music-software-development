// Pure chord identification for the chord identifier. No DOM: runs in browsers and in Node tests.
// Given notes (names or MIDI numbers), lists every chord name whose tones match the pitch classes, with the bass note
// deciding the inversion or slash chord. Exact matches come first; matches that omit only the fifth come next.
import { QUALITIES, QUALITY_ORDER, makeKey, spell, parseNote, LETTERS } from './chords-core.mjs';

const NATURAL = [0, 2, 4, 5, 7, 9, 11];
const mod = (n, m) => ((n % m) + m) % m;

/** Extra templates beyond the generator's qualities (identification needs a wider vocabulary). */
const EXTRA = {
  '7sus4': { name: 'dominant seventh suspended fourth', symbol: '7sus4', tones: [[0, 0], [5, 3], [7, 4], [10, 6]] },
  mMaj7: { name: 'minor major seventh', symbol: 'm(maj7)', tones: [[0, 0], [3, 2], [7, 4], [11, 6]] },
  maj9: { name: 'major ninth', symbol: 'maj9', tones: [[0, 0], [4, 2], [7, 4], [11, 6], [14, 8]] },
  m9: { name: 'minor ninth', symbol: 'm9', tones: [[0, 0], [3, 2], [7, 4], [10, 6], [14, 8]] },
  madd9: { name: 'minor added ninth', symbol: 'm(add9)', tones: [[0, 0], [3, 2], [7, 4], [14, 8]] },
  '6/9': { name: 'six-nine', symbol: '6/9', tones: [[0, 0], [4, 2], [7, 4], [9, 5], [14, 8]] },
  '7b9': { name: 'dominant seventh flat ninth', symbol: '7♭9', tones: [[0, 0], [4, 2], [7, 4], [10, 6], [13, 8]] },
  '7#9': { name: 'dominant seventh sharp ninth', symbol: '7♯9', tones: [[0, 0], [4, 2], [7, 4], [10, 6], [15, 8]] },
  '11': { name: 'dominant eleventh', symbol: '11', tones: [[0, 0], [4, 2], [7, 4], [10, 6], [14, 8], [17, 10]] },
  '13': { name: 'dominant thirteenth', symbol: '13', tones: [[0, 0], [4, 2], [7, 4], [10, 6], [14, 8], [21, 12]] },
  '7b5': { name: 'dominant seventh flat fifth', symbol: '7♭5', tones: [[0, 0], [4, 2], [6, 4], [10, 6]] },
  aug7: { name: 'augmented seventh', symbol: '+7', tones: [[0, 0], [4, 2], [8, 4], [10, 6]] },
  power: { name: 'power chord (no third)', symbol: '5', tones: [[0, 0], [7, 4]] },
};

export const TEMPLATES = [
  ...QUALITY_ORDER.map((id) => { const q = QUALITIES[id]; return { id, name: q.name, symbol: q.symbol, tones: [...q.tones, ...(q.ext ?? [])] }; }),
  ...Object.entries(EXTRA).map(([id, q]) => ({ id, ...q })),
];

/** Names the bass by its chord degree (letter steps above the root): only the third, fifth and seventh make an inversion. */
const INVERSIONS = { 0: 'root position', 2: 'first inversion', 4: 'second inversion', 6: 'third inversion' };
const DEGREES = { 1: 'second', 3: 'fourth', 5: 'sixth', 8: 'ninth', 10: 'eleventh', 12: 'thirteenth' };
export const inversionName = (step) => INVERSIONS[step] ?? `${DEGREES[step] ?? 'added tone'} in the bass`;

/** Sharp spelling for a pitch class when nothing better is known. */
const SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

/**
 * Parses free text into notes. Accepts names with optional octave ("C4 Eb4 G#", "Bb"), MIDI numbers ("60 64 67") or a mix.
 * Returns [{ pc, midi|null, name }] in the order given. Names keep the user's spelling.
 */
export function parseNotes(text) {
  const tokens = String(text).replace(/[,;]/g, ' ').trim().split(/\s+/).filter(Boolean);
  return tokens.map((token) => {
    if (/^\d{1,3}$/.test(token)) {
      const midi = Number(token);
      if (midi > 127) throw new RangeError(`${token} is not a MIDI note number (0–127)`);
      return { pc: midi % 12, midi, name: SHARP[midi % 12] };
    }
    const m = /^([A-Ga-g])([#♯b♭x𝄪]*)(-?\d)?$/.exec(token.replace(/is$/, '#').replace(/es$/, 'b'));
    if (!m) throw new SyntaxError(`"${token}" is not a note name or MIDI number`);
    const letterText = m[1].toUpperCase() + m[2].replace(/#/g, '♯').replace(/b/g, '♭').replace(/x|𝄪/g, '♯♯');
    const { letter, accidental } = parseNote(letterText);
    const pc = mod(NATURAL[letter] + accidental, 12);
    const midi = m[3] !== undefined ? (Number(m[3]) + 1) * 12 + NATURAL[letter] + accidental : null;
    if (midi !== null && (midi < 0 || midi > 127)) throw new RangeError(`${token} is outside the MIDI range`);
    return { pc, midi, name: letterText };
  });
}

/** Spells a chord tone from its root: [semitones, letter steps] → name, using the chord-generator speller. */
function toneName(rootLetter, rootPc, [semis, steps]) {
  return spell(mod(rootLetter + steps, 7), mod(rootPc + semis, 12)).name;
}

/**
 * Identifies chords for a note list. The lowest note (lowest MIDI number if octaves are given, otherwise the first note typed)
 * is the bass. Returns candidates sorted by quality of match:
 * { symbol, name, root, bass, inversion, exact, missing: [tone names], tones: [spelled chord tones] }.
 */
export function identify(notes) {
  if (!notes.length) return [];
  const pcs = [...new Set(notes.map((n) => n.pc))];
  const withMidi = notes.filter((n) => n.midi !== null);
  const bassNote = withMidi.length === notes.length ? withMidi.reduce((a, b) => (b.midi < a.midi ? b : a)) : notes[0];
  const results = [];
  for (const rootPc of pcs) {
    const given = notes.find((n) => n.pc === rootPc);
    const { letter: rootLetter } = parseNote(given.name);
    for (const t of TEMPLATES) {
      const tonePcs = t.tones.map(([s]) => mod(rootPc + s, 12));
      if (pcs.some((pc) => !tonePcs.includes(pc))) continue;               // a played note is not in the chord
      const missing = t.tones.filter(([s]) => !pcs.includes(mod(rootPc + s, 12)));
      const onlyFifthMissing = missing.length === 1 && missing[0][0] === 7 && t.tones.length >= 4;
      if (missing.length && !onlyFifthMissing) continue;
      if (t.tones.length > pcs.length + 1) continue;
      const rootName = given.name.replace(/-?\d+$/, '');
      const tones = t.tones.map((tone) => toneName(rootLetter, rootPc, tone));
      const bassIndex = t.tones.findIndex(([s]) => mod(rootPc + s, 12) === bassNote.pc);
      const bassName = tones[bassIndex];
      const inversion = inversionName(t.tones[bassIndex][1]);
      results.push({
        id: t.id, symbol: rootName + t.symbol + (bassIndex === 0 ? '' : '/' + bassName), name: rootName + ' ' + t.name,
        root: rootName, bass: bassName, inversion, exact: missing.length === 0, missing: missing.map((tone) => toneName(rootLetter, rootPc, tone)), tones,
      });
    }
  }
  const score = (r) => (r.exact ? 0 : 10) + (r.inversion === 'root position' ? 0 : 1) + (r.tones.length - pcs.length) * 0.1 + (r.id === 'power' ? 0.5 : 0);
  return results.sort((a, b) => score(a) - score(b) || a.symbol.localeCompare(b.symbol));
}

/** Convenience: text in, results out. */
export const identifyText = (text) => identify(parseNotes(text));

export { LETTERS, makeKey };
