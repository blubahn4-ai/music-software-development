// MIDI test files for /midi-test-files/. Generated deterministically from code at build time, written to /downloads/<file>.
// Every fact in `expect` is checked against the parsed bytes by test/downloads.test.mjs, so the page cannot drift from the files.
import { GM_PERCUSSION, GM_PROGRAMS, channelBytes, metaBytes, tempoMeta, textMeta, timeSignatureMeta, writeSmf } from '../src/lib/smf.mjs';

const PPQ = 480;
const EOT = [0xff, 0x2f, 0x00];
const on = (tick, note, velocity = 100, channel = 0) => ({ tick, bytes: channelBytes('noteOn', channel, note, velocity) });
const off = (tick, note, channel = 0) => ({ tick, bytes: channelBytes('noteOff', channel, note, 0) });
const meta = (tick, bytes) => ({ tick, bytes });

/** Note On at `start`, Note Off at `start + length`. */
const note = (start, length, pitch, velocity = 100, channel = 0) => [on(start, pitch, velocity, channel), off(start + length, pitch, channel)];

/** Wraps hand-written track bytes (deltas included) in a header and track chunk. */
function handWritten(format, division, trackBodies) {
  const out = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, format, 0, trackBodies.length, division >> 8, division & 0xff];
  for (const body of trackBodies) {
    const n = body.length;
    out.push(0x4d, 0x54, 0x72, 0x6b, (n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff, ...body);
  }
  return Uint8Array.from(out);
}

export { GM_PERCUSSION } from '../src/lib/smf.mjs';

const PROGRAMS = [0, 24, 40, 56, 73];
// 33 pitch bend values from 0 (−8192) to 16383 (+8191) in steps of 512, one every 60 ticks; LSB first.
const BENDS = Array.from({ length: 33 }, (_, i) => {
  const value = Math.min(16383, i * 512);
  return { tick: i * 60, bytes: channelBytes('pitchBend', 0, value & 0x7f, value >> 7) };
});

const files = [
  {
    file: 'middle-c-one-beat.mid',
    title: 'Middle C for one beat',
    description:
      'The smallest useful file: format 0, one track, 480 ticks per quarter note, a 120 BPM tempo event and a single middle C (note 60, velocity 100) that lasts one quarter note. Its 42 bytes are exactly the worked example in the Standard MIDI File guide, so you can compare your parser against the annotated hex dump there.',
    bytes: writeSmf({ format: 0, division: PPQ, tracks: [[meta(0, tempoMeta(120)), ...note(0, 480, 60)]] }),
    expect: { format: 0, tracks: 1, division: '480 ticks per quarter note', notes: 1, durationSeconds: 0.5, checks: ['One note: C4 (60) from 0 to 0.5 s', 'Track chunk length 20 bytes'] },
  },
  {
    file: 'format-1-two-tracks.mid',
    title: 'Format 1 with a conductor track',
    description:
      'Two tracks that play at the same time. Track 1 is a conductor track with only a track name, a 120 BPM tempo and a 4/4 time signature. Track 2 is named "Melody", selects program 0 (Acoustic Grand Piano) and plays C4, D4, E4 and F4 as quarter notes. A player must apply the tempo from track 1 to the notes in track 2.',
    bytes: writeSmf({
      format: 1,
      division: PPQ,
      tracks: [
        [meta(0, textMeta(0x03, 'Conductor')), meta(0, tempoMeta(120)), meta(0, timeSignatureMeta(4, 4)), meta(1920, EOT)],
        [meta(0, textMeta(0x03, 'Melody')), { tick: 0, bytes: channelBytes('programChange', 0, 0) }, ...[60, 62, 64, 65].flatMap((p, i) => note(i * 480, 480, p))],
      ],
    }),
    expect: { format: 1, tracks: 2, division: '480 ticks per quarter note', notes: 4, durationSeconds: 2, checks: ['Notes start at 0, 0.5, 1 and 1.5 s', 'Track 1 has no channel events'] },
  },
  {
    file: 'format-2-two-patterns.mid',
    title: 'Format 2 with two independent patterns',
    description:
      'Format 2 stores independent patterns rather than tracks that play together. Pattern A (track 1) climbs C4–E4–G4–C5 and pattern B (track 2) falls C5–G4–E4–C4, each as quarter notes with its own 120 BPM tempo event. Each pattern lasts 1,920 ticks (2 seconds). Played one after the other they take 4 seconds; a player that mixes them as if they were format 1 will play both at once in 2 seconds.',
    bytes: writeSmf({
      format: 2,
      division: PPQ,
      tracks: [
        [meta(0, textMeta(0x03, 'Pattern A')), meta(0, tempoMeta(120)), ...[60, 64, 67, 72].flatMap((p, i) => note(i * 480, 480, p))],
        [meta(0, textMeta(0x03, 'Pattern B')), meta(0, tempoMeta(120)), ...[72, 67, 64, 60].flatMap((p, i) => note(i * 480, 480, p))],
      ],
    }),
    expect: { format: 2, tracks: 2, division: '480 ticks per quarter note', notes: 8, durationSeconds: 2, checks: ['Each track ends at tick 1,920', 'Each track has its own tempo event (120 BPM)'] },
  },
  {
    file: 'running-status.mid',
    title: 'Running status',
    description:
      'Hand-encoded bytes that rely on running status: after a status byte, later events of the same type and channel leave it out and start directly with their data bytes. The file plays a C major triad (C4 E4 G4) for one beat, releasing it with Note Off (80) messages, then an F major triad (F4 A4 C5) for one beat, releasing it with Note On velocity 0. Twelve channel events use only three status bytes. At 120 BPM it lasts 1 second.',
    bytes: handWritten(0, PPQ, [
      [
        0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20, // tempo 120 BPM
        0x00, 0x90, 0x3c, 0x64, // Note On C4
        0x00, 0x40, 0x64, // (running status) E4
        0x00, 0x43, 0x64, // (running status) G4
        0x83, 0x60, 0x80, 0x3c, 0x40, // after 480 ticks: Note Off C4
        0x00, 0x40, 0x40, // (running status) Note Off E4
        0x00, 0x43, 0x40, // (running status) Note Off G4
        0x00, 0x90, 0x41, 0x64, // Note On F4
        0x00, 0x45, 0x64, // (running status) A4
        0x00, 0x48, 0x64, // (running status) C5
        0x83, 0x60, 0x41, 0x00, // after 480 ticks: (running status) Note On F4 velocity 0 = release
        0x00, 0x45, 0x00, // A4 release
        0x00, 0x48, 0x00, // C5 release
        0x00, 0xff, 0x2f, 0x00, // End of Track
      ],
    ]),
    expect: { format: 0, tracks: 1, division: '480 ticks per quarter note', notes: 6, durationSeconds: 1, checks: ['12 channel events, 9 of them without a status byte', 'Two chords of 3 notes, each 0.5 s long'] },
  },
  {
    file: 'zero-velocity-note-off.mid',
    title: 'Note On with velocity 0 as Note Off',
    description:
      'Four quarter notes, C4 D4 E4 F4 at 120 BPM, where every note ends with a Note On message whose velocity is 0 instead of a Note Off message. The file contains no 8n status bytes at all. A parser that treats velocity 0 as a new note will report 8 notes or notes that never end; the correct answer is 4 notes of 0.5 seconds each.',
    bytes: writeSmf({
      format: 0,
      division: PPQ,
      tracks: [[meta(0, tempoMeta(120)), ...[60, 62, 64, 65].flatMap((p, i) => [on(i * 480, p), on(i * 480 + 480, p, 0)])]],
    }),
    expect: { format: 0, tracks: 1, division: '480 ticks per quarter note', notes: 4, durationSeconds: 2, checks: ['8 Note On events, 4 with velocity 0', 'No Note Off (8n) events'] },
  },
  {
    file: 'tempo-changes.mid',
    title: 'Tempo changes',
    description:
      'Format 1, three bars of 4/4. The conductor track sets 120 BPM at bar 1 (tick 0), 60 BPM at bar 2 (tick 1,920) and 240 BPM at bar 3 (tick 3,840). Track 2 plays C5 as an eighth note on every beat, 12 notes in all. Bar 1 lasts 2 seconds, bar 2 lasts 4 seconds and bar 3 lasts 1 second, so the file is 5,760 ticks and exactly 7 seconds long. Notes start at 0, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 6.25, 6.5 and 6.75 seconds.',
    bytes: writeSmf({
      format: 1,
      division: PPQ,
      tracks: [
        [meta(0, textMeta(0x03, 'Conductor')), meta(0, timeSignatureMeta(4, 4)), meta(0, tempoMeta(120)), meta(1920, tempoMeta(60)), meta(3840, tempoMeta(240)), meta(5760, EOT)],
        [meta(0, textMeta(0x03, 'Beats')), ...Array.from({ length: 12 }, (_, i) => note(i * 480, 240, 72)).flat(), meta(5760, EOT)],
      ],
    }),
    expect: { format: 1, tracks: 2, division: '480 ticks per quarter note', notes: 12, durationSeconds: 7, checks: ['Tempo changes at ticks 0, 1,920 and 3,840 (120, 60, 240 BPM)', 'Bars last 2 s, 4 s and 1 s'] },
  },
  {
    file: 'smpte-division-25fps.mid',
    title: 'SMPTE time division, 25 fps',
    description:
      'Uses SMPTE timing instead of ticks per quarter note: the division bytes are E7 28, meaning 25 frames per second and 40 ticks per frame, so one tick is exactly 1 millisecond. There is no tempo event, because tempo does not affect SMPTE timing. Four notes (C4 E4 G4 C5) last 500 ticks each, back to back, for 2,000 ticks or 2 seconds.',
    bytes: writeSmf({
      format: 0,
      division: { type: 'smpte', framesPerSecond: 25, ticksPerFrame: 40 },
      tracks: [[meta(0, textMeta(0x03, 'SMPTE 25 fps')), ...[60, 64, 67, 72].flatMap((p, i) => note(i * 500, 500, p))]],
    }),
    expect: { format: 0, tracks: 1, division: 'SMPTE: 25 frames per second, 40 ticks per frame', notes: 4, durationSeconds: 2, checks: ['Division word 0xE728', 'Each note lasts 0.5 s'] },
  },
  {
    file: 'all-128-notes.mid',
    title: 'All 128 MIDI notes',
    description:
      'Every note number from 0 (C−1) to 127 (G9) in rising order, each a sixteenth note (120 ticks) at 120 BPM and velocity 100 on channel 1. Useful for checking range handling, note naming and keyboard displays. 128 notes in 16 seconds.',
    bytes: writeSmf({
      format: 0,
      division: PPQ,
      tracks: [[meta(0, textMeta(0x03, 'All 128 notes')), meta(0, tempoMeta(120)), ...Array.from({ length: 128 }, (_, p) => note(p * 120, 120, p)).flat()]],
    }),
    expect: { format: 0, tracks: 1, division: '480 ticks per quarter note', notes: 128, durationSeconds: 16, checks: ['Lowest note 0, highest note 127', 'Each note lasts 0.125 s'] },
  },
  {
    file: 'gm-percussion-35-81.mid',
    title: 'General MIDI percussion, notes 35–81',
    description:
      'All 47 sounds of the General MIDI Level 1 percussion map on channel 10, from 35 (Acoustic Bass Drum) to 81 (Open Triangle), one every eighth note at 120 BPM. Each hit is a sixteenth note long and is preceded by a Text event naming the sound. A GM player should produce a different drum or percussion sound for every note. The file lasts 11.75 seconds.',
    bytes: writeSmf({
      format: 0,
      division: PPQ,
      tracks: [
        [
          meta(0, textMeta(0x03, 'GM percussion 35-81')),
          meta(0, tempoMeta(120)),
          ...GM_PERCUSSION.flatMap((name, i) => [meta(i * 240, textMeta(0x01, `${35 + i} ${name}`)), ...note(i * 240, 120, 35 + i, 100, 9)]),
          meta(47 * 240, EOT),
        ],
      ],
    }),
    expect: { format: 0, tracks: 1, division: '480 ticks per quarter note', notes: 47, durationSeconds: 11.75, checks: ['All notes on channel 10 (status 99 and 89)', '47 Text events naming the sounds'] },
  },
  {
    file: 'cc-mod-wheel-sweep.mid',
    title: 'Mod wheel sweep (CC 1)',
    description:
      'One C4 held for a 4/4 bar at 120 BPM while Control Change 1 (modulation wheel) rises from 0 to 127 in steps of 1, one value every 15 ticks, reaching 127 at tick 1,905. After the note ends at tick 1,920, CC 1 is reset to 0. That is 129 Control Change events and 1 note over 2 seconds.',
    bytes: writeSmf({
      format: 0,
      division: PPQ,
      tracks: [
        [
          meta(0, textMeta(0x03, 'CC1 sweep')),
          meta(0, tempoMeta(120)),
          ...Array.from({ length: 128 }, (_, v) => ({ tick: v * 15, bytes: channelBytes('controlChange', 0, 1, v) })),
          ...note(0, 1920, 60),
          { tick: 1920, bytes: channelBytes('controlChange', 0, 1, 0) },
        ],
      ],
    }),
    expect: { format: 0, tracks: 1, division: '480 ticks per quarter note', notes: 1, durationSeconds: 2, checks: ['129 CC 1 events: 0 to 127, then 0', 'Highest CC 1 value 127 at tick 1,905'] },
  },
  {
    file: 'pitch-bend-sweep.mid',
    title: 'Pitch bend sweep',
    description:
      'Sets the pitch bend range to ±2 semitones with RPN 0 (CC 101 = 0, CC 100 = 0, CC 6 = 2, CC 38 = 0, then CC 101 and CC 100 = 127 to close the RPN). Then A4 (note 69) is held for one bar at 120 BPM while 33 pitch bend messages move from the lowest value (−8192, bytes 00 00) to the highest (+8191, bytes 7F 7F) in steps of 512, one every 60 ticks. The note glides from G4 up to B4. After the note ends, a 34th message returns the bend to the centre (0, bytes 00 40). Lasts 2 seconds.',
    bytes: writeSmf({
      format: 0,
      division: PPQ,
      tracks: [
        [
          meta(0, textMeta(0x03, 'Pitch bend sweep')),
          meta(0, tempoMeta(120)),
          ...[[101, 0], [100, 0], [6, 2], [38, 0], [101, 127], [100, 127]].map(([cc, v]) => ({ tick: 0, bytes: channelBytes('controlChange', 0, cc, v) })),
          BENDS[0],
          ...note(0, 1920, 69),
          ...BENDS.slice(1),
          { tick: 1920, bytes: channelBytes('pitchBend', 0, 0x00, 0x40) },
        ],
      ],
    }),
    expect: { format: 0, tracks: 1, division: '480 ticks per quarter note', notes: 1, durationSeconds: 2, checks: ['34 pitch bend events: −8192 to +8191, then 0', '6 Control Change events (RPN 0 = 2 semitones)'] },
  },
  {
    file: 'program-changes-gm.mid',
    title: 'General MIDI program changes',
    description: `Plays middle C for two beats on each of five General MIDI instruments in turn, with a Program Change before each note: ${PROGRAMS.map((p) => `${p} ${GM_PROGRAMS[p]}`).join(', ')}. Program numbers in the file count from 0; instrument lists that count from 1 show them as ${PROGRAMS.map((p) => p + 1).join(', ')}. Five notes over 5 seconds at 120 BPM.`,
    bytes: writeSmf({
      format: 0,
      division: PPQ,
      tracks: [
        [
          meta(0, textMeta(0x03, 'GM program changes')),
          meta(0, tempoMeta(120)),
          ...PROGRAMS.flatMap((p, i) => [{ tick: i * 960, bytes: channelBytes('programChange', 0, p) }, ...note(i * 960, 960, 60)]),
        ],
      ],
    }),
    expect: { format: 0, tracks: 1, division: '480 ticks per quarter note', notes: 5, durationSeconds: 5, checks: [`Program Changes ${PROGRAMS.join(', ')} at 0, 1, 2, 3 and 4 s`, 'Each note lasts 1 s'] },
  },
  {
    file: 'sysex-gm-system-on.mid',
    title: 'System exclusive: GM System On',
    description:
      'Starts with the universal non-real-time System Exclusive message GM System On (F0 7E 7F 09 01 F7), which resets a General MIDI device to its defaults. In the file the event is stored as F0, the length 05, then 7E 7F 09 01 F7. Half a beat later a C4 plays for one beat. 1 note, 1 SysEx event, 0.75 seconds at 120 BPM.',
    bytes: writeSmf({
      format: 0,
      division: PPQ,
      tracks: [[meta(0, tempoMeta(120)), { tick: 0, bytes: [0xf0, 0x05, 0x7e, 0x7f, 0x09, 0x01, 0xf7] }, ...note(240, 480, 60)]],
    }),
    expect: { format: 0, tracks: 1, division: '480 ticks per quarter note', notes: 1, durationSeconds: 0.75, checks: ['One F0 event with data 7E 7F 09 01 F7', 'Note C4 from 0.25 s to 0.75 s'] },
  },
  {
    file: 'long-delta.mid',
    title: 'Four-byte delta time',
    description:
      'Exercises the longest variable-length delta time. The division is 16,384 ticks per quarter note and the tempo 240 BPM. A C4 starts at tick 0 and its Note Off follows after a delta of 2,097,152 ticks, encoded as 81 80 80 00: the smallest number that needs all four bytes. That is 128 quarter notes, so the single note lasts exactly 32 seconds. A parser that reads only three bytes, or mishandles the continuation bits, will lose sync here.',
    bytes: writeSmf({ format: 0, division: 16384, tracks: [[meta(0, tempoMeta(240)), ...note(0, 0x200000, 60)]] }),
    expect: { format: 0, tracks: 1, division: '16,384 ticks per quarter note', notes: 1, durationSeconds: 32, checks: ['Delta bytes 81 80 80 00 = 2,097,152 ticks', 'Note length 32 s'] },
  },
  {
    file: 'meta-events.mid',
    title: 'Common meta events',
    description:
      'One track with the meta events a parser is most likely to meet: Track Name ("Meta event test"), Copyright, Text, Time Signature 3/4, Key Signature B♭ major (stored as FE 00: two flats, major), Set Tempo 120 BPM, Markers "Start" and "End", and a Lyric on each of three quarter notes (B♭3 "Do", D4 "re", F4 "mi"). The bar of 3/4 lasts 1.5 seconds.',
    bytes: writeSmf({
      format: 0,
      division: PPQ,
      tracks: [
        [
          meta(0, textMeta(0x03, 'Meta event test')),
          meta(0, textMeta(0x02, 'Free to use for any purpose. Generated by music-software-development.com')),
          meta(0, textMeta(0x01, 'Each common meta event type appears in this track')),
          meta(0, timeSignatureMeta(3, 4)),
          meta(0, metaBytes(0x59, [0xfe, 0x00])),
          meta(0, tempoMeta(120)),
          meta(0, textMeta(0x06, 'Start')),
          ...[[58, 'Do'], [62, 're'], [65, 'mi']].flatMap(([p, syllable], i) => [meta(i * 480, textMeta(0x05, syllable)), ...note(i * 480, 480, p)]),
          meta(1440, textMeta(0x06, 'End')),
        ],
      ],
    }),
    expect: { format: 0, tracks: 1, division: '480 ticks per quarter note', notes: 3, durationSeconds: 1.5, checks: ['Key signature B♭ major, time signature 3/4', 'Lyrics "Do", "re", "mi" at 0, 0.5 and 1 s'] },
  },
  {
    file: 'format-0-three-channels.mid',
    title: 'Format 0 with three channels',
    description:
      'A two-bar band arrangement in one track, the way hardware players and karaoke files store it: piano chords on channel 1 (program 0), a bass line on channel 2 (program 33, Electric Bass (finger)) and a kick, snare and hi-hat pattern on channel 10. Use it to test splitting a format 0 file into one track per channel. 120 BPM, 4/4, 4 seconds.',
    bytes: writeSmf({
      format: 0,
      division: PPQ,
      tracks: [
        [
          meta(0, textMeta(0x03, 'Three channels')),
          meta(0, tempoMeta(120)),
          meta(0, timeSignatureMeta(4, 4)),
          { tick: 0, bytes: channelBytes('programChange', 0, 0) },
          { tick: 0, bytes: channelBytes('programChange', 1, 33) },
          ...[[60, 64, 67], [57, 60, 64]].flatMap((chord, bar) => chord.flatMap((p) => note(bar * 1920, 1920, p, 80, 0))),
          ...[36, 36, 43, 43, 33, 33, 40, 40].flatMap((p, i) => note(i * 480, 480, p, 100, 1)),
          ...Array.from({ length: 16 }, (_, i) => note(i * 240, 120, 42, 70, 9)).flat(),
          ...[0, 1, 2, 3, 4, 5, 6, 7].flatMap((beat) => note(beat * 480, 120, beat % 2 ? 38 : 36, 110, 9)),
        ],
      ],
    }),
    expect: { format: 0, tracks: 1, division: '480 ticks per quarter note', notes: 38, durationSeconds: 4, checks: ['Channels 1, 2 and 10', 'Splitting by channel gives a conductor track plus three tracks'] },
  },  {
    file: 'cleanup-sample.mid',
    title: 'Played-in performance for cleanup',
    description:
      'Two bars at 100 BPM in 4/4, recorded-style: a piano line of 16 eighth notes on channel 1 and four half-note bass notes on channel 2, each pushed early or late by up to 31 ticks (480 PPQ) with velocities from 38 to 122, plus a steady drum pattern on channel 10 (hi-hat eighths, kick and snare). 44 notes, 4.8 seconds. Use it with the MIDI cleanup tool: remove the drums, even out the velocities and quantize the timing.',
    bytes: writeSmf({
      format: 1,
      division: PPQ,
      tracks: [
        [meta(0, textMeta(0x03, 'Cleanup sample')), meta(0, tempoMeta(100)), meta(0, timeSignatureMeta(4, 4)), meta(3840, EOT)],
        [meta(0, textMeta(0x03, 'Piano')), { tick: 0, bytes: channelBytes('programChange', 0, 0) },
          ...[60, 64, 67, 72, 67, 64, 60, 64, 62, 65, 69, 74, 69, 65, 62, 59].flatMap((p, i) => {
            const jitter = [6, -12, 25, -30, 9, -20, 31, -7, 14, -25, 3, 22, -16, 28, -9, 11][i];
            const vel = [96, 54, 118, 61, 104, 38, 88, 72, 122, 47, 99, 65, 110, 43, 84, 77][i];
            return note(i * 240 + jitter, 200, p, vel, 0);
          })],
        [meta(0, textMeta(0x03, 'Bass')), { tick: 0, bytes: channelBytes('programChange', 1, 32) },
          ...[[36, 0, 100], [43, 17, 70], [38, -22, 112], [43, 30, 58]].flatMap(([p, j, v], i) => note(Math.max(0, i * 960 + j), 900, p, v, 1))],
        [meta(0, textMeta(0x03, 'Drums')),
          ...Array.from({ length: 16 }, (_, i) => note(i * 240, 60, 42, 70, 9)).flat(),
          ...[0, 2, 4, 6].flatMap((beat) => note(beat * 480, 120, 36, 110, 9)),
          ...[1, 3, 5, 7].flatMap((beat) => note(beat * 480, 120, 38, 105, 9))],
      ],
    }),
    expect: { format: 1, tracks: 4, division: '480 ticks per quarter note', notes: 44, durationSeconds: 4.8, checks: ['Piano and bass timing off the grid by up to 31 ticks', 'Drums on channel 10'] },
  },
  {
    file: 'compare-original.mid',
    title: 'Compare pair: original',
    description:
      'The first of two files made for testing MIDI comparison. Format 1 at 120 BPM in 4/4: a piano melody on channel 1 (C4 up to C5 in quarter notes, with volume CC 7 = 100) and a bass on channel 2 (program 32, Acoustic Bass, four half-note C2s). 12 notes, 4 seconds. Compare it with compare-edited.mid to see six documented differences.',
    bytes: writeSmf({
      format: 1,
      division: PPQ,
      tracks: [
        [meta(0, textMeta(0x03, 'Compare test')), meta(0, tempoMeta(120)), meta(0, timeSignatureMeta(4, 4)), meta(3840, EOT)],
        [meta(0, textMeta(0x03, 'Piano')), { tick: 0, bytes: channelBytes('programChange', 0, 0) }, { tick: 0, bytes: channelBytes('controlChange', 0, 7, 100) },
          ...[60, 62, 64, 65, 67, 69, 71, 72].flatMap((p, i) => note(i * 480, 480, p, 90, 0))],
        [meta(0, textMeta(0x03, 'Bass')), { tick: 0, bytes: channelBytes('programChange', 1, 32) }, ...[0, 1, 2, 3].flatMap((i) => note(i * 960, 960, 36, 100, 1))],
      ],
    }),
    expect: { format: 1, tracks: 3, division: '480 ticks per quarter note', notes: 12, durationSeconds: 4, checks: ['Piano C4–C5 quarter notes on channel 1', 'Bass program 32 on channel 2'] },
  },
  {
    file: 'compare-edited.mid',
    title: 'Compare pair: edited',
    description:
      'An edited copy of compare-original.mid with six documented changes: tempo 120 → 126 BPM; E4 velocity 90 → 60; F4 moved an eighth note later; A4 removed; D5 added after the last C5; the last bass note shortened from a half to a quarter note; the bass program changed from 32 to 33; and a sustain pedal press and release (CC 64) added on channel 1. 12 notes, 9 beats at 126 BPM.',
    bytes: writeSmf({
      format: 1,
      division: PPQ,
      tracks: [
        [meta(0, textMeta(0x03, 'Compare test')), meta(0, tempoMeta(126)), meta(0, timeSignatureMeta(4, 4)), meta(4320, EOT)],
        [meta(0, textMeta(0x03, 'Piano')), { tick: 0, bytes: channelBytes('programChange', 0, 0) }, { tick: 0, bytes: channelBytes('controlChange', 0, 7, 100) },
          { tick: 0, bytes: channelBytes('controlChange', 0, 64, 127) }, { tick: 1920, bytes: channelBytes('controlChange', 0, 64, 0) },
          ...note(0, 480, 60, 90, 0), ...note(480, 480, 62, 90, 0), ...note(960, 480, 64, 60, 0), ...note(1680, 480, 65, 90, 0),
          ...note(1920, 480, 67, 90, 0), ...note(2880, 480, 71, 90, 0), ...note(3360, 480, 72, 90, 0), ...note(3840, 480, 74, 90, 0)],
        [meta(0, textMeta(0x03, 'Bass')), { tick: 0, bytes: channelBytes('programChange', 1, 33) }, ...[0, 1, 2].flatMap((i) => note(i * 960, 960, 36, 100, 1)), ...note(2880, 480, 36, 100, 1)],
      ],
    }),
    expect: { format: 1, tracks: 3, division: '480 ticks per quarter note', notes: 12, durationSeconds: (9 * Math.round(60_000_000 / 126)) / 1_000_000, checks: ['Tempo 126 BPM', 'Six differences from compare-original.mid'] },
  },
  {
    file: 'stuck-notes-sample.mid',
    title: 'Stuck notes: every common cause',
    description:
      'Two bars at 100 BPM in 4/4 (480 PPQ) with one example of each problem that leaves notes hanging. Channel 1 piano: an E4 whose Note Off is missing (beat 2), two G4 Note Ons before their two Note Offs (beat 3), two C5 Note Ons with only one Note Off (bar 2), an A4 whose Note Off is on the same tick as its Note On, and the sustain pedal pressed in bar 2 and never released. Channel 10: a crash cymbal with no Note Off. 13 Note Ons, 4.8 seconds. Use it with the MIDI stuck-note fixer.',
    bytes: writeSmf({
      format: 1,
      division: PPQ,
      tracks: [
        [meta(0, textMeta(0x03, 'Stuck notes sample')), meta(0, tempoMeta(100)), meta(0, timeSignatureMeta(4, 4)), meta(3840, EOT)],
        [meta(0, textMeta(0x03, 'Piano')), { tick: 0, bytes: channelBytes('programChange', 0, 0) },
          ...note(0, 480, 60, 90), // C4: fine
          on(480, 64, 88), // E4: Note Off missing
          on(960, 67, 92), on(1200, 67, 80), off(1320, 67), off(1440, 67), // G4: repeated (On, On, Off, Off)
          ...note(1440, 0, 69, 85), // A4: zero-length
          { tick: 1920, bytes: channelBytes('controlChange', 0, 64, 127) }, // sustain pressed, never released
          on(1920, 72, 95), on(2400, 72, 90), off(2880, 72), // C5: two Ons, one Off
          ...note(2880, 480, 67, 80), ...note(3360, 480, 60, 78)],
        [meta(0, textMeta(0x03, 'Drums')), ...note(0, 120, 36, 110, 9), ...note(960, 120, 38, 100, 9), on(1920, 49, 115, 9) /* crash: no Note Off */, ...note(2880, 120, 38, 100, 9)],
      ],
    }),
    expect: { format: 1, tracks: 3, division: '480 ticks per quarter note', notes: 13, unterminated: 3, durationSeconds: 4.8, checks: ['Analyzer stuck-note check: 3 missing Note Offs, 2 repeated Note Ons, sustain held on channel 1', 'Stuck-note fixer: 6 repairs'] },
  },
];

export default files;
