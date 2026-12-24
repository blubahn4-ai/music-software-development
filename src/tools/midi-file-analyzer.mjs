// MIDI file analyzer: pure analysis helpers (importable in Node) plus the browser UI, which starts only
// when the page contains #mfa. Files are read with FileReader APIs and parsed locally; nothing is uploaded.
import {
  GM_PROGRAMS, channelBytes, metaBytes, noteName, parseSmf, singlePattern, summarize, tempoMap, tempoMeta,
  textMeta, timeSignatureMeta, writeSmf,
} from '../lib/smf.mjs';
import { errorMessage, hex } from './midi-error.mjs';
import { track } from '../usage.mjs';
import { addPlayResultLink, takeFile, toolLinks } from './handoff.mjs';
import { allowSameFile, damageNotice, guardStrayDrops, reveal } from './file-tool.mjs';

export { errorMessage, hex };

export const MAX_FILE_BYTES = 32 * 1024 * 1024;
export const PAGE_SIZE = 500;

// ---------------------------------------------------------------- sample file

/**
 * A short demo song written with writeSmf: format 1, 480 PPQ, a tempo track with a tempo change, a time and key
 * signature, a melody track (program change + CC 7) and a bass-and-drums track (channels 2 and 10).
 */
export function makeSampleMidi() {
  const q = 480;
  const bar = q * 4;
  const conductor = [
    { tick: 0, bytes: textMeta(0x03, 'Tempo map') },
    { tick: 0, bytes: tempoMeta(100) },
    { tick: 0, bytes: timeSignatureMeta(4, 4) },
    { tick: 0, bytes: metaBytes(0x59, [0, 0]) },
    { tick: 2 * bar, bytes: tempoMeta(120) },
    { tick: 2 * bar, bytes: textMeta(0x06, 'Faster') },
    { tick: 4 * bar, bytes: [0xff, 0x2f, 0x00] },
  ];
  const melody = [
    { tick: 0, bytes: textMeta(0x03, 'Melody') },
    { tick: 0, bytes: channelBytes('programChange', 0, 11) },
    { tick: 0, bytes: channelBytes('controlChange', 0, 7, 100) },
  ];
  // C – Am – F – G, one arpeggio figure per bar, with a held last note.
  const figures = [[64, 67, 72, 67], [69, 72, 76, 72], [65, 69, 72, 69], [67, 71, 74]];
  figures.forEach((figure, b) =>
    figure.forEach((pitch, i) => {
      const start = b * bar + i * q;
      const length = b === 3 && i === 2 ? 2 * q : q - 40;
      melody.push({ tick: start, bytes: channelBytes('noteOn', 0, pitch, 84 + (i === 0 ? 16 : 0)) });
      melody.push({ tick: start + length, bytes: channelBytes('noteOff', 0, pitch, 64) });
    }),
  );
  const rhythm = [
    { tick: 0, bytes: textMeta(0x03, 'Bass and drums') },
    { tick: 0, bytes: channelBytes('programChange', 1, 33) },
  ];
  [48, 45, 41, 43].forEach((root, b) => {
    for (const [offset, pitch] of [[0, root], [2 * q, root + 7]]) {
      const start = b * bar + offset;
      rhythm.push({ tick: start, bytes: channelBytes('noteOn', 1, pitch, 96) });
      rhythm.push({ tick: start + 2 * q - 60, bytes: channelBytes('noteOff', 1, pitch, 0) });
    }
    for (let eighth = 0; eighth < 8; eighth++) {
      const start = b * bar + (eighth * q) / 2;
      const hits = [42];
      if (eighth === 0 || eighth === 4) hits.push(36);
      if (eighth === 2 || eighth === 6) hits.push(38);
      for (const pitch of hits) {
        // Note On with velocity 0 as the note-off, as many sequencers write it.
        rhythm.push({ tick: start, bytes: channelBytes('noteOn', 9, pitch, pitch === 42 ? 70 : 110) });
        rhythm.push({ tick: start + 60, bytes: channelBytes('noteOn', 9, pitch, 0) });
      }
    }
  });
  return writeSmf({ format: 1, division: q, tracks: [conductor, melody, rhythm] });
}

// ---------------------------------------------------------------- formatting

/** Seconds as m:ss.mmm (rounded to the millisecond). */
export function formatTime(seconds, decimals = 3) {
  const s = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const scale = 10 ** decimals;
  const total = Math.round(s * scale);
  const minutes = Math.floor(total / (60 * scale));
  const rest = total - minutes * 60 * scale;
  const whole = Math.floor(rest / scale);
  const fraction = decimals ? '.' + String(rest - whole * scale).padStart(decimals, '0') : '';
  return minutes + ':' + String(whole).padStart(2, '0') + fraction;
}

export function formatBytes(n) {
  if (n < 1024) return n + (n === 1 ? ' byte' : ' bytes');
  const size = n < 1024 * 1024 ? (n / 1024).toFixed(1) + ' KB' : (n / 1024 / 1024).toFixed(2) + ' MB';
  return size + ' (' + n.toLocaleString('en-US') + ' bytes)';
}

const hexBytes = (bytes, max = 12) =>
  Array.from(bytes.slice(0, max), (b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ') + (bytes.length > max ? ' …' : '');

export const FORMAT_INFO = {
  0: 'Format 0: one track that holds every channel and the tempo map.',
  1: 'Format 1: several tracks that play together; the first track usually carries the tempo map.',
  2: 'Format 2: independent single-track patterns, each with its own timing, meant to be played one at a time.',
};

export function describeFormat(format) {
  return FORMAT_INFO[format] ?? `Format ${format}: not defined by the MIDI file specification.`;
}

export function describeDivision(division) {
  if (division.type === 'ppq') return `${division.ticksPerQuarter} ticks per quarter note (metrical timing; seconds depend on the tempo map)`;
  const fps = division.framesPerSecond === 29 ? '29.97 (drop-frame)' : String(division.framesPerSecond);
  return `SMPTE timecode: ${fps} frames per second × ${division.ticksPerFrame} ticks per frame (fixed real-time ticks; tempo events do not change timing)`;
}

export const channelLabel = (channel) => String(channel + 1);

export function programLabel(program, channel) {
  if (channel === 9) return `${program} · drum kit select (channel 10 is GM percussion)`;
  return `${program} · ${GM_PROGRAMS[program] ?? 'unknown'}`;
}

export const noteLabel = (note) => `${noteName(note)} (${note})`;

const CC_NAMES = {
  0: 'Bank select MSB', 1: 'Modulation', 2: 'Breath', 4: 'Foot pedal', 5: 'Portamento time', 6: 'Data entry MSB', 7: 'Channel volume',
  8: 'Balance', 10: 'Pan', 11: 'Expression', 32: 'Bank select LSB', 38: 'Data entry LSB', 64: 'Sustain pedal', 65: 'Portamento on/off',
  66: 'Sostenuto', 67: 'Soft pedal', 71: 'Resonance', 72: 'Release time', 73: 'Attack time', 74: 'Brightness', 91: 'Reverb send',
  93: 'Chorus send', 98: 'NRPN LSB', 99: 'NRPN MSB', 100: 'RPN LSB', 101: 'RPN MSB', 120: 'All sound off', 121: 'Reset all controllers',
  123: 'All notes off',
};

/** One-line human description of a parsed event (see parseSmf for the event fields). */
export function describeEvent(e) {
  if (e.kind === 'channel') {
    switch (e.type) {
      case 'noteOn':
        return `${noteLabel(e.note)}, velocity ${e.velocity}` + (e.velocity === 0 ? ' (velocity 0 acts as Note Off)' : '');
      case 'noteOff':
        return `${noteLabel(e.note)}, release velocity ${e.velocity}`;
      case 'polyAftertouch':
        return `${noteLabel(e.note)}, pressure ${e.velocity}`;
      case 'controlChange':
        return `CC ${e.controller}${CC_NAMES[e.controller] ? ' (' + CC_NAMES[e.controller] + ')' : ''} = ${e.value}`;
      case 'programChange':
        return 'Program ' + programLabel(e.program, e.channel);
      case 'channelAftertouch':
        return `Pressure ${e.pressure}`;
      case 'pitchBend':
        return `Bend ${e.bend} (centre 0, range −8192 to 8191)`;
      default:
        return '';
    }
  }
  if (e.kind === 'sysex') {
    const prefix = e.status === 0xf0 ? 'F0 ' : '';
    return `${e.data.length} data bytes: ${prefix}${hexBytes(e.data)}`;
  }
  const d = e.data;
  if (e.text !== undefined) return '"' + (e.text.length > 200 ? e.text.slice(0, 200) + '…' : e.text) + '"';
  switch (e.metaType) {
    case 0x51:
      return e.bpm ? `${e.bpm.toFixed(2)} BPM (${e.microsecondsPerQuarter} µs per quarter note)` : `Malformed (${d.length} bytes)`;
    case 0x58:
      return e.numerator !== undefined
        ? `${e.numerator}/${e.denominator}, ${e.clocksPerClick} MIDI clocks per click, ${e.thirtySecondsPerQuarter} 32nd notes per quarter`
        : `Malformed (${d.length} bytes)`;
    case 0x59:
      return e.key ?? (e.sharpsFlats !== undefined ? `${e.sharpsFlats} sharps/flats (out of range)` : `Malformed (${d.length} bytes)`);
    case 0x2f:
      return 'End of the track';
    case 0x20:
      return e.channel !== undefined ? `Following meta events refer to channel ${e.channel + 1}` : `${d.length} bytes`;
    case 0x21:
      return e.port !== undefined ? `Port ${e.port}` : `${d.length} bytes`;
    case 0x54:
      return e.smpte
        ? `Starts at ${e.smpte.hours}:${String(e.smpte.minutes).padStart(2, '0')}:${String(e.smpte.seconds).padStart(2, '0')} frame ${e.smpte.frames}.${e.smpte.fractionalFrames}`
        : `${d.length} bytes`;
    case 0x00:
      return d.length === 2 ? `Sequence ${(d[0] << 8) | d[1]}` : `${d.length} bytes`;
    default:
      return `${d.length} bytes${d.length ? ': ' + hexBytes(d) : ''}`;
  }
}

export function eventTypeLabel(e) {
  if (e.kind === 'meta') return 'Meta: ' + e.label;
  if (e.kind === 'sysex') return e.label;
  return e.label;
}

// ---------------------------------------------------------------- filtering and CSV

export const EVENT_FILTERS = {
  all: () => true,
  notes: (e) => e.kind === 'channel' && (e.type === 'noteOn' || e.type === 'noteOff'),
  controlChange: (e) => e.type === 'controlChange' && e.kind === 'channel',
  programChange: (e) => e.type === 'programChange' && e.kind === 'channel',
  pitchBend: (e) => e.type === 'pitchBend' && e.kind === 'channel',
  aftertouch: (e) => e.kind === 'channel' && (e.type === 'polyAftertouch' || e.type === 'channelAftertouch'),
  meta: (e) => e.kind === 'meta',
  timing: (e) => e.kind === 'meta' && (e.metaType === 0x51 || e.metaType === 0x58 || e.metaType === 0x59),
  text: (e) => e.kind === 'meta' && e.text !== undefined,
  sysex: (e) => e.kind === 'sysex',
};

/** rows: [{ track, event }]. type: a key of EVENT_FILTERS. channel: -1 for any, else 0–15 (non-channel events are dropped). */
export function filterEvents(rows, { type = 'all', channel = -1 } = {}) {
  const byType = EVENT_FILTERS[type] ?? EVENT_FILTERS.all;
  return rows.filter(({ event }) => byType(event) && (channel < 0 || (event.kind === 'channel' && event.channel === channel)));
}

/** All events of one track (index) or of every track (-1) merged in tick order, as [{ track, event }]. */
export function eventRows(smf, track = -1) {
  if (track >= 0) return smf.tracks[track].events.map((event) => ({ track, event }));
  const rows = smf.tracks.flatMap((t, i) => t.events.map((event) => ({ track: i, event })));
  return rows.sort((a, b) => a.event.tick - b.event.tick); // stable: keeps track and file order on equal ticks
}

/** Table cells for one row, as strings. `seconds(tick, track)` converts ticks to seconds. */
export function rowCells({ track, event }, seconds) {
  return {
    track: String(track + 1),
    tick: String(event.tick),
    delta: String(event.delta),
    time: seconds(event.tick, track).toFixed(3),
    offset: hex(event.offset, 6),
    type: eventTypeLabel(event),
    channel: event.kind === 'channel' ? channelLabel(event.channel) : '',
    details: describeEvent(event),
  };
}

const CSV_COLUMNS = ['track', 'tick', 'delta', 'time', 'offset', 'type', 'channel', 'details'];
const CSV_HEADER = ['track', 'tick', 'delta', 'time_seconds', 'byte_offset', 'type', 'channel_1_16', 'details'];

function csvField(value) {
  let s = String(value);
  // Text from the file must not be read as a spreadsheet formula.
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export function toCsv(rows, seconds) {
  const lines = [CSV_HEADER.join(',')];
  for (const row of rows) {
    const cells = rowCells(row, seconds);
    lines.push(CSV_COLUMNS.map((c) => csvField(cells[c])).join(','));
  }
  return lines.join('\r\n') + '\r\n';
}

// ---------------------------------------------------------------- bars and beats

/** Time signature changes (deduplicated, last one at a tick wins), from the tracks that drive timing. */
export function timeSignatures(smf) {
  const tracks = smf.format === 2 ? smf.tracks.slice(0, 1) : smf.tracks;
  const list = tracks
    .flatMap((t) => t.events)
    .filter((e) => e.kind === 'meta' && e.metaType === 0x58 && e.numerator > 0 && e.denominator >= 1 && e.denominator <= 128)
    .map((e) => ({ tick: e.tick, numerator: e.numerator, denominator: e.denominator }))
    .sort((a, b) => a.tick - b.tick);
  const out = [];
  for (const s of list) {
    if (out.length && out[out.length - 1].tick === s.tick) out[out.length - 1] = s;
    else out.push(s);
  }
  return out;
}

function barSegments(signatures, ticksPerQuarter) {
  const segments = [{ tick: 0, bar: 1, numerator: 4, denominator: 4 }];
  for (const s of signatures) {
    const last = segments[segments.length - 1];
    if (s.tick === last.tick) {
      last.numerator = s.numerator;
      last.denominator = s.denominator;
      continue;
    }
    const barTicks = (last.numerator * ticksPerQuarter * 4) / last.denominator;
    // A change in the middle of a bar starts a new bar.
    segments.push({ tick: s.tick, bar: last.bar + Math.ceil((s.tick - last.tick) / barTicks - 1e-9), numerator: s.numerator, denominator: s.denominator });
  }
  return segments;
}

/** Returns tick => { bar, beat, ticks } (bar and beat count from 1; ticks past the beat). PPQ files only. */
export function makeBarCounter(signatures, ticksPerQuarter) {
  const segments = barSegments(signatures, ticksPerQuarter);
  return (tick) => {
    let seg = segments[0];
    for (const s of segments) if (s.tick <= tick) seg = s;
    const beatTicks = (ticksPerQuarter * 4) / seg.denominator;
    const barTicks = seg.numerator * beatTicks;
    const rel = tick - seg.tick;
    const within = rel - Math.floor(rel / barTicks) * barTicks;
    return { bar: seg.bar + Math.floor(rel / barTicks), beat: Math.floor(within / beatTicks) + 1, ticks: Math.round(within % beatTicks) };
  };
}

export function formatPosition({ bar, beat, ticks }) {
  return `bar ${bar}, beat ${beat}` + (ticks ? ` + ${ticks} ticks` : '');
}

/** Bar start ticks up to and including lastTick (at most `limit` bars), for drawing bar lines. */
export function barStartTicks(signatures, ticksPerQuarter, lastTick, limit = 10000) {
  const segments = barSegments(signatures, ticksPerQuarter);
  const out = [];
  segments.forEach((seg, i) => {
    const barTicks = (seg.numerator * ticksPerQuarter * 4) / seg.denominator;
    const until = i + 1 < segments.length ? segments[i + 1].tick : lastTick + 1;
    for (let t = seg.tick, bar = seg.bar; t < until && out.length < limit; t += barTicks, bar++) out.push({ tick: Math.round(t), bar });
  });
  return out;
}

// ---------------------------------------------------------------- full analysis

/** Everything the analyzer shows, computed without the DOM. */
export function analyze(smf) {
  const stats = summarize(smf);
  const ppq = smf.division.type === 'ppq';
  // Tracks share one timeline, except in format 2, where every track is a pattern with its own tempo and bars.
  const timelines = (smf.format === 2 ? smf.tracks.map((_, i) => singlePattern(smf, i)) : [smf]).map((s) => ({
    map: tempoMap(s),
    position: ppq ? makeBarCounter(timeSignatures(s), smf.division.ticksPerQuarter) : null,
  }));
  const timeline = (track) => timelines[smf.format === 2 ? track : 0];
  const seconds = (tick, track = 0) => timeline(track).map.ticksToSeconds(tick);
  const where = (tick, track) => {
    const { position } = timeline(track);
    return (position ? formatPosition(position(tick)) + ` (tick ${tick})` : `tick ${tick}`) + (smf.format === 2 ? ` of pattern ${track + 1}` : '');
  };
  const metas = (type) =>
    smf.tracks.flatMap((t, track) => t.events.filter((e) => e.kind === 'meta' && e.metaType === type).map((event) => ({ track, event })));

  const tempos = metas(0x51)
    .filter(({ event }) => event.bpm)
    .sort((a, b) => a.event.tick - b.event.tick)
    .map(({ track, event }) => ({ track, tick: event.tick, bpm: event.bpm, where: where(event.tick, track), seconds: seconds(event.tick, track) }));
  const timeSigs = metas(0x58)
    .filter(({ event }) => event.numerator !== undefined)
    .sort((a, b) => a.event.tick - b.event.tick)
    .map(({ track, event }) => ({ track, tick: event.tick, text: `${event.numerator}/${event.denominator}`, where: where(event.tick, track) }));
  const keySigs = metas(0x59)
    .sort((a, b) => a.event.tick - b.event.tick)
    .map(({ track, event }) => ({ track, tick: event.tick, text: describeEvent(event), where: where(event.tick, track) }));

  const notesPerTrack = new Array(smf.tracks.length).fill(0);
  for (const n of stats.notes) notesPerTrack[n.track] += 1;
  const tracks = smf.tracks.map((t, index) => {
    const nameEvent = t.events.find((e) => e.kind === 'meta' && e.metaType === 0x03);
    const channels = new Set();
    const programs = [];
    const seen = new Set();
    for (const e of t.events) {
      if (e.kind !== 'channel') continue;
      channels.add(e.channel);
      if (e.type === 'programChange' && !seen.has(e.channel * 128 + e.program)) {
        seen.add(e.channel * 128 + e.program);
        programs.push({ channel: e.channel, program: e.program });
      }
    }
    return {
      index,
      name: nameEvent?.text ?? '',
      events: t.events.length,
      notes: notesPerTrack[index],
      channels: [...channels].sort((a, b) => a - b),
      programs,
      bytes: t.length,
      warnings: t.warnings,
    };
  });

  const damage = smf.damage ?? [];
  const warnings = [...new Set([...damage, ...smf.warnings])];
  smf.tracks.forEach((t, i) => t.warnings.forEach((w) => warnings.push(`Track ${i + 1}: ${w}`)));
  const unterminated = stats.notes.filter((n) => n.unterminated).length;
  if (unterminated) warnings.push(`${unterminated} note(s) have no Note Off and were ended at the end of their track.`);

  return {
    format: smf.format,
    formatText: describeFormat(smf.format),
    declaredTracks: smf.trackCount,
    foundTracks: smf.tracks.length,
    divisionText: describeDivision(smf.division),
    ppq,
    durationSeconds: stats.durationSeconds,
    lastTick: stats.lastTick,
    noteCount: stats.notes.length,
    eventCount: stats.eventCount,
    tempos,
    timeSigs,
    keySigs,
    warnings,
    unknownChunks: smf.unknownChunks,
    tracks,
    channels: stats.channels,
    damage,
    patterns: smf.format === 2 ? smf.tracks.map((t, i) => ({ index: i, notes: notesPerTrack[i], seconds: seconds(t.events.at(-1)?.tick ?? 0, i) })) : [],
    seconds,
  };
}

/**
 * The file's chunk layout: the MThd header with its decoded fields, every MTrk track chunk and any unknown chunk,
 * with byte offsets. `headerHex` is the 14 header bytes as hex.
 */
export function chunkLayout(bytes, smf) {
  let start = 0;
  for (let i = 0; i + 4 <= bytes.length; i++) if (bytes[i] === 0x4d && bytes[i + 1] === 0x54 && bytes[i + 2] === 0x68 && bytes[i + 3] === 0x64) { start = i; break; }
  const headerLength = ((bytes[start + 4] << 24) | (bytes[start + 5] << 16) | (bytes[start + 6] << 8) | bytes[start + 7]) >>> 0;
  const rows = [{
    id: 'MThd', offset: start, length: headerLength,
    contents: `format ${smf.format}, ${smf.trackCount} track(s) declared, ${describeDivision(smf.division)}`,
  }];
  const chunks = [
    ...smf.tracks.map((t, i) => {
      const name = t.events.find((e) => e.kind === 'meta' && e.metaType === 0x03)?.text;
      return { id: 'MTrk', offset: t.offset, length: t.length, contents: `track ${i + 1}${name ? ` “${name}”` : ''}: ${t.events.length.toLocaleString('en-US')} events` };
    }),
    ...smf.unknownChunks.map((c) => ({ id: c.id, offset: c.offset, length: c.length, contents: 'unknown chunk (skipped)' })),
  ].sort((a, b) => a.offset - b.offset);
  const headerHex = Array.from(bytes.slice(start, start + 8 + Math.min(headerLength, 6)), (b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
  return { rows: [...rows, ...chunks], headerHex, riff: start > 0 };
}

/** The parse as JSON: header fields and every event with its tick, delta, byte offset and decoded fields. */
export function toJson(smf, { fileName } = {}) {
  const clean = (e) => {
    const out = {};
    for (const [k, v] of Object.entries(e)) {
      if (k === 'status' && e.kind === 'channel') continue;
      out[k] = v instanceof Uint8Array ? Array.from(v) : v;
    }
    return out;
  };
  return JSON.stringify({
    file: fileName,
    format: smf.format,
    trackCount: smf.trackCount,
    division: smf.division,
    warnings: smf.warnings,
    tracks: smf.tracks.map((t, i) => ({ index: i + 1, offset: t.offset, length: t.length, warnings: t.warnings, events: t.events.map(clean) })),
  }, null, 1);
}

/**
 * Stuck-note check. Separates the three usual causes of notes that hang:
 *   missing  – a Note On whose Note Off never arrives (velocity 0 counts as Note Off);
 *   repeated – a Note On for a key that is already sounding on that channel, which many synths treat as one note;
 *   pedal    – sustain (CC 64) still down (value 64 or more) at the end of the file.
 * Each entry has track (1-based), channel (1-based), note, tick. Events are read in time order across all tracks.
 */
export function stuckNoteReport(smf) {
  const events = smf.tracks
    .flatMap((t, track) => t.events.filter((e) => e.kind === 'channel').map((e, i) => ({ e, track, i })))
    .sort((a, b) => a.e.tick - b.e.tick || a.track - b.track || a.i - b.i);
  const open = new Map();
  const pedal = new Map();
  const missing = [];
  const repeated = [];
  for (const { e, track } of events) {
    const key = e.channel * 128 + e.note;
    if (e.type === 'noteOn' && e.velocity > 0) {
      const list = open.get(key) ?? [];
      if (list.length) repeated.push({ track: track + 1, channel: e.channel + 1, note: e.note, tick: e.tick });
      list.push({ track, tick: e.tick });
      open.set(key, list);
    } else if (e.type === 'noteOn' || e.type === 'noteOff') {
      open.get(key)?.shift();
    } else if (e.type === 'controlChange' && e.controller === 64) {
      pedal.set(e.channel, { down: e.value >= 64, tick: e.tick, track });
    }
  }
  for (const [key, list] of open) for (const o of list) missing.push({ track: o.track + 1, channel: (key >> 7) + 1, note: key & 127, tick: o.tick });
  const pedalDown = [...pedal.entries()].filter(([, p]) => p.down).map(([channel, p]) => ({ track: p.track + 1, channel: channel + 1, tick: p.tick }));
  missing.sort((a, b) => a.tick - b.tick);
  return { missing, repeated, pedal: pedalDown, ok: !missing.length && !repeated.length && !pedalDown.length };
}

/**
 * Bytes from pasted text: hex ("4D 54 68 64 …", "0x4d,0x54", "4d546864…") or Base64 (with or without a
 * "data:audio/midi;base64," prefix). Returns a Uint8Array, or throws an Error saying what was wrong.
 */
export function parsePastedBytes(text) {
  const t = String(text ?? '').trim();
  if (!t) throw new Error('Paste the bytes of a MIDI file first.');
  const hexBody = t.replace(/0x/gi, '').replace(/[\s,;:]+/g, '');
  if (/^[0-9a-f]+$/i.test(hexBody) && /^(?:0x)?[0-9a-f]{2}([\s,;:]|$)|^(4d546864|52494646)/i.test(t.replace(/^\s+/, ''))) {
    if (hexBody.length % 2) throw new Error('The hex has an odd number of digits, so the last byte is incomplete.');
    return Uint8Array.from(hexBody.match(/../g), (h) => parseInt(h, 16));
  }
  const b64 = t.replace(/^data:[^,]*;base64,/i, '').replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/_-]+={0,2}$/.test(b64)) throw new Error('This is neither hex nor Base64.');
  let binary;
  try { binary = atob(b64.replace(/-/g, '+').replace(/_/g, '/')); } catch { throw new Error('This is neither hex nor valid Base64.'); }
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

/** A deep-linked example name, or null. Only plain file names of this site's .mid test files are accepted. */
export const exampleName = (value) => (typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,60}\.mid$/.test(value) ? value : null);

/** Reads a File/Blob into bytes, rejecting files that are far too large to be MIDI. */
export async function readMidiFile(file) {
  if (file.size > MAX_FILE_BYTES) throw new Error(`This file is ${formatBytes(file.size)}; MIDI files are rarely over a few megabytes, so it was not opened.`);
  if (file.size === 0) throw new Error('This file is empty.');
  return new Uint8Array(await file.arrayBuffer());
}

/** Wires a file input and a drop zone to `onFile(file)`. Dropping a file elsewhere on the page does nothing. */
export function bindFilePicker({ input, zone, onFile }) {
  const hasFiles = (e) => [...(e.dataTransfer?.types ?? [])].includes('Files');
  allowSameFile(input);
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (file) onFile(file);
  });
  zone.addEventListener('dragover', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    zone.classList.add('is-over');
  });
  zone.addEventListener('dragleave', (e) => {
    if (!zone.contains(e.relatedTarget)) zone.classList.remove('is-over');
  });
  zone.addEventListener('drop', (e) => {
    e.preventDefault();
    zone.classList.remove('is-over');
    const file = e.dataTransfer?.files?.[0];
    if (file) onFile(file);
  });
  // A file passed from another tool on this site (see handoff.mjs) opens straight away.
  const handed = typeof sessionStorage === 'undefined' ? null : takeFile();
  if (handed) setTimeout(() => onFile(new File([handed.bytes], handed.name), { source: 'handoff' }), 0);
  // Keep the browser from navigating away to a file dropped next to the zone.
  guardStrayDrops();
}

/** Lets the status message paint before a long synchronous parse. */
export const nextFrame = () => new Promise((resolve) => setTimeout(resolve, 30));

// ---------------------------------------------------------------- browser UI

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function fillTable(tbody, rows) {
  tbody.replaceChildren(
    ...rows.map((cells) => {
      const tr = el('tr');
      cells.forEach((c, i) => tr.append(el(i === 0 ? 'th' : 'td', c)));
      tr.firstChild.scope = 'row';
      return tr;
    }),
  );
}

function initAnalyzer(root) {
  const $ = (id) => root.querySelector('#' + id);
  const status = $('mfa-status');
  const alert = $('mfa-error');
  const results = $('mfa-results');
  const notice = $('mfa-notice');
  const trackSelect = $('mfa-track');
  const typeSelect = $('mfa-type');
  const channelSelect = $('mfa-channel');
  const tbody = $('mfa-events').tBodies[0];
  const more = $('mfa-more');
  const count = $('mfa-count');
  let current = null;
  let filtered = [];
  let shown = 0;
  const playFile = addPlayResultLink($('mfa-summary-heading'), () => current && {
    bytes: current.bytes,
    name: current.fileName,
  });

  $('mfa-hub').append(toolLinks('/tools/midi-file-analyzer/', () => current && { bytes: current.bytes, name: current.fileName }));

  function renderSummary(fileName, size, a) {
    const dl = $('mfa-summary');
    dl.replaceChildren();
    const item = (term, value) => {
      dl.append(el('dt', term));
      const dd = el('dd');
      if (Array.isArray(value)) {
        const ul = el('ul');
        value.forEach((v) => ul.append(el('li', v)));
        dd.append(ul);
      } else dd.textContent = value;
      dl.append(dd);
    };
    item('File', `${fileName} · ${formatBytes(size)}`);
    item('Format', a.formatText);
    item(
      'Tracks',
      a.declaredTracks === a.foundTracks
        ? `${a.foundTracks} (as declared in the header)`
        : `${a.foundTracks} found; the header declares ${a.declaredTracks}`,
    );
    item('Time division', a.divisionText);
    if (a.patterns.length > 1) item('Patterns', a.patterns.map((p) => `Pattern ${p.index + 1}: ${p.notes.toLocaleString('en-US')} notes, ${formatTime(p.seconds)}`));
    item(a.patterns.length > 1 ? 'Longest pattern' : 'Duration', `${formatTime(a.durationSeconds)} (m:ss.mmm), last event at tick ${a.lastTick}`);
    item('Notes', `${a.noteCount.toLocaleString('en-US')} notes in ${a.eventCount.toLocaleString('en-US')} events`);
    const tempoNote = a.ppq ? '' : ' (ignored for timing: this file uses SMPTE time)';
    item(
      'Tempo',
      a.tempos.length
        ? a.tempos.map((t) => `${t.bpm.toFixed(2)} BPM at ${t.where}, ${formatTime(t.seconds)}${tempoNote}`)
        : a.ppq
          ? 'No tempo events: players assume 120.00 BPM.'
          : 'No tempo events (not needed for SMPTE time).',
    );
    item('Time signatures', a.timeSigs.length ? a.timeSigs.map((t) => `${t.text} at ${t.where}`) : 'None: players assume 4/4.');
    item('Key signatures', a.keySigs.length ? a.keySigs.map((k) => `${k.text} at ${k.where}`) : 'None.');
    item('Warnings', a.warnings.length ? a.warnings : 'None: the file follows the structure rules checked here.');
    if (a.unknownChunks.length)
      item('Unknown chunks', a.unknownChunks.map((c) => `"${c.id}" at byte ${c.offset} (${hex(c.offset)}), ${c.length} bytes (skipped)`));
  }

  function renderStuck(smf, bytes, fileName) {
    const r = stuckNoteReport(smf);
    const list = $('mfa-stuck');
    const where = (f) => `track ${f.track}, channel ${f.channel}, tick ${f.tick}`;
    const items = [
      ...r.missing.slice(0, 20).map((f) => `Missing Note Off: ${noteName(f.note)} (${f.note}) started at ${where(f)} never ends.`),
      ...r.repeated.slice(0, 20).map((f) => `Repeated Note On: ${noteName(f.note)} (${f.note}) starts again at ${where(f)} while it is still sounding.`),
      ...r.pedal.map((f) => `Sustain pedal left down: CC 64 on channel ${f.channel} is pressed at tick ${f.tick} (track ${f.track}) and never released.`),
    ];
    const hidden = r.missing.length + r.repeated.length - Math.min(20, r.missing.length) - Math.min(20, r.repeated.length);
    if (hidden > 0) items.push(`…and ${hidden} more; use the event inspector to see them all.`);
    list.replaceChildren(...(items.length ? items : ['No stuck notes: every Note On has a release, no key is started twice, and no sustain pedal is left down.']).map((t) => el('li', t)));
    if (items.length) {
      // Offer the repair, passing this file along (same tab only; see handoff.mjs).
      const a = Object.assign(document.createElement('a'), { href: '/tools/midi-stuck-note-fixer/', textContent: 'Repair these in the MIDI stuck note fixer' });
      a.addEventListener('click', () => sendFile(bytes, fileName, '/tools/midi-stuck-note-fixer/'));
      const li = document.createElement('li');
      li.append(a);
      list.append(li);
    }
  }

  function renderChunks(bytes, smf) {
    const layout = chunkLayout(bytes, smf);
    fillTable($('mfa-chunks').tBodies[0], layout.rows.map((r) => [r.id, `${r.offset} (${hex(r.offset)})`, `${formatBytes(8 + r.length)} (8 + ${r.length.toLocaleString('en-US')})`, r.contents]));
    $('mfa-header-hex').textContent = layout.headerHex + (layout.riff ? '   (inside a RIFF .rmi wrapper)' : '');
  }

  function renderTracks(a) {
    fillTable(
      $('mfa-tracks').tBodies[0],
      a.tracks.map((t) => [
        String(t.index + 1),
        t.name || '(no name)',
        t.events.toLocaleString('en-US'),
        t.notes.toLocaleString('en-US'),
        t.channels.length ? t.channels.map(channelLabel).join(', ') : '—',
        t.programs.length ? t.programs.map((p) => `Ch ${p.channel + 1}: ${programLabel(p.program, p.channel)}`).join('; ') : '—',
        t.bytes.toLocaleString('en-US'),
      ]),
    );
    fillTable(
      $('mfa-channels').tBodies[0],
      a.channels.map((c) => [
        channelLabel(c.channel) + (c.channel === 9 ? ' (GM percussion)' : ''),
        c.events.toLocaleString('en-US'),
        c.notes.toLocaleString('en-US'),
        c.notes ? `${noteLabel(c.lowest)} – ${noteLabel(c.highest)}` : '—',
        c.channel === 9
          ? 'GM percussion: note numbers pick drum sounds' + (c.programs.length ? `; kit program ${c.programs.join(', ')}` : '')
          : c.programs.length
            ? c.programs.map((p) => programLabel(p, c.channel)).join('; ')
            : 'No program change (GM default: 0 · Acoustic Grand Piano)',
      ]),
    );
    if (!a.channels.length) fillTable($('mfa-channels').tBodies[0], [['—', '0', '0', '—', 'This file has no channel messages.']]);
    trackSelect.replaceChildren(new Option('All tracks (merged by tick)', '-1'));
    a.tracks.forEach((t) => trackSelect.append(new Option(`Track ${t.index + 1}${t.name ? ': ' + t.name : ''} (${t.events} events)`, String(t.index))));
    trackSelect.value = a.tracks.length > 1 ? '1' : '0';
    if (a.tracks.length > 1 && a.tracks[1].events === 0) trackSelect.value = '-1';
  }

  function appendRows() {
    const end = Math.min(filtered.length, shown + PAGE_SIZE);
    const fragment = document.createDocumentFragment();
    for (let i = shown; i < end; i++) {
      const c = rowCells(filtered[i], current.analysis.seconds);
      const tr = el('tr');
      for (const value of [c.tick, c.delta, c.time, c.offset, c.type, c.channel || '—', c.details]) tr.append(el('td', value));
      if (trackSelect.value === '-1') tr.prepend(el('td', c.track));
      fragment.append(tr);
    }
    tbody.append(fragment);
    shown = end;
    const remaining = filtered.length - shown;
    more.hidden = remaining <= 0;
    more.textContent = `Show ${Math.min(PAGE_SIZE, remaining).toLocaleString('en-US')} more (${remaining.toLocaleString('en-US')} not shown)`;
    count.textContent = filtered.length
      ? `Showing ${shown.toLocaleString('en-US')} of ${filtered.length.toLocaleString('en-US')} matching events.`
      : 'No events match these filters.';
  }

  function applyFilters() {
    if (!current) return;
    const track = Number(trackSelect.value);
    filtered = filterEvents(eventRows(current.smf, track), { type: typeSelect.value, channel: Number(channelSelect.value) });
    $('mfa-track-col').hidden = track !== -1;
    tbody.replaceChildren();
    shown = 0;
    appendRows();
  }

  async function load(bytes, fileName, from = 'file') {
    alert.replaceChildren();
    status.textContent = `Reading ${fileName}…`;
    await nextFrame();
    try {
      const smf = parseSmf(bytes, { recover: true });
      const analysis = analyze(smf);
      current = { smf, analysis, fileName, bytes };
      playFile.textContent = 'Play this file in the MIDI player';
      damageNotice(notice, analysis.damage, () => current && { bytes: current.bytes, name: current.fileName });
      renderSummary(fileName, bytes.length, analysis);
      renderChunks(bytes, smf);
      renderStuck(smf, bytes, fileName);
      renderTracks(analysis);
      results.hidden = false;
      applyFilters();
      track('midi-file-analyzer', 'run', from);
      current.source = from;
      status.textContent = `Analyzed ${fileName}: ${analysis.foundTracks} track(s), ${analysis.noteCount} notes, ${formatTime(analysis.durationSeconds)}.`;
      if (from === 'file' || from === 'sample') reveal(status);
    } catch (error) {
      current = null;
      results.hidden = true;
      status.textContent = '';
      notice.hidden = true;
      alert.append(el('p', errorMessage(error)));
      if (from === 'file') reveal(alert);
      track('midi-file-analyzer', 'error', from);
    }
  }

  bindFilePicker({
    input: $('mfa-file'),
    zone: $('mfa-drop'),
    onFile: async (file, meta) => {
      try {
        await load(await readMidiFile(file), file.name, meta?.source ?? 'file');
      } catch (error) {
        status.textContent = '';
        alert.replaceChildren(el('p', errorMessage(error)));
      }
    },
  });
  $('mfa-sample').addEventListener('click', () => load(makeSampleMidi(), 'sample-song.mid', 'sample'));
  $('mfa-paste-parse').addEventListener('click', () => {
    let bytes;
    try { bytes = parsePastedBytes($('mfa-paste').value); } catch (error) { alert.replaceChildren(el('p', error.message)); return; }
    load(bytes, 'pasted bytes', 'file');
  });

  // Deep links from guides: ?example=<one of this site's /downloads/ test files>&events=<event filter>.
  const params = new URLSearchParams(location.search);
  const events = params.get('events');
  if (events && [...typeSelect.options].some((o) => o.value === events)) typeSelect.value = events;
  const example = exampleName(params.get('example'));
  if (example) {
    status.textContent = `Loading the test file ${example}…`;
    fetch(`/downloads/${example}`)
      .then((res) => {
        if (!res.ok) throw new Error(`The test file ${example} could not be loaded (HTTP ${res.status}).`);
        return res.arrayBuffer();
      })
      .then(async (buffer) => {
        await load(new Uint8Array(buffer), example, 'example');
        if (!current) return;
        // Tempo and other meta events can sit in any track, so a filtered deep link shows all tracks.
        if (events) {
          trackSelect.value = '-1';
          applyFilters();
        }
        results.scrollIntoView({ block: 'start' });
      })
      .catch((error) => {
        status.textContent = '';
        alert.replaceChildren(el('p', error.message));
      });
  }
  for (const select of [trackSelect, typeSelect, channelSelect]) select.addEventListener('change', applyFilters);
  more.addEventListener('click', () => {
    appendRows();
    if (more.hidden) $('mfa-events-wrap').focus();
  });
  $('mfa-json').addEventListener('click', () => {
    if (!current) return;
    const url = URL.createObjectURL(new Blob([toJson(current.smf, { fileName: current.fileName })], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = current.fileName.replace(/\.(mid|midi|rmi|kar)$/i, '') + '.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    status.textContent = 'JSON of the whole parse created on your device.';
    track('midi-file-analyzer', 'download', current.source);
  });
  $('mfa-csv').addEventListener('click', () => {
    if (!current) return;
    const blob = new Blob([toCsv(filtered, current.analysis.seconds)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = current.fileName.replace(/\.(mid|midi|rmi|kar)$/i, '') + '-events.csv';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    status.textContent = `CSV with ${filtered.length.toLocaleString('en-US')} events created on your device.`;
    track('midi-file-analyzer', 'download', current.source);
  });
}

if (typeof document !== 'undefined') {
  const root = document.querySelector('#mfa');
  if (root) initAnalyzer(root);
}
