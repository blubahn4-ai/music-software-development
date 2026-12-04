// Pure pitch-bend maths for the pitch bend calculator. No DOM: runs in browsers and in Node tests.
// MIDI 1.0 pitch bend is a 14-bit value 0–16383 sent as two 7-bit data bytes, LSB first. 8192 (0x2000) is centre.
// How far a full bend moves the pitch is set on the receiver (RPN 0, "pitch bend sensitivity"); ±2 semitones is the common default.

export const CENTER = 8192;
export const MAX = 16383;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * Bend amount in semitones (fractions allowed) → 14-bit value for a receiver set to ±range semitones.
 * Downward bends scale by 8192 steps and upward bends by 8191, so the full range maps exactly to 0 and 16383.
 * Returns { value, clamped } where clamped is true when the request exceeds the range.
 */
export function semitonesToValue(semitones, range = 2) {
  if (!(range > 0)) throw new RangeError('Bend range must be greater than 0 semitones');
  const ratio = semitones / range;
  const raw = CENTER + ratio * (ratio < 0 ? CENTER : MAX - CENTER);
  const value = clamp(Math.round(raw), 0, MAX);
  return { value, clamped: raw < 0 || raw > MAX };
}

/** 14-bit value → bend in semitones for a ±range receiver (the inverse of semitonesToValue). */
export function valueToSemitones(value, range = 2) {
  if (!Number.isInteger(value) || value < 0 || value > MAX) throw new RangeError('Pitch bend value must be an integer 0–16383');
  const offset = value - CENTER;
  return (offset / (offset < 0 ? CENTER : MAX - CENTER)) * range;
}

/** Splits a 14-bit value into the two data bytes as sent on the wire: [LSB, MSB]. */
export const toBytes = (value) => [value & 0x7f, (value >> 7) & 0x7f];
/** Joins [LSB, MSB] data bytes into the 14-bit value. */
export const fromBytes = (lsb, msb) => (lsb & 0x7f) | ((msb & 0x7f) << 7);

/** Complete pitch bend message for channel 1–16: [0xE0 | channel-1, LSB, MSB]. */
export function bendMessage(value, channel = 1) {
  if (!Number.isInteger(channel) || channel < 1 || channel > 16) throw new RangeError('Channel must be 1–16');
  return [0xe0 | (channel - 1), ...toBytes(value)];
}

/**
 * RPN 0 (pitch bend sensitivity) sequence that sets a receiver's range, followed by the RPN null that
 * stops later data-entry messages from changing it. Range is given in semitones plus cents (0–99).
 */
export function sensitivityMessages(semitones, cents = 0, channel = 1) {
  if (!Number.isInteger(semitones) || semitones < 0 || semitones > 127) throw new RangeError('Semitones must be an integer 0–127');
  if (!Number.isInteger(cents) || cents < 0 || cents > 99) throw new RangeError('Cents must be an integer 0–99');
  const cc = 0xb0 | (channel - 1);
  return [
    [cc, 101, 0], [cc, 100, 0],      // select RPN 0: MSB (CC 101) then LSB (CC 100)
    [cc, 6, semitones], [cc, 38, cents], // data entry MSB = semitones, LSB = cents
    [cc, 101, 127], [cc, 100, 127],  // RPN null
  ];
}

/** Smallest pitch step the 14-bit value can express for a ±range receiver, in cents (upward resolution). */
export const resolutionCents = (range = 2) => (range * 100) / (MAX - CENTER);

/** Frequency after bending a note: equal temperament, A4 = 440 Hz by default. */
export const bentFrequency = (note, semitones, a4 = 440) => a4 * 2 ** ((note + semitones - 69) / 12);

export const hex = (bytes) => bytes.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
