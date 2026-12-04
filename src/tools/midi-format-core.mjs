// Converts Standard MIDI Files between format 0 (one track) and format 1 (several tracks). No DOM.
import { parseSmf, eventBytes, textMeta, GM_PROGRAMS } from '../lib/smf.mjs';
import { writeSmf } from '../lib/smf.mjs';

const isEnd = (e) => e.kind === 'meta' && e.metaType === 0x2f;
const isName = (e) => e.kind === 'meta' && e.metaType === 0x03;

// #region to-format-0
/**
 * Merges every track into one, keeping each event's absolute tick. Events at the same tick keep track order,
 * so tempo and time signatures (track 1) come before notes. Only the first track's name is kept;
 * later track names would otherwise all claim to name the single track.
 */
export function toFormat0(smf) {
  if (smf.format === 2) throw new RangeError('Format 2 files hold separate patterns that do not play together, so they cannot be merged into format 0.');
  const merged = [];
  smf.tracks.forEach((track, t) => {
    for (const e of track.events) {
      if (isEnd(e) || (isName(e) && t > 0) || (e.kind === 'meta' && e.metaType === 0x00)) continue;
      merged.push({ tick: e.tick, bytes: eventBytes(e), track: t });
    }
  });
  const last = Math.max(0, ...smf.tracks.flatMap((track) => track.events.map((e) => e.tick)));
  merged.sort((a, b) => a.tick - b.tick || a.track - b.track);
  return writeSmf({ format: 0, division: smf.division, tracks: [[...merged, { tick: last, bytes: [0xff, 0x2f, 0x00] }]] });
}
// #endregion to-format-0

// #region to-format-1
/**
 * Splits a file into a conductor track (tempo, time and key signatures, markers, SysEx) plus one track per
 * MIDI channel, named after the channel and its first General MIDI program.
 */
export function toFormat1(smf) {
  if (smf.format === 2) throw new RangeError('Format 2 files hold separate patterns; play them one after another instead of converting.');
  const events = smf.tracks.flatMap((track, t) => track.events.map((e) => ({ e, t })));
  const conductor = [];
  const channels = new Map();
  let title = null;
  for (const { e, t } of events) {
    if (isEnd(e) || (e.kind === 'meta' && (e.metaType === 0x00 || e.metaType === 0x20 || e.metaType === 0x21))) continue;
    if (isName(e)) { if (t === 0 && title === null) title = e; continue; }
    if (e.kind === 'channel') {
      if (!channels.has(e.channel)) channels.set(e.channel, []);
      channels.get(e.channel).push(e);
    } else conductor.push(e);
  }
  const last = Math.max(0, ...events.map(({ e }) => e.tick));
  const order = (list) => list.map((e, i) => ({ e, i })).sort((a, b) => a.e.tick - b.e.tick || a.i - b.i).map(({ e }) => ({ tick: e.tick, bytes: eventBytes(e) }));
  const tracks = [[...(title ? [{ tick: 0, bytes: eventBytes(title) }] : []), ...order(conductor), { tick: last, bytes: [0xff, 0x2f, 0x00] }]];
  for (const [channel, list] of [...channels.entries()].sort(([a], [b]) => a - b)) {
    const program = list.find((e) => e.type === 'programChange')?.program;
    const label = `Channel ${channel + 1}` + (channel === 9 ? ' (drums)' : program !== undefined ? ` (${GM_PROGRAMS[program]})` : '');
    tracks.push([{ tick: 0, bytes: textMeta(0x03, label) }, ...order(list), { tick: last, bytes: [0xff, 0x2f, 0x00] }]);
  }
  return writeSmf({ format: 1, division: smf.division, tracks });
}
// #endregion to-format-1

/** Converts bytes to the requested format and reports what changed. */
export function convertFormat(input, target) {
  const smf = parseSmf(input);
  const bytes = target === 0 ? toFormat0(smf) : toFormat1(smf);
  const out = parseSmf(bytes);
  const count = (s) => s.tracks.reduce((n, t) => n + t.events.filter((e) => e.kind === 'channel').length, 0);
  return { bytes, from: { format: smf.format, tracks: smf.tracks.length, channelEvents: count(smf) }, to: { format: out.format, tracks: out.tracks.length, channelEvents: count(out) } };
}
