// MIDI 1.0 Control Change assignments (controller numbers 0–127).
// Source of truth for the CC chart page and its tests. Names follow the MIDI 1.0 Detailed
// Specification control-number table; defaults for Sound Controllers 1–10 come from RP-021
// (also used by General MIDI 2), and the Effects 1–5 Depth defaults are the common
// reverb/tremolo/chorus/celeste/phaser assignments.

/** Display labels for the `type` field. */
export const TYPES = {
  continuous: 'Continuous 0–127',
  msb: 'MSB of a 14-bit pair',
  lsb: 'LSB of a 14-bit pair',
  switch: 'Switch (≤63 off, ≥64 on)',
  'data-entry': 'Data entry',
  'inc-dec': 'Increment/decrement',
  parameter: 'Parameter number (MSB/LSB)',
  undefined: 'Undefined',
  'channel-mode': 'Channel mode message',
};

/** Group filters shown as chips on the page, in display order. */
export const GROUPS = {
  performance: 'Performance and mix',
  pedals: 'Pedals and switches',
  sound: 'Sound and effects',
  parameter: 'RPN/NRPN',
  'channel-mode': 'Channel mode',
  undefined: 'Undefined',
};

const defined = {
  0: { name: 'Bank Select (MSB)', type: 'msb', group: 'performance', notes: 'Selects a bank of programs. Send CC 0 and CC 32 before a Program Change; the bank only takes effect when the program change arrives.' },
  1: { name: 'Modulation Wheel (MSB)', type: 'msb', group: 'performance', notes: 'Usually vibrato depth on synths. The patch decides what it does.' },
  2: { name: 'Breath Controller (MSB)', type: 'msb', group: 'performance', notes: 'Sent by breath controllers and many wind controllers; often mapped to volume or filter.' },
  4: { name: 'Foot Controller (MSB)', type: 'msb', group: 'performance', notes: 'Continuous expression pedal input, not the on/off damper pedal (CC 64).' },
  5: { name: 'Portamento Time (MSB)', type: 'msb', group: 'performance', notes: 'Glide time between notes when portamento (CC 65) is on.' },
  6: { name: 'Data Entry (MSB)', type: 'data-entry', group: 'parameter', notes: 'Sets the value of the RPN or NRPN selected with CC 99/98 or CC 101/100.' },
  7: { name: 'Channel Volume (MSB)', type: 'msb', group: 'performance', notes: 'Overall level of the channel. Use it for mix balance and CC 11 for phrasing.' },
  8: { name: 'Balance (MSB)', type: 'msb', group: 'performance', notes: 'Left/right balance of a stereo sound. 0 = left, 64 = centre, 127 = right.' },
  10: { name: 'Pan (MSB)', type: 'msb', group: 'performance', notes: 'Stereo position. 0 = hard left, 64 = centre, 127 = hard right.' },
  11: { name: 'Expression Controller (MSB)', type: 'msb', group: 'performance', notes: 'A percentage of Channel Volume, for swells and phrasing within a part.' },
  12: { name: 'Effect Control 1 (MSB)', type: 'msb', group: 'sound', notes: 'Controls a parameter of an effect; the device decides which.' },
  13: { name: 'Effect Control 2 (MSB)', type: 'msb', group: 'sound', notes: 'Controls a parameter of an effect; the device decides which.' },
  16: { name: 'General Purpose Controller 1 (MSB)', type: 'msb', group: 'performance', notes: 'Assignable; no fixed meaning.' },
  17: { name: 'General Purpose Controller 2 (MSB)', type: 'msb', group: 'performance', notes: 'Assignable; no fixed meaning.' },
  18: { name: 'General Purpose Controller 3 (MSB)', type: 'msb', group: 'performance', notes: 'Assignable; no fixed meaning.' },
  19: { name: 'General Purpose Controller 4 (MSB)', type: 'msb', group: 'performance', notes: 'Assignable; no fixed meaning.' },
  38: { name: 'Data Entry (LSB)', type: 'data-entry', group: 'parameter', notes: 'Fine part of the RPN/NRPN value, for example the cents of the pitch bend range.' },
  64: { name: 'Damper Pedal (Sustain)', type: 'switch', group: 'pedals', notes: 'Also called Hold 1. Keeps released notes sounding. Some pianos read intermediate values as half-pedalling.' },
  65: { name: 'Portamento On/Off', type: 'switch', group: 'pedals', notes: 'Turns glide between notes on or off; the glide time is CC 5.' },
  66: { name: 'Sostenuto', type: 'switch', group: 'pedals', notes: 'Holds only the notes that are already down when the pedal is pressed.' },
  67: { name: 'Soft Pedal', type: 'switch', group: 'pedals', notes: 'Makes notes quieter or duller (una corda). Some instruments respond continuously.' },
  68: { name: 'Legato Footswitch', type: 'switch', group: 'pedals', notes: 'On: overlapping notes are played legato without re-triggering the attack.' },
  69: { name: 'Hold 2', type: 'switch', group: 'pedals', notes: 'Lengthens the release of notes instead of holding them indefinitely.' },
  70: { name: 'Sound Controller 1 (default: Sound Variation)', type: 'continuous', group: 'sound', notes: 'The name is a common default (RP-021), not a fixed meaning; a device may map it elsewhere.' },
  71: { name: 'Sound Controller 2 (default: Timbre/Harmonic Intensity)', type: 'continuous', group: 'sound', notes: 'Default meaning; GM2 synths usually map it to filter resonance. 64 = no change.' },
  72: { name: 'Sound Controller 3 (default: Release Time)', type: 'continuous', group: 'sound', notes: 'Default meaning: envelope release time. 64 = no change.' },
  73: { name: 'Sound Controller 4 (default: Attack Time)', type: 'continuous', group: 'sound', notes: 'Default meaning: envelope attack time. 64 = no change.' },
  74: { name: 'Sound Controller 5 (default: Brightness)', type: 'continuous', group: 'sound', notes: 'Default meaning; most synths map it to filter cutoff. 64 = no change.' },
  75: { name: 'Sound Controller 6 (default: Decay Time)', type: 'continuous', group: 'sound', notes: 'Default meaning (RP-021, GM2): envelope decay time.' },
  76: { name: 'Sound Controller 7 (default: Vibrato Rate)', type: 'continuous', group: 'sound', notes: 'Default meaning (RP-021, GM2): vibrato speed.' },
  77: { name: 'Sound Controller 8 (default: Vibrato Depth)', type: 'continuous', group: 'sound', notes: 'Default meaning (RP-021, GM2): vibrato amount.' },
  78: { name: 'Sound Controller 9 (default: Vibrato Delay)', type: 'continuous', group: 'sound', notes: 'Default meaning (RP-021, GM2): time before vibrato starts.' },
  79: { name: 'Sound Controller 10', type: 'continuous', group: 'sound', notes: 'No default meaning is defined; the device decides.' },
  80: { name: 'General Purpose Controller 5', type: 'continuous', group: 'performance', notes: 'Assignable; often used as an on/off button.' },
  81: { name: 'General Purpose Controller 6', type: 'continuous', group: 'performance', notes: 'Assignable; often used as an on/off button.' },
  82: { name: 'General Purpose Controller 7', type: 'continuous', group: 'performance', notes: 'Assignable; often used as an on/off button.' },
  83: { name: 'General Purpose Controller 8', type: 'continuous', group: 'performance', notes: 'Assignable; often used as an on/off button.' },
  84: { name: 'Portamento Control', type: 'continuous', group: 'performance', notes: 'The value is a source note number: the next note glides from that pitch.' },
  88: { name: 'High Resolution Velocity Prefix', type: 'lsb', group: 'performance', notes: 'Extra 7 low bits for the velocity of the Note On that follows. Few devices support it.' },
  91: { name: 'Effects 1 Depth (default: Reverb Send)', type: 'continuous', group: 'sound', notes: 'Common default is reverb send level; originally "External Effects Depth".' },
  92: { name: 'Effects 2 Depth (default: Tremolo)', type: 'continuous', group: 'sound', notes: 'Formerly "Tremolo Depth"; the device decides the effect.' },
  93: { name: 'Effects 3 Depth (default: Chorus Send)', type: 'continuous', group: 'sound', notes: 'Common default is chorus send level.' },
  94: { name: 'Effects 4 Depth (default: Celeste/Detune)', type: 'continuous', group: 'sound', notes: 'Formerly "Celeste (Detune) Depth"; the device decides the effect.' },
  95: { name: 'Effects 5 Depth (default: Phaser)', type: 'continuous', group: 'sound', notes: 'Formerly "Phaser Depth"; the device decides the effect.' },
  96: { name: 'Data Increment (+1)', type: 'inc-dec', group: 'parameter', notes: 'Steps the selected RPN/NRPN up by one. The value byte is ignored (send 0).' },
  97: { name: 'Data Decrement (−1)', type: 'inc-dec', group: 'parameter', notes: 'Steps the selected RPN/NRPN down by one. The value byte is ignored (send 0).' },
  98: { name: 'Non-Registered Parameter Number (NRPN) LSB', type: 'parameter', group: 'parameter', notes: 'Low byte of a manufacturer-defined parameter number.' },
  99: { name: 'Non-Registered Parameter Number (NRPN) MSB', type: 'parameter', group: 'parameter', notes: 'High byte of a manufacturer-defined parameter number.' },
  100: { name: 'Registered Parameter Number (RPN) LSB', type: 'parameter', group: 'parameter', notes: 'Low byte of a standard parameter number. See the RPN table below.' },
  101: { name: 'Registered Parameter Number (RPN) MSB', type: 'parameter', group: 'parameter', notes: 'High byte of a standard parameter number. See the RPN table below.' },
  120: { name: 'All Sound Off', type: 'channel-mode', group: 'channel-mode', notes: 'Value 0. Silences the channel at once, including release tails and held notes.' },
  121: { name: 'Reset All Controllers', type: 'channel-mode', group: 'channel-mode', notes: 'Value 0. Returns controllers such as pitch bend, modulation and pedals to defaults.' },
  122: { name: 'Local Control On/Off', type: 'channel-mode', group: 'channel-mode', notes: '0 = off, 127 = on. Off disconnects the keyboard from its own sound engine.' },
  123: { name: 'All Notes Off', type: 'channel-mode', group: 'channel-mode', notes: 'Value 0. Releases all notes; they still fade, and a held damper pedal keeps them sounding.' },
  124: { name: 'Omni Mode Off', type: 'channel-mode', group: 'channel-mode', notes: 'Value 0. Respond only to the basic channel. Also acts as All Notes Off.' },
  125: { name: 'Omni Mode On', type: 'channel-mode', group: 'channel-mode', notes: 'Value 0. Respond to all channels. Also acts as All Notes Off.' },
  126: { name: 'Mono Mode On (Poly Off)', type: 'channel-mode', group: 'channel-mode', notes: 'Value = number of channels (0 = as many as there are voices). Also acts as All Notes Off.' },
  127: { name: 'Poly Mode On (Mono Off)', type: 'channel-mode', group: 'channel-mode', notes: 'Value 0. Polyphonic operation. Also acts as All Notes Off.' },
};

const hex2 = (n) => n.toString(16).toUpperCase().padStart(2, '0');

function build() {
  const list = [];
  for (let number = 0; number < 128; number++) {
    let entry = defined[number];
    if (!entry && number >= 32 && number <= 63) {
      const msb = defined[number - 32];
      entry = msb
        ? { name: msb.name.replace(' (MSB)', ' (LSB)'), type: msb.type === 'data-entry' ? 'data-entry' : 'lsb', group: msb.group, notes: 'Fine resolution for CC ' + (number - 32) + '. Send the MSB first; many devices ignore the LSB.' }
        : { name: 'LSB for Control ' + (number - 32) + ' (undefined)', type: 'lsb', group: 'undefined', notes: 'Low byte for undefined CC ' + (number - 32) + '. Free to assign.' };
      entry.pair = number - 32;
    } else if (!entry) {
      entry = { name: 'Undefined', type: 'undefined', group: 'undefined', notes: number < 32 ? 'No standard meaning. Free to assign; CC ' + (number + 32) + ' is its LSB.' : 'No standard meaning. Free to assign.' };
    } else {
      entry = { ...entry };
      if (number < 32) entry.pair = number + 32;
      else if (number < 64) entry.pair = number - 32;
    }
    list.push({ number, hex: hex2(number), ...entry });
  }
  return list;
}

/** All 128 controllers in order: { number, hex, name, type, group, notes, pair? }. */
export const CONTROLLERS = build();

/** Common Registered Parameter Numbers. msb/lsb are the CC 101/100 values. */
export const RPNS = [
  { msb: 0, lsb: 0, name: 'Pitch Bend Sensitivity', data: 'CC 6 = semitones, CC 38 = cents. The General MIDI default is ±2 semitones.' },
  { msb: 0, lsb: 1, name: 'Channel Fine Tuning', data: '14-bit value; 64/0 (8192) = A440, the full range is about ±100 cents.' },
  { msb: 0, lsb: 2, name: 'Channel Coarse Tuning', data: 'CC 6 in semitones, offset by 64: 64 = no transposition, 76 = up an octave. CC 38 is ignored.' },
  { msb: 0, lsb: 5, name: 'Modulation Depth Range', data: 'GM2. CC 6 = semitones, CC 38 = fractions of a semitone in 1/128 steps.' },
  { msb: 127, lsb: 127, name: 'RPN Null', data: 'Deselects the current parameter so stray Data Entry messages change nothing.' },
];

/** The six messages that set pitch bend range on a channel (1–16), as hex strings. */
export function pitchBendRangeMessages(semitones, cents = 0, channel = 1) {
  const status = hex2(0xb0 + channel - 1);
  return [
    [101, 0], [100, 0], [6, semitones], [38, cents], [101, 127], [100, 127],
  ].map(([cc, v]) => status + ' ' + hex2(cc) + ' ' + hex2(v));
}
