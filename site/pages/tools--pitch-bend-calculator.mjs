import { semitonesToValue, sensitivityMessages, hex, resolutionCents } from '../../src/tools/pitch-bend-core.mjs';

const rows = [-2, -1, -0.5, 0, 0.5, 1, 2].map((s) => {
  const v = semitonesToValue(s, 2).value;
  return `<tr><th scope="row">${s > 0 ? '+' : ''}${s}</th><td>${v}</td><td><code>${hex([v & 0x7f, v >> 7])}</code></td><td><code>${hex([0xe0, v & 0x7f, v >> 7])}</code></td></tr>`;
}).join('');
const start = semitonesToValue(1, 2).value;

export default {
  path: '/tools/pitch-bend-calculator/',
  kind: 'tool',
  order: 63,
  title: 'MIDI pitch bend calculator: semitones to 14-bit',
  description: 'Convert semitones or cents to a 14-bit MIDI pitch bend value and back, see the LSB/MSB bytes, and get the RPN 0 messages that set the bend range.',
  updated: '2026-12-04',
  card: { rank: 13, name: 'Pitch bend calculator', summary: 'Semitones and cents to 14-bit pitch bend values, message bytes and RPN 0 range messages.' },
  related: ['/tools/midi-cc-chart/', '/midi-messages/', '/tools/midi-message-decoder/', '/web-midi-api/'],
  scripts: ['/assets/tools/pitch-bend-calculator.mjs'],
  styles: ['/assets/tools/calculators.css'],
  content: `<h1>MIDI pitch bend calculator</h1>
<p>Pitch bend is a 14-bit number from 0 to 16383, with 8192 meaning no bend. How far a full bend moves the pitch is not part of the message: it is a setting on the receiving synth, usually ±2 semitones. Enter a bend in semitones, a raw value or the two data bytes, and the calculator converts between all three for the bend range you choose.</p>
<section class="tool" id="bend-tool" aria-labelledby="bend-heading">
<h2 id="bend-heading" class="visually-hidden">Calculator</h2>
<div class="calc-grid">
<fieldset><legend>Receiver</legend><div class="calc-row">
<div><label for="pb-range">Bend range (± semitones)</label><input id="pb-range" type="number" min="0.01" max="96" step="any" value="2" inputmode="decimal"></div>
<div><label for="pb-channel">MIDI channel</label><select id="pb-channel">${Array.from({ length: 16 }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('')}</select></div>
</div><p id="pb-res" class="calc-out">Resolution: about ${resolutionCents(2).toFixed(4)} cents per step.</p></fieldset>
<fieldset><legend>Bend</legend><div class="calc-row">
<div><label for="pb-semis">Semitones (fractions allowed)</label><input id="pb-semis" type="number" step="any" value="1" inputmode="decimal"></div>
<div><label for="pb-value">14-bit value (0–16383)</label><input id="pb-value" type="number" min="0" max="16383" step="1" value="${start}" inputmode="numeric"></div>
<div><label for="pb-lsb">LSB (hex)</label><input id="pb-lsb" type="text" value="00" maxlength="2" autocomplete="off" spellcheck="false"></div>
<div><label for="pb-msb">MSB (hex)</label><input id="pb-msb" type="text" value="60" maxlength="2" autocomplete="off" spellcheck="false"></div>
</div></fieldset>
</div>
<p><output id="pb-out" class="calc-out" for="pb-semis pb-value pb-lsb pb-msb pb-range" aria-live="polite">${start} = +1 semitones (+100 cents) on a ±2 semitone receiver.</output></p>
<p>Message bytes: <code id="pb-msg" class="hexline">${hex([0xe0, start & 0x7f, start >> 7])}</code></p>
<div class="calc-actions"><button type="button" id="pb-copy">Copy message</button></div>
<h3>Set the receiver’s bend range (RPN 0)</h3>
<pre><code id="pb-rpn">${sensitivityMessages(2, 0, 1).map(hex).join('\n')}</code></pre>
<noscript><p>The values above show +1 semitone on a ±2 semitone receiver. Enable JavaScript to calculate other bends.</p></noscript>
</section>
<h2 id="how">How the 14-bit value works</h2>
<p>A pitch bend message is three bytes: the status byte <code>E0</code>–<code>EF</code> (the low four bits are the channel), then two 7-bit data bytes. The <strong>first data byte is the least significant</strong> 7 bits and the second is the most significant, so <code>value = LSB + MSB × 128</code>. That gives 0–16383. Centre is <code>E0 00 40</code>: LSB 0, MSB 64, value 8192. Many parsers get this backwards, because most other MIDI pairs send the most significant part first.</p>
<p>The value is scaled to the receiver’s range. With the common ±2 semitone setting:</p>
<div class="table-scroll" role="region" aria-labelledby="bend-table-cap" tabindex="0"><table class="num"><caption id="bend-table-cap">Common bends at ±2 semitones (channel 1)</caption>
<thead><tr><th scope="col">Semitones</th><th scope="col">Value</th><th scope="col">LSB MSB</th><th scope="col">Message</th></tr></thead><tbody>${rows}</tbody></table></div>
<p>The range is not symmetrical. Downward there are 8192 steps (8192 down to 0) and upward only 8191 (8192 up to 16383), so a full upward bend is one step short of the nominal range. This calculator maps the full range exactly onto 0 and 16383 by scaling each direction separately. Some code scales both directions by 8192 and clamps the top; the difference is one step, about 0.02 cents at ±2.</p>
<h2 id="range">Setting the bend range with RPN 0</h2>
<p>To change the range, send Registered Parameter Number 0, “pitch bend sensitivity”: select the parameter with CC 101 = 0 and CC 100 = 0, set semitones with Data Entry (CC 6) and cents with CC 38, then send CC 101 = 127 and CC 100 = 127 (the “RPN null”). The null step matters: without it, a later stray CC 6 would change the bend range. Many hardware synths and some plug-ins ignore RPN 0 and use a range from their own patch settings, so check the result by ear. For per-note pitch control, such as MPE controllers, the usual range is ±48 semitones.</p>
<h2 id="code">In code</h2>
<pre><code>// value: 0–16383, channel: 1–16
const bend = (value, channel = 1) =&gt; [0xE0 | (channel - 1), value &amp; 0x7F, value &gt;&gt; 7];
// semitones → value for a ±range receiver
const toValue = (semis, range = 2) =&gt; Math.min(16383, Math.max(0,
  Math.round(8192 + (semis / range) * (semis &lt; 0 ? 8192 : 8191))));</code></pre>
<p>To decode bends from a log or a device, paste the bytes into the <a href="/tools/midi-message-decoder/">MIDI message decoder</a>. The <a href="/tools/midi-cc-chart/">MIDI CC chart</a> lists the other registered parameters, and <a href="/midi-messages/">MIDI messages in bytes</a> explains status and data bytes in general.</p>`,
};
