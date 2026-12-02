// A deliberately small Standard MIDI File reader and writer, shown in full on /midi-files/.
// The site's tools use the fuller, more defensive src/lib/smf.mjs; this file is for learning.

// #region vlq
/** Encodes 0..0x0FFFFFFF as a variable-length quantity: 7 bits per byte, high bit = "more follows". */
export function writeVlq(value) {
  if (!Number.isInteger(value) || value < 0 || value > 0x0fffffff) throw new RangeError('VLQ out of range');
  const bytes = [value & 0x7f];
  while ((value >>>= 7) > 0) bytes.unshift((value & 0x7f) | 0x80);
  return bytes;
}

/** Decodes a VLQ starting at pos. Returns [value, nextPos]. */
export function readVlq(bytes, pos) {
  let value = 0;
  for (let i = 0; i < 4; i++) {
    const byte = bytes[pos++];
    if (byte === undefined) throw new Error('VLQ runs past the end of the data');
    value = (value << 7) | (byte & 0x7f);
    if ((byte & 0x80) === 0) return [value, pos];
  }
  throw new Error('VLQ is longer than 4 bytes');
}
// #endregion vlq

// #region write
const u32 = (n) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
const u16 = (n) => [(n >>> 8) & 0xff, n & 0xff];
const ascii = (s) => Array.from(s, (c) => c.charCodeAt(0));

/** Tempo meta event bytes (without delta) for a BPM value. */
export const tempoEvent = (bpm) => {
  const us = Math.round(60_000_000 / bpm);
  return [0xff, 0x51, 0x03, (us >> 16) & 0xff, (us >> 8) & 0xff, us & 0xff];
};

/**
 * tracks: one array per track of { tick, bytes }, where tick is absolute and bytes is a complete
 * event without its delta. One track is written as format 0, several as format 1.
 */
export function writeMidiFile({ ppq = 480, tracks }) {
  const out = [...ascii('MThd'), ...u32(6), ...u16(tracks.length === 1 ? 0 : 1), ...u16(tracks.length), ...u16(ppq)];
  for (const events of tracks) {
    const body = [];
    let last = 0;
    for (const { tick, bytes } of [...events].sort((a, b) => a.tick - b.tick)) { // sort is stable
      body.push(...writeVlq(tick - last), ...bytes);
      last = tick;
    }
    body.push(0x00, 0xff, 0x2f, 0x00); // End of Track, required as the last event
    out.push(...ascii('MTrk'), ...u32(body.length), ...body);
  }
  return Uint8Array.from(out);
}
// #endregion write

// #region read
/** Returns { format, trackCount, ppq, tracks: [[event]] } with absolute ticks on every event. */
export function readMidiFile(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const id = (at) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (id(0) !== 'MThd') throw new Error('Not a Standard MIDI File');
  const division = view.getUint16(12);
  if (division & 0x8000) throw new Error('SMPTE time division is not handled by this example');
  const file = { format: view.getUint16(8), trackCount: view.getUint16(10), ppq: division, tracks: [] };
  let pos = 8 + view.getUint32(4); // skip the header, whatever its declared length
  while (pos + 8 <= bytes.length) {
    const end = pos + 8 + view.getUint32(pos + 4);
    if (id(pos) === 'MTrk') file.tracks.push(readTrack(bytes, pos + 8, Math.min(end, bytes.length)));
    pos = end; // unknown chunk types are skipped, as the specification requires
  }
  return file;
}

function readTrack(bytes, pos, end) {
  const events = [];
  let tick = 0;
  let running = 0;
  while (pos < end) {
    let delta, length;
    [delta, pos] = readVlq(bytes, pos);
    tick += delta;
    let status = bytes[pos];
    if (status & 0x80) pos++;
    else if (running) status = running; // running status: a data byte reuses the previous status
    else throw new Error(`Data byte without a status byte at ${pos}`);

    if (status === 0xff) {
      const type = bytes[pos++];
      [length, pos] = readVlq(bytes, pos);
      events.push({ tick, meta: type, data: bytes.slice(pos, pos + length) });
      pos += length;
      if (type === 0x2f) break; // End of Track
    } else if (status === 0xf0 || status === 0xf7) {
      [length, pos] = readVlq(bytes, pos);
      events.push({ tick, sysex: status, data: bytes.slice(pos, pos + length) });
      pos += length;
    } else if (status < 0xf0) {
      running = status;
      const size = status >> 4 === 0xc || status >> 4 === 0xd ? 1 : 2; // program change, channel pressure
      events.push({ tick, status, data: [...bytes.subarray(pos, pos + size)] });
      pos += size;
    } else {
      throw new Error(`Status 0x${status.toString(16)} is not allowed in a MIDI file (byte ${pos - 1})`);
    }
  }
  return events;
}
// #endregion read
