// MusicXML measure-duration checker. No DOM: runs in browsers and in Node tests.
// Reads an uncompressed score-partwise file, follows each measure's time cursor the way notation programs do
// (note durations, chords, grace notes, <backup>, <forward>, voices and staves) and compares the measure's length
// with its time signature. Read-only: it reports, it never changes the file.
import { parseXml, child, children, childText, XmlError } from '../lib/xml.mjs';

export const MAX_BYTES = 10 * 1024 * 1024;

// #region fractions
// Lengths are exact fractions of a quarter note, so triplets and odd divisions never produce rounding errors.
const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
export const frac = (n, d = 1) => {
  if (!Number.isFinite(n) || !Number.isFinite(d) || d === 0) return { n: 0, d: 1 };
  const g = gcd(n, d) || 1;
  const s = d < 0 ? -1 : 1;
  return { n: (s * n) / g, d: (s * d) / g };
};
const add = (a, b) => frac(a.n * b.d + b.n * a.d, a.d * b.d);
const sub = (a, b) => frac(a.n * b.d - b.n * a.d, a.d * b.d);
const cmp = (a, b) => a.n * b.d - b.n * a.d;
const max = (a, b) => (cmp(a, b) >= 0 ? a : b);
export const toNumber = (f) => f.n / f.d;
const ZERO = frac(0);
const cap = (t) => t[0].toUpperCase() + t.slice(1);
// #endregion fractions

// #region describe
const NAMED = [[4, 1, 'a whole note'], [3, 1, 'a dotted half note'], [2, 1, 'a half note'], [3, 2, 'a dotted quarter note'], [1, 1, 'a quarter note'],
  [3, 4, 'a dotted eighth note'], [1, 2, 'an eighth note'], [3, 8, 'a dotted sixteenth note'], [1, 4, 'a sixteenth note'], [1, 3, 'a triplet eighth note'],
  [1, 6, 'a triplet sixteenth note'], [1, 8, 'a 32nd note'], [1, 16, 'a 64th note']];

/** A difference in words: "an eighth note", "a quarter note", or "5/3 quarter notes" when there is no single note value. */
export function describeLength(f) {
  const named = NAMED.find(([n, d]) => n === f.n && d === f.d);
  return named ? named[2] : `${quarters(f)} quarter note${f.n === f.d ? '' : 's'}`;
}
/** A measure length in quarter notes: "4", "9/2". */
export const quarters = (f) => (f.d === 1 ? String(f.n) : f.n > f.d ? `${Math.floor(f.n / f.d)} ${f.n % f.d}/${f.d}` : `${f.n}/${f.d}`);

const PITCH = (note) => {
  const p = child(note, 'pitch');
  if (p) {
    const alter = Number(childText(p, 'alter') || 0);
    return `${childText(p, 'step')}${alter > 0 ? '♯'.repeat(alter) : alter < 0 ? '♭'.repeat(-alter) : ''}${childText(p, 'octave')}`;
  }
  if (child(note, 'rest')) return 'rest';
  const u = child(note, 'unpitched');
  return u ? `unpitched ${childText(u, 'display-step') ?? ''}${childText(u, 'display-octave') ?? ''}` : 'note';
};

/** Line and column of a character offset, for error messages. */
export function lineColumn(text, offset) {
  const before = text.slice(0, offset);
  const line = before.split('\n').length;
  return { line, column: offset - before.lastIndexOf('\n') };
}
// #endregion describe

// #region check
/**
 * Checks every measure of every part.
 * Returns { ok, title, parts: [{ id, name, measures }], measuresChecked, findings, notes } where each finding is
 * { severity: 'error' | 'warning' | 'info', part, partName, measure, index, voice, staff, timeSignature, expected, actual, difference,
 *   direction: 'over' | 'under' | null, message, lastNote }.
 * Lengths are { n, d } fractions of a quarter note. Throws MeasureCheckError for files it cannot read.
 */
export function checkMeasures(text) {
  if (typeof text !== 'string') throw new MeasureCheckError('Expected the text of a MusicXML file.');
  if (text.length > MAX_BYTES) throw new MeasureCheckError(`The file is larger than ${MAX_BYTES / 1024 / 1024} MB, so it was not checked.`);
  let root;
  try {
    root = parseXml(text);
  } catch (error) {
    if (error instanceof XmlError) {
      const where = error.offset === undefined ? '' : (({ line, column }) => ` on line ${line}, column ${column}`)(lineColumn(text, error.offset));
      const unclosed = error.message.match(/^End tag <\/([^>]+)> does not match <([^>]*)>/);
      const detail = unclosed ? `</${unclosed[1]}> was found while <${unclosed[2]}> was still open; a </${unclosed[2]}> is probably missing above this line` : error.message.replace(/ \(at character \d+\)$/, '');
      throw new MeasureCheckError(`The file is not well-formed XML${where}: ${detail}. Fix this first; notation programs cannot read it either.`);
    }
    throw error;
  }
  if (root.name === 'score-timewise') throw new MeasureCheckError('This is a timewise MusicXML file, which this checker does not read. Re-export it from your notation program; current programs write partwise files.');
  if (root.name !== 'score-partwise') throw new MeasureCheckError(`Not a MusicXML score: the root element is <${root.name}>, not <score-partwise>.`);

  const names = new Map(children(child(root, 'part-list'), 'score-part').map((sp) => [sp.attrs.id, childText(sp, 'part-name') || sp.attrs.id]));
  const parts = children(root, 'part');
  if (!parts.length) throw new MeasureCheckError('The score has no <part> elements, so there are no measures to check.');
  const findings = [];
  const notes = new Set();
  const summary = [];
  let measuresChecked = 0;

  for (const part of parts) {
    const partId = part.attrs.id ?? '?';
    const partName = names.get(partId) ?? partId;
    let divisions = null, time = null, timeText = '', senzaMisura = false;
    const measures = children(part, 'measure');
    summary.push({ id: partId, name: partName, measures: measures.length });
    measures.forEach((measure, i) => {
      const number = measure.attrs.number ?? String(i + 1);
      const at = { part: partId, partName, measure: number, index: i + 1 };
      let cursor = ZERO, longest = ZERO;
      const voiceEnd = new Map(); // "staff/voice" -> furthest position written by that voice
      const lastNote = new Map();
      let lastStart = ZERO;
      let missingDivisions = false;
      const length = (el) => {
        const d = Number(childText(el, 'duration'));
        if (!divisions) { missingDivisions = true; return ZERO; }
        return Number.isFinite(d) && d >= 0 ? frac(Math.round(d * 1e6), Math.round(divisions * 1e6)) : ZERO;
      };
      for (const el of measure.children) {
        if (el.name === 'attributes') {
          const d = Number(childText(el, 'divisions'));
          if (d > 0) divisions = d;
          const t = child(el, 'time');
          if (t) {
            senzaMisura = !!child(t, 'senza-misura');
            const beats = children(t, 'beats').map((b) => b.text.trim());
            const types = children(t, 'beat-type').map((b) => Number(b.text.trim()));
            // Compound signatures such as 3+2/8, or several beats/beat-type pairs (2/4+3/8), are added together.
            let total = ZERO;
            beats.forEach((b, k) => { const sum = b.split('+').reduce((s, x) => s + Number(x), 0); if (types[k] > 0) total = add(total, frac(sum * 4, types[k])); });
            if (!senzaMisura && cmp(total, ZERO) > 0) { time = total; timeText = beats.map((b, k) => `${b}/${types[k]}`).join(' + '); }
          }
        } else if (el.name === 'note') {
          if (child(el, 'grace')) continue; // grace notes take no time
          const voice = childText(el, 'voice') || '1';
          const staff = childText(el, 'staff') || '1';
          const dur = length(el);
          const start = child(el, 'chord') ? lastStart : cursor;
          if (!child(el, 'chord')) { lastStart = cursor; cursor = add(cursor, dur); }
          const end = add(start, dur);
          const key = `${staff}/${voice}`;
          voiceEnd.set(key, max(voiceEnd.get(key) ?? ZERO, end));
          lastNote.set(key, `${PITCH(el)}, duration ${childText(el, 'duration') ?? '?'}`);
          longest = max(longest, cursor);
        } else if (el.name === 'backup') {
          cursor = sub(cursor, length(el));
          if (cmp(cursor, ZERO) < 0) {
            findings.push({ ...at, severity: 'error', voice: null, staff: null, expected: time, actual: null, difference: null, direction: null,
              message: `A <backup> moves ${describeLength(sub(ZERO, cursor))} before the start of the measure.`, lastNote: null });
            cursor = ZERO;
          }
        } else if (el.name === 'forward') {
          const voice = childText(el, 'voice');
          cursor = add(cursor, length(el));
          if (voice) { const key = `${childText(el, 'staff') || '1'}/${voice}`; voiceEnd.set(key, max(voiceEnd.get(key) ?? ZERO, cursor)); }
          longest = max(longest, cursor);
        }
      }
      measuresChecked++;
      if (missingDivisions) {
        findings.push({ ...at, severity: 'error', voice: null, staff: null, expected: time, actual: null, difference: null, direction: null,
          message: 'Notes have durations but no <divisions> has been set yet, so their length is unknown.', lastNote: null });
        return;
      }
      if (senzaMisura || !time) {
        if (!time && !senzaMisura) notes.add(`Part ${partName}: no time signature before measure ${number}, so its measures were not compared with one.`);
        if (senzaMisura) notes.add(`Part ${partName}: measures in senza-misura (unmetered) time are not compared with a length.`);
        return;
      }
      const implicit = measure.attrs.implicit === 'yes';
      const diff = sub(longest, time);
      const lastKey = [...voiceEnd.entries()].sort((a, b) => cmp(b[1], a[1]))[0]?.[0];
      if (cmp(diff, ZERO) !== 0) {
        const over = cmp(diff, ZERO) > 0;
        const amount = over ? diff : sub(ZERO, diff);
        const isPickup = !over && implicit;
        const lastMeasure = i === measures.length - 1;
        findings.push({
          ...at, timeSignature: timeText, severity: isPickup ? 'info' : over ? 'error' : 'warning', voice: null, staff: null,
          expected: time, actual: longest, difference: amount, direction: over ? 'over' : 'under',
          message: over
            ? `${cap(describeLength(amount))} too long: the measure holds ${quarters(longest)} quarter notes but ${timeText} allows ${quarters(time)}.`
            : isPickup
              ? `Pickup measure (implicit="yes") with ${quarters(longest)} of the ${quarters(time)} quarter notes in ${timeText}. This is allowed.`
              : `${cap(describeLength(amount))} too short: the measure holds ${quarters(longest)} quarter notes but ${timeText} needs ${quarters(time)}.` +
                (i === 0 ? ' If this is a pickup, mark the measure implicit="yes".' : lastMeasure ? ' A short last measure is normal only when it completes a pickup.' : ''),
          lastNote: lastKey ? lastNote.get(lastKey) : null,
        });
      }
      // Voices that stop early inside a measure that is otherwise the right length.
      // Compare voices with the full measure, or with the longest voice when the measure itself is short.
      const target = implicit || cmp(longest, time) < 0 ? longest : time;
      for (const [key, end] of voiceEnd) {
        const short = sub(target, end);
        if (cmp(short, ZERO) > 0 && cmp(longest, ZERO) > 0 && voiceEnd.size > 1) {
          const [staff, voice] = key.split('/');
          findings.push({
            ...at, timeSignature: timeText, severity: 'warning', voice, staff, expected: target, actual: end, difference: short, direction: 'under',
            message: `Voice ${voice}${staff !== '1' ? ` on staff ${staff}` : ''} stops ${describeLength(short)} before the end of the measure. Many programs fill the gap with an invisible or extra rest.`,
            lastNote: lastNote.get(key),
          });
        }
      }
    });
  }
  const order = { error: 0, warning: 1, info: 2 };
  findings.sort((a, b) => a.part.localeCompare(b.part) || a.index - b.index || order[a.severity] - order[b.severity]);
  return {
    ok: !findings.some((f) => f.severity !== 'info'),
    title: childText(child(root, 'work'), 'work-title') || childText(root, 'movement-title') || '',
    parts: summary, measuresChecked, findings, notes: [...notes],
  };
}

export class MeasureCheckError extends Error {
  constructor(message) { super(message); this.name = 'MeasureCheckError'; }
}
// #endregion check
