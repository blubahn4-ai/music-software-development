// Messages for files that cannot be read, shared by every MIDI tool. No DOM.
import { SmfError } from '../lib/smf.mjs';

export const hex = (n, width = 4) => '0x' + n.toString(16).toUpperCase().padStart(width, '0');

/** A user-facing message for a parse or read error, including the byte offset in decimal and hex when it helps. */
export function errorMessage(error) {
  if (error instanceof SmfError) {
    const base = error.message.replace(/ \(byte \d+\)$/, '');
    // When the message already says what the file really is (an MP3, a web page), the offset only distracts.
    const identified = base.includes('Standard MIDI File. ');
    const place = error.offset !== undefined && !identified ? ` (at byte ${error.offset}, ${hex(error.offset)}).` : '.';
    return 'This is not a readable MIDI file: ' + base + place +
      (error.recoverable ? ' Part of it can still be read: open it in the MIDI stuck note fixer and download a repaired copy.' : '');
  }
  return error?.message ? String(error.message) : 'The file could not be read.';
}
