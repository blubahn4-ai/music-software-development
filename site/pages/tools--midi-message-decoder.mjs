import { decodeHex } from '../../src/tools/decoder-core.mjs';
import { CONTROLLERS } from '../data/midi-cc.mjs';

const ccNames = Object.fromEntries(CONTROLLERS.filter((c) => c.name && !/^Undefined/i.test(c.name)).map((c) => [c.number, c.name]));
const escapeAttr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const EXAMPLES = [
  ['Notes with running status', '90 3C 64 40 64 43 64 3C 00 40 00 43 00'],
  ['Pitch bend range (RPN 0)', 'B0 65 00 B0 64 00 B0 06 0C B0 26 00 B0 65 7F B0 64 7F'],
  ['Clock inside a message', 'F8 90 F8 3C 64 FA'],
  ['GS Reset SysEx', 'F0 41 10 42 12 40 00 7F 00 41 F7'],
];
const initial = decodeHex(EXAMPLES[0][1], ccNames);
const rows = initial.messages.map((m) => `<tr><td>${m.index}</td><td>${m.hex}${m.runningStatus ? '<span class="rs-flag">running status</span>' : ''}</td><td>${m.text}</td></tr>`).join('');

export default {
  path: '/tools/midi-message-decoder/',
  kind: 'tool',
  order: 66,
  title: 'MIDI message decoder: hex bytes to messages',
  description: 'Decode raw MIDI hex from a serial log, monitor or SysEx dump into notes, CCs, pitch bend and system messages, with running status and RPNs explained.',
  updated: '2026-12-04',
  card: { rank: 16, name: 'MIDI message decoder', summary: 'Paste raw MIDI bytes in hex and read them as messages, with running status shown.' },
  related: ['/midi-messages/', '/web-midi-api/', '/tools/sysex-checksum-calculator/', '/tools/pitch-bend-calculator/'],
  scripts: ['/assets/tools/midi-message-decoder.mjs'],
  styles: ['/assets/tools/calculators.css'],
  content: `<h1>MIDI message decoder</h1>
<p>Paste MIDI bytes in hexadecimal, from an Arduino serial print, a logic analyser, a MIDI monitor or a SysEx file, and read them as messages. The decoder follows the MIDI 1.0 wire rules: it handles running status, real-time bytes such as clock that arrive in the middle of another message, and System Exclusive. Nothing is uploaded; decoding happens in your browser.</p>
<section class="tool" id="decoder-tool" aria-labelledby="decoder-heading" data-cc-names="${escapeAttr(JSON.stringify(ccNames))}">
<h2 id="decoder-heading" class="visually-hidden">Decoder</h2>
<div class="calc-panel">
<label for="dec-input">MIDI bytes (hex; spaces, commas and 0x prefixes are fine)</label>
<textarea id="dec-input" rows="4" autocomplete="off" spellcheck="false">${EXAMPLES[0][1]}</textarea>
<div class="calc-actions">${EXAMPLES.map(([label, bytes]) => `<button type="button" data-example="${bytes}">${label}</button>`).join('')}</div>
<p id="dec-status" role="status" aria-live="polite">${initial.messages.length} messages.</p>
</div>
<div class="table-scroll" role="region" aria-labelledby="dec-table-cap" tabindex="0"><table class="decoder-table num">
<caption id="dec-table-cap">Decoded messages (channels shown 1–16)</caption>
<thead><tr><th scope="col">#</th><th scope="col">Bytes</th><th scope="col">Message</th></tr></thead>
<tbody id="dec-rows">${rows}</tbody></table></div>
<noscript><p>The table shows the first example. Enable JavaScript to decode your own bytes.</p></noscript>
</section>
<h2 id="reading">Reading raw MIDI bytes</h2>
<p>A byte of <code>80</code> or above is a <strong>status byte</strong>: it starts a message and says what kind it is. Bytes below <code>80</code> are <strong>data bytes</strong>. For channel messages the high four bits of the status are the type and the low four bits are the channel minus one, so <code>93</code> is a note on, channel 4. Note on, note off, CC, poly aftertouch and pitch bend have two data bytes; program change and channel aftertouch have one. <a href="/midi-messages/">MIDI messages in bytes</a> lists them all.</p>
<h2 id="running-status">Running status</h2>
<p>To save bandwidth on the 31,250 baud wire, a sender may leave out a status byte when it is the same as the previous one. In the first example, <code>90 3C 64 40 64 43 64</code> is three note-ons on channel 1 with one status byte. Senders combine this with “note on, velocity 0” for note-offs, so a whole chord can play and stop under one status byte. The decoder marks these messages. Running status ends when any other status byte arrives, including SysEx and system common messages, but not real-time messages such as clock (<code>F8</code>), which may appear between any two bytes.</p>
<h2 id="rpn">RPNs and NRPNs</h2>
<p>Registered and non-registered parameter numbers are set with several CCs: CC 101/100 (RPN) or CC 99/98 (NRPN) choose the parameter, then Data Entry CC 6 and CC 38 set its value. The decoder remembers the last selection on each channel and says which parameter a Data Entry message changes. The second example sets the pitch bend range to 12 semitones; the <a href="/tools/pitch-bend-calculator/">pitch bend calculator</a> builds these sequences.</p>
<h2 id="tips">Common problems the decoder exposes</h2>
<ul>
<li><strong>Trailing bytes</strong>: a log that cuts off mid-message leaves bytes that never complete. They are listed under the table.</li>
<li><strong>Data bytes first</strong>: a capture that starts in the middle of a message has data bytes with no status. They are skipped until the first status byte.</li>
<li><strong>Velocity 0 note-ons</strong> are note-offs. Code that only handles <code>8n</code> leaves notes hanging; see <a href="/midi-troubleshooting/">MIDI troubleshooting</a>.</li>
<li><strong>SysEx with a high-bit byte</strong> inside is cut short. Check Roland messages with the <a href="/tools/sysex-checksum-calculator/">SysEx checksum calculator</a>.</li>
</ul>
<p>For live input from a keyboard, use the monitor in the <a href="/web-midi-api/#monitor">Web MIDI API tutorial</a>. It uses the same parser as this page.</p>`,
};
