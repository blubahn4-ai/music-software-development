import { noteTicks, ticksToMs, fmt } from '../../src/tools/ticks-core.mjs';

const PPQ = 480, TEMPO = 500000;
const rows = noteTicks(PPQ).map((n) => `<tr><th scope="row">${n.label}</th><td>${fmt(n.straight)}</td><td>${fmt(n.dotted)}</td><td>${fmt(n.triplet)}</td><td>${fmt(ticksToMs(n.straight, PPQ, TEMPO))} ms</td></tr>`).join('');

export default {
  path: '/tools/midi-tick-calculator/',
  kind: 'tool',
  order: 65,
  title: 'MIDI ticks to ms calculator (PPQ and tempo)',
  description: 'Convert MIDI ticks to milliseconds and back for any PPQ and tempo, find bar:beat:tick positions, decode SMF divisions and see note lengths in ticks.',
  updated: '2026-12-13',
  card: { rank: 15, name: 'MIDI tick calculator', summary: 'Ticks to milliseconds, bar:beat:tick, tempo in µs and note lengths for any PPQ.' },
  related: ['/midi-files/', '/tools/midi-file-analyzer/', '/tools/bpm-delay-calculator/', '/music-data-structures/', '/tools/midi-tempo-changer/'],
  scripts: ['/assets/tools/midi-tick-calculator.mjs'],
  styles: ['/assets/tools/calculators.css'],
  content: `<h1>MIDI ticks to milliseconds calculator</h1>
<p>MIDI files and sequencers count time in ticks, not seconds. How long a tick lasts depends on two numbers: the file’s resolution in ticks per quarter note (PPQ) and the current tempo. Set them below to convert ticks, milliseconds and bar positions in either direction.</p>
<section class="tool" id="ticks-tool" aria-labelledby="ticks-heading">
<h2 id="ticks-heading" class="visually-hidden">Calculator</h2>
<div class="calc-grid">
<fieldset><legend>Resolution and tempo</legend><div class="calc-row">
<div><label for="t-ppq">PPQ (ticks per quarter)</label><input id="t-ppq" type="number" min="1" max="32767" step="1" value="${PPQ}" inputmode="numeric"></div>
<div><label for="t-bpm">Tempo (BPM)</label><input id="t-bpm" type="number" min="1" max="1000" step="any" value="120" inputmode="decimal"></div>
<div><label for="t-num">Beats per bar</label><input id="t-num" type="number" min="1" max="32" step="1" value="4" inputmode="numeric"></div>
<div><label for="t-den">Beat unit</label><select id="t-den"><option value="2">2</option><option value="4" selected>4</option><option value="8">8</option><option value="16">16</option></select></div>
</div><p id="t-tempo" class="calc-out">${TEMPO} µs per quarter note · 1 tick = ${fmt(ticksToMs(1, PPQ, TEMPO), 4)} ms</p></fieldset>
<fieldset><legend>Ticks → time</legend>
<label for="t-ticks">Ticks</label><input id="t-ticks" type="number" min="0" step="1" value="1920" inputmode="numeric">
<output id="t-ticks-out" class="calc-out" for="t-ticks" aria-live="polite">1920 ticks = 2000 ms · bar 2, beat 1, tick 0</output></fieldset>
<fieldset><legend>Time → ticks</legend>
<label for="t-ms">Milliseconds</label><input id="t-ms" type="number" min="0" step="any" value="250" inputmode="decimal">
<output id="t-ms-out" class="calc-out" for="t-ms" aria-live="polite">250 ms = 240 ticks</output></fieldset>
<fieldset><legend>Bar:beat:tick → ticks</legend><div class="calc-row">
<div><label for="t-bar">Bar</label><input id="t-bar" type="number" min="1" step="1" value="3" inputmode="numeric"></div>
<div><label for="t-beat">Beat</label><input id="t-beat" type="number" min="1" step="1" value="2" inputmode="numeric"></div>
<div><label for="t-tick">Tick</label><input id="t-tick" type="number" min="0" step="1" value="240" inputmode="numeric"></div>
</div><output id="t-bbt-out" class="calc-out" for="t-bar t-beat t-tick" aria-live="polite">3:2:240 = tick 4560</output></fieldset>
<fieldset><legend>Tempo from a file</legend>
<label for="t-us">Set Tempo value (µs per quarter)</label><input id="t-us" type="number" min="1" max="16777215" step="1" value="428571" inputmode="numeric">
<output id="t-us-out" class="calc-out" for="t-us" aria-live="polite">428571 µs per quarter = 140 BPM</output></fieldset>
<fieldset><legend>Header division</legend>
<label for="t-div">Division (decimal or hex)</label><input id="t-div" type="text" value="0xE728" autocomplete="off" spellcheck="false">
<output id="t-div-out" class="calc-out" for="t-div" aria-live="polite">SMPTE: 25 fps × 40 ticks per frame</output></fieldset>
</div>
<h3 id="t-notes-heading">Note lengths in ticks</h3>
<div class="table-scroll" role="region" aria-labelledby="t-notes-heading" tabindex="0"><table class="num">
<caption id="t-notes-caption">At ${PPQ} PPQ and 120 BPM. * means the PPQ cannot represent the value as a whole number of ticks.</caption>
<thead><tr><th scope="col">Note</th><th scope="col">Straight</th><th scope="col">Dotted</th><th scope="col">Triplet</th><th scope="col">Straight length</th></tr></thead>
<tbody id="t-notes">${rows}</tbody></table></div>
<noscript><p>The results above use 480 PPQ at 120 BPM. Enable JavaScript to calculate other values.</p></noscript>
</section>
<h2 id="formula">The formula</h2>
<p>A Standard MIDI File stores tempo as microseconds per quarter note in a Set Tempo meta event (<code>FF 51 03 tt tt tt</code>), not as BPM. One quarter note lasts that many microseconds and contains PPQ ticks, so:</p>
<pre><code>ms per tick = tempo (µs per quarter) / PPQ / 1000
BPM         = 60,000,000 / tempo
tempo       = 60,000,000 / BPM</code></pre>
<p>At 480 PPQ and 120 BPM (500,000 µs), one tick is 1.0417 ms and a quarter note is 480 ticks = 500 ms. If a file has no Set Tempo event, players assume 120 BPM. Halve the tempo and every tick lasts twice as long, while the tick counts in the file stay the same. That is why MIDI timing survives tempo changes but needs a tempo map to turn into seconds.</p>
<h2 id="worked-example">How many milliseconds are 480 MIDI ticks?</h2>
<p>At 480 PPQ and 120 BPM, 480 ticks equal 500 ms, and 1,920 ticks equal 2,000 ms (one bar in 4/4). Enter the tick count in the calculator above to check either value. At 60 BPM, the same 480 ticks equal 1,000 ms. The conversion assumes a constant tempo over the selected interval.</p>
<h2 id="tempo-map">When the tempo changes</h2>
<p>To find the time of a tick in a song with tempo changes, walk the tempo events in order and add up each segment at its own tempo. Event times in a track are deltas, so first add them up to get absolute ticks. For example, at 480 PPQ with 120 BPM until tick 480 and 60 BPM after it, tick 960 is 500 ms + 1000 ms = 1500 ms. The <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a> does this for a real file and shows every event’s time, and <a href="/midi-files/">reading and writing MIDI files</a> shows the code.</p>
<h2 id="bars">Bars, beats and ticks</h2>
<p>A beat is the time signature’s lower number as a note value. In 4/4 a beat is a quarter (PPQ ticks); in 6/8 a beat is an eighth (PPQ / 2 ticks), so a 6/8 bar at 480 PPQ is 6 × 240 = 1440 ticks. Sequencers usually count bars and beats from 1 and ticks from 0, as this calculator does. The bar calculation assumes a single time signature from the start of the song.</p>
<h2 id="ppq">Choosing a PPQ</h2>
<p>A PPQ divisible by 2, 3 and 4 represents straight, dotted and triplet notes exactly. 96 PPQ handles sixteenth triplets (16 ticks) and 32nd triplets (8 ticks). 480 and 960 PPQ, the common DAW defaults, handle them all down to 64th notes. A higher PPQ only adds timing precision: 960 PPQ at 120 BPM gives about 0.52 ms per tick, already finer than you can hear. The header’s other form, SMPTE division, counts frames and ticks per frame instead and ignores tempo; the division field above decodes both. For delay times in milliseconds, use the <a href="/tools/bpm-delay-calculator/">BPM to ms calculator</a>.</p>`,
};
