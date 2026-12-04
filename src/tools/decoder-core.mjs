// Pure MIDI byte-stream decoding for the MIDI message decoder. No DOM: runs in browsers and in Node tests.
// Reuses the site's tested stream parser (running status, real-time bytes inside messages, SysEx) and describer.
import { createStreamParser, describeMessage, toHex } from '../examples/midi-message.mjs';
import { noteName } from '../lib/smf.mjs';
import { parseHex } from './sysex-core.mjs';

const RPN_PARAMS = { '0,0': 'pitch bend sensitivity', '0,1': 'channel fine tuning', '0,2': 'channel coarse tuning', '0,5': 'modulation depth range', '127,127': 'RPN null' };

/** One-line human description of a decoded message. ccNames maps controller number → name (optional). */
export function explain(msg, ccNames = {}) {
  const ch = msg.channel ? 'ch ' + msg.channel + ': ' : '';
  switch (msg.type) {
    case 'noteOn': return `${ch}Note on ${noteName(msg.note)} (${msg.note}), velocity ${msg.velocity}`;
    case 'noteOff': return `${ch}Note off ${noteName(msg.note)} (${msg.note})` + (msg.zeroVelocityNoteOn ? ' — note on with velocity 0' : `, release velocity ${msg.velocity}`);
    case 'polyPressure': return `${ch}Poly aftertouch ${noteName(msg.note)} (${msg.note}) = ${msg.pressure}`;
    case 'controlChange': return `${ch}CC ${msg.controller}${ccNames[msg.controller] ? ' ' + ccNames[msg.controller] : ''} = ${msg.value}`;
    case 'programChange': return `${ch}Program change ${msg.program} (patch ${msg.program + 1} in 1-based lists)`;
    case 'channelPressure': return `${ch}Channel aftertouch = ${msg.pressure}`;
    case 'pitchBend': return `${ch}Pitch bend ${msg.value} (${msg.bend >= 0 ? '+' : ''}${msg.bend} from centre)`;
    case 'sysex': return `System exclusive, ${msg.length} bytes`;
    case 'songPosition': return `Song position ${msg.beats} sixteenths`;
    case 'songSelect': return `Song select ${msg.song}`;
    case 'timecodeQuarterFrame': return 'MTC quarter frame';
    default: return msg.type.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
  }
}

/**
 * Decodes hex text into messages. Returns { messages: [{ index, bytes, hex, message, text, runningStatus }], leftover, notes }.
 * runningStatus marks messages whose status byte was not in the input (reused from the previous message).
 * Also annotates RPN/NRPN selections so a following Data Entry (CC 6/38) says which parameter it sets.
 */
export function decodeHex(text, ccNames = {}) {
  const input = parseHex(text);
  const messages = [];
  let consumed = 0;
  const push = createStreamParser((bytes) => {
    const message = describeMessage(bytes);
    messages.push({ index: messages.length + 1, bytes: [...bytes], hex: toHex(bytes), message, text: explain(message, ccNames), runningStatus: false });
  });
  const statusSeen = [];
  input.forEach((b, i) => {
    const before = messages.length;
    push(b);
    if (b & 0x80) statusSeen.push(i);
    if (messages.length > before) consumed = i + 1;
  });
  // Mark running status: a channel message whose first byte in the input was a data byte.
  let position = 0;
  for (const m of messages) {
    if (m.bytes.length === 1 && m.bytes[0] >= 0xf8) { position = input.indexOf(m.bytes[0], position) + 1; continue; }
    const start = input.indexOf(m.bytes[1] ?? m.bytes[0], position);
    m.runningStatus = m.bytes[0] < 0xf0 && input[position] !== m.bytes[0];
    position = m.runningStatus ? start + m.bytes.length - 1 : position + m.bytes.length;
  }
  annotateParameters(messages);
  const leftover = input.slice(consumed);
  const notes = [];
  if (leftover.length) notes.push(`${leftover.length} trailing byte(s) did not complete a message: ${toHex(leftover)}`);
  if (input.length && !(input[0] & 0x80)) notes.push('The input starts with a data byte, so the first bytes have no status and were skipped.');
  return { messages, leftover, notes };
}

/** Labels Data Entry messages with the RPN/NRPN selected earlier on the same channel. */
function annotateParameters(messages) {
  const state = {};
  for (const m of messages) {
    const { message: msg } = m;
    if (msg.type !== 'controlChange') continue;
    const s = (state[msg.channel] ??= { kind: null, msb: null, lsb: null });
    if (msg.controller === 101 || msg.controller === 100) { s.kind = 'RPN'; s[msg.controller === 101 ? 'msb' : 'lsb'] = msg.value; }
    if (msg.controller === 99 || msg.controller === 98) { s.kind = 'NRPN'; s[msg.controller === 99 ? 'msb' : 'lsb'] = msg.value; }
    if ((msg.controller === 6 || msg.controller === 38) && s.kind) {
      const key = s.msb + ',' + s.lsb;
      const what = s.kind === 'RPN' ? RPN_PARAMS[key] ?? `RPN ${key}` : `NRPN ${key}`;
      m.text += ` → sets ${what}${msg.controller === 6 ? ' (coarse/MSB)' : ' (fine/LSB)'}`;
    }
    if (s.kind === 'RPN' && s.msb === 127 && s.lsb === 127 && msg.controller === 100) m.text += ' → RPN null (deselects the parameter)';
  }
}
