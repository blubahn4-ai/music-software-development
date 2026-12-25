// Turns the bytes of a MIDI file into a song ready to play, draw or render: notes with times, parts, bars and tempo.
// DOM-free and shared by the MIDI player, MIDI to WAV and the printable piano roll.
import { GM_PROGRAMS, extractNotes, parseSmf, singlePattern, tempoMap } from '../lib/smf.mjs';
import { barStartTicks, timeSignatures } from './midi-file-common.mjs';
import { DRUM_CHANNEL, applyPlayback, buildCoverIndex, buildParts } from './player-core.mjs';

/** The pitch range to draw: the used range plus `margin` semitones each side, at least `minRows` rows, within 0–127. */
export function pitchRange(notes, margin = 2, minRows = 24) {
  if (!notes.length) return { low: 48, high: 71 };
  let low = 127;
  let high = 0;
  for (const n of notes) {
    if (n.pitch < low) low = n.pitch;
    if (n.pitch > high) high = n.pitch;
  }
  low = Math.max(0, low - margin);
  high = Math.min(127, high + margin);
  while (high - low + 1 < minRows && (low > 0 || high < 127)) {
    if (low > 0) low--;
    if (high - low + 1 < minRows && high < 127) high++;
  }
  return { low, high };
}

/**
 * Parses bytes and prepares everything the player needs. Damaged files are read as far as possible (`damage` says
 * what was wrong); SmfError is thrown only when nothing is readable. The tracks of a format 2 file are independent
 * patterns that must not sound together, so one is prepared at a time: `pattern` (0-based) of `patternCount`.
 * `file` is the whole parsed file and `smf` the part that was prepared.
 */
export function prepareSong(bytes, { pattern = 0 } = {}) {
  const file = parseSmf(bytes, { recover: true });
  const patternCount = file.format === 2 ? file.tracks.length : 1;
  const chosen = Math.max(0, Math.min(pattern, patternCount - 1));
  const smf = patternCount > 1 ? singlePattern(file, chosen) : file;
  const map = tempoMap(smf);
  const notes = extractNotes(smf, map);
  const { pedalled } = applyPlayback(smf, notes, map);
  const parts = buildParts(smf, notes);
  const indexOf = new Map(parts.map((p) => [p.key, p.index]));
  let lastTick = 0;
  for (const t of smf.tracks) if (t.events.length && t.events[t.events.length - 1].tick > lastTick) lastTick = t.events[t.events.length - 1].tick;
  let maxNoteDuration = 0;
  let lastEnd = 0;
  let lastSound = 0;
  let lowestNote = 127;
  let highestNote = 0;
  const channels = new Map();
  for (const n of notes) {
    n.partIndex = indexOf.get(n.part);
    if (n.end - n.start > maxNoteDuration) maxNoteDuration = n.end - n.start;
    if (n.end > lastEnd) lastEnd = n.end;
    if (n.soundEnd > lastSound) lastSound = n.soundEnd;
    if (n.pitch < lowestNote) lowestNote = n.pitch;
    if (n.pitch > highestNote) highestNote = n.pitch;
    const c = channels.get(n.channel) ?? { channel: n.channel, notes: 0, programs: new Set() };
    c.notes += 1;
    c.programs.add(n.program);
    channels.set(n.channel, c);
  }
  const duration = Math.max(map.ticksToSeconds(lastTick), lastEnd);
  const bars =
    smf.division.type === 'ppq'
      ? barStartTicks(timeSignatures(smf), smf.division.ticksPerQuarter, lastTick).map((b) => ({ bar: b.bar, time: map.ticksToSeconds(b.tick) }))
      : [];
  return {
    file,
    smf,
    pattern: chosen,
    damage: file.damage,
    patternCount,
    notes,
    duration,
    soundDuration: Math.max(duration, lastSound),
    maxNoteDuration,
    pedalled,
    bars,
    parts,
    cover: buildCoverIndex(notes, (n) => n.end),
    soundCover: buildCoverIndex(notes, (n) => n.soundEnd),
    tempos: map.changes,
    channels: [...channels.values()].sort((a, b) => a.channel - b.channel).map((c) => ({ ...c, programs: [...c.programs] })),
    lowestNote,
    highestNote,
    ...pitchRange(notes),
  };
}

export function channelName(c) {
  if (c.channel === DRUM_CHANNEL) return 'Channel 10 · percussion';
  const names = c.programs.map((p) => GM_PROGRAMS[p]);
  return `Channel ${c.channel + 1} · ${names[0]}${names.length > 1 ? ` + ${names.length - 1} more` : ''}`;
}
