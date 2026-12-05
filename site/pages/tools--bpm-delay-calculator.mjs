import { NOTE_VALUES, VARIANTS, SAMPLE_RATES, barMs, bpmFromMs, displayValues, fmt2 } from '../../src/tools/bpm-core.mjs';

const START_BPM = 120;
const v = displayValues(START_BPM);
const cell = (key) => '<td data-v="' + key + '">' + v[key] + '</td>';

const quickRows = NOTE_VALUES.map((n) =>
  '<tr><th scope="row">' + n.label + ' <span class="bpm-short">' + n.short + '</span></th>' +
  VARIANTS.map((variant) => cell(n.id + '-' + variant.id + '.ms')).join('') + '</tr>'
).join('');

const detailRows = NOTE_VALUES.flatMap((n) =>
  VARIANTS.map((variant) => {
    const key = n.id + '-' + variant.id;
    return '<tr><th scope="row">' + n.short + (variant.id === 'straight' ? '' : ' ' + variant.label.toLowerCase()) + '</th>' +
      cell(key + '.ms') + cell(key + '.hz') + SAMPLE_RATES.map((rate) => cell(key + '.s' + rate)).join('') + '</tr>';
  })
).join('');

const noteOptions = NOTE_VALUES.flatMap((n) =>
  VARIANTS.map((variant) =>
    '<option value="' + n.id + '-' + variant.id + '"' + (n.id === 'quarter' && variant.id === 'straight' ? ' selected' : '') + '>' +
    n.label + (variant.id === 'straight' ? '' : ', ' + variant.label.toLowerCase()) + '</option>')
).join('');

const kHz = (rate) => (rate / 1000) + ' kHz';

export default {
  path: '/tools/bpm-delay-calculator/',
  kind: 'tool',
  order: 61,
  title: 'BPM to ms delay time calculator',
  description: 'Convert BPM to milliseconds for delay and reverb: straight, dotted and triplet note lengths with Hz, samples at 44.1/48/96 kHz, bar length and ms to BPM.',
  updated: '2026-12-02',
  card: { rank: 11, name: 'BPM delay calculator', summary: 'Delay times in ms, Hz and samples for any tempo, with dotted and triplet values.' },
  related: ['/tools/metronome/', '/web-audio-timing/', '/tools/step-sequencer/', '/tools/midi-tick-calculator/', '/tools/midi-tempo-changer/'],
  scripts: ['/assets/tools/bpm-delay-calculator.mjs'],
  styles: ['/assets/tools/bpm-delay-calculator.css'],
  content: `<h1>BPM to milliseconds calculator</h1>
<p>Type a tempo to get the length of every common note value in milliseconds: the numbers to dial into a delay, a reverb pre-delay or a compressor release so they move with the song. The tables below show ${START_BPM} BPM until you change it.</p>
<section class="tool" id="bpm-tool" aria-labelledby="bpm-tool-heading">
<h2 id="bpm-tool-heading" class="visually-hidden">Calculator</h2>
<div class="bpm-input-row">
<div><label for="bpm-input">Tempo (BPM, 20–999)</label><input id="bpm-input" type="number" min="20" max="999" step="any" value="${START_BPM}" inputmode="decimal" aria-describedby="bpm-status"></div>
<p id="bpm-status" class="bpm-status" role="status" aria-live="polite">${START_BPM} BPM: a quarter note lasts ${v['quarter-straight.ms']} ms.</p>
</div>
<h3 id="quick-heading">Delay times in milliseconds</h3>
<div class="table-scroll" role="region" aria-labelledby="quick-heading" tabindex="0">
<table class="bpm-table" id="bpm-quick">
<thead><tr><th scope="col">Note value</th><th scope="col">Straight</th><th scope="col">Dotted (×1.5)</th><th scope="col">Triplet (×2/3)</th></tr></thead>
<tbody>${quickRows}</tbody>
</table>
</div>
<h3 id="detail-heading">Milliseconds, Hz and samples</h3>
<div class="table-scroll" role="region" aria-labelledby="detail-heading" tabindex="0">
<table class="bpm-table" id="bpm-detail">
<thead><tr><th scope="col">Note</th><th scope="col">ms</th><th scope="col">Hz</th>${SAMPLE_RATES.map((r) => '<th scope="col">Samples @ ' + kHz(r) + '</th>').join('')}</tr></thead>
<tbody>${detailRows}</tbody>
</table>
</div>
<p class="bpm-note">Milliseconds and Hz are rounded to 2 decimal places, samples to the nearest whole sample. Hz is one cycle per note length, the rate to use for a tempo-synced LFO or tremolo.</p>
<div class="bpm-extra">
<fieldset>
<legend>Bar length</legend>
<div class="bpm-pair">
<div><label for="ts-num">Beats per bar</label><input id="ts-num" type="number" min="1" max="32" step="1" value="4" inputmode="numeric"></div>
<div><label for="ts-den">Beat unit</label><select id="ts-den"><option value="1">1 (whole)</option><option value="2">2 (half)</option><option value="4" selected>4 (quarter)</option><option value="8">8 (eighth)</option><option value="16">16 (sixteenth)</option></select></div>
</div>
<p><output id="bar-out" for="bpm-input ts-num ts-den" aria-live="polite">One bar of 4/4 at ${START_BPM} BPM = ${fmt2(barMs(START_BPM, 4, 4))} ms (${fmt2(barMs(START_BPM, 4, 4) / 1000)} s).</output></p>
</fieldset>
<fieldset>
<legend>Milliseconds to BPM</legend>
<div class="bpm-pair">
<div><label for="rev-ms">Time in ms</label><input id="rev-ms" type="number" min="1" max="60000" step="any" value="500" inputmode="decimal"></div>
<div><label for="rev-note">Note value</label><select id="rev-note">${noteOptions}</select></div>
</div>
<p><output id="rev-out" for="rev-ms rev-note" aria-live="polite">500 ms is one quarter note at ${fmt2(bpmFromMs(500, 1))} BPM.</output></p>
</fieldset>
</div>
<noscript><p>The tables show ${START_BPM} BPM. Enable JavaScript to recalculate them for another tempo.</p></noscript>
</section>
<h2 id="formula">The formula</h2>
<p>A minute has 60,000 milliseconds and BPM counts quarter notes, so one quarter note lasts <code>60000 / BPM</code> ms. Every other value is a multiple of that: double it for a half note, halve it for an eighth, and so on. At 120 BPM a quarter is 500 ms, an eighth is 250 ms and a sixteenth is 125 ms. A bar is the quarter length × beats per bar × 4 / beat unit, so a bar of 6/8 at 120 BPM is 500 × 6 × 4 / 8 = 1500 ms.</p>
<p>The reverse works the same way: <code>BPM = 60000 × (note length in quarters) / ms</code>. If you measured a 375 ms echo in a recording and suspect a dotted eighth (0.75 of a quarter), the song is at 60000 × 0.75 / 375 = 120 BPM.</p>
<h2 id="dotted-triplet">Why dotted and triplet delays matter</h2>
<p>A straight eighth-note delay lands each repeat on the grid, so it tends to hide behind the part. A <strong>dotted</strong> value is 1.5 times as long: a dotted-eighth delay repeats three sixteenths after the note, which falls between the notes you play and creates the rolling, galloping echo heard on many guitar parts. A <strong>triplet</strong> value is two thirds as long, fitting three repeats where two straight ones would go. It gives a swung, shuffling feel and works well on vocals in slower songs. Dotted and triplet times also help a delay sit apart from a busy straight rhythm rather than doubling it.</p>
<h2 id="samples">Converting to samples</h2>
<p>Plug-ins, DSP code and sample editors often want a length in samples instead of time: <code>samples = ms × sample rate / 1000</code>. A 500 ms quarter note is 22,050 samples at 44.1 kHz, 24,000 at 48 kHz and 48,000 at 96 kHz. Since a buffer can only hold whole samples, the tables round to the nearest one; over many repeats that rounding can drift by a fraction of a millisecond, which is inaudible for echoes but matters when you loop audio for a long time.</p>
<p>To hear a tempo, start the <a href="/tools/metronome/">online metronome</a>. For programming, <a href="/web-audio-timing/">scheduling audio in JavaScript</a> shows how these lengths become event times, and the <a href="/tools/step-sequencer/">step sequencer</a> plays sixteenth notes at the tempo you set.</p>`,
};
