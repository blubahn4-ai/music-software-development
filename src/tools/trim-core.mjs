// MIDI trimmer. No DOM: runs in browsers and in Node tests. Cuts a stretch of bars or seconds out of a file, and puts
// back at its start everything the song had set before it: tempo, time and key signature, instruments, controllers.
import { channelBytes, eventBytes, lastTickOf, parseSmf, tempoMap, writableFormat, writeSmf } from '../lib/smf.mjs';
import { writeStoredZip } from '../lib/zip.mjs';
import { barSegments, barToTick, timeSignatures } from './midi-file-common.mjs';
import { ChannelState } from './channel-state-core.mjs';
import { DRUM_CHANNEL, channelTimelines, pedalIntervals } from './player-core.mjs';

export const MAX_PIECES = 500;
const MAX_WORK = 20_000_000; // pieces × events: a few seconds on a phone
const isMeta = (e, ...types) => e.kind === 'meta' && types.includes(e.metaType);
const isStart = (e) => e.type === 'noteOn' && e.velocity > 0;
/** Played up to `near` ticks ahead of `line` and sounding mostly after it: a note meant for the bar that starts there. */
const isAhead = (n, line, near) => n.start < line && n.start >= line - near && n.end - line > line - n.start;
const isRelease = (e) => e.type === 'noteOff' || (e.type === 'noteOn' && e.velocity === 0);

/**
 * Adds `sound` to every note: the tick where it stops being heard. A key that goes up while the sustain pedal is down
 * keeps sounding until the pedal comes up or the key is struck again, as in the player (applyPlayback in player-core.mjs).
 */
function addSoundEnds(smf, notes, end) {
  const pedals = channelTimelines(smf).map((l) => pedalIntervals(l.pedal));
  const sorted = [...notes].sort((a, b) => a.start - b.start || a.track - b.track);
  const next = new Map(); // the tick at which the same key is struck next, going back from the end
  for (let i = sorted.length - 1; i >= 0; i--) {
    const n = sorted[i];
    const { channel, note } = n.on;
    const key = channel * 128 + note;
    n.sound = n.end;
    const list = channel === DRUM_CHANNEL ? [] : pedals[channel];
    let lo = 0;
    let hi = list.length; // the first interval that is not over when the key goes up
    while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid].up <= n.end) lo = mid + 1; else hi = mid; }
    // It stops one tick before the key is struck again, so that its Note Off cannot silence the new note.
    if (list[lo]?.down < n.end) n.sound = Math.max(n.end, Math.min(list[lo].up, end, (next.get(key) ?? Infinity) - 1));
    next.set(key, n.start);
  }
}

/** Parses a file and measures it, for the page and for cutting: { smf, map, bars, firstBar, lastBar, seconds, … }. */
export function openForTrim(bytes) {
  const smf = parseSmf(bytes);
  if (smf.format === 2) throw new RangeError('This is a format 2 file, which holds separate patterns. Save its patterns as files with the MIDI track splitter first, then trim one of them.');
  const map = tempoMap(smf);
  const end = lastTickOf(smf);
  // Every note as { track, on, off }, first in, first out; a note that never ends runs to the end of the song.
  const notes = [];
  smf.tracks.forEach((t, track) => {
    const open = new Map();
    for (const e of t.events) {
      if (!isStart(e) && !isRelease(e)) continue;
      const key = e.channel * 128 + e.note;
      if (isStart(e)) {
        const n = { track, on: e, off: null, start: e.tick, end };
        notes.push(n);
        if (!open.has(key)) open.set(key, []);
        open.get(key).push(n);
      } else {
        const n = open.get(key)?.shift();
        if (n) { n.off = e; n.end = e.tick; }
      }
    }
  });
  addSoundEnds(smf, notes, end);
  let first = Infinity;
  let last = 0;
  let lastStart = 0;
  for (const n of notes) { if (n.start < first) first = n.start; if (n.end > last) last = n.end; if (n.start > lastStart) lastStart = n.start; }
  if (!notes.length) first = 0;
  const ppq = smf.division.type === 'ppq' ? smf.division.ticksPerQuarter : null;
  const signatures = ppq ? timeSignatures(smf) : [];
  const segments = ppq ? barSegments(signatures, ppq) : [];
  /** The bar that holds `tick`, from 1. */
  const barOf = (tick) => {
    let seg = segments[0];
    for (const s of segments) if (s.tick <= tick) seg = s;
    return seg.bar + Math.floor((tick - seg.tick) / ((seg.numerator * ppq * 4) / seg.denominator) + 1e-9);
  };
  const near = ppq ? ppq / 8 : 0; // a 32nd note: how early or late a played note may be and still belong to the bar line
  // An End of Track or a release a few ticks into a new bar does not make that bar part of the song.
  const bars = ppq ? Math.max(barOf(lastStart), barOf(Math.max(0, end - near - 1e-6))) : null;
  let firstBar = null;
  if (ppq) {
    firstBar = barOf(first);
    const line = barToTick(signatures, ppq, firstBar + 1);
    if (firstBar < bars && notes.length && notes.every((n) => n.start >= line || isAhead(n, line, near))) firstBar++;
  }
  return {
    smf, map, notes, end, ppq, near, signatures, bars, firstBar, first,
    limit: ppq ? barToTick(signatures, ppq, bars + 1) : end,
    events: smf.tracks.reduce((n, t) => n + t.events.length, 0),
    lastBar: ppq ? Math.max(barOf(lastStart), barOf(Math.max(first, last - near - 1e-6))) : null,
    firstSecond: map.ticksToSeconds(first),
    lastSecond: map.ticksToSeconds(last),
    seconds: map.ticksToSeconds(end),
  };
}

/** The first tick at or after `seconds` (tempo maps only convert the other way). */
function secondsToTick(song, seconds) {
  let lo = 0;
  let hi = song.end;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (song.map.ticksToSeconds(mid) < seconds - 1e-9) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Turns { unit: 'bars', from, to } (both included) or { unit: 'seconds', from, to } into ticks [from, to). */
export function rangeToTicks(song, { unit, from, to }) {
  if (unit === 'bars') {
    if (!song.ppq) throw new RangeError('This file uses SMPTE time, which has no bars. Choose seconds instead.');
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1) throw new RangeError('Bars must be whole numbers from 1.');
    if (from > song.bars) throw new RangeError(`The song has ${song.bars} bar${song.bars === 1 ? '' : 's'}, so bar ${from} is past its end.`);
    if (to < from) throw new RangeError('The last bar must not come before the first.');
    return [barToTick(song.signatures, song.ppq, from), barToTick(song.signatures, song.ppq, Math.min(to, song.bars) + 1)];
  }
  if (!(from >= 0) || Number.isNaN(to)) throw new RangeError('Type a start and an end in seconds, from 0.');
  if (from >= song.seconds) throw new RangeError(`The song is ${song.seconds.toFixed(2)} seconds long, so that start is past its end.`);
  if (!(to > from)) throw new RangeError('The end must come after the start.');
  return [secondsToTick(song, from), to >= song.seconds ? song.end : secondsToTick(song, to)];
}

/**
 * Cuts [from, to) in ticks out of a song from openForTrim(). options.held: what happens to a note that is already
 * sounding at the start, held by its key or by the pedal: 'restart' (default: it starts at the cut) or 'drop'.
 * options.bars: the cuts are bar lines that were picked as bars. Then a note played up to a 32nd note ahead of the cut
 * belongs to the bar it was meant for (isAhead), so of two pieces that follow each other only one gets it, and leftovers
 * of the bar before are left out: up to a 32nd note of a held key, or an 8th note of a pedal, which is often lifted just
 * after the bar line. Without it the cut is exact to the tick. Returns { bytes, notes, shortened, restarted, dropped, skippedSysex, durationSeconds }.
 */
export function cutTicks(song, from, to, { held = 'restart', bars = false } = {}) {
  const { smf } = song;
  const near = bars ? song.near : 0;
  const report = { notes: 0, shortened: 0, restarted: 0, dropped: 0, skippedSysex: 0 };
  const at = (tick) => Math.max(0, Math.min(to, tick) - from);
  // Which notes stay, keyed by their Note On; `keep.get(event)` is the event's new tick.
  const keep = new Map();
  const pulled = new Set(); // Note Ons from before the cut, now at its first tick
  const extra = smf.tracks.map(() => []);
  for (const n of song.notes) {
    if (n.start >= to || n.sound < from || (n.sound === from && n.start < from)) continue;
    const early = from > 0 && isAhead(n, from, near);
    if (n.start < from && !early) {
      if (n.end - from <= near && n.sound - from <= near * 4) continue; // a leftover
      if (held === 'drop') { report.dropped++; continue; }
      report.restarted++;
    }
    // Played just ahead of the bar line at the end of the piece: it opens the next piece, not this one.
    if (to < song.limit && isAhead(n, to, near) && n.start > from) continue;
    report.notes++;
    // The key was already up: from the cut on, the new note lasts as long as the pedal held the old one.
    const end = n.end <= from && n.start < from ? n.sound : n.end;
    if (end > to) report.shortened++;
    keep.set(n.on, at(n.start));
    if (n.start < from) pulled.add(n.on);
    if (n.off && end === n.end && end <= to) keep.set(n.off, at(end));
    else extra[n.track].push({ tick: at(end), bytes: channelBytes('noteOff', n.on.channel, n.on.note, 64) });
  }

  // Everything before the cut, in the order it is performed, says how the song is set up at the cut.
  const state = new ChannelState();
  const metas = new Map(); // meta type → { track, bytes }, the last tempo, time signature and key signature
  const head = smf.tracks.map(() => []);
  const performed = (a, b) => smf.tracks.flatMap((t, track) => t.events.filter((e) => e.tick >= a && e.tick < b).map((e) => ({ e, track }))).sort((x, y) => x.e.tick - y.e.tick || x.track - y.track);
  // The first track with notes on a channel: what sets the channel up has to come before them.
  const trackFor = (channel) => {
    const plays = (test) => smf.tracks.findIndex((t) => t.events.some((e) => e.kind === 'channel' && e.channel === channel && test(e)));
    const track = plays(isStart);
    return track === -1 ? plays(() => true) : track;
  };
  for (const { e, track } of performed(0, from)) {
    if (e.kind === 'channel') state.apply(e);
    else if (e.kind === 'sysex') {
      // Setup such as GM System On comes before the first note. Later messages are left out, and counted.
      if (e.tick <= song.first) head[track].push(eventBytes(e));
      else report.skippedSysex++;
    } else if (isMeta(e, 0x51, 0x58, 0x59)) metas.set(e.metaType, { track, bytes: eventBytes(e) });
    else if (isMeta(e, 0x02, 0x03, 0x04)) head[track].push(eventBytes(e));
  }
  for (const { track, bytes } of metas.values()) head[track].push(bytes);
  for (const channel of state.channels.keys()) head[trackFor(channel)].push(...state.restore(channel));

  const tracks = smf.tracks.map((t, track) => {
    const out = head[track].map((bytes) => ({ tick: 0, bytes }));
    const body = [];
    for (const e of t.events) {
      if (isStart(e) || isRelease(e)) {
        if (keep.has(e)) body.push({ tick: keep.get(e), bytes: eventBytes(e), release: isRelease(e), late: pulled.has(e) });
      } else if (e.tick >= from && e.tick < to && !isMeta(e, 0x2f) && !(from > 0 && isMeta(e, 0x54, 0x00))) body.push({ tick: e.tick - from, bytes: eventBytes(e) });
    }
    for (const e of extra[track]) body.push({ ...e, release: true });
    // Pulled notes go after what the song sets at the cut, but before its first own note there, so that a held key that is
    // struck again keeps its order. At the end of the piece, releases go first.
    const flag = (x) => Number(Boolean(x));
    const own = body.findIndex((e) => e.tick === 0 && !e.late && !e.release && (e.bytes[0] & 0xf0) === 0x90);
    const rank = (e) => (e.late ? 1 : own === -1 || e.i < own ? 0 : 2);
    const order = body.map((e, i) => ({ ...e, i })).sort((a, b) => a.tick - b.tick || (a.tick === 0 ? rank(a) - rank(b) : 0) || (a.tick === to - from ? flag(b.release) - flag(a.release) : 0) || a.i - b.i);
    return [...out, ...order.map(({ tick, bytes }) => ({ tick, bytes }))];
  });

  // A pedal still down at the end would hold the last notes for ever.
  for (const { e } of performed(from, to)) state.apply(e);
  for (const [channel, c] of state.channels) {
    if (!(c.controllers.get(64) >= 64)) continue;
    tracks[trackFor(channel)].push({ tick: to - from, bytes: channelBytes('controlChange', channel, 64, 0) });
  }
  const bytes = writeSmf({ format: writableFormat(smf), division: smf.division, tracks: tracks.map((t) => [...t, { tick: to - from, bytes: [0xff, 0x2f, 0x00] }]) });
  return { bytes, ...report, durationSeconds: tempoMap(parseSmf(bytes)).ticksToSeconds(to - from) };
}

/** Cuts one range out of a file. range: see rangeToTicks. */
export function trimMidi(input, range, options) {
  const song = openForTrim(input);
  return cutTicks(song, ...rangeToTicks(song, range), { ...options, bars: range.unit === 'bars' });
}

/** Cuts a file into pieces of `every` bars. Returns { pieces: [{ file, label, from, to, notes, bytes }], zip }. */
export function splitEvery(input, every, { baseName = 'song', held } = {}) {
  const song = openForTrim(input);
  if (!song.ppq) throw new RangeError('This file uses SMPTE time, which has no bars, so it cannot be split every few bars.');
  if (!Number.isInteger(every) || every < 1) throw new RangeError('Bars per piece must be a whole number from 1.');
  const count = Math.ceil(song.bars / every);
  if (count > MAX_PIECES) throw new RangeError(`That makes ${count.toLocaleString('en-US')} pieces. At most ${MAX_PIECES} can be made at once; choose at least ${Math.ceil(song.bars / MAX_PIECES)} bars per piece.`);
  if (count * song.events > MAX_WORK) throw new RangeError(`This file is too large to cut into ${count} pieces at once. Choose more bars per piece.`);
  const stem = baseName.replace(/\.(mid|midi|kar|rmi|smf)$/i, '').replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'song';
  const width = String(song.bars).length;
  const pieces = Array.from({ length: count }, (_, i) => {
    const from = i * every + 1;
    const to = Math.min(song.bars, from + every - 1);
    const pad = (n) => String(n).padStart(width, '0');
    const cut = cutTicks(song, ...rangeToTicks(song, { unit: 'bars', from, to }), { held, bars: true });
    return { ...cut, from, to, label: from === to ? `Bar ${from}` : `Bars ${from}–${to}`, file: `${stem}-bars-${pad(from)}-${pad(to)}.mid` };
  });
  return { pieces, bars: song.bars, zip: writeStoredZip(pieces.map((p) => [p.file, p.bytes])) };
}
