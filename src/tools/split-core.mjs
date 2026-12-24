// MIDI track and channel splitter. No DOM: runs in browsers and in Node tests.
// Every exported part keeps the song's timing: the tempo map, time and key signatures, markers and SysEx are copied
// into a conductor track, so each file plays at the right speed on its own.
import { parseSmf, eventBytes, writeSmf, textMeta, lastTickOf, singlePattern, GM_PROGRAMS } from '../lib/smf.mjs';
import { writeStoredZip } from '../lib/zip.mjs';

const isEnd = (e) => e.kind === 'meta' && e.metaType === 0x2f;
const isName = (e) => e.kind === 'meta' && e.metaType === 0x03;
/** Meta events that describe the whole song rather than one part. */
const GLOBAL_META = new Set([0x51, 0x54, 0x58, 0x59, 0x06, 0x02, 0x01]);

/** The parts a file can be split into. by: 'track' | 'channel'. */
export function listParts(smf, by = 'track') {
  if (by === 'track') {
    return smf.tracks.map((t, i) => {
      const notes = t.events.filter((e) => e.type === 'noteOn' && e.velocity > 0).length;
      const channels = [...new Set(t.events.filter((e) => e.kind === 'channel').map((e) => e.channel))].sort((a, b) => a - b);
      const name = t.events.find(isName)?.text?.trim();
      return { key: `t${i}`, by, index: i, label: `Track ${i + 1}${name ? `: ${name}` : ''}`, name: name || `Track ${i + 1}`, notes, channels };
    }).filter((p) => p.notes > 0 || p.channels.length > 0);
  }
  const map = new Map();
  for (const t of smf.tracks) for (const e of t.events) {
    if (e.kind !== 'channel') continue;
    const p = map.get(e.channel) ?? { key: `c${e.channel}`, by, index: e.channel, notes: 0, program: undefined };
    if (e.type === 'noteOn' && e.velocity > 0) p.notes++;
    if (e.type === 'programChange' && p.program === undefined) p.program = e.program;
    map.set(e.channel, p);
  }
  return [...map.values()].sort((a, b) => a.index - b.index).map((p) => {
    const instrument = p.index === 9 ? 'Drums' : p.program !== undefined ? GM_PROGRAMS[p.program] : 'no program change';
    return { ...p, channels: [p.index], label: `Channel ${p.index + 1} (${instrument})`, name: `Channel ${p.index + 1} ${instrument}` };
  });
}

/** One part as a format 1 file: a conductor track with the song-wide events, then the part. */
export function extractPart(smf, part) {
  if (smf.format === 2) throw new RangeError('Format 2 files hold independent patterns; each track is already a separate song.');
  const last = lastTickOf(smf);
  const conductor = [];
  const body = [];
  smf.tracks.forEach((t, i) => {
    for (const e of t.events) {
      if (isEnd(e) || isName(e)) continue;
      const global = e.kind === 'sysex' || (e.kind === 'meta' && GLOBAL_META.has(e.metaType));
      if (global) conductor.push({ tick: e.tick, bytes: eventBytes(e), i });
      else if (part.by === 'track' ? i === part.index : e.kind === 'channel' && e.channel === part.index) body.push({ tick: e.tick, bytes: eventBytes(e), i });
    }
  });
  const order = (list) => list.sort((a, b) => a.tick - b.tick || a.i - b.i).map(({ tick, bytes }) => ({ tick, bytes }));
  const song = smf.tracks[0]?.events.find(isName)?.text?.trim();
  return writeSmf({
    format: 1,
    division: smf.division,
    tracks: [
      [...(song ? [{ tick: 0, bytes: textMeta(0x03, song) }] : []), ...order(conductor), { tick: last, bytes: [0xff, 0x2f, 0x00] }],
      [{ tick: 0, bytes: textMeta(0x03, part.name) }, ...order(body), { tick: last, bytes: [0xff, 0x2f, 0x00] }],
    ],
  });
}

/** Safe file name for a part: "song-02-bass.mid". */
export function partFileName(base, part) {
  const stem = (base || 'song').replace(/\.(mid|midi|kar|rmi)$/i, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'song';
  const label = part.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'part';
  return `${stem}-${String(part.index + 1).padStart(2, '0')}-${label}.mid`;
}

/** Splits bytes into parts. Returns { parts: [{ ...part, file, bytes }], zip }. */
export function splitMidi(input, { by = 'track', baseName = 'song', keys } = {}) {
  const smf = parseSmf(input);
  const chosen = listParts(smf, by).filter((p) => !keys || keys.includes(p.key));
  if (!chosen.length) throw new RangeError(by === 'track' ? 'No track in this file has notes or channel messages.' : 'This file has no channel messages to split.');
  const parts = chosen.map((p) => ({ ...p, file: partFileName(baseName, p), bytes: extractPart(smf, p) }));
  return { parts, zip: writeStoredZip(parts.map((p) => [p.file, p.bytes])) };
}

/**
 * Saves every pattern of a format 2 file as its own format 0 file, event for event, so programs that do not read
 * format 2 can open them. Returns { parts, zip }.
 */
export function splitPatterns(input, { baseName = 'song' } = {}) {
  const smf = parseSmf(input);
  if (smf.format !== 2) throw new RangeError('Only format 2 files hold separate patterns.');
  const parts = smf.tracks.map((t, index) => {
    const [found] = listParts(singlePattern(smf, index), 'track');
    const title = t.events.find(isName)?.text?.trim();
    const part = { key: `p${index}`, by: 'pattern', index, name: title || 'pattern', label: `Pattern ${index + 1}${title ? `: ${title}` : ''}`, notes: found?.notes ?? 0, channels: found?.channels ?? [] };
    const bytes = writeSmf({ format: 0, division: smf.division, tracks: [t.events.map((e) => ({ tick: e.tick, bytes: eventBytes(e) }))] });
    return { ...part, file: partFileName(baseName, part), bytes };
  });
  return { parts, zip: writeStoredZip(parts.map((p) => [p.file, p.bytes])) };
}
