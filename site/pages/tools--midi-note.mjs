export default {
  path: "/tools/midi-note/",
  kind: "tool",
  order: 40,
  title: "MIDI note number calculator",
  description: "Convert MIDI notes 0–127 into note names and A440 frequencies, with audio playback.",
  updated: "2026-12-01",
  card: { rank: 1, name: "MIDI note calculator", summary: "Convert MIDI note numbers into pitches and frequencies, then hear the result." },
  related: ['/midi-messages/', '/tools/midi-cc-chart/', '/tools/midi-transposer/', '/tools/midi-chord-generator/'],
  scripts: ['/assets/tools.mjs'],
  content: `<h1>MIDI note calculator</h1><p>Move the slider to convert any MIDI note number to a pitch in twelve-tone equal temperament. This calculator uses MIDI 60 = C4 and MIDI 69 = A4 (440 Hz). Some DAWs use different octave labels for the same note numbers.</p><section class="tool" aria-label="Note calculator"><label for="note">MIDI note number</label><input id="note" type="range" min="0" max="127" value="69"><p><output id="status" for="note" aria-live="polite"></output></p><button type="button" id="listen">Play tone</button></section><h2>Frequency formula</h2><p><code>frequency = 440 × 2^((note − 69) / 12)</code>. Adding 12 to a note doubles its frequency. See <a href="/midi-messages/">how a note is encoded</a>.</p>`,
};
