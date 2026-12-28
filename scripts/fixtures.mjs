// Original technical MIDI files for the tests and the browser check: repeated notes, and words that describe the file.
// They are built from code and are not published on the site.
import { channelBytes, tempoMeta, textMeta, timeSignatureMeta, writeSmf } from '../src/lib/smf.mjs';

const PPQ = 480;
const note = (start, length, pitch, channel = 0) => [
  { tick: start, bytes: channelBytes('noteOn', channel, pitch, 90) },
  { tick: start + length, bytes: channelBytes('noteOff', channel, pitch, 0) },
];
const meta = (type, text, tick = 0) => ({ tick, bytes: textMeta(type, text) });
const tempo = (bpm) => ({ tick: 0, bytes: tempoMeta(bpm) });
const smpte = (bytes, framesPerSecond, ticksPerFrame) => { bytes[12] = 256 - framesPerSecond; bytes[13] = ticksPerFrame; return bytes; };

/** A karaoke file as such programs write it: format 1, an @K mark, and / and \ before lines. 120 BPM, one syllable a beat. */
export const karaokeFile = () => writeSmf({ format: 1, division: PPQ, tracks: [
  [tempo(120), meta(0x03, 'Soft karaoke'), meta(0x01, '@KMIDI KARAOKE FILE')],
  [meta(0x03, 'Words'), meta(0x01, '@TTechnical karaoke file'), ...['\\First ', 'line', '/Sec', 'ond ', 'line', '/Third ', 'line', '\\New ', 'verse', '/End'].map((t, i) => meta(0x01, t, (i + 1) * PPQ))],
  Array.from({ length: 10 }, (_, i) => note((i + 1) * PPQ, 420, 60)).flat(),
] });

/**
 * Format 2 with four patterns. 1: notes only. 2: 240 BPM, words as lyric events and, fewer, as text events.
 * 3: 60 BPM, one line. 4: notes only.
 */
export const patternLyricsFile = () => writeSmf({ format: 2, division: PPQ, tracks: [
  [tempo(120), ...note(0, 480, 60)],
  [tempo(240), meta(0x03, 'Words'),
    ...['pattern ', 'two ', 'lyric ', 'events'].map((t, i) => meta(0x05, t, (i + 1) * PPQ)),
    ...['/pattern two ', '/text events'].map((t, i) => meta(0x01, t, (i + 1) * PPQ)), ...note(480, 1920, 62)],
  [tempo(60), ...['pattern ', 'three'].map((t, i) => meta(0x05, t, (i + 1) * PPQ)), ...note(480, 960, 64)],
  [tempo(120), ...note(0, 480, 65)],
] });

/** Two notes: one in bar 1 and one in `bar`, in 4/4. */
export const lateNoteFile = (bar) => writeSmf({ format: 0, division: PPQ, tracks: [[...note(0, 480, 60), ...note((bar - 1) * PPQ * 4, 480, 62)]] });

/** Two notes on SMPTE time (25 frames of 40 ticks: 1,000 ticks a second), the second one at `second`. */
export const lateSmpteFile = (second) => smpte(writeSmf({ format: 0, tracks: [[...note(0, 500, 60), ...note(second * 1000, 500, 62)]] }), 25, 40);

/** The most steps two notes can span on SMPTE time: 1 tick a second, and the longest delta time a file can hold. */
export const hostileSmpteFile = () => smpte(writeSmf({ format: 0, tracks: [[...note(0, 1, 60), ...note(0x0ffffff0, 1, 62)]] }), 1, 1);

/** The shortest bars there are: 1 tick a quarter note in 1/128 time, so that one tick is 32 bars. */
export const tinyBarsFile = () => writeSmf({ format: 0, division: 1, tracks: [[{ tick: 0, bytes: timeSignatureMeta(1, 128) }, ...note(0, 4, 60), ...note(4, 4, 62)]] });

/** `count` short notes, `perBar` in every 4/4 bar, on three repeated pitches. */
export const denseFile = (count, perBar) => {
  const step = (PPQ * 4) / perBar;
  const events = [];
  for (let i = 0; i < count; i++) events.push(...note(Math.round(i * step), 1, 60 + (i % 3)));
  return writeSmf({ format: 0, division: PPQ, tracks: [events] });
};

/** Two notes of 40 seconds on separate channels: C4 on channel 1 and C5 on channel 2. */
export const twoHeldNotesFile = () => writeSmf({ format: 1, division: PPQ, tracks: [note(0, 80 * PPQ, 60), note(0, 80 * PPQ, 72, 1)] });

/** A4 on a flute for 3 seconds. The bend range is set to an octave, and the note is bent up fully from second 1 to second 2. */
export const bentNoteFile = () => writeSmf({ format: 0, division: PPQ, tracks: [[
  { tick: 0, bytes: channelBytes('programChange', 0, 73) },
  ...[[101, 0], [100, 0], [6, 12], [38, 0]].map(([n, v]) => ({ tick: 0, bytes: channelBytes('controlChange', 0, n, v) })),
  ...note(0, 6 * PPQ, 69), { tick: 2 * PPQ, bytes: [0xe0, 127, 127] }, { tick: 4 * PPQ, bytes: [0xe0, 0, 64] },
]] });
