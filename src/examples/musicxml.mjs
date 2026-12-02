// Converting tick-based notes to MusicXML, shown on /musicxml-basics/.

// #region divisions
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

/** Smallest <divisions> (per quarter note) that makes every tick duration a whole number. */
export function chooseDivisions(ppq, tickDurations) {
  return ppq / tickDurations.reduce(gcd, ppq);
}
// #endregion divisions

// #region pitch
const SHARPS = [['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0], ['F', 1], ['G', 0], ['G', 1], ['A', 0], ['A', 1], ['B', 0]];
const FLATS = [['C', 0], ['D', -1], ['D', 0], ['E', -1], ['E', 0], ['F', 0], ['G', -1], ['G', 0], ['A', -1], ['A', 0], ['B', -1], ['B', 0]];

/** MIDI note to MusicXML <pitch> fields (MIDI 60 = C4). preferFlats spells 61 as D♭ instead of C♯. */
export function midiToPitch(midi, preferFlats = false) {
  const [step, alter] = (preferFlats ? FLATS : SHARPS)[midi % 12];
  return { step, alter, octave: Math.floor(midi / 12) - 1 };
}
// #endregion pitch

// #region note-type
const TYPES = [['whole', 4], ['half', 2], ['quarter', 1], ['eighth', 0.5], ['16th', 0.25], ['32nd', 0.125], ['64th', 0.0625]];

/** Printed note type and dots for a length in quarter notes, or null when it needs ties or a tuplet. */
export function noteType(quarters) {
  for (const [type, base] of TYPES) {
    if (quarters === base) return { type, dots: 0 };
    if (quarters === base * 1.5) return { type, dots: 1 };
    if (quarters === base * 1.75) return { type, dots: 2 };
  }
  return null;
}
// #endregion note-type

// #region note-xml
/** One <note>. MusicXML requires this child order: chord, pitch|rest, duration, tie, voice, type, dot, accidental, notations. */
export function noteXml({ pitch, rest = false, duration, type, dots = 0, chord = false, tie = [], accidental, voice = 1 }) {
  const out = [];
  if (chord) out.push('<chord/>');
  if (rest) out.push('<rest/>');
  else out.push(`<pitch><step>${pitch.step}</step>${pitch.alter ? `<alter>${pitch.alter}</alter>` : ''}<octave>${pitch.octave}</octave></pitch>`);
  out.push(`<duration>${duration}</duration>`);
  for (const t of tie) out.push(`<tie type="${t}"/>`); // affects playback
  out.push(`<voice>${voice}</voice>`);
  if (type) out.push(`<type>${type}</type>`, '<dot/>'.repeat(dots));
  if (accidental) out.push(`<accidental>${accidental}</accidental>`);
  if (tie.length) out.push(`<notations>${tie.map((t) => `<tied type="${t}"/>`).join('')}</notations>`); // drawn tie
  return `<note>${out.join('')}</note>`;
}
// #endregion note-xml

// #region split
/** Splits [start, start + duration) at barlines. Notes get tie markers; all values are ticks. */
export function splitAtBarlines(start, duration, measureTicks) {
  const pieces = [];
  for (let tick = start, left = duration; left > 0; ) {
    const length = Math.min(left, (Math.floor(tick / measureTicks) + 1) * measureTicks - tick);
    pieces.push({ tick, duration: length });
    tick += length;
    left -= length;
  }
  const last = pieces.length - 1;
  return pieces.map((p, i) => ({ ...p, tie: last === 0 ? [] : i === 0 ? ['start'] : i === last ? ['stop'] : ['stop', 'start'] }));
}
// #endregion split

// #region convert
/**
 * One voice of notes { tick, duration, pitch } to a complete score-partwise document.
 * Notes starting on the same tick become a chord (sharing the first note's length);
 * gaps become rests; anything crossing a barline is split and tied.
 */
export function toMusicXml({ notes, ppq, beats = 4, beatType = 4, title = 'Untitled' }) {
  const measureTicks = (ppq * 4 * beats) / beatType;
  const groups = [];
  for (const n of [...notes].sort((a, b) => a.tick - b.tick || a.pitch - b.pitch)) {
    const prev = groups[groups.length - 1];
    if (prev?.tick === n.tick) prev.pitches.push(n.pitch);
    else groups.push({ tick: n.tick, duration: n.duration, pitches: [n.pitch] });
  }
  const timeline = [];
  let cursor = 0;
  groups.forEach((g, i) => {
    if (groups[i + 1]) g.duration = Math.min(g.duration, groups[i + 1].tick - g.tick); // one voice: no overlaps
    if (g.tick > cursor) timeline.push({ tick: cursor, duration: g.tick - cursor, rest: true });
    timeline.push(g);
    cursor = g.tick + g.duration;
  });
  const end = Math.max(1, Math.ceil(cursor / measureTicks)) * measureTicks;
  if (end > cursor) timeline.push({ tick: cursor, duration: end - cursor, rest: true });

  const pieces = timeline.flatMap((e) => splitAtBarlines(e.tick, e.duration, measureTicks).map((p) => ({ ...e, ...p })));
  const divisions = chooseDivisions(ppq, pieces.map((p) => p.duration));
  const measures = [];
  for (const p of pieces) {
    const shape = noteType(p.duration / ppq) ?? {}; // no <type> if it is not a plain or dotted value
    const duration = (p.duration * divisions) / ppq;
    const xml = p.rest
      ? [noteXml({ rest: true, duration, ...shape })]
      : p.pitches.map((m, i) => noteXml({ pitch: midiToPitch(m), duration, ...shape, chord: i > 0, tie: p.tie }));
    (measures[Math.floor(p.tick / measureTicks)] ??= []).push(...xml);
  }
  const attributes = `<attributes><divisions>${divisions}</divisions><key><fifths>0</fifths></key>` +
    `<time><beats>${beats}</beats><beat-type>${beatType}</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>`;
  const body = measures.map((m, i) => `<measure number="${i + 1}">${i === 0 ? attributes : ''}${m.join('')}</measure>`).join('\n');
  const safeTitle = title.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0">
<work><work-title>${safeTitle}</work-title></work>
<part-list><score-part id="P1"><part-name>Music</part-name></score-part></part-list>
<part id="P1">
${body}
</part>
</score-partwise>
`;
}
// #endregion convert
