// Standard MIDI File (SMF) reading and writing, written from the MIDI 1.0 file specification.
// Runs unchanged in browsers and Node. No dependencies, no network.

export class SmfError extends Error {
  constructor(message, offset) {
    super(offset === undefined ? message : `${message} (byte ${offset})`);
    this.name = 'SmfError';
    this.offset = offset;
  }
}

export const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

/** MIDI note number to name with MIDI 60 = C4 (the convention used across this site). */
export function noteName(note) {
  return NOTE_NAMES[note % 12] + (Math.floor(note / 12) - 1);
}

// ---------------------------------------------------------------- variable-length quantities

/** Encodes 0..0x0FFFFFFF as a MIDI variable-length quantity (1–4 bytes). */
export function encodeVlq(value) {
  if (!Number.isInteger(value) || value < 0 || value > 0x0fffffff) throw new RangeError('VLQ value must be 0 to 268,435,455.');
  const bytes = [value & 0x7f];
  for (let v = value >>> 7; v > 0; v >>>= 7) bytes.unshift((v & 0x7f) | 0x80);
  return bytes;
}

/** Decodes a VLQ at `offset`. Returns { value, length }. Rejects quantities longer than 4 bytes. */
export function decodeVlq(bytes, offset) {
  let value = 0;
  for (let i = 0; i < 4; i++) {
    if (offset + i >= bytes.length) throw new SmfError('Unexpected end of data in a variable-length number', offset + i);
    const b = bytes[offset + i];
    value = (value << 7) | (b & 0x7f);
    if ((b & 0x80) === 0) return { value: value >>> 0, length: i + 1 };
  }
  throw new SmfError('Variable-length number is longer than 4 bytes', offset);
}

// ---------------------------------------------------------------- event classification

export const CHANNEL_MESSAGES = {
  0x8: { type: 'noteOff', label: 'Note Off', length: 2 },
  0x9: { type: 'noteOn', label: 'Note On', length: 2 },
  0xa: { type: 'polyAftertouch', label: 'Polyphonic aftertouch', length: 2 },
  0xb: { type: 'controlChange', label: 'Control Change', length: 2 },
  0xc: { type: 'programChange', label: 'Program Change', length: 1 },
  0xd: { type: 'channelAftertouch', label: 'Channel aftertouch', length: 1 },
  0xe: { type: 'pitchBend', label: 'Pitch bend', length: 2 },
};

export const META_TYPES = {
  0x00: 'Sequence number',
  0x01: 'Text',
  0x02: 'Copyright',
  0x03: 'Track name',
  0x04: 'Instrument name',
  0x05: 'Lyric',
  0x06: 'Marker',
  0x07: 'Cue point',
  0x08: 'Program name',
  0x09: 'Device name',
  0x20: 'Channel prefix',
  0x21: 'MIDI port',
  0x2f: 'End of track',
  0x51: 'Set tempo',
  0x54: 'SMPTE offset',
  0x58: 'Time signature',
  0x59: 'Key signature',
  0x7f: 'Sequencer-specific',
};

const TEXT_META = new Set([0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09]);
const MAJOR_KEYS = ['C♭', 'G♭', 'D♭', 'A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯'];
const MINOR_KEYS = ['A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯', 'G♯', 'D♯', 'A♯'];

/** Decodes text meta bytes. Many files use Latin-1 rather than UTF-8; fall back when UTF-8 is invalid. */
export function decodeText(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return Array.from(bytes, (b) => String.fromCharCode(b)).join('');
  }
}

/** Adds human-readable fields to a meta event in place and returns it. */
function describeMeta(event) {
  const d = event.data;
  event.label = META_TYPES[event.metaType] ?? `Unknown meta 0x${event.metaType.toString(16).padStart(2, '0')}`;
  if (TEXT_META.has(event.metaType)) event.text = decodeText(d);
  else if (event.metaType === 0x51 && d.length === 3) {
    event.microsecondsPerQuarter = (d[0] << 16) | (d[1] << 8) | d[2];
    event.bpm = 60_000_000 / event.microsecondsPerQuarter;
  } else if (event.metaType === 0x58 && d.length === 4) {
    event.numerator = d[0];
    event.denominator = 2 ** d[1];
    event.clocksPerClick = d[2];
    event.thirtySecondsPerQuarter = d[3];
  } else if (event.metaType === 0x59 && d.length === 2) {
    const sf = d[0] > 127 ? d[0] - 256 : d[0];
    event.sharpsFlats = sf;
    event.minor = d[1] === 1;
    if (sf >= -7 && sf <= 7) event.key = (event.minor ? MINOR_KEYS : MAJOR_KEYS)[sf + 7] + (event.minor ? ' minor' : ' major');
  } else if (event.metaType === 0x20 && d.length === 1) event.channel = d[0];
  else if (event.metaType === 0x21 && d.length === 1) event.port = d[0];
  else if (event.metaType === 0x54 && d.length === 5) event.smpte = { hours: d[0] & 0x1f, minutes: d[1], seconds: d[2], frames: d[3], fractionalFrames: d[4] };
  return event;
}

// ---------------------------------------------------------------- parsing

/** Position of a four-letter chunk name at or after `from` (before `to`), or -1. */
function findChunk(bytes, name, from, to = bytes.length) {
  const [a, b, c, d] = Array.from(name, (ch) => ch.charCodeAt(0));
  for (let i = Math.max(0, from); i + 4 <= to; i++) if (bytes[i] === a && bytes[i + 1] === b && bytes[i + 2] === c && bytes[i + 3] === d) return i;
  return -1;
}

/** Position of the next MTrk with its complete eight-byte header at or after `from`, or -1. */
function findTrackHeader(bytes, from) {
  const found = findChunk(bytes, 'MTrk', from);
  return found !== -1 && found + 8 <= bytes.length ? found : -1;
}

/**
 * Length (1 to 7) of a track header cut off by the end of the file, looking no further back than `from`; 0 if none.
 * Fewer than four letters of the name could be ordinary padding, so they count only when a track is `missing`.
 */
function cutOffTrackHeader(bytes, from, missing) {
  const name = [0x4d, 0x54, 0x72, 0x6b]; // MTrk
  for (let n = Math.min(7, bytes.length - from); n >= (missing ? 1 : 4); n--) {
    if (name.slice(0, n).every((b, i) => bytes[bytes.length - n + i] === b)) return n;
  }
  return 0;
}

/** What a file that is not MIDI looks like, from its first bytes, as advice for the person who chose it; or ''. */
export function identifyNonMidi(bytes) {
  const head = String.fromCharCode(...bytes.subarray(0, 512));
  const text = head.replace(/^\u00ef\u00bb\u00bf/, '').trimStart().toLowerCase();
  if (head.startsWith('ID3') || (bytes[0] === 0xff && [0xfb, 0xf3, 0xf2, 0xfa].includes(bytes[1]))) return 'It looks like an MP3 recording. Renaming audio to .mid does not turn it into MIDI';
  if (head.startsWith('RIFF') && head.slice(8, 12) === 'WAVE') return 'It looks like a WAV recording. Renaming audio to .mid does not turn it into MIDI';
  if (head.startsWith('OggS') || head.startsWith('fLaC') || head.slice(4, 8) === 'ftyp') return 'It looks like an audio or video recording, which holds sound rather than MIDI notes';
  if (head.startsWith('PK\u0003\u0004')) return 'It looks like a ZIP archive. Unzip it and open the .mid file inside; if it is a compressed .mxl score, use the MusicXML to MIDI converter';
  if (text.startsWith('<!doctype html') || text.startsWith('<html')) return 'It is a web page, so the download probably saved an error or sign-in page. Download the .mid file again';
  if (text.startsWith('<?xml') || text.startsWith('<score-')) return 'It looks like an XML file. If it is a MusicXML score, use the MusicXML to MIDI converter';
  if (head.startsWith('%PDF')) return 'It is a PDF document';
  if (bytes.length && bytes.subarray(0, 4096).every((b) => b === 0)) return 'It starts with nothing but zero bytes, so the copy or download probably failed. Get the file again';
  const start = bytes.subarray(0, 512);
  if (start.length && start.every((b) => (b >= 0x20 && b < 0x7f) || b === 9 || b === 10 || b === 13)) return 'It is a text file, not MIDI. If it lists MIDI bytes as hex, paste them into the MIDI file analyzer';
  return '';
}

/**
 * Parses a Standard MIDI File.
 * Returns { format, trackCount, division, tracks: [{ events, warnings }], warnings, unknownChunks, damage }.
 * Each event has: tick (absolute), delta, offset (byte position), kind ('channel' | 'meta' | 'sysex'),
 * and the fields for its kind. Channel events keep `status` and `data` so they can be re-written exactly.
 *
 * By default a broken event throws SmfError with its byte offset, and `recoverable` on the error says whether
 * { recover: true } could read part of the file. With { recover: true } the readable part is returned instead:
 * wrong track lengths are corrected from the next MTrk, stray bytes are skipped and a track is kept up to its first
 * unreadable event. `damage` then says, in plain sentences, what was wrong ([] for an intact file).
 */
export function parseSmf(input, { recover = false } = {}) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (recover) return readSmf(bytes, true);
  try {
    return readSmf(bytes, false);
  } catch (error) {
    if (error instanceof SmfError) {
      error.recoverable = false;
      try {
        readSmf(bytes, true);
        error.recoverable = true;
      } catch {
        // Nothing readable.
      }
    }
    throw error;
  }
}

function readSmf(bytes, recover) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (at) => String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);
  const warnings = [];
  const damage = [];
  if (bytes.length === 0) throw new SmfError('The file is empty (0 bytes)');
  if (bytes.length < 14) throw new SmfError('File is too short to be a Standard MIDI File');
  // RIFF-wrapped MIDI (.rmi): find the embedded MThd.
  let start = 0;
  if (ascii(0) === 'RIFF') {
    for (let i = 12; i + 8 <= bytes.length; ) {
      const id = ascii(i);
      const size = view.getUint32(i + 4, true);
      if (id === 'data') {
        start = i + 8;
        break;
      }
      i += 8 + size + (size & 1);
    }
  }
  if (start + 14 > bytes.length || ascii(start) !== 'MThd') {
    const found = recover ? findChunk(bytes, 'MThd', 0, Math.min(bytes.length, 65536)) : -1;
    if (found === -1 || found + 14 > bytes.length) {
      const hint = identifyNonMidi(bytes);
      throw new SmfError(`Missing MThd header: this is not a Standard MIDI File${hint ? `. ${hint}` : ''}`, start);
    }
    damage.push(`${found} extra byte(s) before the MIDI header were skipped.`);
    start = found;
  }
  const headerLength = view.getUint32(start + 4);
  if (headerLength < 6 && !recover) throw new SmfError('MThd header is shorter than 6 bytes', start + 4);
  const format = view.getUint16(start + 8);
  const trackCount = view.getUint16(start + 10);
  const divisionWord = view.getUint16(start + 12);
  if (format > 2) warnings.push(`Unknown format ${format}; reading tracks anyway.`);
  if (format === 0 && trackCount !== 1) warnings.push(`Format 0 should have exactly 1 track; the header says ${trackCount}.`);
  let division =
    divisionWord & 0x8000
      ? { type: 'smpte', framesPerSecond: 256 - (divisionWord >> 8), ticksPerFrame: divisionWord & 0xff }
      : { type: 'ppq', ticksPerQuarter: divisionWord };
  if (division.type === 'ppq' ? division.ticksPerQuarter === 0 : division.ticksPerFrame === 0) {
    const message = division.type === 'ppq' ? 'Time division is 0 ticks per quarter note' : 'Time division is 0 ticks per SMPTE frame';
    if (!recover) throw new SmfError(message, start + 12);
    damage.push(`${message}, which has no meaning; 480 ticks per quarter note was assumed, so the speed may be wrong.`);
    division = { type: 'ppq', ticksPerQuarter: 480 };
  } else if (division.type === 'smpte' && ![24, 25, 29, 30].includes(division.framesPerSecond)) {
    warnings.push(`SMPTE division uses ${division.framesPerSecond} frames per second; the MIDI file format defines only 24, 25, 29 (29.97 drop-frame) and 30.`);
  }

  const tracks = [];
  const unknownChunks = [];
  const isChunkName = (at) => at + 8 <= bytes.length && /^[\x20-\x7e]{4}$/.test(ascii(at));
  let at = start + 8 + headerLength;
  if (recover && (headerLength < 6 || !isChunkName(at))) {
    const next = findTrackHeader(bytes, start + 14);
    if (next !== -1 && next !== at) {
      damage.push(`The header length (${headerLength}) is wrong; tracks were found by searching for them.`);
      at = next;
    }
  }
  while (at + 8 <= bytes.length) {
    if (recover && !isChunkName(at)) {
      // Not a chunk: look for the next track. Padding after the last track is harmless.
      const next = findTrackHeader(bytes, at);
      if (next === -1) {
        const stray = bytes.length - at - cutOffTrackHeader(bytes, at, tracks.length < trackCount);
        if (stray) warnings.push(`${stray} byte(s) after the last track were ignored.`);
        break;
      }
      damage.push(`${next - at} stray byte(s) before track ${tracks.length + 1} were skipped.`);
      at = next;
    }
    const id = ascii(at);
    const length = view.getUint32(at + 4);
    const dataStart = at + 8;
    const number = tracks.length + 1;
    if (id !== 'MTrk') {
      if (dataStart + length > bytes.length) {
        // A length past the end of the file must not hide the tracks after it.
        const next = recover ? findTrackHeader(bytes, dataStart) : -1;
        if (next === -1) break;
        damage.push(`The ${id} block at byte ${at} says it is ${length} bytes, which is past the end of the file; reading went on at the next track.`);
        at = next;
        continue;
      }
      unknownChunks.push({ id, offset: at, length });
      at = dataStart + length;
      continue;
    }
    let dataEnd = Math.min(dataStart + length, bytes.length);
    let track = parseTrack(bytes, dataStart, dataEnd, tracks.length, recover);
    let next = dataStart + length;
    if (recover && (track.error || !track.ended || (next < bytes.length ? !isChunkName(next) : next > bytes.length))) {
      // Something is off: the stored length may be wrong. The next MTrk (or the end of the file) is the real limit.
      const found = findChunk(bytes, 'MTrk', dataStart);
      const limit = found === -1 ? bytes.length : found;
      const swallowed = limit < dataEnd && (track.error ? track.error.offset >= limit : track.end <= limit);
      const cutShort = limit > dataEnd && !track.ended;
      if (swallowed || cutShort) {
        const again = parseTrack(bytes, dataStart, limit, tracks.length, true);
        if (swallowed || again.events.length > track.events.length) {
          damage.push(`Track ${number}: the stored length (${length} bytes) is wrong; ${limit - dataStart} bytes up to ${found === -1 ? 'the end of the file' : 'the next track'} were read.`);
          track = again;
          dataEnd = limit;
          next = limit;
        }
      }
    }
    if (next > bytes.length) {
      const early = `Track ${number} says it is ${length} bytes but the file ends ${next - bytes.length} bytes early.`;
      warnings.push(early);
      damage.push(early);
    }
    if (track.error) damage.push(`${track.error.message.replace(/ \(byte \d+\)$/, '')} at byte ${track.error.offset}; the ${track.events.length} event(s) before it were kept and the rest of the track was not read.`);
    if (track.skipped) damage.push(`Track ${number}: ${track.skipped} live-only system message(s), which do not belong in a file, were skipped.`);
    tracks.push({ events: track.events, warnings: track.warnings, length: dataEnd - dataStart, offset: at });
    at = next;
  }
  const cutOff = at < bytes.length ? cutOffTrackHeader(bytes, at, tracks.length < trackCount) : 0;
  if (cutOff) {
    const text = `The file ends inside the header of track ${tracks.length + 1}: it has only ${cutOff} of the 8 bytes needed (byte ${bytes.length - cutOff}), so that track is missing.`;
    warnings.push(text);
    damage.push(text);
  }
  if (tracks.length !== trackCount) {
    const text = `Header declares ${trackCount} track(s); ${tracks.length} track chunk(s) were found.`;
    warnings.push(text);
    if (tracks.length < trackCount) damage.push(text);
  }
  if (tracks.length === 0) throw new SmfError('No MTrk track chunk was found');
  if (recover && damage.length && tracks.every((t) => t.events.length === 0)) throw new SmfError('The file is damaged and no events could be read from its tracks');
  return { format, trackCount, division, tracks, warnings, unknownChunks, damage: recover ? damage : [], byteLength: bytes.length };
}

/** Reads one track. In recover mode an unreadable event ends the track (`error`) instead of throwing. */
function parseTrack(bytes, startOffset, endOffset, index, recover) {
  const events = [];
  const warnings = [];
  let at = startOffset;
  let tick = 0;
  let running = null;
  let ended = false;
  let error = null;
  let skipped = 0;
  const fail = (message, offset) => { throw new SmfError(`Track ${index + 1}: ${message}`, offset); };
  const readEvent = () => {
    const eventOffset = at;
    const delta = decodeVlq(bytes, at);
    at += delta.length;
    tick += delta.value;
    if (at >= endOffset) fail('event is cut off after its delta time', at);
    let status = bytes[at];
    if (status < 0x80) {
      if (running === null) fail('data byte with no running status', at);
      status = running;
    } else at += 1;

    if (status === 0xff) {
      if (at >= endOffset) fail('meta event is cut off', at);
      const metaType = bytes[at++];
      const len = decodeVlq(bytes, at);
      at += len.length;
      if (at + len.value > endOffset) fail('meta event data runs past the end of the track', at);
      const data = bytes.slice(at, at + len.value);
      at += len.value;
      events.push(describeMeta({ kind: 'meta', tick, delta: delta.value, offset: eventOffset, metaType, data }));
      if (metaType === 0x2f) {
        ended = true;
        if (at < endOffset) warnings.push(`${endOffset - at} byte(s) after End of Track were ignored.`);
      }
    } else if (status === 0xf0 || status === 0xf7) {
      const len = decodeVlq(bytes, at);
      at += len.length;
      if (at + len.value > endOffset) fail('system exclusive data runs past the end of the track', at);
      const data = bytes.slice(at, at + len.value);
      at += len.value;
      events.push({ kind: 'sysex', tick, delta: delta.value, offset: eventOffset, status, data, label: status === 0xf0 ? 'System exclusive' : 'Sysex continuation/escape' });
    } else if (status >= 0x80 && status <= 0xef) {
      const info = CHANNEL_MESSAGES[status >> 4];
      if (at + info.length > endOffset) fail(`${info.label} is cut off`, at);
      const data = Array.from(bytes.slice(at, at + info.length));
      if (data.some((b) => b > 0x7f)) fail(`${info.label} has a data byte above 127`, at);
      running = status;
      at += info.length;
      events.push(channelEvent(tick, delta.value, eventOffset, status, data));
    } else {
      if (!recover) fail(`unexpected status byte 0x${status.toString(16)}`, at - 1);
      // Song position, clock and other live messages: step over them and their data bytes.
      at += status === 0xf2 ? 2 : status === 0xf1 || status === 0xf3 ? 1 : 0;
      skipped += 1;
    }
  };
  while (at < endOffset && !ended) {
    if (!recover) {
      readEvent();
      continue;
    }
    try {
      readEvent();
    } catch (e) {
      if (!(e instanceof SmfError)) throw e;
      if (!e.message.startsWith('Track ')) e.message = `Track ${index + 1}: ${e.message}`;
      error = e;
      break;
    }
  }
  if (!ended) warnings.push('Track has no End of Track event.');
  return { events, warnings, ended, error, skipped, end: at };
}

function channelEvent(tick, delta, offset, status, data) {
  const kind = CHANNEL_MESSAGES[status >> 4];
  const event = { kind: 'channel', tick, delta, offset, status, data, type: kind.type, label: kind.label, channel: status & 0x0f };
  if (kind.type === 'noteOn' || kind.type === 'noteOff' || kind.type === 'polyAftertouch') {
    event.note = data[0];
    event.velocity = data[1];
  } else if (kind.type === 'controlChange') {
    event.controller = data[0];
    event.value = data[1];
  } else if (kind.type === 'programChange') event.program = data[0];
  else if (kind.type === 'channelAftertouch') event.pressure = data[0];
  else if (kind.type === 'pitchBend') event.bend = ((data[1] << 7) | data[0]) - 8192;
  return event;
}

// ---------------------------------------------------------------- timing

/**
 * Builds a function that converts absolute ticks to seconds.
 * PPQ files use every Set Tempo event from all tracks (format 1 keeps them in track 1, but files vary);
 * the default tempo is 120 BPM. SMPTE files use a fixed tick rate. In format 2 every track is a separate pattern with
 * its own tempo, so only the events of track `pattern` count.
 */
export function tempoMap(smf, pattern = 0) {
  if (smf.division.type === 'smpte') {
    const fps = smf.division.framesPerSecond === 29 ? 29.97 : smf.division.framesPerSecond;
    const rate = fps * smf.division.ticksPerFrame;
    return { changes: [], ticksToSeconds: (tick) => tick / rate, secondsToTicks: (s) => s * rate };
  }
  const tpq = smf.division.ticksPerQuarter;
  const tracks = smf.format === 2 ? smf.tracks.slice(pattern, pattern + 1) : smf.tracks;
  const raw = tracks
    .flatMap((t) => t.events)
    .filter((e) => e.kind === 'meta' && e.metaType === 0x51 && e.microsecondsPerQuarter)
    .map((e) => ({ tick: e.tick, microsecondsPerQuarter: e.microsecondsPerQuarter }))
    .sort((a, b) => a.tick - b.tick);
  const changes = [];
  for (const c of raw) {
    if (changes.length && changes[changes.length - 1].tick === c.tick) changes[changes.length - 1] = c;
    else changes.push(c);
  }
  const segments = [];
  let tick = 0;
  let seconds = 0;
  let uspq = 500_000;
  for (const c of changes) {
    seconds += ((c.tick - tick) * uspq) / tpq / 1e6;
    tick = c.tick;
    uspq = c.microsecondsPerQuarter;
    segments.push({ tick, seconds, uspq });
  }
  const at = (t) => {
    let lo = 0;
    let hi = segments.length - 1;
    let found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (segments[mid].tick <= t) {
        found = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    return found === -1 ? { tick: 0, seconds: 0, uspq: 500_000 } : segments[found];
  };
  return {
    changes: changes.map((c) => ({ ...c, bpm: 60_000_000 / c.microsecondsPerQuarter })),
    ticksToSeconds: (t) => {
      const s = at(t);
      return s.seconds + ((t - s.tick) * s.uspq) / tpq / 1e6;
    },
  };
}

// ---------------------------------------------------------------- notes

/**
 * Pairs Note On/Off events into notes. A Note On with velocity 0 counts as a Note Off.
 * Overlapping notes on the same channel and pitch are closed first-in, first-out.
 * Notes still sounding when the track ends are closed at the track's last tick (`unterminated: true`).
 * Without `given` (a tempo map), each pattern of a format 2 file is timed by its own tempo.
 */
export function extractNotes(smf, given) {
  const notes = [];
  const shared = given ?? tempoMap(smf);
  smf.tracks.forEach((track, trackIndex) => {
    const map = smf.format === 2 && !given ? tempoMap(smf, trackIndex) : shared;
    const open = new Map();
    let lastTick = 0;
    for (const e of track.events) {
      lastTick = Math.max(lastTick, e.tick);
      if (e.kind !== 'channel' || (e.type !== 'noteOn' && e.type !== 'noteOff')) continue;
      const key = e.channel * 128 + e.note;
      if (e.type === 'noteOn' && e.velocity > 0) {
        if (!open.has(key)) open.set(key, []);
        open.get(key).push(e);
      } else {
        const queue = open.get(key);
        const on = queue?.shift();
        if (on) notes.push(makeNote(trackIndex, on, e.tick, map, false));
      }
    }
    for (const queue of open.values()) for (const on of queue) notes.push(makeNote(trackIndex, on, lastTick, map, true));
  });
  return notes.sort((a, b) => a.startTick - b.startTick || a.pitch - b.pitch);
}

function makeNote(track, on, endTick, map, unterminated) {
  return {
    track,
    channel: on.channel,
    pitch: on.note,
    velocity: on.velocity,
    startTick: on.tick,
    endTick,
    start: map.ticksToSeconds(on.tick),
    end: map.ticksToSeconds(endTick),
    unterminated,
  };
}

/** The last tick of any track. Ticks never decrease inside a track, so only each last event matters. */
export function lastTickOf(smf) {
  let last = 0;
  for (const t of smf.tracks) if (t.events.length) last = Math.max(last, t.events[t.events.length - 1].tick);
  return last;
}

/** One pattern of a format 2 file on its own, still format 2, so tempo and notes come from that track only. */
export const singlePattern = (smf, index) => ({ ...smf, tracks: [smf.tracks[index]] });

/** The format a changed file can be written in: format 0 allows one track only, and formats above 2 do not exist. */
export const writableFormat = (smf) => (smf.format > 2 || (smf.format === 0 && smf.tracks.length !== 1) ? 1 : smf.format);

/** Summary statistics used by the analyzer and player. For format 2 the duration is that of the longest pattern. */
export function summarize(smf) {
  const map = tempoMap(smf);
  const notes = extractNotes(smf);
  const lastTick = lastTickOf(smf);
  const durationSeconds = smf.format === 2
    ? Math.max(0, ...smf.tracks.map((t, i) => tempoMap(smf, i).ticksToSeconds(t.events.at(-1)?.tick ?? 0)))
    : map.ticksToSeconds(lastTick);
  const channels = new Map();
  for (const t of smf.tracks)
    for (const e of t.events) {
      if (e.kind !== 'channel') continue;
      const c = channels.get(e.channel) ?? { channel: e.channel, events: 0, notes: 0, programs: new Set(), lowest: 127, highest: 0 };
      c.events += 1;
      if (e.type === 'programChange') c.programs.add(e.program);
      channels.set(e.channel, c);
    }
  for (const n of notes) {
    const c = channels.get(n.channel);
    c.notes += 1;
    c.lowest = Math.min(c.lowest, n.pitch);
    c.highest = Math.max(c.highest, n.pitch);
  }
  return {
    durationSeconds,
    lastTick,
    tempoChanges: map.changes,
    notes,
    channels: [...channels.values()].sort((a, b) => a.channel - b.channel).map((c) => ({ ...c, programs: [...c.programs] })),
    eventCount: smf.tracks.reduce((n, t) => n + t.events.length, 0),
  };
}

// ---------------------------------------------------------------- writing

/** Bytes for a channel message. Channel is 0–15; data bytes are masked to 7 bits by the caller's validation. */
export function channelBytes(type, channel, ...data) {
  const code = Object.entries(CHANNEL_MESSAGES).find(([, v]) => v.type === type);
  if (!code) throw new RangeError(`Unknown channel message ${type}`);
  if (!Number.isInteger(channel) || channel < 0 || channel > 15) throw new RangeError('MIDI channel must be 0 to 15.');
  if (data.length !== code[1].length || data.some((b) => !Number.isInteger(b) || b < 0 || b > 127)) throw new RangeError(`${type} needs ${code[1].length} data byte(s) from 0 to 127.`);
  return [(Number(code[0]) << 4) | channel, ...data];
}

/** Bytes for a meta event (without delta). */
export function metaBytes(type, data) {
  return [0xff, type, ...encodeVlq(data.length), ...data];
}

export const tempoMeta = (bpm) => {
  const us = Math.round(60_000_000 / bpm);
  if (us < 1 || us > 0xffffff) throw new RangeError('Tempo is out of range for a MIDI file.');
  return metaBytes(0x51, [us >> 16, (us >> 8) & 0xff, us & 0xff]);
};
export const timeSignatureMeta = (numerator, denominator) => metaBytes(0x58, [numerator, Math.log2(denominator), 24, 8]);
/** Key signature: `sharps` from -7 (seven flats) to 7 (seven sharps), `minor` 0 for major or 1 for minor. */
export const keySignatureMeta = (sharps, minor = 0) => metaBytes(0x59, [sharps & 0xff, minor ? 1 : 0]);
export const textMeta = (type, text) => metaBytes(type, Array.from(new TextEncoder().encode(text)));

/** Re-creates the bytes of a parsed event (without delta). Used to write a modified parse back out. */
export function eventBytes(event) {
  if (event.kind === 'channel') return [event.status, ...event.data];
  if (event.kind === 'meta') return metaBytes(event.metaType, Array.from(event.data));
  return [event.status, ...encodeVlq(event.data.length), ...event.data];
}

/**
 * Writes a Standard MIDI File.
 * tracks: arrays of { tick, bytes } (bytes without delta). Events are sorted by tick with a stable sort,
 * so callers control same-tick order. End of Track is appended (any earlier End of Track is dropped).
 * division: ticks per quarter note (number) or the raw parsed division object.
 */
export function writeSmf({ format = 1, division = 480, tracks }) {
  if (![0, 1, 2].includes(format)) throw new RangeError('Format must be 0, 1 or 2.');
  if (format === 0 && tracks.length !== 1) throw new RangeError('Format 0 needs exactly one track.');
  let divisionWord;
  if (typeof division === 'number') {
    if (!Number.isInteger(division) || division < 1 || division > 0x7fff) throw new RangeError('Ticks per quarter must be 1 to 32,767.');
    divisionWord = division;
  } else if (division.type === 'ppq') divisionWord = division.ticksPerQuarter;
  else divisionWord = (((256 - division.framesPerSecond) & 0xff) << 8) | division.ticksPerFrame;
  const out = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, format, tracks.length >> 8, tracks.length & 0xff, divisionWord >> 8, divisionWord & 0xff];
  for (const track of tracks) {
    const events = track
      .map((e, i) => ({ ...e, i }))
      .filter((e) => !(e.bytes[0] === 0xff && e.bytes[1] === 0x2f))
      .sort((a, b) => a.tick - b.tick || a.i - b.i);
    const body = [];
    let last = 0;
    for (const e of events) {
      if (!Number.isInteger(e.tick) || e.tick < 0) throw new RangeError('Event ticks must be non-negative integers.');
      body.push(...encodeVlq(e.tick - last));
      for (const b of e.bytes) body.push(b); // one at a time: a long System Exclusive message has too many bytes to spread
      last = e.tick;
    }
    const endTick = Math.max(last, ...track.filter((e) => e.bytes[0] === 0xff && e.bytes[1] === 0x2f).map((e) => e.tick));
    body.push(...encodeVlq(endTick - last), 0xff, 0x2f, 0x00);
    const n = body.length;
    out.push(0x4d, 0x54, 0x72, 0x6b, (n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff);
    for (let i = 0; i < n; i += 8192) out.push(...body.slice(i, i + 8192));
  }
  return Uint8Array.from(out);
}

/** Re-serializes a parsed file, optionally transforming each event. Returns new bytes. */
export function rewriteSmf(smf, transform = (e) => e) {
  return writeSmf({
    format: writableFormat(smf),
    division: smf.division,
    tracks: smf.tracks.map((t) =>
      t.events
        .map((e) => transform(e))
        .filter(Boolean)
        .map((e) => ({ tick: e.tick, bytes: eventBytes(e) })),
    ),
  });
}

// ---------------------------------------------------------------- General MIDI program names (GM Level 1 sound set)

/** General MIDI Level 1 percussion key map: channel 10, keys 35–81. */
export const GM_PERCUSSION = [
  'Acoustic Bass Drum', 'Bass Drum 1', 'Side Stick', 'Acoustic Snare', 'Hand Clap', 'Electric Snare', 'Low Floor Tom', 'Closed Hi-Hat',
  'High Floor Tom', 'Pedal Hi-Hat', 'Low Tom', 'Open Hi-Hat', 'Low-Mid Tom', 'Hi-Mid Tom', 'Crash Cymbal 1', 'High Tom',
  'Ride Cymbal 1', 'Chinese Cymbal', 'Ride Bell', 'Tambourine', 'Splash Cymbal', 'Cowbell', 'Crash Cymbal 2', 'Vibraslap',
  'Ride Cymbal 2', 'Hi Bongo', 'Low Bongo', 'Mute Hi Conga', 'Open Hi Conga', 'Low Conga', 'High Timbale', 'Low Timbale',
  'High Agogo', 'Low Agogo', 'Cabasa', 'Maracas', 'Short Whistle', 'Long Whistle', 'Short Guiro', 'Long Guiro',
  'Claves', 'Hi Wood Block', 'Low Wood Block', 'Mute Cuica', 'Open Cuica', 'Mute Triangle', 'Open Triangle',
]; // notes 35–81

/** A key's name: the GM drum on channel 10 (0-based 9), otherwise the pitch name. */
export const keyName = (note, channel) => (channel === 9 && note >= 35 && note <= 81 ? GM_PERCUSSION[note - 35] : noteName(note));

export const GM_PROGRAMS = [
  'Acoustic Grand Piano', 'Bright Acoustic Piano', 'Electric Grand Piano', 'Honky-tonk Piano', 'Electric Piano 1', 'Electric Piano 2', 'Harpsichord', 'Clavi',
  'Celesta', 'Glockenspiel', 'Music Box', 'Vibraphone', 'Marimba', 'Xylophone', 'Tubular Bells', 'Dulcimer',
  'Drawbar Organ', 'Percussive Organ', 'Rock Organ', 'Church Organ', 'Reed Organ', 'Accordion', 'Harmonica', 'Tango Accordion',
  'Acoustic Guitar (nylon)', 'Acoustic Guitar (steel)', 'Electric Guitar (jazz)', 'Electric Guitar (clean)', 'Electric Guitar (muted)', 'Overdriven Guitar', 'Distortion Guitar', 'Guitar Harmonics',
  'Acoustic Bass', 'Electric Bass (finger)', 'Electric Bass (pick)', 'Fretless Bass', 'Slap Bass 1', 'Slap Bass 2', 'Synth Bass 1', 'Synth Bass 2',
  'Violin', 'Viola', 'Cello', 'Contrabass', 'Tremolo Strings', 'Pizzicato Strings', 'Orchestral Harp', 'Timpani',
  'String Ensemble 1', 'String Ensemble 2', 'Synth Strings 1', 'Synth Strings 2', 'Choir Aahs', 'Voice Oohs', 'Synth Voice', 'Orchestra Hit',
  'Trumpet', 'Trombone', 'Tuba', 'Muted Trumpet', 'French Horn', 'Brass Section', 'Synth Brass 1', 'Synth Brass 2',
  'Soprano Sax', 'Alto Sax', 'Tenor Sax', 'Baritone Sax', 'Oboe', 'English Horn', 'Bassoon', 'Clarinet',
  'Piccolo', 'Flute', 'Recorder', 'Pan Flute', 'Blown Bottle', 'Shakuhachi', 'Whistle', 'Ocarina',
  'Lead 1 (square)', 'Lead 2 (sawtooth)', 'Lead 3 (calliope)', 'Lead 4 (chiff)', 'Lead 5 (charang)', 'Lead 6 (voice)', 'Lead 7 (fifths)', 'Lead 8 (bass + lead)',
  'Pad 1 (new age)', 'Pad 2 (warm)', 'Pad 3 (polysynth)', 'Pad 4 (choir)', 'Pad 5 (bowed)', 'Pad 6 (metallic)', 'Pad 7 (halo)', 'Pad 8 (sweep)',
  'FX 1 (rain)', 'FX 2 (soundtrack)', 'FX 3 (crystal)', 'FX 4 (atmosphere)', 'FX 5 (brightness)', 'FX 6 (goblins)', 'FX 7 (echoes)', 'FX 8 (sci-fi)',
  'Sitar', 'Banjo', 'Shamisen', 'Koto', 'Kalimba', 'Bag pipe', 'Fiddle', 'Shanai',
  'Tinkle Bell', 'Agogo', 'Steel Drums', 'Woodblock', 'Taiko Drum', 'Melodic Tom', 'Synth Drum', 'Reverse Cymbal',
  'Guitar Fret Noise', 'Breath Noise', 'Seashore', 'Bird Tweet', 'Telephone Ring', 'Helicopter', 'Applause', 'Gunshot',
];
