// Samples for the MIDI lyrics tool (/tools/midi-lyrics/) and the player's lyrics line, served from /downloads/.
// Technical fixtures, not music: one repeated middle C per syllable, and words that describe the file itself.
// test/midi-lyrics.test.mjs checks what the tool reads from them.
import { channelBytes, metaBytes, tempoMeta, textMeta, writeSmf } from '../src/lib/smf.mjs';

const PPQ = 480;
const notes = (count, step) => Array.from({ length: count }, (_, i) => [
  { tick: (i + 1) * step, bytes: channelBytes('noteOn', 0, 60, 80) },
  { tick: (i + 1) * step + step - 60, bytes: channelBytes('noteOff', 0, 60, 0) },
]).flat();

// Karaoke style: text events (FF 01), @ tags, \ for a new verse and / for a new line.
const KARAOKE = ['\\This ', 'line ', 'starts ', 'a ', 'verse', '/Each ', 'syl', 'la', 'ble ', 'has ', 'a ', 'time', '/The ', 'slash ', 'starts ', 'a ', 'line',
  '\\The ', 'back', 'slash ', 'starts ', 'a ', 'verse', '/This ', 'is ', 'the ', 'last ', 'line'];
const karaoke = writeSmf({
  format: 1,
  division: PPQ,
  tracks: [
    [{ tick: 0, bytes: textMeta(0x03, 'Soft karaoke') }, { tick: 0, bytes: textMeta(0x01, '@KMIDI KARAOKE FILE') }, { tick: 0, bytes: tempoMeta(120) }],
    [
      { tick: 0, bytes: textMeta(0x03, 'Words') }, { tick: 0, bytes: textMeta(0x01, '@LENGL') }, { tick: 0, bytes: textMeta(0x01, '@TKaraoke format example') },
      ...KARAOKE.map((t, i) => ({ tick: (i + 1) * PPQ, bytes: textMeta(0x01, t) })),
    ],
    [{ tick: 0, bytes: textMeta(0x03, 'Repeated middle C') }, ...notes(KARAOKE.length, PPQ)],
  ],
});

// Notation-program style: lyric events (FF 05) beside the notes, hyphens inside words, no spaces and no line marks.
const NOTATION = ['Words', 'from', 'a', 'no-', 'ta-', 'tion', 'pro-', 'gram', 'have', 'no', 'line', 'marks', 'so', 'the', 'tool', 'guess-', 'es', 'them'];
const notation = writeSmf({
  format: 0,
  division: PPQ,
  tracks: [[
    { tick: 0, bytes: textMeta(0x03, 'Voice') }, { tick: 0, bytes: tempoMeta(100) }, { tick: 0, bytes: metaBytes(0x59, [0, 0]) },
    ...NOTATION.map((t, i) => ({ tick: (i + 1) * PPQ, bytes: textMeta(0x05, t) })),
    ...notes(NOTATION.length, PPQ),
  ]],
});

export default [
  { file: 'lyrics-karaoke-sample.mid', title: 'Karaoke style (text events)', bytes: karaoke },
  { file: 'lyrics-notation-sample.mid', title: 'Notation style (lyric events)', bytes: notation },
];
