// Pure transposition logic for the MIDI transposer. No DOM: runs in browsers and in Node tests.
import { noteName, parseSmf, rewriteSmf, writableFormat } from '../lib/smf.mjs';

const MAJOR_KEYS = ['C♭', 'G♭', 'D♭', 'A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯'];
const MINOR_KEYS = ['A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯', 'G♯', 'D♯', 'A♯'];
const DRUM_CHANNEL = 9; // MIDI channel 10, counted from 0
const mod12 = (n) => ((n % 12) + 12) % 12;

/** Key name for a key signature: sharps/flats count (−7…7) and the minor flag. */
export function keyName(sharpsFlats, minor) {
  if (!Number.isInteger(sharpsFlats) || sharpsFlats < -7 || sharpsFlats > 7) return null;
  return (minor ? MINOR_KEYS : MAJOR_KEYS)[sharpsFlats + 7] + (minor ? ' minor' : ' major');
}

/**
 * Transposes a key signature. Keeps major/minor and picks the spelling with the fewest sharps or flats.
 * When two spellings tie (six sharps or six flats, e.g. F♯ / G♭ major), it keeps the accidental type of the
 * original key, or for a key with none, uses sharps when moving up and flats when moving down.
 * A whole number of octaves returns the key unchanged.
 */
export function transposeKeySignature(sharpsFlats, minor, semitones) {
  if (!Number.isInteger(sharpsFlats) || sharpsFlats < -7 || sharpsFlats > 7) throw new RangeError('Key signature must have −7 to 7 sharps or flats.');
  if (mod12(semitones) === 0) return { sharpsFlats, minor };
  const offset = minor ? 9 : 0; // the relative minor's tonic is a major sixth above the major tonic
  const tonic = mod12(sharpsFlats * 7 + offset + semitones);
  const candidates = [];
  for (let sf = -7; sf <= 7; sf++) if (mod12(sf * 7 + offset) === tonic) candidates.push(sf);
  const preferSharps = sharpsFlats !== 0 ? sharpsFlats > 0 : semitones > 0;
  candidates.sort((a, b) => Math.abs(a) - Math.abs(b) || (preferSharps ? b - a : a - b));
  return { sharpsFlats: candidates[0], minor };
}

/** Output file name: <name without extension>-transposed-<+N|-N>.mid */
export function transposedFileName(name, semitones) {
  const base = String(name || 'midi-file').replace(/\.(midi?|kar|rmi|smf)$/i, '') || 'midi-file';
  return `${base}-transposed-${semitones >= 0 ? '+' : ''}${semitones}.mid`;
}

const NOTE_TYPES = new Set(['noteOn', 'noteOff', 'polyAftertouch']);

/**
 * Transposes every Note On, Note Off and polyphonic aftertouch event.
 * options:
 *   semitones   integer, −127…127 (the page offers −24…+24)
 *   skipDrums   leave channel 10 (General MIDI percussion) untouched (default true)
 *   outOfRange  'octave': move notes outside 0–127 back into range by whole octaves (default); 'drop': remove them
 *   keySignatures  rewrite key signature meta events (default true)
 * Because each event's new pitch depends only on its channel and original pitch, every Note Off and
 * aftertouch event follows its Note On, including when notes are moved by octaves or dropped.
 * Returns { bytes, report, smf }. Every other event keeps its bytes, tick and order.
 */
export function transposeSmf(input, { semitones = 0, skipDrums = true, outOfRange = 'octave', keySignatures = true } = {}) {
  if (!Number.isInteger(semitones) || semitones < -127 || semitones > 127) throw new RangeError('Semitones must be a whole number from −127 to 127.');
  if (!['octave', 'drop'].includes(outOfRange)) throw new RangeError('outOfRange must be "octave" or "drop".');
  const smf = parseSmf(input);
  const report = {
    semitones,
    format: writableFormat(smf),
    trackCount: smf.tracks.length,
    division: smf.division,
    notesTransposed: 0,
    notesMovedByOctave: 0,
    notesDropped: 0,
    drumNotesSkipped: 0,
    noteEventsChanged: 0,
    eventsDropped: 0,
    overlaps: 0,
    keyChanges: [],
    before: null,
    after: null,
    warnings: [...smf.warnings],
  };
  const widen = (range, note) => (range ? { low: Math.min(range.low, note), high: Math.max(range.high, note) } : { low: note, high: note });
  const mapNote = (note) => {
    let n = note + semitones;
    if (n >= 0 && n <= 127) return { note: n, moved: false };
    if (outOfRange === 'drop') return null;
    while (n > 127) n -= 12;
    while (n < 0) n += 12;
    return { note: n, moved: true };
  };

  const trackOf = new Map();
  smf.tracks.forEach((t, i) => t.events.forEach((e) => trackOf.set(e, i)));
  let trackIndex = -1;
  let sounding = new Map(); // per track: channel*128 + output pitch -> list of original pitches still sounding
  const bytes = rewriteSmf(smf, (e) => {
    if (trackOf.get(e) !== trackIndex) {
      trackIndex = trackOf.get(e);
      sounding = new Map();
    }
    if (e.kind === 'channel' && NOTE_TYPES.has(e.type)) {
      const isStart = e.type === 'noteOn' && e.velocity > 0;
      const isEnd = e.type === 'noteOff' || (e.type === 'noteOn' && e.velocity === 0);
      if (skipDrums && e.channel === DRUM_CHANNEL) {
        if (isStart) report.drumNotesSkipped += 1;
        return e;
      }
      const mapped = mapNote(e.note);
      if (isStart) {
        report.before = widen(report.before, e.note);
        if (!mapped) report.notesDropped += 1;
        else {
          report.notesTransposed += 1;
          if (mapped.moved) report.notesMovedByOctave += 1;
          report.after = widen(report.after, mapped.note);
        }
      }
      if (!mapped) {
        report.eventsDropped += 1;
        return null;
      }
      const key = e.channel * 128 + mapped.note;
      if (isStart) {
        const list = sounding.get(key) ?? [];
        if (list.some((original) => original !== e.note)) report.overlaps += 1;
        list.push(e.note);
        sounding.set(key, list);
      } else if (isEnd) {
        const list = sounding.get(key);
        const i = list ? list.indexOf(e.note) : -1;
        if (i >= 0) list.splice(i, 1);
      }
      if (mapped.note !== e.note) report.noteEventsChanged += 1;
      return { ...e, note: mapped.note, data: [mapped.note, e.data[1]] };
    }
    if (keySignatures && e.kind === 'meta' && e.metaType === 0x59 && e.data.length === 2) {
      const sf = e.data[0] > 127 ? e.data[0] - 256 : e.data[0];
      const minor = e.data[1] === 1;
      if (sf < -7 || sf > 7 || e.data[1] > 1) {
        report.warnings.push(`Track ${trackIndex + 1}: a key signature at tick ${e.tick} is not valid, so it was left unchanged.`);
        return e;
      }
      const next = transposeKeySignature(sf, minor, semitones);
      report.keyChanges.push({ track: trackIndex, tick: e.tick, from: keyName(sf, minor), to: keyName(next.sharpsFlats, minor) });
      return { ...e, data: Uint8Array.of(next.sharpsFlats & 0xff, e.data[1]), sharpsFlats: next.sharpsFlats };
    }
    return e;
  });
  return { bytes, report, smf };
}

/** "C2 (36) – G6 (91)" style text for a { low, high } range, or "none". */
export function rangeText(range) {
  return range ? `${noteName(range.low)} (${range.low}) – ${noteName(range.high)} (${range.high})` : 'none';
}
