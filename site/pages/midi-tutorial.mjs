import { snippet } from '../../src/examples/source.mjs';

export default {
  path: '/midi-tutorial/',
  kind: 'guide',
  order: 70,
  title: 'MIDI tutorial for programmers',
  description: 'A programmer’s introduction to MIDI: the signal chain, note numbers, channels, velocity, the bytes of a note, and a first Web MIDI program.',
  updated: '2026-12-05',
  card: { rank: 1, name: 'MIDI tutorial', summary: 'Start here: follow a note from a keyboard through three bytes to a synthesizer, then write your first MIDI program.', anchor: 'L001' },
  related: ['/midi-messages/', '/web-midi-api/', '/midi-files/', '/midi-troubleshooting/', '/tools/midi-note/', '/tools/midi-message-decoder/', '/tools/midi-file-analyzer/', '/tools/midi-player/'],
  content: `<h1>MIDI tutorial for programmers</h1>
<p>MIDI is a protocol for describing performances, not a sound format. A keyboard does not send audio. It sends short messages such as “key 60 went down on channel 1, fairly hard”. Something else turns those messages into sound. As a programmer, you read and write a few bytes at a time and decide what they mean.</p>
<p>This tutorial covers the MIDI 1.0 basics in the order you will meet them: the signal chain, note numbers, channels and velocity, the bytes of a note, and a first program that reads and sends messages. At the end there is a path through the rest of the site.</p>

<h2 id="signal-chain">The signal chain</h2>
<ol>
<li><strong>Controller.</strong> A keyboard, pad, sequencer or your program produces messages.</li>
<li><strong>Transport.</strong> The bytes travel over a 5-pin DIN cable, USB, Bluetooth LE, a network session or a virtual port inside one computer. The bytes are the same whichever way they travel.</li>
<li><strong>Receiver.</strong> A hardware synth, a DAW track, a software instrument or your program acts on each message as it arrives.</li>
<li><strong>Sound.</strong> Only the receiver makes audio, which goes to its own audio output. The same messages can sound like a piano on one synth and a drum kit on another.</li>
</ol>
<p>A <strong>Standard MIDI File</strong> (<code>.mid</code>) stores the same messages with timing information so that a player can send them later. When a MIDI setup is silent, the fault is in one of these four links. The <a href="/midi-troubleshooting/">troubleshooting guide</a> walks through each link in turn.</p>

<h2 id="notes">Note numbers, channels and velocity</h2>
<p><strong>Note numbers</strong> run from 0 to 127, one per semitone. 60 is middle C, 69 is the A above it (440 Hz in standard tuning), and adding 12 moves up one octave. The frequency of note <var>n</var> in equal temperament is <code>440 × 2^((n − 69) / 12)</code>.</p>
<figure><table>
<thead><tr><th>Note number</th><th>Hex</th><th>Name (MIDI 60 = C4)</th><th>Frequency</th></tr></thead>
<tbody>
<tr><td>21</td><td>15</td><td>A0, lowest piano key</td><td>27.5 Hz</td></tr>
<tr><td>36</td><td>24</td><td>C2</td><td>65.41 Hz</td></tr>
<tr><td>48</td><td>30</td><td>C3</td><td>130.81 Hz</td></tr>
<tr><td>60</td><td>3C</td><td>C4, middle C</td><td>261.63 Hz</td></tr>
<tr><td>69</td><td>45</td><td>A4</td><td>440 Hz</td></tr>
<tr><td>72</td><td>48</td><td>C5</td><td>523.25 Hz</td></tr>
<tr><td>108</td><td>6C</td><td>C8, highest piano key</td><td>4186.01 Hz</td></tr>
</tbody></table></figure>
<p>Software does not agree on octave labels. Some products call note 60 “C3” rather than “C4”. The number is what travels on the wire, so log numbers rather than names when you debug. The <a href="/tools/midi-note/">MIDI note calculator</a> converts any number to a name and frequency, and plays it.</p>
<p><strong>Channels</strong> let one cable carry 16 independent parts. A receiver can play piano on channel 1 and bass on channel 2. On the wire, channels are numbered 0–15. Devices and DAWs display them as 1–16. In General MIDI, channel 10 (9 on the wire) is reserved for drums, and each note number selects a drum sound rather than a pitch.</p>
<p><strong>Velocity</strong> (1–127) is how hard the key was struck. Most instruments map it to loudness, brightness or both. A Note On with velocity 0 means the same as Note Off. Many devices send it that way, so your code must accept both forms.</p>

<h2 id="bytes">The three bytes of a note</h2>
<p>Pressing and releasing middle C on channel 1 produces two messages:</p>
<pre><code>90 3C 64   press:   Note On,  channel 1, note 60, velocity 100
80 3C 00   release: Note Off, channel 1, note 60, velocity 0</code></pre>
<figure><table>
<thead><tr><th>Byte</th><th>Binary</th><th>Meaning</th></tr></thead>
<tbody>
<tr><td><code>90</code></td><td>1001 0000</td><td>Status byte (high bit set). High nibble 9 = Note On. Low nibble 0 = channel 1.</td></tr>
<tr><td><code>3C</code></td><td>0011 1100</td><td>Data byte (high bit clear): note number 60.</td></tr>
<tr><td><code>64</code></td><td>0110 0100</td><td>Data byte: velocity 100.</td></tr>
</tbody></table></figure>
<p>Every MIDI 1.0 message works this way. A status byte (128–255) says what the message is, and zero, one or two data bytes (0–127) follow it. Change the low nibble to change the channel: <code>91 3C 64</code> is the same note on channel 2. The <a href="/midi-messages/">MIDI messages guide</a> lists every message type, including Control Change, Program Change and Pitch Bend.</p>

<h2 id="first-program">Your first program</h2>
<p>The quickest way to talk to real MIDI devices is the <a href="/web-midi-api/">Web MIDI API</a>, which is built into Chromium-based browsers and desktop Firefox. You need no install and no compiler. The program below prints every note played on any connected input. It then plays C, E and G (an arpeggio) on the first output, with each note scheduled by timestamp rather than by timers.</p>
${snippet('first-midi-program.mjs', 'program')}
<p>To run it, save it as a module, import it from a page served over HTTPS or from <code>http://localhost</code>, and call <code>firstMidiProgram()</code> from a button’s click handler. The browser will ask for permission to use MIDI devices. Without a hardware synth, you need something that makes sound from MIDI:</p>
<ul>
<li><strong>macOS:</strong> enable the IAC Driver in Audio MIDI Setup and route it to a software instrument.</li>
<li><strong>Linux:</strong> a software synthesizer such as FluidSynth exposes an ALSA MIDI input with General MIDI sounds.</li>
<li><strong>Windows:</strong> use a hardware synth, a DAW with a virtual MIDI port, or a virtual-port utility.</li>
</ul>
<p>If you want to see messages before writing code, connect a controller and use the <a href="/web-midi-api/#monitor">live MIDI monitor</a>. It decodes every byte as it arrives.</p>

<h2 id="files">From live messages to files</h2>
<p>Live receivers act when a message arrives or at its timestamp. A file needs its own timing: each event in a Standard MIDI File carries a <em>delta time</em> in ticks since the previous event, and a tempo event says how long a tick lasts. Build a pattern in the <a href="/tools/step-sequencer/">step sequencer</a> and download it, then read <a href="/midi-files/">the Standard MIDI File guide</a> to see where every byte goes. The <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a> shows the same structure for any file you drop on it.</p>

<h2 id="mistakes">Mistakes everyone makes once</h2>
<ul>
<li><strong>Off-by-one channels.</strong> Wire channel 0 is “channel 1” in every user interface. Convert at the boundary and nowhere else.</li>
<li><strong>Stuck notes.</strong> Every Note On needs a matching Note Off on the same channel and note number. If your program can stop mid-phrase, send the Note Offs (or a “panic”) on the way out.</li>
<li><strong>Ignoring velocity 0.</strong> Treat <code>9n kk 00</code> as a Note Off, or notes will never end.</li>
<li><strong>Timer-driven rhythm.</strong> <code>setTimeout</code> wanders by milliseconds. Schedule with timestamps instead. See <a href="/web-audio-timing/">audio timing in JavaScript</a>.</li>
</ul>

<h2 id="next">Where to go next</h2>
<ol>
<li><a href="/midi-messages/">MIDI messages in bytes</a>: every channel and system message, running status and a parser.</li>
<li><a href="/web-midi-api/">Web MIDI API guide</a>: permissions, hot-plugging, timestamps and error handling.</li>
<li><a href="/midi-files/">Standard MIDI File format</a>: chunks, delta times, meta events and a small reader and writer.</li>
<li><a href="/music-data-structures/">Music data structures</a>: ticks, tempo maps and note pairing for sequencers.</li>
<li><a href="/web-audio-timing/">Web Audio scheduling</a>: playing sound on time in the browser.</li>
<li><a href="/musicxml-basics/">MusicXML basics</a> and <a href="/music-sdk/">choosing an SDK</a> when your project grows.</li>
</ol>
<p>Tools to keep open while you learn: the <a href="/tools/midi-note/">note calculator</a>, the <a href="/tools/midi-cc-chart/">MIDI CC chart</a>, the <a href="/tools/midi-player/">online MIDI player</a> and the downloadable <a href="/midi-test-files/">MIDI test files</a>. When you start working with files, the <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a> parses any .mid file (or pasted bytes) event by event, and <a href="/tools/midi-compare/">MIDI compare</a> shows exactly what changed between two versions. To change a file rather than read it, use the <a href="/tools/midi-transposer/">MIDI transposer</a> (key), the <a href="/tools/midi-tempo-changer/">tempo changer</a> (BPM), <a href="/tools/midi-cleanup/">MIDI cleanup</a> (drums, velocity, quantize) or <a href="/tools/midi-to-wav/">MIDI to WAV</a> for an audio file.</p>`,
};
