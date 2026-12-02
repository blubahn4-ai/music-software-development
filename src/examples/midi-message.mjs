// MIDI 1.0 message decoding for live data (Web MIDI, serial, USB) — runs in browsers and Node.
// Shown on /midi-messages/ and used by the Web MIDI monitor on /web-midi-api/.

// #region describe
const CHANNEL_TYPES = {
  0x8: ['noteOff', 2], 0x9: ['noteOn', 2], 0xa: ['polyPressure', 2], 0xb: ['controlChange', 2],
  0xc: ['programChange', 1], 0xd: ['channelPressure', 1], 0xe: ['pitchBend', 2],
};
const SYSTEM_TYPES = {
  0xf0: 'sysex', 0xf1: 'timecodeQuarterFrame', 0xf2: 'songPosition', 0xf3: 'songSelect',
  0xf6: 'tuneRequest', 0xf7: 'endOfExclusive', 0xf8: 'clock', 0xfa: 'start', 0xfb: 'continue',
  0xfc: 'stop', 0xfe: 'activeSensing', 0xff: 'reset',
};

/** Number of data bytes that follow a status byte (-1 = sysex, ends at F7; null = undefined status). */
export function dataLength(status) {
  if (status >= 0x80 && status < 0xf0) return CHANNEL_TYPES[status >> 4][1];
  if (status === 0xf0) return -1;
  if (status === 0xf1 || status === 0xf3) return 1;
  if (status === 0xf2) return 2;
  return SYSTEM_TYPES[status] ? 0 : null;
}

/** Turns one complete message (array or Uint8Array) into a plain object. Channels are reported 1–16. */
export function describeMessage(bytes) {
  const [status, d1, d2] = bytes;
  if (status >= 0xf0) {
    const msg = { type: SYSTEM_TYPES[status] ?? 'undefined', status };
    if (status === 0xf2) msg.beats = d1 | (d2 << 7); // song position in sixteenth notes
    if (status === 0xf3) msg.song = d1;
    if (status === 0xf0) msg.length = bytes.length;
    return msg;
  }
  const [type] = CHANNEL_TYPES[status >> 4];
  const msg = { type, channel: (status & 0x0f) + 1 };
  switch (type) {
    case 'noteOn':
      if (d2 === 0) return { type: 'noteOff', channel: msg.channel, note: d1, velocity: 0, zeroVelocityNoteOn: true };
      return { ...msg, note: d1, velocity: d2 };
    case 'noteOff':
      return { ...msg, note: d1, velocity: d2 };
    case 'polyPressure':
      return { ...msg, note: d1, pressure: d2 };
    case 'controlChange':
      return { ...msg, controller: d1, value: d2 };
    case 'programChange':
      return { ...msg, program: d1 }; // 0–127; patch lists usually print 1–128
    case 'channelPressure':
      return { ...msg, pressure: d1 };
    case 'pitchBend': {
      const value = d1 | (d2 << 7); // 14 bits: LSB first, then MSB
      return { ...msg, value, bend: value - 8192 }; // 8192 = centre, range -8192..+8191
    }
  }
}
// #endregion describe

// #region hex
export const toHex = (bytes) => Array.from(bytes, (b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
// #endregion hex

// #region stream
/**
 * Byte-stream parser for a raw MIDI 1.0 wire (UART, BLE payloads, a serial log).
 * Handles running status, system real-time bytes interleaved inside other messages,
 * and system exclusive. Calls onMessage(Uint8Array) once per complete message.
 */
export function createStreamParser(onMessage) {
  let running = 0; // last channel status, reused when a message starts with a data byte
  let buffer = [];
  let needed = 0;
  let sysex = null;
  return function push(byte) {
    if (byte >= 0xf8) return onMessage(Uint8Array.of(byte)); // real-time: never disturbs anything
    if (byte === 0xf0) {
      sysex = [byte];
      running = 0;
      buffer = [];
      return;
    }
    if (byte === 0xf7) {
      if (sysex) onMessage(Uint8Array.from([...sysex, byte]));
      sysex = null;
      return;
    }
    if (byte & 0x80) {
      sysex = null; // any other status byte ends an unterminated sysex (it is dropped)
      buffer = [];
      running = byte < 0xf0 ? byte : 0; // system common (and undefined F4/F5) cancels running status
      const length = dataLength(byte);
      if (length === null) return; // F4, F5: undefined, ignore
      if (length === 0) return onMessage(Uint8Array.of(byte)); // F6 tune request
      buffer = [byte];
      needed = length;
      return;
    }
    if (sysex) return void sysex.push(byte);
    if (buffer.length === 0) {
      if (!running) return; // stray data byte with no status: ignore
      buffer = [running];
      needed = dataLength(running);
    }
    buffer.push(byte);
    if (buffer.length === needed + 1) {
      onMessage(Uint8Array.from(buffer));
      buffer = [];
    }
  };
}
// #endregion stream
