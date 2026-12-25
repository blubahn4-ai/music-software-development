// MIDI file analyzer: analysis helpers, importable in Node. The page's own interface is in midi-file-analyzer-ui.mjs,
// and helpers that other tools need are in midi-file-common.mjs. Nothing is uploaded.
import { GM_PROGRAMS, extractNotes, noteName, singlePattern, summarize, tempoMap } from '../lib/smf.mjs';
import { hex } from './midi-error.mjs';
import { formatPosition, formatTime, makeBarCounter, timeSignatures } from './midi-file-common.mjs';
import { stuckNoteReport } from './stuck-report.mjs';

export * from './midi-file-common.mjs';
export { hex, stuckNoteReport };

export const PAGE_SIZE = 500;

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

/**
 * One row per note, for a spreadsheet: start and length in seconds and ticks. Note names use a plain # so that they
 * survive any import setting. In a format 2 file each track is timed by its own tempo.
 */
export function notesToCsv(smf) {
  const rows = extractNotes(smf).map((n) => [
    n.track + 1, n.channel + 1, noteName(n.pitch).replace('♯', '#'), n.pitch, n.velocity,
    n.start.toFixed(3), (n.end - n.start).toFixed(3), n.startTick, n.endTick - n.startTick,
  ].join(','));
  return ['Track,Channel,Note,MIDI number,Velocity,Start (s),Duration (s),Start tick,Duration (ticks)', ...rows].join('\r\n') + '\r\n';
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

