const NAMES = ['C', 'C♯/D♭', 'D', 'D♯/E♭', 'E', 'F', 'F♯/G♭', 'G', 'G♯/A♭', 'A', 'A♯/B♭', 'B'];
const freq = (n) => 440 * 2 ** ((n - 69) / 12);
const rows = Array.from({ length: 128 }, (_, n) => {
  const octave = Math.floor(n / 12) - 1;
  const key = n >= 21 && n <= 108 ? n - 20 : '';
  return `<tr${n === 60 || n === 69 ? ' class="mark"' : ''}><td>${n}</td><td>${n.toString(16).toUpperCase().padStart(2, '0')}</td><td>${NAMES[n % 12]}${octave}</td><td>${NAMES[n % 12]}${octave - 1}</td><td>${freq(n).toFixed(2)}</td><td>${key}</td></tr>`;
}).join('');

export default {
  path: "/tools/midi-note/",
  kind: "tool",
  order: 40,
  title: "MIDI note number chart and frequency calculator",
  description: "Convert MIDI note numbers 0–127 to note names and A440 frequencies, hear any note, and see the full chart with hex values and piano key numbers.",
  updated: "2026-12-04",
  card: { rank: 4, name: "MIDI note calculator", summary: "Convert MIDI note numbers into pitches and frequencies, then hear the result." },
  related: ['/midi-messages/', '/tools/chord-identifier/', '/tools/pitch-bend-calculator/', '/tools/midi-chord-generator/'],
  scripts: ['/assets/tools.mjs'],
  styles: ['/assets/tools/calculators.css'],
  content: `<h1>MIDI note calculator</h1><p>Move the slider to convert any MIDI note number to a pitch in twelve-tone equal temperament. This calculator uses MIDI 60 = C4 and MIDI 69 = A4 (440 Hz). Some DAWs use different octave labels for the same note numbers.</p><section class="tool" aria-label="Note calculator"><label for="note">MIDI note number</label><input id="note" type="range" min="0" max="127" value="69"><p><output id="status" for="note" aria-live="polite"></output></p><button type="button" id="listen">Play tone</button></section><h2>Frequency formula</h2><p><code>frequency = 440 × 2^((note − 69) / 12)</code>. Adding 12 to a note doubles its frequency. See <a href="/midi-messages/">how a note is encoded</a>.</p>
<p>The inverse, for pitch detection or tuning, is <code>note = 69 + 12 × log2(frequency / 440)</code>. A result that is not a whole number is a note plus a fraction; multiply the fraction by 100 to get cents. To play a note between two numbers, send a <a href="/tools/pitch-bend-calculator/">pitch bend</a> along with it.</p>
<h2 id="octaves">Which note is “middle C”?</h2><p>MIDI only defines the numbers. The names are a convention, and two are common. Scientific pitch notation, used in music theory and on this page, calls note 60 <strong>C4</strong>. Yamaha’s convention, followed by Logic Pro, Cubase and Ableton Live, calls the same note <strong>C3</strong>, so every octave number is one lower, and a few programs use C5. Neither is wrong; when two programs disagree by an octave, this is the reason. The chart lists both.</p>
<h2 id="chart">MIDI note number chart</h2><p>All 128 notes with hexadecimal values (as they appear in a raw message), names in both octave conventions, frequencies at A4 = 440 Hz, and the key number on an 88-key piano (A0, note 21, is key 1; C8, note 108, is key 88). Notes 60 and 69 are highlighted.</p>
<div class="table-scroll" role="region" aria-labelledby="note-chart-cap" tabindex="0"><table class="num note-chart"><caption id="note-chart-cap">MIDI notes 0–127</caption><thead><tr><th scope="col">Note</th><th scope="col">Hex</th><th scope="col">Name (C4 = 60)</th><th scope="col">Name (C3 = 60)</th><th scope="col">Hz</th><th scope="col">Piano key</th></tr></thead><tbody>${rows}</tbody></table></div>
<h2 id="related">Working with note numbers</h2><ul><li>A note-on message is <code>9n kk vv</code>: the status with the channel, the note number in hex from this chart, and the velocity. Paste captured bytes into the <a href="/tools/midi-message-decoder/">MIDI message decoder</a> to read them.</li><li>To name a chord from several note numbers, use the <a href="/tools/chord-identifier/">chord identifier</a>.</li><li>On General MIDI channel 10, notes 35–81 select drum sounds instead of pitches; see <a href="/midi-troubleshooting/">MIDI troubleshooting</a> if drums play as pitched notes.</li></ul>`,
};
