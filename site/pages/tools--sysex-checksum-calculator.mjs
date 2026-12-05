import { buildRolandDt1, hex, rolandChecksum } from '../../src/tools/sysex-core.mjs';

const GS_RESET = buildRolandDt1({ device: 0x10, model: [0x42], address: [0x40, 0x00, 0x7f], data: [0x00] });
const EXAMPLE = [0x40, 0x00, 0x04, 0x7f];

export default {
  path: '/tools/sysex-checksum-calculator/',
  kind: 'tool',
  order: 64,
  title: 'Roland SysEx checksum calculator and builder',
  description: 'Calculate the Roland SysEx checksum for any address and data, build DT1 (data set) messages, and check a full F0…F7 message for errors.',
  updated: '2026-12-04',
  card: { rank: 14, name: 'SysEx checksum calculator', summary: 'Roland checksums, DT1 message builder and a full SysEx message checker.' },
  related: ['/tools/midi-message-decoder/', '/midi-messages/', '/web-midi-api/', '/tools/midi-cc-chart/'],
  scripts: ['/assets/tools/sysex-checksum.mjs'],
  styles: ['/assets/tools/calculators.css'],
  content: `<h1>Roland SysEx checksum calculator</h1>
<p>Roland instruments reject a System Exclusive “data set” message unless its last data byte is a correct checksum. Type the address and data bytes to get the checksum, build a complete message, or paste a message to see whether its checksum is right. Bytes are hexadecimal; spaces, commas and <code>0x</code> prefixes are all accepted.</p>
<section class="tool" id="sysex-tool" aria-labelledby="sysex-heading">
<h2 id="sysex-heading" class="visually-hidden">Calculator</h2>
<div class="calc-grid">
<div class="calc-panel"><h3>Checksum of address + data</h3>
<label for="cs-bytes">Address and data bytes (hex)</label><input id="cs-bytes" type="text" value="${hex(EXAMPLE)}" autocomplete="off" spellcheck="false">
<output id="cs-out" class="calc-out" for="cs-bytes" aria-live="polite">Checksum ${hex([rolandChecksum(EXAMPLE)])}.</output></div>
<div class="calc-panel"><h3>Build a DT1 message</h3>
<div class="calc-row">
<div><label for="b-device">Device ID</label><input id="b-device" type="text" value="10" maxlength="2" autocomplete="off" spellcheck="false"></div>
<div><label for="b-model">Model ID</label><input id="b-model" type="text" value="42" autocomplete="off" spellcheck="false"></div>
</div><div class="calc-row">
<div><label for="b-address">Address</label><input id="b-address" type="text" value="40 00 7F" autocomplete="off" spellcheck="false"></div>
<div><label for="b-data">Data</label><input id="b-data" type="text" value="00" autocomplete="off" spellcheck="false"></div>
</div>
<output id="b-out" tabindex="0" class="calc-out hexline" for="b-device b-model b-address b-data" aria-live="polite">${hex(GS_RESET)}</output></div>
<div class="calc-panel"><h3>Check a complete message</h3>
<label for="c-message">Message F0 … F7 (hex)</label><textarea id="c-message" rows="3" autocomplete="off" spellcheck="false">${hex(GS_RESET)}</textarea>
<div class="calc-row">
<div><label for="c-model-len">Model ID bytes</label><select id="c-model-len"><option value="1" selected>1 (e.g. 42 GS, 16 MT-32)</option><option value="2">2</option><option value="3">3 (e.g. 00 00 64)</option><option value="4">4</option></select></div>
<div><label for="c-addr-len">Address bytes</label><select id="c-addr-len"><option value="3" selected>3 (older gear)</option><option value="4">4 (most modern gear)</option></select></div>
</div>
<output id="c-out" class="calc-out" for="c-message c-model-len c-addr-len" aria-live="polite">Checksum 41 is correct.</output></div>
</div>
<noscript><p>The example shows the GS Reset message. Enable JavaScript to calculate your own checksums.</p></noscript>
</section>
<h2 id="formula">How the Roland checksum works</h2>
<p>Add up the address bytes and the data bytes (not F0, the manufacturer, device, model or command bytes). Take the remainder when dividing by 128, and subtract it from 128. If the remainder is 0, the checksum is 0, not 128, because a data byte can only hold 0–127. In other words, the checksum is the value that makes <em>address + data + checksum</em> a multiple of 128.</p>
<p>Example: GS master volume 127 is address <code>40 00 04</code> and data <code>7F</code>. In decimal, 64 + 0 + 4 + 127 = 195; 195 mod 128 = 67; 128 − 67 = 61, which is <code>3D</code>. The full message is <code>F0 41 10 42 12 40 00 04 7F 3D F7</code>.</p>
<pre><code>const rolandChecksum = (bytes) =&gt; (128 - (bytes.reduce((a, b) =&gt; a + b, 0) % 128)) % 128;</code></pre>
<h2 id="layout">The parts of a Roland message</h2>
<ul>
<li><code>F0</code>: start of System Exclusive.</li>
<li><code>41</code>: Roland’s manufacturer ID.</li>
<li><strong>Device ID</strong>: usually <code>10</code> (device 17 in Roland’s 1-based numbering). <code>7F</code> addresses every device.</li>
<li><strong>Model ID</strong>: one byte on older instruments (<code>42</code> for GS, <code>16</code> for the MT-32), several bytes on newer ones (the Integra-7 uses <code>00 00 64</code>). The MIDI implementation chart in the manual gives the exact bytes.</li>
<li><strong>Command</strong>: <code>12</code> DT1 (data set) writes data, <code>11</code> RQ1 (data request) asks the instrument to send data back.</li>
<li><strong>Address</strong>: three bytes on older gear, four on most modern gear.</li>
<li><strong>Data</strong> for DT1, or a <strong>size</strong> for RQ1. Both are included in the checksum.</li>
<li><strong>Checksum</strong>, then <code>F7</code>.</li>
</ul>
<p>Every byte between F0 and F7 must be 7-bit (00–7F). A byte of 80 or above inside a SysEx message ends it early, and is the most common cause of “the synth ignores my message”.</p>
<h2 id="sending">Sending SysEx from a browser</h2>
<p>Web MIDI only sends SysEx when the page asks for it with <code>navigator.requestMIDIAccess({ sysex: true })</code> and the user agrees. The <a href="/web-midi-api/">Web MIDI API tutorial</a> shows the request and a live monitor that displays incoming SysEx. To read a captured dump byte by byte, paste it into the <a href="/tools/midi-message-decoder/">MIDI message decoder</a>. Other makers use other schemes: Yamaha uses the same two’s-complement idea over its address and data, while Korg and many newer devices use no checksum at all.</p>`,
};
