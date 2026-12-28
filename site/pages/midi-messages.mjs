import { code, snippet } from '../../src/examples/source.mjs';
import { PY_DESCRIBE } from '../../src/examples/other-languages.mjs';

export default {
  path: '/midi-messages/',
  kind: 'guide',
  order: 10,
  title: 'MIDI messages in bytes',
  description: 'Every MIDI 1.0 channel and system message in hex: Note On/Off, CC, Program Change, 14-bit Pitch Bend, running status, clock, and a JavaScript parser.',
  updated: '2026-12-02',
  card: { rank: 2, name: 'MIDI messages in bytes', summary: 'Decode every MIDI 1.0 message, from Note On to Pitch Bend and clock, with a tested parser.' },
  related: ['/midi-tutorial/', '/web-midi-api/', '/midi-files/', '/midi-troubleshooting/', '/tools/midi-note/', '/tools/midi-cc-chart/', '/tools/midi-message-decoder/', '/tools/pitch-bend-calculator/', '/tools/midi-instrument-changer/'],
  content: `<h1>MIDI messages in bytes</h1>
<p>A MIDI keyboard sends performance instructions, and a synthesizer interprets them to produce sound. Every MIDI 1.0 message starts with a <strong>status byte</strong>, which has its high bit set (<code>80</code>–<code>FF</code>). Zero, one or two <strong>data bytes</strong> follow, each with its high bit clear (<code>00</code>–<code>7F</code>). In channel messages, the high nibble of the status byte is the message type and the low nibble is the channel, 0 to 15. Interfaces label those channels 1 to 16.</p>

<h2 id="channel-voice">Channel voice messages</h2>
<p>In the table, <var>n</var> is the channel nibble, so <code>9n</code> covers <code>90</code> (channel 1) through <code>9F</code> (channel 16).</p>
<figure><table>
<thead><tr><th>Status</th><th>Message</th><th>Data 1</th><th>Data 2</th><th>Example</th><th>Example means</th></tr></thead>
<tbody>
<tr><td><code>8n</code></td><td>Note Off</td><td>note</td><td>release velocity</td><td><code>80 3C 40</code></td><td>release middle C, channel 1</td></tr>
<tr><td><code>9n</code></td><td>Note On</td><td>note</td><td>velocity (0 = Note Off)</td><td><code>90 3C 64</code></td><td>middle C, velocity 100</td></tr>
<tr><td><code>An</code></td><td>Polyphonic Key Pressure</td><td>note</td><td>pressure</td><td><code>A0 3C 30</code></td><td>aftertouch 48 on middle C only</td></tr>
<tr><td><code>Bn</code></td><td>Control Change</td><td>controller 0–127</td><td>value</td><td><code>B0 07 64</code></td><td>channel volume 100</td></tr>
<tr><td><code>Cn</code></td><td>Program Change</td><td>program 0–127</td><td>(none)</td><td><code>C0 00</code></td><td>first patch (GM: Acoustic Grand Piano)</td></tr>
<tr><td><code>Dn</code></td><td>Channel Pressure</td><td>pressure</td><td>(none)</td><td><code>D0 40</code></td><td>aftertouch 64 for the whole channel</td></tr>
<tr><td><code>En</code></td><td>Pitch Bend</td><td>LSB (low 7 bits)</td><td>MSB (high 7 bits)</td><td><code>E0 00 40</code></td><td>centre: no bend</td></tr>
</tbody></table></figure>
<p>Program Change and Channel Pressure carry one data byte. All other channel messages carry two. Patch lists usually number programs 1–128, so “program 1” in a manual is <code>Cn 00</code> on the wire. The channel to show a user is <code>(status &amp; 0x0F) + 1</code>, and the message type is <code>status &gt;&gt; 4</code>.</p>

<h2 id="notes">Play and release middle C</h2>
<pre><code>90 3C 64   Note On, channel 1, note 60, velocity 100
80 3C 00   Note Off, channel 1, note 60, release velocity 0
90 3C 00   Another encoding for releasing the same note</code></pre>
<p>The bytes above are hex. A receiver must treat a Note On with velocity 0 exactly like a Note Off. A note ends only when the release matches both its channel and its note number. A release on another channel or note leaves the original note sounding. That mismatch, or a missing release, causes most stuck notes. The <a href="/midi-troubleshooting/#stuck-notes">stuck-notes checklist</a> covers both.</p>

<h2 id="control-change">Control Change</h2>
<pre><code>B0 40 7F   Sustain pedal on, channel 1
B0 40 00   Sustain pedal off, channel 1</code></pre>
<p>A Control Change carries a controller number and a value. Controller 64 (hex 40) is the sustain switch: values 0–63 mean off and 64–127 mean on. Controllers 0–31 can be paired with 32–63 to send 14-bit values (MSB first, then LSB). Bank Select is the best-known pair (CC 0 and CC 32), usually sent just before a Program Change. Controllers 120–127 are reserved for <em>channel mode messages</em>.</p>
<figure><table>
<thead><tr><th>CC</th><th>Hex</th><th>Name</th><th>Notes</th></tr></thead>
<tbody>
<tr><td>0 / 32</td><td>00 / 20</td><td>Bank Select MSB / LSB</td><td>Takes effect at the next Program Change</td></tr>
<tr><td>1</td><td>01</td><td>Modulation wheel</td><td>Often vibrato depth</td></tr>
<tr><td>7</td><td>07</td><td>Channel volume</td><td>A part’s overall level</td></tr>
<tr><td>10</td><td>0A</td><td>Pan</td><td>64 = centre</td></tr>
<tr><td>11</td><td>0B</td><td>Expression</td><td>A level within the volume, for swells</td></tr>
<tr><td>64</td><td>40</td><td>Sustain (damper) pedal</td><td>≤63 off, ≥64 on</td></tr>
<tr><td>74</td><td>4A</td><td>Sound Controller 5</td><td>Conventionally brightness or filter cutoff</td></tr>
<tr><td>120</td><td>78</td><td>All Sound Off</td><td>Silence immediately, including release tails</td></tr>
<tr><td>121</td><td>79</td><td>Reset All Controllers</td><td></td></tr>
<tr><td>123</td><td>7B</td><td>All Notes Off</td><td>Like releasing every key. Notes held by the sustain pedal keep sounding until it lifts.</td></tr>
</tbody></table></figure>
<p>The full list, with search and per-controller links such as <a href="/tools/midi-cc-chart/#cc-74">CC 74</a> and <a href="/tools/midi-cc-chart/#cc-64">CC 64</a>, is in the <a href="/tools/midi-cc-chart/">MIDI CC chart</a>.</p>
<p>Some parameters have no controller number of their own. They are set through <em>Registered Parameter Numbers</em> (RPNs). You select the parameter with CC 101 and CC 100, set it with Data Entry (CC 6 and CC 38), and then deselect it so that later data entry changes nothing. RPN 0,0 is pitch bend range. This sets channel 1 to ±12 semitones:</p>
<pre><code>B0 65 00   CC 101 = 0  } select RPN 0,0 (pitch bend sensitivity)
B0 64 00   CC 100 = 0  }
B0 06 0C   CC 6   = 12   semitones
B0 26 00   CC 38  = 0    cents
B0 65 7F   CC 101 = 127 } deselect (the “null” RPN)
B0 64 7F   CC 100 = 127 }</code></pre>

<h2 id="pitch-bend">Pitch Bend: 14 bits, centre 8192</h2>
<p>Pitch Bend combines two 7-bit data bytes, <strong>LSB first</strong>, into a 14-bit value from 0 to 16383: <code>value = lsb | (msb &lt;&lt; 7)</code>. The centre (no bend) is 8192, which is <code>E0 00 40</code>. Subtract 8192 to get a signed bend from −8192 to +8191. The bend range in semitones is set on the receiver, often ±2 by default, or with RPN 0,0 above. A bend in semitones is roughly <code>bend / 8192 × range</code>.</p>
<figure><table>
<thead><tr><th>Bytes</th><th>14-bit value</th><th>Signed bend</th><th>At ±2 semitones</th></tr></thead>
<tbody>
<tr><td><code>E0 00 00</code></td><td>0</td><td>−8192</td><td>2 semitones down</td></tr>
<tr><td><code>E0 00 20</code></td><td>4096</td><td>−4096</td><td>1 semitone down</td></tr>
<tr><td><code>E0 00 40</code></td><td>8192</td><td>0</td><td>no bend</td></tr>
<tr><td><code>E0 7F 7F</code></td><td>16383</td><td>+8191</td><td>just under 2 semitones up</td></tr>
</tbody></table></figure>
<p>To convert any bend between semitones, the 14-bit value and message bytes, or build the RPN 0 sequence for a different range, use the <a href="/tools/pitch-bend-calculator/">pitch bend calculator</a>. To read a whole capture of raw bytes, paste it into the <a href="/tools/midi-message-decoder/">MIDI message decoder</a>.</p>

<h2 id="running-status">Running status</h2>
<p>A sender may omit a status byte when it is the same as the previous one. The receiver reuses the last channel status whenever a message starts with a data byte. Combined with zero-velocity Note Offs, this lets a sender play and release a chord with one status byte:</p>
<pre><code>90 3C 64 40 64 43 64   Note On C4, E4, G4 (one status byte, three messages)
3C 00 40 00 43 00      …and release all three, still running status 90</code></pre>
<p>Running status saves bandwidth on 5-pin DIN cables, where every byte takes 320 µs. The rules for a parser are these:</p>
<ul>
<li>Only channel messages (<code>80</code>–<code>EF</code>) set running status.</li>
<li>System Common messages (<code>F0</code>–<code>F7</code>) cancel it.</li>
<li>System Real-Time bytes (<code>F8</code>–<code>FF</code>) can appear anywhere, even between the data bytes of another message. They leave running status unchanged.</li>
</ul>
<p>The Web MIDI API hides all of this. It delivers each message as a complete array, and <code>send()</code> expects complete messages without running status. MIDI files use running status too. See <a href="/midi-files/#running-status">running status in files</a>.</p>

<h2 id="system">System messages: <code>F0</code>–<code>FF</code></h2>
<figure><table>
<thead><tr><th>Status</th><th>Message</th><th>Data bytes</th><th>Notes</th></tr></thead>
<tbody>
<tr><td><code>F0</code></td><td>System Exclusive start</td><td>any number, ends with <code>F7</code></td><td>Manufacturer ID, then device-specific data</td></tr>
<tr><td><code>F1</code></td><td>MIDI Time Code quarter frame</td><td>1</td><td>SMPTE time, one piece per message</td></tr>
<tr><td><code>F2</code></td><td>Song Position Pointer</td><td>2 (LSB, MSB)</td><td>Position in sixteenth notes (“MIDI beats”)</td></tr>
<tr><td><code>F3</code></td><td>Song Select</td><td>1</td><td>Song number 0–127</td></tr>
<tr><td><code>F4</code>, <code>F5</code></td><td>Undefined</td><td></td><td>Ignore</td></tr>
<tr><td><code>F6</code></td><td>Tune Request</td><td>0</td><td>Ask analog synths to retune</td></tr>
<tr><td><code>F7</code></td><td>End of Exclusive</td><td>0</td><td>Terminates <code>F0</code></td></tr>
<tr><td><code>F8</code></td><td>Timing Clock</td><td>0</td><td>24 per quarter note</td></tr>
<tr><td><code>F9</code>, <code>FD</code></td><td>Undefined real-time</td><td></td><td>Ignore</td></tr>
<tr><td><code>FA</code></td><td>Start</td><td>0</td><td>Start from the beginning on the next clock</td></tr>
<tr><td><code>FB</code></td><td>Continue</td><td>0</td><td>Resume from the current position</td></tr>
<tr><td><code>FC</code></td><td>Stop</td><td>0</td><td>Stop; keep the position</td></tr>
<tr><td><code>FE</code></td><td>Active Sensing</td><td>0</td><td>Optional keep-alive. Once a receiver has seen one, it may silence its notes if the stream goes quiet for about 300 ms.</td></tr>
<tr><td><code>FF</code></td><td>System Reset</td><td>0</td><td>Reset to power-up state. (In MIDI files, <code>FF</code> introduces a meta event instead.)</td></tr>
</tbody></table></figure>
<p><strong>Clock math.</strong> At 120 BPM a quarter note lasts 500 ms, so <code>F8</code> arrives every 500 / 24 ≈ 20.83 ms. To estimate an external tempo, average the intervals over several clocks: <code>bpm = 60000 / (24 × averageIntervalMs)</code>. A single interval contains too much transport jitter. Song Position <code>F2 00 08</code> means 8 × 128 = 1024 sixteenths from the start (the MSB is shifted left by 7 bits).</p>
<p><strong>System Exclusive.</strong> A sysex message is <code>F0</code>, a manufacturer ID, any number of data bytes, and <code>F7</code>. IDs <code>7E</code> (non-real-time) and <code>7F</code> (real-time) are the universal messages that any manufacturer’s device may answer. For example, <code>F0 7E 7F 09 01 F7</code> is “General MIDI System On”, sent to all devices (device ID <code>7F</code>).</p>

<h2 id="parser">A message parser in JavaScript</h2>
<p>This decoder turns one complete message into an object. It treats a zero-velocity Note On as a Note Off, reports channels as 1–16, and combines the Pitch Bend bytes:</p>
${snippet('midi-message.mjs', 'describe')}
<p>Web MIDI and MIDI file readers give you whole messages. A raw serial or DIN stream gives you bytes one by one. This byte-level parser handles running status, real-time bytes inside other messages, and sysex:</p>
${snippet('midi-message.mjs', 'stream')}
<p>Both functions are in <a href="/assets/examples/midi-message.mjs">midi-message.mjs</a> and are covered by the site’s automated tests. For example, feeding <code>90 3C 64 40 64 3C 00 40 F8 00</code> into the stream parser produces <code>90 3C 64</code>, <code>90 40 64</code>, <code>90 3C 00</code>, <code>F8</code>, <code>90 40 00</code>. The clock byte comes out first because it interrupted the last message.</p>
<p>The same decoding in Python, with no dependencies:</p>
${code(PY_DESCRIBE)}

<h2 id="try-it">Try it</h2>
<ul>
<li>Watch real messages arrive in the <a href="/web-midi-api/#monitor">live Web MIDI monitor</a>.</li>
<li>Look up any controller number in the <a href="/tools/midi-cc-chart/">MIDI CC chart</a>.</li>
<li>Find note numbers with the <a href="/tools/midi-note/">note calculator</a>, then see how these messages are stored in <a href="/midi-files/">a MIDI file</a>.</li>
<li>Drop a file on the <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a> to see every message it contains, decoded.</li>
</ul>`,
};
