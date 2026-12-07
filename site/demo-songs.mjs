// Demonstration songs for the MIDI player, served from /downloads/<file> and offered as one-click buttons on the
// player page. The compositions are in the public domain; these arrangements were written note by note in this
// file for this site, so every byte is reviewable. test/player-core.test.mjs parses each file and checks `expect`.
import { channelBytes, keySignatureMeta, tempoMeta, textMeta, timeSignatureMeta, writeSmf } from '../src/lib/smf.mjs';

const PPQ = 480;
const Q = PPQ; // quarter
const E = PPQ / 2; // eighth
const S = PPQ / 4; // sixteenth
const BAR = 4 * Q;
const ev = (tick, bytes) => ({ tick, bytes });
const name = (text) => ev(0, textMeta(0x03, text));
const program = (channel, p) => ev(0, channelBytes('programChange', channel, p));
const cc = (tick, channel, controller, value) => ev(tick, channelBytes('controlChange', channel, controller, value));
/** Note On at `start`, Note Off (velocity 0) at `start + length`. */
const note = (start, length, pitch, velocity, channel = 0) => [
  ev(start, channelBytes('noteOn', channel, pitch, velocity)),
  ev(start + length, channelBytes('noteOff', channel, pitch, 0)),
];
const conductor = (title, bpm, numerator, denominator, extra = []) => [
  name(title), ev(0, tempoMeta(bpm)), ev(0, timeSignatureMeta(numerator, denominator)), ...extra,
];

// ---------------------------------------------------------------- J. S. Bach: Prelude in C major, BWV 846
// Bars 1–11, then a closing C major chord added for this demo. Each half bar: the left hand holds the two lowest
// notes, the right hand repeats the upper three as sixteenths. Two tracks share channel 1, so the player can mute
// or solo either hand on its own.
const PRELUDE = [
  [60, 64, 67, 72, 76], // C
  [60, 62, 69, 74, 77], // Dm7/C
  [59, 62, 67, 74, 77], // G7/B
  [60, 64, 67, 72, 76], // C
  [60, 64, 69, 76, 81], // Am/C
  [60, 62, 66, 69, 74], // D7/C
  [59, 62, 67, 74, 79], // G/B
  [59, 60, 64, 67, 72], // Cmaj7/B
  [57, 60, 64, 67, 72], // Am7
  [50, 57, 62, 66, 72], // D7
  [55, 59, 62, 67, 71], // G
];
function prelude() {
  const left = [name('Left hand'), program(0, 0)];
  const right = [name('Right hand')];
  PRELUDE.forEach(([n1, n2, n3, n4, n5], bar) => {
    for (const half of [0, 1]) {
      const o = bar * BAR + half * 2 * Q;
      left.push(...note(o, 2 * Q, n1, 68), ...note(o + S, 2 * Q - S, n2, 60));
      [n3, n4, n5, n3, n4, n5].forEach((p, i) => right.push(...note(o + (i + 2) * S, S, p, i % 3 === 0 ? 66 : 58)));
    }
  });
  const end = PRELUDE.length * BAR;
  left.push(...note(end, BAR, 36, 64), ...note(end, BAR, 48, 60));
  right.push(...[55, 64, 72].flatMap((p) => note(end, BAR, p, 58)));
  return writeSmf({ format: 1, division: PPQ, tracks: [conductor('Prelude in C major, BWV 846', 66, 4, 4, [ev(0, keySignatureMeta(0, 0))]), right, left] });
}

// ---------------------------------------------------------------- L. van Beethoven: Für Elise, WoO 59
// The opening phrase (bars 1–8 with the two-note pickup). The left hand's broken chords are written as sixteenths
// and held with the sustain pedal, pressed after each bar line and lifted before the next, as pianists play it.
function furElise() {
  const right = [name('Right hand'), program(0, 0)];
  const left = [name('Left hand')];
  const pickup = 2 * S;
  right.push(...note(0, S, 76, 62), ...note(S, S, 75, 56));
  const bar = (i) => pickup + i * 3 * E;
  const turn = (o) => [76, 75, 76, 71, 74, 72].forEach((p, i) => right.push(...note(o + i * S, S, p, i ? 58 : 64)));
  const arpeggio = (o, pitches) => {
    pitches.forEach((p, i) => left.push(...note(o + i * S, S, p, i ? 50 : 56)));
    left.push(cc(o + 10, 0, 64, 127), cc(o + 3 * E - 10, 0, 64, 0));
  };
  const answer = (o, held, upper) => {
    right.push(...note(o, E, held, 62));
    upper.forEach((p, i) => right.push(...note(o + (i + 3) * S, S, p, 54)));
  };
  const A = [45, 52, 57]; // A2 E3 A3
  const EE = [40, 52, 56]; // E2 E3 G#3
  turn(bar(0));
  arpeggio(bar(1), A); answer(bar(1), 69, [60, 64, 69]);
  arpeggio(bar(2), EE); answer(bar(2), 71, [64, 68, 71]);
  arpeggio(bar(3), A); answer(bar(3), 72, [64, 76, 75]);
  turn(bar(4));
  arpeggio(bar(5), A); answer(bar(5), 69, [60, 64, 69]);
  arpeggio(bar(6), EE); answer(bar(6), 71, [64, 72, 71]);
  // Bar 8: A4 with the broken A minor chord, held to the end of the bar.
  A.forEach((p, i) => left.push(...note(bar(7) + i * S, 3 * E - i * S, p, i ? 50 : 56)));
  right.push(...note(bar(7), 3 * E, 69, 60));
  return writeSmf({
    format: 1,
    division: PPQ,
    tracks: [
      // The pickup is a bar of 2/16, so every later bar line falls where the score has it (the player counts the pickup as bar 1).
      [name('Für Elise, WoO 59'), ev(0, tempoMeta(72)), ev(0, timeSignatureMeta(2, 16)), ev(pickup, timeSignatureMeta(3, 8)), ev(0, keySignatureMeta(0, 1))],
      right,
      left,
    ],
  });
}

// ---------------------------------------------------------------- L. van Beethoven: Ode to Joy (Symphony No. 9)
// The theme in D major, arranged for a small band: flute melody, string chords, bass and drums, each on its own
// channel with its own volume (CC7), so the mixer has four clearly different parts.
const ODE = [
  [[78, 1], [78, 1], [79, 1], [81, 1]], [[81, 1], [79, 1], [78, 1], [76, 1]],
  [[74, 1], [74, 1], [76, 1], [78, 1]], [[78, 1.5], [76, 0.5], [76, 2]],
  [[78, 1], [78, 1], [79, 1], [81, 1]], [[81, 1], [79, 1], [78, 1], [76, 1]],
  [[74, 1], [74, 1], [76, 1], [78, 1]], [[76, 1.5], [74, 0.5], [74, 2]],
];
const D_CHORD = [62, 66, 69];
const A_CHORD = [61, 64, 69];
const ODE_HARMONY = [[D_CHORD, D_CHORD], [A_CHORD, A_CHORD], [D_CHORD, D_CHORD], [A_CHORD, A_CHORD], [D_CHORD, D_CHORD], [A_CHORD, A_CHORD], [D_CHORD, D_CHORD], [A_CHORD, D_CHORD]];
const ODE_BASS = [[38, 45, 38, 45], [33, 40, 33, 40], [38, 45, 38, 45], [33, 40, 33, 40], [38, 45, 38, 45], [33, 40, 33, 40], [38, 45, 38, 45], [33, 40, 38, 38]];
function odeToJoy() {
  const melody = [name('Melody (flute)'), program(0, 73), cc(0, 0, 7, 110)];
  const chords = [name('Chords (strings)'), program(1, 48), cc(0, 1, 7, 78)];
  const bass = [name('Bass'), program(2, 33), cc(0, 2, 7, 105)];
  const drums = [name('Drums'), cc(0, 9, 7, 92)];
  ODE.forEach((bar, b) => {
    let at = b * BAR;
    for (const [p, beats] of bar) {
      melody.push(...note(at, beats * Q - 20, p, 96));
      at += beats * Q;
    }
    ODE_HARMONY[b].forEach((chord, h) => chord.forEach((p) => chords.push(...note(b * BAR + h * 2 * Q, 2 * Q - 10, p, 70, 1))));
    ODE_BASS[b].forEach((p, i) => bass.push(...note(b * BAR + i * Q, Q - 30, p, 92, 2)));
    for (let i = 0; i < 8; i++) drums.push(...note(b * BAR + i * E, 60, 42, i % 2 ? 62 : 80, 9));
    drums.push(...note(b * BAR, 60, 36, 112, 9), ...note(b * BAR + 2 * Q, 60, 36, 104, 9));
    drums.push(...note(b * BAR + Q, 60, 38, 100, 9), ...note(b * BAR + 3 * Q, 60, 38, 104, 9));
    if (b === 0 || b === 4) drums.push(...note(b * BAR, 120, 49, 100, 9));
  });
  const end = ODE.length * BAR;
  melody.push(...note(end, BAR - 20, 74, 90));
  D_CHORD.forEach((p) => chords.push(...note(end, BAR - 10, p, 66, 1)));
  bass.push(...note(end, BAR - 30, 38, 92, 2));
  drums.push(...note(end, 120, 36, 112, 9), ...note(end, 120, 49, 110, 9));
  return writeSmf({ format: 1, division: PPQ, tracks: [conductor('Ode to Joy', 116, 4, 4, [ev(0, keySignatureMeta(2, 0)), ev(end + BAR, [0xff, 0x2f, 0x00])]), melody, chords, bass, drums] });
}

// ---------------------------------------------------------------- J. Pachelbel: Canon in D
// The ground bass and the first two phrases of the canon. Each violin plays the same two phrases, entering two bars
// after the one before, which is what makes it a canon. Ends on a D major chord.
const GROUND = [50, 45, 47, 42, 43, 38, 43, 45]; // D3 A2 B2 F#2 G2 D2 G2 A2
const PHRASE_A = [78, 76, 74, 73, 71, 69, 71, 73]; // F#5 E5 D5 C#5 B4 A4 B4 C#5
const PHRASE_B = [74, 73, 71, 69, 67, 66, 67, 64]; // D5 C#5 B4 A4 G4 F#4 G4 E4
function canon() {
  const cello = [name('Cello (ground bass)'), program(0, 42), cc(0, 0, 7, 100)];
  const violins = [1, 2, 3].map((ch) => [name(`Violin ${ch}`), program(ch, 40), cc(0, ch, 7, 96)]);
  const cycles = 5; // bars 1–10
  for (let c = 0; c < cycles; c++) GROUND.forEach((p, i) => cello.push(...note(c * 2 * BAR + i * Q, Q - 10, p, 74)));
  violins.forEach((track, v) => {
    const start = (v + 1) * 2 * BAR; // bars 3, 5 and 7
    const ch = v + 1;
    PHRASE_A.forEach((p, i) => track.push(...note(start + i * Q, Q - 10, p, 72, ch)));
    PHRASE_B.forEach((p, i) => track.push(...note(start + 2 * BAR + i * Q, Q - 10, p, 72, ch)));
  });
  const end = cycles * 2 * BAR;
  cello.push(...note(end, BAR, 38, 72), ...note(end, BAR, 50, 66));
  [[1, 74], [2, 78], [3, 81]].forEach(([ch, p], i) => violins[i].push(...note(end, BAR, p, 68, ch)));
  return writeSmf({ format: 1, division: PPQ, tracks: [conductor('Canon in D', 62, 4, 4, [ev(0, keySignatureMeta(2, 0))]), cello, ...violins] });
}

const demos = [
  {
    file: 'demo-bach-prelude-in-c.mid',
    title: 'Bach: Prelude in C major',
    button: 'Bach · Prelude in C',
    view: 'falling',
    description: 'Bars 1–11 of the Prelude in C major, BWV 846, with a closing chord added. Left and right hand are separate tracks on one channel: solo either hand to practise it.',
    bytes: prelude(),
    expect: { tracks: 3, parts: 2, notes: 11 * 2 * 8 + 5, bars: 12, seconds: 43.64, pedalled: 0, tempo: 66 },
  },
  {
    file: 'demo-fur-elise.mid',
    title: 'Beethoven: Für Elise (opening)',
    button: 'Beethoven · Für Elise',
    view: 'falling',
    description: 'The opening phrase of Für Elise, WoO 59, in 3/8 with its two-note pickup. The left hand is held with the sustain pedal, so you hear the broken chords ring.',
    bytes: furElise(),
    expect: { tracks: 3, parts: 2, notes: 2 + 6 * 2 + 5 * 4 + 5 * 3 + 4, bars: 9, seconds: 10.42, pedalled: 30, tempo: 72 },
  },
  {
    file: 'demo-ode-to-joy-band.mid',
    title: 'Beethoven: Ode to Joy (band)',
    button: 'Ode to Joy · band',
    view: 'roll',
    description: 'The Ode to Joy theme from the Ninth Symphony, arranged for flute, strings, bass and drums on four channels. Mute or solo each instrument in the mixer.',
    bytes: odeToJoy(),
    expect: { tracks: 5, parts: 4, notes: 30 + 1 + 16 * 3 + 3 + 32 + 1 + 8 * 8 + 8 * 4 + 2 + 2, bars: 9, seconds: 18.62, pedalled: 0, tempo: 116 },
  },
  {
    file: 'demo-pachelbel-canon.mid',
    title: 'Pachelbel: Canon in D (opening)',
    button: 'Pachelbel · Canon in D',
    view: 'roll',
    description: 'The ground bass and the first entries of the Canon in D: three violins play the same melody two bars apart over the repeating cello line.',
    bytes: canon(),
    expect: { tracks: 5, parts: 4, notes: 5 * 8 + 2 + 3 * 16 + 3, bars: 11, seconds: 42.58, pedalled: 0, tempo: 62 },
  },
];

export default demos;
