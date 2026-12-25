import { parseSmf } from '../../src/lib/smf.mjs';
import { notesToCsv, toJson } from '../../src/tools/midi-file-analyzer.mjs';
import downloads from '../downloads.mjs';

// The JSON example below is produced at build time by the same parser, from the 42-byte test file.
const tiny = downloads.find((d) => d.file === 'middle-c-one-beat.mid').bytes;
const tinyHex = Array.from(tiny, (b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
const tinyJson = toJson(parseSmf(tiny), { fileName: 'middle-c-one-beat.mid' }).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const USAGE = `import { parseSmf, tempoMap, extractNotes } from './smf.mjs';

const bytes = new Uint8Array(await (await fetch('song.mid')).arrayBuffer());
const smf = parseSmf(bytes);            // throws SmfError with a byte offset if the file is broken;
                                        // parseSmf(bytes, { recover: true }) keeps the readable part and lists smf.damage
console.log(smf.format, smf.division);  // 1 { type: 'ppq', ticksPerQuarter: 480 }
for (const n of extractNotes(smf, tempoMap(smf))) {
  console.log(n.channel + 1, n.pitch, n.start.toFixed(3), n.end.toFixed(3)); // seconds, tempo map applied
}`.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export default {
  path: '/tools/midi-file-analyzer/',
  kind: 'tool',
  order: 52,
  title: 'MIDI File Analyzer Online | Tracks, Notes & Events',
  description:
    'Open a .mid file to see its tracks, instruments, tempo, key and every event with byte offsets. Save the notes as CSV or the full parse as JSON. No upload.',
  updated: '2026-12-24',
  card: {
    rank: 2,
    name: 'MIDI file analyzer',
    summary: 'Inspect the tracks, channels, tempo changes and raw events of any Standard MIDI File, locally in your browser.',
  },
  related: ['/midi-files/', '/midi-messages/', '/tools/midi-format-converter/', '/tools/midi-to-musicxml/', '/tools/midi-player/', '/midi-troubleshooting/', '/midi-test-files/', '/tools/midi-tick-calculator/', '/tools/midi-compare/', '/tools/midi-cleanup/'],
  scripts: ['/assets/tools/midi-file-analyzer-ui.mjs'],
  styles: ['/assets/tools/midi-file-analyzer.css'],
  content: `<h1>Online MIDI file analyzer</h1>
<p>Open a .mid or .midi file to inspect its format, tracks, channels, notes, tempo map and searchable event list with byte offsets. Save the notes or the events as CSV, or the full parse as JSON. This free MIDI parser runs on your device; it never uploads your file.</p>
<section class="tool mfa" id="mfa" aria-label="MIDI file analyzer">
<div class="dropzone" id="mfa-drop">
<label for="mfa-file">Choose a MIDI file (.mid, .midi, .kar or .rmi)</label>
<input id="mfa-file" type="file" accept=".mid,.midi,.rmi,.kar,audio/midi,audio/x-midi">
<p>You can also drag a file onto this box.</p>
<button type="button" id="mfa-sample">Load a sample file</button>
<p><a href="/tools/midi-player/?example=middle-c-one-beat.mid">Try a one-beat example in the MIDI player</a>.</p>
<details class="mfa-paste"><summary>Or paste the bytes (hex or Base64)</summary>
<label for="mfa-paste">MIDI file bytes as hex (<code>4D 54 68 64 …</code>) or Base64 (<code>TVRoZ…</code>, with or without a <code>data:</code> prefix)</label>
<textarea id="mfa-paste" rows="4" spellcheck="false" autocomplete="off"></textarea>
<button type="button" id="mfa-paste-parse">Parse the pasted bytes</button>
</details>
</div>
<p id="mfa-status" class="mfa-status" role="status" aria-live="polite"></p>
<div id="mfa-error" class="mfa-error" role="alert"></div>
<noscript><p>This analyzer needs JavaScript, which runs only in your browser.</p></noscript>
<div id="mfa-notice" class="file-notice" role="status" hidden></div>
<div id="mfa-results" hidden>
<h2 id="mfa-summary-heading">Summary</h2>
<dl id="mfa-summary" class="mfa-summary"></dl>
<div class="mfa-export"><button type="button" id="mfa-copy">Copy the summary</button><button type="button" id="mfa-notes-csv">Download the notes as CSV</button></div>
<p id="mfa-copied" role="status" aria-live="polite"></p>
<h2>File structure</h2>
<p>Header bytes: <code id="mfa-header-hex"></code></p>
<div class="scroll-x" role="region" aria-label="Chunks table" tabindex="0">
<table id="mfa-chunks"><thead><tr><th scope="col">Chunk</th><th scope="col">Byte offset</th><th scope="col">Size</th><th scope="col">Contents</th></tr></thead><tbody></tbody></table>
</div>
<h2 id="stuck">Stuck-note check</h2>
<ul id="mfa-stuck" class="mfa-stuck"></ul>
<h2>Tracks</h2>
<div class="scroll-x" role="region" aria-label="Tracks table" tabindex="0">
<table id="mfa-tracks"><thead><tr><th scope="col">Track</th><th scope="col">Name</th><th scope="col">Events</th><th scope="col">Notes</th><th scope="col">Channels</th><th scope="col">Programs (as stored, 0–127)</th><th scope="col">Bytes</th></tr></thead><tbody></tbody></table>
</div>
<h2>Channels</h2>
<p>Channels are shown as 1–16, the way instruments and DAWs label them. Inside the file the same channels are stored as the numbers 0–15.</p>
<div class="scroll-x" role="region" aria-label="Channels table" tabindex="0">
<table id="mfa-channels"><thead><tr><th scope="col">Channel</th><th scope="col">Events</th><th scope="col">Notes</th><th scope="col">Note range</th><th scope="col">Programs (General MIDI names)</th></tr></thead><tbody></tbody></table>
</div>
<h2>Event inspector</h2>
<div class="mfa-filters">
<div><label for="mfa-track">Track</label><select id="mfa-track"></select></div>
<div><label for="mfa-type">Event type</label><select id="mfa-type">
<option value="all">All events</option>
<option value="notes">Notes (Note On and Note Off)</option>
<option value="controlChange">Control Change</option>
<option value="programChange">Program Change</option>
<option value="pitchBend">Pitch bend</option>
<option value="aftertouch">Aftertouch</option>
<option value="meta">All meta events</option>
<option value="timing">Tempo, time and key signatures</option>
<option value="text">Text meta events (names, lyrics, markers)</option>
<option value="sysex">System exclusive</option>
</select></div>
<div><label for="mfa-channel">Channel</label><select id="mfa-channel">
<option value="-1">Any channel</option>
<option value="0">1</option><option value="1">2</option><option value="2">3</option><option value="3">4</option>
<option value="4">5</option><option value="5">6</option><option value="6">7</option><option value="7">8</option>
<option value="8">9</option><option value="9">10 (percussion)</option><option value="10">11</option><option value="11">12</option>
<option value="12">13</option><option value="13">14</option><option value="14">15</option><option value="15">16</option>
</select></div>
<div><button type="button" id="mfa-csv">Download filtered events as CSV</button></div>
<div><button type="button" id="mfa-json">Download the full parse as JSON</button></div>
</div>
<p id="mfa-count" aria-live="polite"></p>
<div class="scroll-x" id="mfa-events-wrap" role="region" aria-label="Event list" tabindex="0">
<table id="mfa-events"><thead><tr><th scope="col" id="mfa-track-col" hidden>Track</th><th scope="col">Tick</th><th scope="col">Delta</th><th scope="col">Time (s)</th><th scope="col">Byte offset</th><th scope="col">Type</th><th scope="col">Channel</th><th scope="col">Details</th></tr></thead><tbody></tbody></table>
</div>
<button type="button" id="mfa-more" hidden>Show more</button>
<h2>Do more with this file</h2>
<p>Opens the same file in another tool, inside this browser tab. Nothing is uploaded.</p>
<div id="mfa-hub"></div>
</div>
</section>
<p>Need to listen to a part after inspecting it? Open the file in the <a href="/tools/midi-player/">online MIDI player</a>. If the analyzer finds notes that never stop, use the <a href="/tools/midi-stuck-note-fixer/">MIDI stuck note fixer</a> to review and repair the listed events.</p>
<p>No MIDI file at hand? Try the downloads on the <a href="/midi-test-files/">MIDI test files</a> page, or listen to a file in the <a href="/tools/midi-player/">MIDI player with piano roll</a>.</p>

<h2 id="inspect-midi">How to inspect a MIDI file online</h2>
<ol><li>Choose a MIDI file, paste its bytes, or load a sample. Check the Summary for format, timing resolution and tempo.</li><li>For wrong playback speed, <a href="/tools/midi-file-analyzer/?example=tempo-changes.mid&amp;events=timing">open the tempo-change example</a>. Use the Tempo, time and key signatures filter and compare the Tick and Time columns.</li><li>Filter by track, channel or event type, then download filtered events as CSV or the full parse as JSON.</li></ol>
<h2 id="next-tool">Which tool to use next</h2>
<p>The analyzer reads the bytes. Use another page on this site for the next job:</p>
<figure><table>
<thead><tr><th>You want to</th><th>Use</th></tr></thead>
<tbody>
<tr><td>Hear the file, watch the piano roll, mute or solo parts</td><td><a href="/tools/midi-player/">MIDI player</a></td></tr>
<tr><td>Change the tempo or the key, then save a new file</td><td><a href="/tools/midi-tempo-changer/">MIDI tempo changer</a> or <a href="/tools/midi-transposer/">MIDI transposer</a></td></tr>
<tr><td>Compare two files event by event</td><td><a href="/tools/midi-compare/">MIDI compare</a></td></tr>
<tr><td>Fix a note that never stops</td><td><a href="/tools/midi-stuck-note-fixer/">MIDI stuck note fixer</a></td></tr>
<tr><td>Print the notes or save them as an image</td><td><a href="/tools/printable-piano-roll/">Printable piano roll</a></td></tr>
<tr><td>Save the lyrics of a karaoke file</td><td><a href="/tools/midi-lyrics/">MIDI lyrics extractor</a></td></tr>
<tr><td>Get sheet music from the file</td><td><a href="/tools/midi-to-musicxml/">MIDI to MusicXML converter</a></td></tr>
<tr><td>Learn what each byte means</td><td><a href="/midi-files/">MIDI file format guide</a></td></tr>
</tbody></table></figure>
<h2 id="formats">Format 0, 1 and 2</h2>
<p>The header chunk states one of three layouts. A <strong>format 0</strong> file has a single track and every channel lives in it, which is what simple hardware and ringtone players expect. <strong>Format 1</strong>, the usual export from a DAW, holds several tracks that start together; by convention the first track is a "conductor" track with the tempo and time signature changes. <strong>Format 2</strong> is rare: each track is a separate pattern with its own timing. The byte layout of the header and track chunks is covered step by step in the <a href="/midi-files/">MIDI file format guide</a>. To change a file’s format, use the <a href="/tools/midi-format-converter/">MIDI type 0 and type 1 converter</a>, which also explains when each one is needed.</p>

<h2 id="tempo-map">Ticks, seconds and the tempo map</h2>
<p>Events are not stamped with seconds. Each one stores a <em>delta</em>: the number of ticks since the previous event in the same track. The header says how many ticks make a quarter note, and Set Tempo events say how many microseconds a quarter note lasts from that point on. To place an event in time you add up the deltas to get an absolute tick, then walk through the tempo changes before it, converting each stretch at its own speed. That list of changes is the tempo map, and it is why the Time column above can grow unevenly while the Tick column grows steadily. Files that use SMPTE division skip all of this: their ticks are fixed fractions of a second. The <a href="/music-data-structures/">music data structures guide</a> shows how to store notes and tempo changes so this conversion stays cheap. If a file imports at the wrong speed in your DAW, follow the <a href="/midi-troubleshooting/#wrong-tempo">wrong-tempo walkthrough</a>, which uses the <a href="/tools/midi-file-analyzer/?example=tempo-changes.mid&amp;events=timing">tempo test file</a> in this analyzer.</p>

<h2 id="channels">Why channel numbers look off by one</h2>
<p>A channel message keeps its channel in the low four bits of the status byte, so the stored value runs from 0 to 15. People and instruments count channels from 1 to 16. Both describe the same channel: stored 9 is channel 10, the General MIDI drum channel. Program numbers have the same split: files store 0–127 while many instrument lists print 1–128, which is why this page shows the stored number next to the General MIDI name. The <a href="/midi-messages/">MIDI messages guide</a> breaks down every status byte. If a file opens here but behaves strangely in your software, the <a href="/midi-troubleshooting/">MIDI troubleshooting guide</a> lists common causes.</p>

<h2 id="parser">How this MIDI parser works</h2>
<p>A MIDI file is a series of chunks: an <code>MThd</code> header, then one <code>MTrk</code> chunk per track, each with a 4-byte length. The <strong>File structure</strong> table above lists them with their offsets, so you can find any chunk in a hex editor. Inside a track, the parser reads one event at a time:</p>
<ol>
<li>a <strong>delta time</strong> in variable-length quantity form (7 bits per byte, high bit set on every byte but the last), added to the running tick count;</li>
<li>a <strong>status byte</strong>, or a data byte that reuses the previous status (<em>running status</em>);</li>
<li>the event body: two or one data bytes for channel messages, a type and length for meta events (<code>FF</code>), or a length and data for System Exclusive (<code>F0</code>, <code>F7</code>).</li>
</ol>
<p>It is strict where the format is strict and tolerant where real files are messy. A header whose track count disagrees with the chunks found, a track that ends without an End of Track event, bytes after End of Track and unknown chunk types produce warnings and the file still opens. RIFF-wrapped <code>.rmi</code> files are unwrapped first.</p>
<p>A <strong>damaged file</strong> opens as far as it can be read, under a notice that lists each fault. If an event cannot be read (a data byte above 127, or data cut off by the end of the track), that track keeps everything before it and the notice gives the byte offset. If a track’s stored length is wrong, the analyzer looks for the next <code>MTrk</code> and reads up to it, so one bad number does not hide the tracks after it. To save a corrected file, use the <a href="/tools/midi-stuck-note-fixer/#damaged">stuck note fixer</a>.</p>
<p>In a <strong>format 2</strong> file every track is a pattern with its own tempo, so times, bars and lengths are worked out pattern by pattern.</p>
<h2 id="paste">Parse MIDI bytes from text</h2>
<p>If your MIDI data is in a log, a test, a database or a <code>data:</code> URL rather than a file, open <strong>Or paste the bytes</strong> above and paste it as hex (spaces, commas and <code>0x</code> prefixes are fine) or as Base64. The bytes are decoded in your browser and parsed exactly like a file. For example, this is the complete 42-byte <a href="/midi-test-files/#middle-c-one-beat">one-note test file</a>:</p>
<pre><code>${tinyHex}</code></pre>
<p>A single MIDI message rather than a file (such as <code>90 3C 64</code>) belongs in the <a href="/tools/midi-message-decoder/">MIDI message decoder</a> instead.</p>
<h2 id="notes-csv">MIDI notes as a CSV spreadsheet</h2>
<p>Press <strong>Download the notes as CSV</strong> to get one row per note: track, channel, note name, MIDI number, velocity, and the start and duration in both seconds and ticks. Each Note On is already paired with its Note Off, and tempo changes are applied to the times. The file opens in Excel, Google Sheets, pandas or R.</p>
<p>For the one-note test file above, it contains:</p>
<pre><code>${notesToCsv(parseSmf(tiny)).trim()}</code></pre>
<p>The event list has its own CSV button. That file has one row per event, so a note takes two rows, and it follows the filters you set.</p>
<h2 id="json">The JSON output</h2>
<p>The JSON download is the parser’s own result: <code>format</code>, <code>trackCount</code>, <code>division</code> (either <code>ticksPerQuarter</code> or SMPTE frames and ticks per frame) and a <code>tracks</code> array. Each event has its absolute <code>tick</code>, <code>delta</code>, byte <code>offset</code>, <code>kind</code> (<code>channel</code>, <code>meta</code> or <code>sysex</code>) and decoded fields such as <code>note</code>, <code>velocity</code>, <code>controller</code>, <code>bend</code>, <code>bpm</code>, <code>text</code> or <code>key</code>. Channels are stored 0–15, exactly as in the file. Use it to compare against your own parser, or as test fixtures.</p>
<p>For the one-note test file above, the parser’s complete JSON output is:</p>
<pre><code>${tinyJson}</code></pre>
<h2 id="in-code">Use the parser in your own code</h2>
<p>The parser runs in browsers and in Node.js 18 or later with no dependencies. Download <a href="/assets/lib/smf.mjs">smf.mjs</a> next to your code and import it as an ES module:</p>
<pre><code>${USAGE}</code></pre>
<p>Besides <code>parseSmf</code>, the module exports <code>tempoMap</code> (ticks to seconds across tempo changes), <code>extractNotes</code> (Note On/Off pairs, with velocity-0 Note Ons counted as Note Offs), <code>summarize</code>, <code>writeSmf</code> and <code>rewriteSmf</code> for writing files back out, and <code>GM_PROGRAMS</code>. No licence is published for the site’s code yet; ask before reusing it in a product.</p>
<p>The parser is one dependency-free module, <a href="/assets/lib/smf.mjs">smf.mjs</a>, tested against the <a href="/midi-test-files/">MIDI test files</a>, which cover running status, zero-velocity note-offs, tempo changes, SMPTE timing, SysEx and long delta times. Writing your own? The <a href="/midi-files/">Standard MIDI File guide</a> walks through the same code. To turn a parsed file into sheet music, try the <a href="/tools/midi-to-musicxml/">MIDI to MusicXML converter</a>; to see what changed between two versions of a file, <a href="/tools/midi-compare/">compare them</a>.</p>
<h2 id="libraries">MIDI parser libraries for other languages</h2>
<p>To parse MIDI files inside your own program, an established open-source library is usually the quickest route. These read and write Standard MIDI Files and are actively published (versions checked December 2026):</p>
<div class="scroll-x" role="region" aria-labelledby="libs-cap" tabindex="0"><table class="mfa-libs">
<caption id="libs-cap">MIDI file parsers by language</caption>
<thead><tr><th scope="col">Language</th><th scope="col">Library</th><th scope="col">Good for</th><th scope="col">Licence</th></tr></thead>
<tbody>
<tr><td>Python</td><td><a href="https://pypi.org/project/mido/">mido</a></td><td>Messages and meta events track by track, with delta times in ticks; also live MIDI ports</td><td>MIT</td></tr>
<tr><td>Python</td><td><a href="https://github.com/craffel/pretty-midi">pretty_midi</a></td><td>Notes as start and end times in seconds per instrument, piano rolls, analysis</td><td>MIT</td></tr>
<tr><td>Python</td><td><a href="https://github.com/cuthbertLab/music21">music21</a></td><td>Musicology: keys, chords and notation from MIDI or MusicXML</td><td>BSD-3-Clause</td></tr>
<tr><td>JavaScript</td><td><a href="https://github.com/Tonejs/Midi">@tonejs/midi</a></td><td>Notes with times in seconds, ready for playback in the browser</td><td>MIT</td></tr>
<tr><td>JavaScript</td><td><a href="https://github.com/carter-thaxton/midi-file">midi-file</a></td><td>Low-level events, close to the bytes; what @tonejs/midi builds on</td><td>MIT</td></tr>
<tr><td>C++</td><td><a href="https://github.com/craigsapp/midifile">midifile</a></td><td>Reading, editing and writing files, with time in ticks or seconds</td><td>BSD-2-Clause</td></tr>
<tr><td>C#</td><td><a href="https://github.com/melanchall/drywetmidi">DryWetMIDI</a></td><td>Files, devices and playback in .NET, including RIFF-wrapped .rmi files</td><td>MIT</td></tr>
<tr><td>Rust</td><td><a href="https://github.com/negamartin/midly">midly</a></td><td>Fast, zero-copy parsing; works without the standard library</td><td>Unlicense</td></tr>
<tr><td>Go</td><td><a href="https://pkg.go.dev/gitlab.com/gomidi/midi/v2/smf">gomidi (smf package)</a></td><td>Reading and writing files and live MIDI, with a JSON form</td><td>MIT</td></tr>
<tr><td>Java</td><td><a href="https://docs.oracle.com/en/java/javase/21/docs/api/java.desktop/javax/sound/midi/MidiSystem.html">javax.sound.midi</a></td><td>Built in: <code>MidiSystem.getSequence(file)</code> reads, <code>MidiSystem.write</code> writes</td><td>Part of the JDK</td></tr>
</tbody></table></div>
<p>The two most common starting points, reading every event of a file:</p>
<pre><code># Python, mido: delta times are in ticks (mid.ticks_per_beat per quarter note)
import mido
mid = mido.MidiFile("song.mid")
for i, track in enumerate(mid.tracks):
    for msg in track:
        print(i, msg)</code></pre>
<pre><code>// JavaScript, @tonejs/midi: notes with times in seconds
import { Midi } from '@tonejs/midi';
const midi = new Midi(await (await fetch('song.mid')).arrayBuffer());
for (const track of midi.tracks) for (const n of track.notes) console.log(track.name, n.name, n.time, n.duration, n.velocity);</code></pre>
<p>Whichever you use, check its output against this analyzer on the same file: the event list, ticks and byte offsets above show what is really in the file when two tools disagree, and the <a href="/midi-test-files/">MIDI test files</a> cover the cases parsers most often get wrong.</p>
<h2 id="stuck-notes">Finding stuck notes</h2>
<p>A note that never stops has one of three causes, and the stuck-note check above tells them apart. A <strong>missing Note Off</strong> is a Note On whose matching release (a Note Off, or a Note On with velocity 0, on the same channel and key) never arrives. A <strong>repeated Note On</strong> starts a key that is already sounding on that channel; many synths treat the pair as one note, so the first release ends it early or the second never ends. A <strong>sustain pedal left down</strong> is a CC 64 value of 64 or more with no later release, which keeps every note on that channel ringing. Each finding lists the track, channel, note and tick, so you can find it in the event inspector. To repair them, open the file in the <a href="/tools/midi-stuck-note-fixer/">MIDI stuck note fixer</a>, which adds the missing releases and lists every change. The <a href="/midi-troubleshooting/#stuck-notes">stuck notes section of the troubleshooting guide</a> covers live MIDI as well.</p>`,
};
