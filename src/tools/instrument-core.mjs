// MIDI instrument changer. No DOM: runs in browsers and in Node tests. An instrument in a MIDI file is a Program
// Change message on a channel, so changing it means editing those messages, or adding one where there is none.
import { GM_PROGRAMS, eventBytes, parseSmf, writableFormat, writeSmf } from '../lib/smf.mjs';
import { trackNames } from './player-core.mjs';

export const DRUMS = 9;
/** The 16 families of the General MIDI sound set, 8 programs each. */
export const GM_FAMILIES = ['Piano', 'Chromatic percussion', 'Organ', 'Guitar', 'Bass', 'Strings', 'Ensemble', 'Brass', 'Reed', 'Pipe', 'Synth lead', 'Synth pad', 'Synth effects', 'World', 'Percussive', 'Sound effects'];
/** Drum kits as General MIDI 2 and Roland GS number them (program from 0). Plain GM devices have one kit only. */
export const DRUM_KITS = [[0, 'Standard kit'], [8, 'Room kit'], [16, 'Power kit'], [24, 'Electronic kit'], [25, 'Analog kit'], [32, 'Jazz kit'], [40, 'Brush kit'], [48, 'Orchestra kit'], [56, 'SFX kit']];
export const programName = (channel, program) => (channel === DRUMS ? DRUM_KITS.find(([p]) => p === program)?.[1] ?? `Drum kit ${program + 1}` : GM_PROGRAMS[program]);

const isBank = (e) => e.type === 'controlChange' && (e.controller === 0 || e.controller === 32);
/** Channel events of the whole file in the order they are performed. Track order decides at the same tick. */
const performed = (smf) => smf.tracks.flatMap((t, track) => t.events.map((e) => ({ e, track })).filter(({ e }) => e.kind === 'channel')).sort((a, b) => a.e.tick - b.e.tick || a.track - b.track);

/**
 * The instruments in a file, by channel: [{ channel, tracks: [names], bank, sounds: [{ program, notes }] }].
 * `program` is null for notes played before the file chooses an instrument: most devices use a piano there.
 */
export function listInstruments(smf) {
  const names = trackNames(smf);
  const channels = new Map();
  for (const { e, track } of performed(smf)) {
    if (!channels.has(e.channel)) channels.set(e.channel, { channel: e.channel, tracks: new Set(), bank: false, current: null, sounds: new Map() });
    const c = channels.get(e.channel);
    if (e.type === 'programChange') { c.current = e.program; if (!c.sounds.has(e.program)) c.sounds.set(e.program, 0); }
    else if (isBank(e)) c.bank = true;
    else if (e.type === 'noteOn' && e.velocity > 0) {
      c.sounds.set(c.current, (c.sounds.get(c.current) ?? 0) + 1);
      if (names[track]) c.tracks.add(names[track]);
    }
  }
  return [...channels.values()].sort((a, b) => a.channel - b.channel)
    .map((c) => ({ channel: c.channel, tracks: [...c.tracks], bank: c.bank, sounds: [...c.sounds].map(([program, notes]) => ({ program, notes })) }))
    .filter((c) => c.sounds.some((s) => s.notes));
}

/**
 * Changes instruments and channels. options:
 *   programs  [{ channel, from, to }]: every place where `channel` uses program `from` (null: no instrument chosen yet)
 *             gets program `to`
 *   moves     [{ channel, to }]: everything on `channel` goes to channel `to`
 * Channels count from 0. The bank of a changed instrument is set to 0, the General MIDI sounds, when the file chose a
 * bank on that channel. Returns { bytes, changed, added, moved, shared }.
 */
export function changeInstruments(input, { programs = [], moves = [] } = {}) {
  const smf = parseSmf(input);
  if (smf.format === 2) throw new RangeError('This is a format 2 file, which holds separate patterns. Save its patterns as files with the MIDI track splitter first.');
  for (const p of programs) if (!Number.isInteger(p.to) || p.to < 0 || p.to > 127) throw new RangeError('A program must be 0 to 127.');
  for (const m of moves) if (!Number.isInteger(m.to) || m.to < 0 || m.to > 15) throw new RangeError('A channel must be 1 to 16.');
  const wanted = new Map(programs.filter((p) => p.from !== p.to).map((p) => [`${p.channel}:${p.from}`, p.to]));
  const target = new Map(moves.map((m) => [m.channel, m.to]));
  const channelOf = (c) => target.get(c) ?? c;

  const replace = new Map(); // event → list of byte arrays, or [] to drop it
  const insert = new Map(); // event → byte arrays placed before it
  const report = { changed: 0, added: 0, moved: 0, shared: [] };
  const state = new Map();
  for (const { e } of performed(smf)) {
    if (!state.has(e.channel)) state.set(e.channel, { started: false, bank: false, pending: [], first: e });
    const c = state.get(e.channel);
    const cc = (n) => [0xb0 | e.channel, n, 0];
    if (isBank(e)) { c.bank = true; c.pending.push(e); }
    else if (e.type === 'programChange') {
      const to = wanted.get(`${e.channel}:${e.program}`);
      if (to !== undefined) {
        // The bank messages just before belong to the old instrument.
        for (const b of c.pending) replace.set(b, []);
        replace.set(e, [...(c.bank ? [cc(0), cc(32)] : []), [0xc0 | e.channel, to]]);
        report.changed++;
      }
      c.pending = [];
      c.started = true;
    } else if (e.type === 'noteOn' && e.velocity > 0 && !c.started) {
      c.started = true;
      const to = wanted.get(`${e.channel}:null`);
      if (to !== undefined) {
        for (const b of c.pending) replace.set(b, []);
        c.pending = [];
        insert.set(c.first, [...(c.bank ? [cc(0), cc(32)] : []), [0xc0 | e.channel, to]]);
        report.added++;
      }
    }
  }

  const before = new Set(state.keys());
  report.moved = [...before].filter((c) => channelOf(c) !== c).length;
  const landed = new Map();
  for (const c of before) landed.set(channelOf(c), [...(landed.get(channelOf(c)) ?? []), c]);
  report.shared = [...landed].filter(([, from]) => from.length > 1).map(([to, from]) => ({ to, from: from.sort((a, b) => a - b) })).sort((a, b) => a.to - b.to);
  const move = (bytes) => (bytes[0] >= 0x80 && bytes[0] < 0xf0 ? [(bytes[0] & 0xf0) | channelOf(bytes[0] & 0x0f), ...bytes.slice(1)] : bytes);
  const tracks = smf.tracks.map((t) => t.events.flatMap((e) => {
    if (e.kind === 'meta' && e.metaType === 0x20 && e.data.length === 1 && e.data[0] < 16) return [{ tick: e.tick, bytes: [0xff, 0x20, 1, channelOf(e.data[0])] }];
    if (e.kind !== 'channel') return [{ tick: e.tick, bytes: eventBytes(e) }];
    return [...(insert.get(e) ?? []), ...(replace.get(e) ?? [eventBytes(e)])].map((bytes) => ({ tick: e.tick, bytes: move(bytes) }));
  }));
  return { bytes: writeSmf({ format: writableFormat(smf), division: smf.division, tracks }), ...report };
}
