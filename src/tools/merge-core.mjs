// MIDI file merger. No DOM: runs in browsers and in Node tests. Two ways to combine files:
//   joinMidi   puts whole songs one after another, each with its own tempo, time signatures and instruments;
//   layerMidi  lays files on top of each other from the first beat, at the first file's tempo.
import { GM_PROGRAMS, channelBytes, eventBytes, lastTickOf, parseSmf, tempoMap, tempoMeta, textMeta, timeSignatureMeta, writeSmf } from '../lib/smf.mjs';
import { barSegments, timeSignatures } from './midi-file-common.mjs';
import { ChannelState } from './channel-state-core.mjs';

export const MAX_FILES = 50;
export const MAX_REPEATS = 32;
export const MAX_EVENTS = 1_000_000;
const DRUMS = 9;
const MAX_PPQ = 9600;

const isMeta = (e, ...types) => e.kind === 'meta' && types.includes(e.metaType);
/** Meta events that belong to the song, not to one part: copyright, marker, cue, tempo, time and key signature. */
const isGlobal = (e) => e.kind === 'sysex' || isMeta(e, 0x02, 0x06, 0x07, 0x51, 0x58, 0x59);
/** Dropped: sequence number, end of track and SMPTE offset, which are only valid at one place in a file. */
const isDropped = (e) => isMeta(e, 0x00, 0x2f, 0x54);
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const fileStem = (name) => String(name).replace(/\.(mid|midi|kar|rmi|smf)$/i, '');

/** The smallest resolution that holds every file's ticks exactly, or the finest one in use when that is too large. */
export function commonResolution(resolutions) {
  const lcm = resolutions.reduce((a, b) => (a * b) / gcd(a, b), 1);
  return lcm <= MAX_PPQ ? { ppq: lcm, exact: true } : { ppq: Math.max(...resolutions), exact: false };
}

function readAll(files, { smpte }) {
  if (files.length > MAX_FILES) throw new RangeError(`At most ${MAX_FILES} files can be merged at once.`);
  return files.map(({ name, bytes, repeat = 1 }) => {
    const smf = parseSmf(bytes, { recover: true });
    if (smf.format === 2) throw new RangeError(`${name} is a format 2 file, which holds separate patterns. Save its patterns as files with the MIDI track splitter first.`);
    if (smf.division.type === 'smpte' && !smpte) throw new RangeError(`${name} uses SMPTE time (seconds, not beats), so it cannot be lined up with the beats of the other files. Join it instead.`);
    return { name, smf, repeat: Math.max(1, Math.min(MAX_REPEATS, Math.round(repeat) || 1)) };
  });
}
function checkSize(sources) {
  const events = sources.reduce((n, s) => n + s.repeat * s.smf.tracks.reduce((m, t) => m + t.events.length, 0), 0);
  if (events > MAX_EVENTS) throw new RangeError(`The result would have ${events.toLocaleString('en-US')} events. At most ${MAX_EVENTS.toLocaleString('en-US')} can be merged; use fewer files or repeats.`);
}

/** Events of all tracks in the order a player performs them: by tick, then track, then place in the track. */
const inOrder = (tracks) => tracks.flatMap((t, track) => t.events.map((e) => ({ e, track }))).sort((a, b) => a.e.tick - b.e.tick || a.track - b.track);

/**
 * Where the next song may start: the end of this one, moved on to its next bar line. Many programs write the last
 * Note Off or End of Track a few ticks late, so an end up to a 32nd note past a bar line counts as on it, unless a
 * note starts there (`lastStart`).
 */
export function sectionLength(end, signatures, ppq, toBar, lastStart = 0) {
  if (!toBar || !end) return end;
  let seg = null;
  for (const s of barSegments(signatures, ppq)) if (!seg || s.tick < end) seg = s;
  const bar = (seg.numerator * ppq * 4) / seg.denominator;
  const bars = Math.max(seg.tick ? 0 : 1, Math.ceil((end - seg.tick - ppq / 8) / bar - 1e-9));
  const length = Math.round(seg.tick + bars * bar);
  return length > lastStart ? length : Math.round(length + bar);
}

/**
 * Joins files one after another. files: [{ name, bytes, repeat }]. options:
 *   gapBars  empty bars between songs (0–16), in the time signature that the song before ends in
 *   toBar    start every song on a bar line (default true)
 *   tracks   'channel': one track per MIDI channel for the whole result; 'keep': every track of every song on its own
 * Returns { bytes, sections: [{ name, round, rounds, startTick, seconds }], ppq, warnings, notes, durationSeconds, damage }.
 */
export function joinMidi(files, { gapBars = 0, toBar = true, tracks: layout = 'channel' } = {}) {
  const sources = readAll(files, { smpte: true });
  checkSize(sources);
  const warnings = [];
  const beats = sources.filter((s) => s.smf.division.type === 'ppq').map((s) => s.smf.division.ticksPerQuarter);
  const { ppq: common, exact } = commonResolution(beats.length ? beats : [960]);
  // A file in seconds needs fine ticks to land in the right place: at least 960 a quarter note, about half a millisecond.
  const ppq = beats.length < sources.length ? common * Math.ceil(960 / common) : common;
  if (!exact) warnings.push(`The files use resolutions with no practical common multiple, so some notes moved by up to half a tick (${(30 / ppq / 120 * 1000).toFixed(2)} ms at 120 BPM).`);
  for (const s of sources) if (s.smf.division.type === 'smpte') warnings.push(`${s.name} counts in seconds, not beats. It was placed at 120 BPM so that it keeps its speed; its bar lines have no musical meaning.`);

  const conductor = [];
  const byChannel = new Map(); // channel → events
  const kept = []; // tracks for layout 'keep'
  const state = new ChannelState();
  const sections = [];
  let start = 0;
  let notes = 0;
  let previousSignature = '4/4';
  sources.forEach((source, index) => {
    const { smf } = source;
    const smpteRate = smf.division.type === 'smpte' ? tempoMap(smf) : null;
    const scale = smpteRate ? (tick) => Math.round(smpteRate.ticksToSeconds(tick) * 2 * ppq) : (tick) => Math.round((tick * ppq) / smf.division.ticksPerQuarter);
    const signatures = smpteRate ? [] : timeSignatures(smf).map((s) => ({ ...s, tick: scale(s.tick) }));
    const end = scale(lastTickOf(smf));
    const events = inOrder(smf.tracks);
    const lastStart = events.findLast(({ e }) => e.type === 'noteOn' && e.velocity > 0)?.e.tick ?? 0;
    const length = sectionLength(end, signatures, ppq, toBar, scale(lastStart));
    const startsWith = (type) => events.some(({ e }) => isMeta(e, type) && e.tick === 0);
    const last = signatures.at(-1) ?? { numerator: 4, denominator: 4 };
    const gap = Math.round((gapBars * last.numerator * ppq * 4) / last.denominator);

    for (let round = 0; round < source.repeat; round++) {
      const at = start;
      const bounds = (tick) => at + Math.min(scale(tick), length);
      sections.push({ name: source.name, round: round + 1, rounds: source.repeat, startTick: at });
      conductor.push({ tick: at, bytes: textMeta(0x06, fileStem(source.name).slice(0, 100) + (source.repeat > 1 ? ` (${round + 1})` : '')) });
      // A file without a tempo or time signature means 120 BPM and 4/4, not whatever the song before it used.
      if (smpteRate || !startsWith(0x51)) conductor.push({ tick: at, bytes: tempoMeta(120) });
      const first = signatures.find((s) => s.tick === 0);
      if (!first && previousSignature !== '4/4') conductor.push({ tick: at, bytes: timeSignatureMeta(4, 4) });
      previousSignature = `${last.numerator}/${last.denominator}`;

      const own = smf.tracks.map(() => []);
      const list = (channel, track) => {
        if (layout === 'keep') return own[track];
        if (!byChannel.has(channel)) byChannel.set(channel, []);
        return byChannel.get(channel);
      };
      const prepared = new Set();
      const open = new Map();
      for (const { e, track } of events) {
        if (isDropped(e)) continue;
        if (smpteRate && isMeta(e, 0x51, 0x58)) continue;
        const tick = bounds(e.tick);
        if (e.kind !== 'channel') {
          if (isGlobal(e)) conductor.push({ tick, bytes: eventBytes(e) });
          else if (layout === 'keep') own[track].push({ tick, bytes: eventBytes(e) });
          else if (isMeta(e, 0x01, 0x05)) conductor.push({ tick, bytes: eventBytes(e) });
          continue;
        }
        const out = list(e.channel, track);
        if (!prepared.has(e.channel)) {
          // Undo what the songs before left on this channel: their volume, bends or instrument must not leak in.
          prepared.add(e.channel);
          for (const bytes of state.reset(e.channel)) out.push({ tick: at, bytes });
          state.channels.delete(e.channel);
        }
        state.apply(e);
        out.push({ tick, bytes: eventBytes(e) });
        if (e.type === 'noteOn' || e.type === 'noteOff') {
          const key = `${track}:${e.channel}:${e.note}`;
          const count = open.get(key) ?? 0;
          if (e.type === 'noteOn' && e.velocity > 0) { notes++; open.set(key, count + 1); }
          else open.set(key, Math.max(0, count - 1));
        }
      }
      // Nothing may ring on into the next song: end notes that never end, and lift a pedal that is still down.
      for (const [key, count] of open) {
        const [track, channel, note] = key.split(':').map(Number);
        for (let i = 0; i < count; i++) list(channel, track).push({ tick: at + length, bytes: channelBytes('noteOff', channel, note, 64) });
      }
      for (const [channel, c] of state.channels) {
        if (!(prepared.has(channel) && c.controllers.get(64) >= 64)) continue;
        list(channel, smf.tracks.findIndex((t) => t.events.some((e) => e.channel === channel && e.kind === 'channel'))).push({ tick: at + length, bytes: channelBytes('controlChange', channel, 64, 0) });
        c.controllers.set(64, 0);
      }
      if (layout === 'keep') own.forEach((track) => { if (track.some((e) => e.bytes[0] !== 0xff)) kept.push(track); });
      start = at + length + (index === sources.length - 1 && round === source.repeat - 1 ? 0 : gap);
    }
  });

  const finish = { tick: start, bytes: [0xff, 0x2f, 0x00] };
  const parts = layout === 'keep' ? kept : [...byChannel].sort(([a], [b]) => a - b).map(([channel, events]) => [{ tick: 0, bytes: textMeta(0x03, channelTitle(channel, events)) }, ...events]);
  const bytes = writeSmf({ format: 1, division: ppq, tracks: [[{ tick: 0, bytes: textMeta(0x03, 'Merged songs') }, ...conductor, finish], ...parts.map((p) => [...p, finish])] });
  const map = tempoMap(parseSmf(bytes));
  return {
    bytes, ppq, warnings, notes, trackCount: parts.length + 1,
    sections: sections.map((s) => ({ ...s, seconds: map.ticksToSeconds(s.startTick) })),
    durationSeconds: map.ticksToSeconds(start),
    damage: damageOf(sources),
  };
}

const channelTitle = (channel, events) => {
  if (channel === DRUMS) return 'Channel 10 (drums)';
  const program = events.find((e) => (e.bytes[0] & 0xf0) === 0xc0)?.bytes[1];
  return `Channel ${channel + 1}${program === undefined ? '' : ` (${GM_PROGRAMS[program]})`}`;
};
const damageOf = (sources) => sources.flatMap((s) => s.smf.damage.map((d) => `${s.name}: ${d}`));

/**
 * Lays files on top of each other, all from tick 0. Tempo, time and key signatures come from the first file.
 * options.separate (default true): a channel already taken by an earlier file is moved to a free one, so that two
 * files with different instruments on channel 1 both keep theirs. Drums stay on channel 10.
 * Returns { bytes, ppq, warnings, notes, moves: [{ name, from, to }], durationSeconds, damage }; channels count from 0.
 */
export function layerMidi(files, { separate = true } = {}) {
  const sources = readAll(files, { smpte: false });
  checkSize(sources.map((s) => ({ ...s, repeat: 1 })));
  const warnings = [];
  const { ppq, exact } = commonResolution(sources.map((s) => s.smf.division.ticksPerQuarter));
  if (!exact) warnings.push('The files use resolutions with no practical common multiple, so some notes moved by up to half a tick.');
  const tempoText = (smf) => JSON.stringify(tempoMap(smf).changes.map((c) => [Math.round((c.tick * ppq) / smf.division.ticksPerQuarter), c.microsecondsPerQuarter]));
  const uses = sources.map((s) => [...new Set(s.smf.tracks.flatMap((t) => t.events.filter((e) => e.kind === 'channel').map((e) => e.channel)))].sort((a, b) => a - b));
  // A free channel is one that no file uses, so that moving one part never pushes another out of its place.
  const free = Array.from({ length: 16 }, (_, c) => c).filter((c) => c !== DRUMS && !uses.some((u) => u.includes(c)));
  const taken = new Set();
  const moves = [];
  const shared = new Set();
  const conductor = [];
  const parts = [];
  let notes = 0;
  let last = 0;
  sources.forEach(({ name, smf }, index) => {
    if (index && tempoText(smf) !== tempoText(sources[0].smf)) warnings.push(`${name} has a different tempo. It now follows the tempo of ${sources[0].name}, so it plays at another speed than on its own.`);
    const target = new Map();
    for (const channel of uses[index]) {
      let to = channel;
      if (taken.has(channel) && channel !== DRUMS) {
        if (separate && free.length) {
          to = free.shift();
          moves.push({ name, from: channel, to });
        } else shared.add(channel);
      }
      target.set(channel, to);
    }
    for (const to of target.values()) taken.add(to);
    const scale = (tick) => Math.round((tick * ppq) / smf.division.ticksPerQuarter);
    last = Math.max(last, scale(lastTickOf(smf)));
    smf.tracks.forEach((t) => {
      const out = [];
      for (const e of t.events) {
        if (isDropped(e)) continue;
        const tick = scale(e.tick);
        if (e.kind === 'channel') {
          if (e.type === 'noteOn' && e.velocity > 0) notes++;
          out.push({ tick, bytes: [(e.status & 0xf0) | target.get(e.channel), ...e.data] });
        } else if (isMeta(e, 0x51, 0x58, 0x59)) { if (index === 0) conductor.push({ tick, bytes: eventBytes(e) }); }
        else if (isMeta(e, 0x20) && target.has(e.channel)) out.push({ tick, bytes: [0xff, 0x20, 1, target.get(e.channel)] });
        else if (isGlobal(e)) conductor.push({ tick, bytes: eventBytes(e) });
        else out.push({ tick, bytes: eventBytes(e) });
      }
      if (!out.some((e) => e.bytes[0] !== 0xff || e.bytes[1] === 0x05 || e.bytes[1] === 0x01)) return;
      if (!out.some((e) => e.bytes[0] === 0xff && e.bytes[1] === 0x03)) out.unshift({ tick: 0, bytes: textMeta(0x03, fileStem(name).slice(0, 100)) });
      parts.push(out);
    });
  });
  if (shared.size) warnings.push(`${separate ? 'There are not enough free MIDI channels. ' : ''}Several files play on channel ${[...shared].sort((a, b) => a - b).map((c) => c + 1).join(', ')}, so they share one instrument and volume there.`);
  const finish = { tick: last, bytes: [0xff, 0x2f, 0x00] };
  const bytes = writeSmf({ format: 1, division: ppq, tracks: [[{ tick: 0, bytes: textMeta(0x03, 'Merged parts') }, ...conductor, finish], ...parts.map((p) => [...p, finish])] });
  return { bytes, ppq, warnings, notes, moves, trackCount: parts.length + 1, durationSeconds: tempoMap(parseSmf(bytes)).ticksToSeconds(last), damage: damageOf(sources) };
}
