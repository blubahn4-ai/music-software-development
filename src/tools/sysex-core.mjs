// Pure System Exclusive helpers for the SysEx checksum calculator. No DOM: runs in browsers and in Node tests.

/** Parses hex text such as "F0 41 10 42 12", "f04110", "0xF0,0x41" or "$F0" into bytes. Throws on bad input. */
export function parseHex(text) {
  const cleaned = String(text).replace(/0x|\$|h\b/gi, ' ').replace(/[,;:|\-_]/g, ' ').trim();
  if (!cleaned) return [];
  const tokens = cleaned.split(/\s+/);
  const out = [];
  for (const token of tokens) {
    if (!/^[0-9a-f]+$/i.test(token)) throw new SyntaxError(`"${token}" is not hexadecimal`);
    if (token.length % 2) {
      if (tokens.length === 1) throw new SyntaxError('Odd number of hex digits; separate bytes with spaces or pad to two digits');
      out.push(parseInt(token, 16));
      continue;
    }
    for (let i = 0; i < token.length; i += 2) out.push(parseInt(token.slice(i, i + 2), 16));
  }
  for (const b of out) if (b > 0xff) throw new RangeError('Byte out of range');
  return out;
}

export const hex = (bytes) => bytes.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');

/**
 * Roland checksum: add the address and data bytes, take the sum modulo 128, and subtract that from 128.
 * A remainder of 0 gives a checksum of 0 (not 128). The checksum makes (address + data + checksum) a multiple of 128.
 */
export function rolandChecksum(bytes) {
  for (const b of bytes) if (!Number.isInteger(b) || b < 0 || b > 0x7f) throw new RangeError('Checksummed bytes must be 7-bit data (00–7F)');
  const sum = bytes.reduce((a, b) => a + b, 0);
  return (128 - (sum % 128)) % 128;
}

export const ROLAND_COMMANDS = { 0x11: 'RQ1 (data request)', 0x12: 'DT1 (data set)' };

/**
 * Builds a Roland DT1 (data set) message: F0 41 <device> <model…> 12 <address…> <data…> <checksum> F7.
 * Model ID length differs by product (1–4 bytes); address is usually 4 bytes on modern gear, 3 on older.
 */
export function buildRolandDt1({ device = 0x10, model, address, data }) {
  for (const [name, arr] of [['Model ID', model], ['Address', address], ['Data', data]]) {
    if (!Array.isArray(arr) || arr.length === 0) throw new RangeError(`${name} needs at least one byte`);
    for (const b of arr) if (b > 0x7f) throw new RangeError(`${name} bytes must be 00–7F`);
  }
  if (device < 0 || device > 0x7f) throw new RangeError('Device ID must be 00–7F');
  return [0xf0, 0x41, device, ...model, 0x12, ...address, ...data, rolandChecksum([...address, ...data]), 0xf7];
}

/** Builds a Roland RQ1 (data request) message: address and size are both checksummed. */
export function buildRolandRq1({ device = 0x10, model, address, size }) {
  return [0xf0, 0x41, device, ...model, 0x11, ...address, ...size, rolandChecksum([...address, ...size]), 0xf7];
}

/**
 * Checks a complete Roland DT1/RQ1 message. modelLength is the number of model ID bytes (1–4) for the product,
 * addressLength the number of address bytes (usually 3 or 4). Returns the parts and whether the checksum matches.
 */
export function checkRoland(bytes, { modelLength = 1, addressLength = 4 } = {}) {
  if (bytes[0] !== 0xf0 || bytes.at(-1) !== 0xf7) throw new SyntaxError('A complete message starts with F0 and ends with F7');
  if (bytes[1] !== 0x41) throw new SyntaxError(`Manufacturer ID ${hex([bytes[1]])} is not Roland (41)`);
  const model = bytes.slice(3, 3 + modelLength);
  const command = bytes[3 + modelLength];
  if (!ROLAND_COMMANDS[command]) throw new SyntaxError(`Byte ${hex([command])} after the model ID is not a Roland command (11 or 12); check the model ID length`);
  const body = bytes.slice(4 + modelLength, -2);
  if (body.length <= addressLength) throw new SyntaxError('Message too short for the address length');
  const address = body.slice(0, addressLength);
  const payload = body.slice(addressLength);
  const given = bytes.at(-2);
  const expected = rolandChecksum(body);
  return { device: bytes[2], model, command, commandName: ROLAND_COMMANDS[command], address, payload, given, expected, ok: given === expected };
}

/** Well-known manufacturer IDs (MIDI Association list), one-byte and a few three-byte (00 xx xx) IDs. */
export const MANUFACTURERS = {
  '01': 'Sequential Circuits', '04': 'Moog', '06': 'Lexicon', '07': 'Kurzweil', '0F': 'Ensoniq', '10': 'Oberheim', '18': 'E-mu',
  '3E': 'Waldorf', '40': 'Kawai', '41': 'Roland', '42': 'Korg', '43': 'Yamaha', '44': 'Casio', '47': 'Akai', '7D': 'Non-commercial / educational',
  '7E': 'Universal non-real-time', '7F': 'Universal real-time', '00 20 29': 'Focusrite / Novation', '00 20 32': 'Behringer',
  '00 20 33': 'Access Music', '00 20 3C': 'Elektron', '00 21 1D': 'Ableton (Push)', '00 01 72': 'Kilpatrick Audio', '00 20 6B': 'Arturia',
};

/** Identifies the manufacturer ID at the start of a SysEx message (after F0). */
export function manufacturer(bytes) {
  if (bytes[0] !== 0xf0 || bytes.length < 2) return null;
  if (bytes[1] === 0x00) {
    const id = hex(bytes.slice(1, 4));
    return { id, length: 3, name: MANUFACTURERS[id] ?? 'Unknown three-byte ID' };
  }
  const id = hex([bytes[1]]);
  return { id, length: 1, name: MANUFACTURERS[id] ?? 'Unknown one-byte ID' };
}

/** Generic structural checks any SysEx message must pass. Returns a list of problems (empty if fine). */
export function sysexProblems(bytes) {
  const problems = [];
  if (bytes[0] !== 0xf0) problems.push('Does not start with F0');
  if (bytes.at(-1) !== 0xf7) problems.push('Does not end with F7');
  bytes.slice(1, -1).forEach((b, i) => { if (b > 0x7f) problems.push(`Byte ${i + 2} (${hex([b])}) has the high bit set; only F0 and F7 may inside SysEx`); });
  return problems;
}
