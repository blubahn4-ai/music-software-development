import { CONTROLLERS, GROUPS, RPNS, TYPES, pitchBendRangeMessages } from '../data/midi-cc.mjs';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const hex2 = (n) => n.toString(16).toUpperCase().padStart(2, '0');

const typeCell = (c) =>
  esc(TYPES[c.type]) + (c.pair !== undefined && c.group !== 'undefined' ? ' <span class="cc-pair">(pairs with <a href="#cc-' + c.pair + '">CC ' + c.pair + '</a>)</span>' : '');

const ccRows = CONTROLLERS.map((c) =>
  '<tr id="cc-' + c.number + '" data-cc="' + c.number + '" data-group="' + c.group + '">' +
  '<th scope="row">' + c.number + '</th><td><code>' + c.hex + '</code></td><td>' + esc(c.name) + '</td><td>' + typeCell(c) + '</td><td>' + esc(c.notes) + '</td></tr>'
).join('');

const rpnRows = RPNS.map((r) =>
  '<tr><th scope="row">' + r.msb + ', ' + r.lsb + '</th><td><code>' + hex2(r.msb) + ' ' + hex2(r.lsb) + '</code></td><td>' + esc(r.name) +
  '</td><td>' + esc(r.data) + '</td></tr>'
).join('');

const chips = [['all', 'All'], ...Object.entries(GROUPS)]
  .map(([id, label]) => '<button type="button" class="cc-chip" data-filter="' + id + '" aria-pressed="' + (id === 'all') + '">' + esc(label) + '</button>')
  .join('');

const example = pitchBendRangeMessages(12, 0, 1);
const exampleNotes = [
  'CC 101 (RPN MSB) = 0',
  'CC 100 (RPN LSB) = 0: pitch bend sensitivity selected',
  'CC 6 (Data Entry MSB) = 12 semitones',
  'CC 38 (Data Entry LSB) = 0 cents',
  'CC 101 = 127',
  'CC 100 = 127: RPN null, nothing selected',
];

export default {
  path: '/tools/midi-cc-chart/',
  kind: 'tool',
  order: 60,
  title: 'MIDI CC chart: all 128 controller numbers',
  description: 'Searchable list of all 128 MIDI Control Change numbers with hex values, types and notes, plus RPN byte sequences and a copy-ready message builder.',
  updated: '2026-12-02',
  card: { rank: 10, name: 'MIDI CC chart', summary: 'Look up any of the 128 Control Change numbers, filter by group and copy the message bytes.' },
  related: ['/midi-messages/', '/tools/midi-note/', '/midi-tutorial/', '/web-midi-api/', '/tools/pitch-bend-calculator/', '/tools/midi-message-decoder/'],
  scripts: ['/assets/tools/midi-cc-chart.mjs'],
  styles: ['/assets/tools/midi-cc-chart.css'],
  content: `<h1>MIDI CC chart</h1>
<p>Every MIDI 1.0 Control Change number from 0 to 127, with its hex value, standard name, how the value is read and practical notes. Search by number (<code>74</code>, <code>0x4A</code>) or by name, filter by group, and copy the three message bytes for any controller. Link straight to a row with an address such as <a href="#cc-74">#cc-74</a>.</p>
<section class="tool" id="cc-tool" aria-labelledby="cc-chart-heading">
<h2 id="cc-chart-heading">Control Change numbers 0–127</h2>
<div id="cc-controls" class="cc-controls" hidden>
<div class="cc-fields">
<div><label for="cc-search">Search number or name</label><input id="cc-search" type="search" autocomplete="off" spellcheck="false" placeholder="74, 0x40, sustain" aria-describedby="cc-search-hint"></div>
<div><label for="cc-channel">Channel</label><select id="cc-channel">${Array.from({ length: 16 }, (_, i) => '<option value="' + (i + 1) + '">' + (i + 1) + '</option>').join('')}</select></div>
<div><label for="cc-value">Value (0–127)</label><input id="cc-value" type="number" min="0" max="127" step="1" value="64" inputmode="numeric"></div>
</div>
<p id="cc-search-hint" class="cc-hint">Numbers match exactly; hex works as <code>0x4A</code> or <code>4Ah</code>. Press Escape to clear.</p>
<div class="cc-chips" role="group" aria-label="Filter by group">${chips}</div>
<p id="cc-status" class="cc-status" role="status" aria-live="polite"></p>
<p id="cc-copy-status" class="cc-status" aria-live="polite"></p>
</div>
<div class="table-scroll" role="region" aria-label="MIDI CC table, scrolls sideways" tabindex="0">
<table id="cc-table" class="cc-table">
<thead><tr><th scope="col">CC</th><th scope="col">Hex</th><th scope="col">Name</th><th scope="col">Type</th><th scope="col">Notes</th></tr></thead>
<tbody>${ccRows}</tbody>
</table>
</div>
<noscript><p>Search, filters and copy buttons need JavaScript. The full table above works without it.</p></noscript>
</section>
<h2 id="message-structure">How a Control Change message is built</h2>
<p>A Control Change is three bytes. The status byte is <code>B0</code> to <code>BF</code>: the high nibble <code>B</code> means Control Change and the low nibble is the channel, so <code>B0</code> is channel 1 and <code>BF</code> is channel 16. The second byte is the controller number and the third is its value, both 0–127 (<code>00</code>–<code>7F</code>). Turning the mod wheel half way on channel 3 sends <code>B2 01 40</code>. See <a href="/midi-messages/">MIDI messages explained</a> for the other channel messages.</p>
<h2 id="value-types">Continuous, switch and 14-bit controllers</h2>
<p>Most controllers are <strong>continuous</strong>: the value is a position from 0 to 127. <strong>Switches</strong> such as the sustain pedal read 0–63 as off and 64–127 as on; send 0 and 127 to be safe. Controllers 0–31 are the <strong>MSB</strong> (coarse) half of a 14-bit value, and 32–63 hold the matching <strong>LSB</strong> (fine) half: CC 7 pairs with CC 39, CC 1 with CC 33. Together they give 16,384 steps instead of 128. Send the MSB first, because a receiver may reset the LSB when a new MSB arrives. Many devices only use the 7-bit MSB.</p>
<p>The names for CC 70–79 and 91–95 are common defaults, not fixed meanings. A General MIDI 2 synth will usually treat CC 74 as filter cutoff, but a hardware synth or plug-in may map it anywhere. Check the device's MIDI implementation chart.</p>
<h2 id="channel-mode">Channel mode messages (CC 120–127)</h2>
<p>The last eight numbers are not sound controllers. They change how the receiving channel behaves: silence it (120 All Sound Off), reset controllers (121), disconnect the keyboard from its sound engine (122 Local Control), release notes (123 All Notes Off) or switch between omni, mono and poly modes (124–127). They use the same <code>Bn</code> status byte, and most require a value of 0, which the copy buttons fill in automatically.</p>
<h2 id="rpn">RPN and NRPN parameters</h2>
<p>Registered Parameter Numbers reach settings that have no controller of their own. Select the parameter with CC 101 (MSB) and CC 100 (LSB), set it with CC 6 (Data Entry MSB) and optionally CC 38 (LSB), or nudge it with CC 96/97. Finish with the RPN null (127, 127) so a later CC 6 cannot change it by accident. NRPNs work the same way through CC 99 and 98, but their numbers are defined by each manufacturer.</p>
<div class="table-scroll" role="region" aria-label="Common RPNs" tabindex="0">
<table class="rpn-table">
<caption>Common registered parameters</caption>
<thead><tr><th scope="col">CC 101, 100</th><th scope="col">Hex</th><th scope="col">Parameter</th><th scope="col">Data entry (CC 6 / CC 38)</th></tr></thead>
<tbody>${rpnRows}</tbody>
</table>
</div>
<h3 id="rpn-example">Worked example: pitch bend range of 12 semitones on channel 1</h3>
<ol class="byte-list">${example.map((m, i) => '<li><code>' + m + '</code> — ' + exampleNotes[i] + '</li>').join('')}</ol>
<p>On channel 5 the status byte becomes <code>B4</code>; everything else stays the same. After this the full pitch bend wheel moves the pitch up or down an octave.</p>
<p>To send these bytes from a web page, see the <a href="/web-midi-api/">Web MIDI API guide</a>. To find which controllers a song uses, open it in the <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a>.</p>`,
};
