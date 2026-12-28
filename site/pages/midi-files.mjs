import { code, snippet } from '../../src/examples/source.mjs';
import { C_VLQ, PY_WRITE_MIDI } from '../../src/examples/other-languages.mjs';
import { parseSmf } from '../../src/lib/smf.mjs';
import { convertFormat } from '../../src/tools/midi-format-core.mjs';
import downloads from '../downloads.mjs';

// The format 0 vs 1 comparison is computed from the real test file and the real converter at build time.
const zero = downloads.find((d) => d.file === 'format-0-three-channels.mid').bytes;
const one = convertFormat(zero, 1).bytes;
const hex = (b, n = 14) => Array.from(b.slice(0, n), (x) => x.toString(16).toUpperCase().padStart(2, '0')).join(' ');
const trackRows = (bytes) => parseSmf(bytes).tracks.map((t, i) => {
  const name = t.events.find((e) => e.metaType === 0x03)?.text ?? '';
  const channels = [...new Set(t.events.filter((e) => e.kind === 'channel').map((e) => e.channel + 1))];
  const notes = t.events.filter((e) => e.type === 'noteOn' && e.velocity > 0).length;
  const tempo = t.events.some((e) => e.metaType === 0x51);
  return `<tr><td>${i + 1}</td><td>${name}</td><td>${channels.join(', ') || '—'}</td><td>${notes}</td><td>${tempo ? 'yes' : 'no'}</td></tr>`;
}).join('');

export default {
  path: '/midi-files/',
  kind: 'guide',
  order: 20,
  title: 'MIDI file format: open and read .mid files',
  description: 'A MIDI file stores notes and timing, not sound. Open one in your browser, then see the .mid format byte by byte: header, tracks, delta times, type 0 and type 1.',
  updated: '2026-12-27',
  card: { rank: 4, name: 'Standard MIDI File format', summary: 'Chunks, delta times, tempo and meta events, with a small reader and writer you can copy.' },
  related: ['/midi-messages/', '/music-data-structures/', '/midi-troubleshooting/', '/tools/step-sequencer/', '/midi-tutorial/', '/tools/midi-file-analyzer/', '/midi-test-files/', '/tools/midi-tick-calculator/', '/tools/midi-format-converter/', '/tools/midi-to-musicxml/', '/tools/midi-track-splitter/', '/tools/midi-tempo-changer/', '/tools/midi-compare/'],
  content: `<h1>Standard MIDI File format</h1>
<p class="answer-brief"><strong>What is a MIDI file?</strong> A MIDI file (<code>.mid</code> or <code>.midi</code>) is a list of musical instructions: which note to play, when, how hard and on which instrument. It contains no recorded sound, so it is small, and it sounds different on every player. To open one now, use the <a href="/tools/midi-player/">MIDI player</a> to hear it or the <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a> to see what is inside.</p>
<p>A Standard MIDI File (SMF) stores timed MIDI messages. It is made of <em>chunks</em>. One header chunk (<code>MThd</code>) is followed by one or more track chunks (<code>MTrk</code>). Every chunk starts with a 4-byte ASCII type and a 4-byte length. All multi-byte numbers in fixed-width fields are big-endian. This guide works through one complete file byte by byte, then covers every part you need to read and write real files.</p>

<p><strong>The format in brief:</strong> a Standard MIDI File is a header chunk followed by track chunks. Each event carries a delta time in ticks, and the header sets how many ticks make a quarter note. The smallest complete example is below. To see the same bytes with their offsets, open a file in the <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a>, or hear the one-beat example in the <a href="/tools/midi-player/?example=middle-c-one-beat.mid">MIDI player</a>.</p>
<h2 id="open-midi">How do I open a MIDI file?</h2>
<p>A MIDI file contains note, timing and instrument instructions rather than recorded sound. To listen without installing a DAW, open it in the <a href="/tools/midi-player/">free online MIDI player and viewer</a>. To inspect its format, tracks and individual messages, use the <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a>. Both tools process the file in your browser.</p>
<figure><table>
<thead><tr><th>What you want from the file</th><th>Tool</th></tr></thead>
<tbody>
<tr><td>Hear it and watch the notes</td><td><a href="/tools/midi-player/">MIDI player</a></td></tr>
<tr><td>See its tracks, tempo and events, or a CSV of its notes</td><td><a href="/tools/midi-file-analyzer/">MIDI file analyzer</a></td></tr>
<tr><td>An audio file</td><td><a href="/tools/midi-to-wav/">MIDI to WAV converter</a></td></tr>
<tr><td>Sheet music</td><td><a href="/tools/midi-to-musicxml/">MIDI to MusicXML converter</a></td></tr>
<tr><td>A piano roll on paper</td><td><a href="/tools/printable-piano-roll/">Printable piano roll</a></td></tr>
<tr><td>Other instruments</td><td><a href="/tools/midi-instrument-changer/">MIDI instrument changer</a></td></tr>
<tr><td>Only some bars, or pieces of equal length</td><td><a href="/tools/midi-trimmer/">MIDI trimmer</a></td></tr>
<tr><td>Several files in one</td><td><a href="/tools/midi-merger/">MIDI merger</a></td></tr>
<tr><td>The lyrics of a karaoke file</td><td><a href="/tools/midi-lyrics/">MIDI lyrics extractor</a></td></tr>
<tr><td>A file that opens again after damage</td><td><a href="/tools/midi-stuck-note-fixer/">MIDI stuck note fixer</a></td></tr>
</tbody></table></figure>
<p>Try the same original example in two ways: <a href="/tools/midi-player/?example=middle-c-one-beat.mid">hear and see middle C</a>, then <a href="/tools/midi-file-analyzer/?example=middle-c-one-beat.mid">inspect its bytes</a>. At 120 BPM and 480 ticks per quarter note, this note lasts 0.5 seconds. If you need separate instrument files rather than a single mixed track, use the <a href="/tools/midi-track-splitter/">MIDI channel splitter</a>.</p>
<h2 id="example">A one-beat middle C</h2>
<pre><code>4D 54 68 64 00 00 00 06 00 00 00 01 01 E0
4D 54 72 6B 00 00 00 14
00 FF 51 03 07 A1 20   Tempo 500,000 µs/quarter (120 BPM)
00 90 3C 64            Note On
83 60 80 3C 00         Note Off after 480 ticks
00 FF 2F 00            End of Track</code></pre>
<p>The first line is the header: <code>MThd</code>, length 6, format 0, one track, and division <code>01 E0</code> = 480 ticks per quarter note. The track chunk is <code>MTrk</code> with a length of <code>0x14</code> = 20 bytes, which counts everything after the length field. Each event starts with a <em>delta time</em>: the number of ticks since the previous event. The two bytes <code>83 60</code> encode 480 as <code>(3 × 128) + 96</code>. The high bit of <code>83</code> says another byte follows. At 120 BPM, 480 ticks is half a second, so the note lasts exactly one beat. The whole file is 42 bytes.</p>
<p>To add a sixteenth-note rest before the first note, replace its delta <code>00</code> with <code>78</code> (120 ticks). Both deltas occupy one byte, so the track length stays the same. If an edit adds bytes, recalculate the track chunk length before saving.</p>
<p><a href="/tools/midi-file-analyzer/?example=middle-c-one-beat.mid">Inspect this exact file in the MIDI analyzer</a> to see its header, track and event bytes labelled, or <a href="/tools/midi-player/?example=middle-c-one-beat.mid">hear the one-beat example in the MIDI player</a>. The <a href="/midi-test-files/#middle-c-one-beat">MIDI test files page</a> has the downloadable file.</p>

<h2 id="chunks">Chunk layout</h2>
<figure><table>
<thead><tr><th>Offset</th><th>Size</th><th>Field</th><th>Example</th></tr></thead>
<tbody>
<tr><td>0</td><td>4</td><td>Chunk type <code>MThd</code></td><td><code>4D 54 68 64</code></td></tr>
<tr><td>4</td><td>4</td><td>Header length (6; read it, don’t assume it)</td><td><code>00 00 00 06</code></td></tr>
<tr><td>8</td><td>2</td><td>Format: 0, 1 or 2</td><td><code>00 01</code></td></tr>
<tr><td>10</td><td>2</td><td>Number of track chunks</td><td><code>00 03</code></td></tr>
<tr><td>12</td><td>2</td><td>Division (see below)</td><td><code>01 E0</code></td></tr>
<tr><td>8 + length</td><td>4 + 4</td><td>Next chunk: <code>MTrk</code> and its data length</td><td><code>4D 54 72 6B 00 00 01 2C</code></td></tr>
</tbody></table></figure>
<p>A reader must skip chunk types it does not recognise, using their length. Some <code>.rmi</code> files wrap a whole SMF inside a RIFF container. You find the <code>MThd</code> inside the RIFF <code>data</code> chunk.</p>

<h2 id="formats">Formats 0, 1 and 2</h2>
<figure><table>
<thead><tr><th>Format</th><th>Tracks</th><th>Meaning</th><th>Typical use</th></tr></thead>
<tbody>
<tr><td>0</td><td>exactly 1</td><td>All channels merged into one track</td><td>Simple players, ringtones, hardware sequencers</td></tr>
<tr><td>1</td><td>1 or more, played together</td><td>Parallel tracks sharing one timeline. The first track conventionally holds the tempo map (a “conductor track”)</td><td>DAW export: one track per instrument</td></tr>
<tr><td>2</td><td>1 or more, independent</td><td>Each track is a separate sequence with its own timing</td><td>Rare; pattern collections</td></tr>
</tbody></table></figure>
<p>Format 1 matters for imports. Many DAWs map each track to a DAW track. A format 0 file arrives as a single track containing several channels, and some importers offer to split it by channel. See <a href="/midi-troubleshooting/#file-import">files that import incorrectly</a>. To change a file between format 0 and format 1, use the <a href="/tools/midi-format-converter/">MIDI type 0 and type 1 converter</a>; to turn a file into sheet music, the <a href="/tools/midi-to-musicxml/">MIDI to MusicXML converter</a>.</p>

<h3 id="format-0-vs-1">MIDI format 0 vs format 1: the same song both ways</h3>
<p>The <a href="/midi-test-files/#format-0-three-channels">format 0 test file</a> holds two bars of piano, bass and drums in one track. Converting it to format 1 with the converter on this site gives a conductor track plus one track per channel. Both files play identically: the notes, channels and tempo are the same; only the layout differs.</p>
<figure><table>
<caption>format-0-three-channels.mid (format 0, ${zero.length} bytes)</caption>
<thead><tr><th>Track</th><th>Name</th><th>Channels</th><th>Notes</th><th>Tempo events</th></tr></thead>
<tbody>${trackRows(zero)}</tbody></table></figure>
<figure><table>
<caption>The same song converted to format 1 (${one.length} bytes)</caption>
<thead><tr><th>Track</th><th>Name</th><th>Channels</th><th>Notes</th><th>Tempo events</th></tr></thead>
<tbody>${trackRows(one)}</tbody></table></figure>
<p>The headers differ in two fields, the format and the track count:</p>
<pre><code>          MThd        length 6    format tracks division
format 0: ${hex(zero, 4)} ${hex(zero.slice(4), 4)} ${hex(zero.slice(8), 2)}  ${hex(zero.slice(10), 2)}  ${hex(zero.slice(12), 2)}
format 1: ${hex(one, 4)} ${hex(one.slice(4), 4)} ${hex(one.slice(8), 2)}  ${hex(one.slice(10), 2)}  ${hex(one.slice(12), 2)}</code></pre>
<p>Here the format 1 file is ${Math.round((one.length / zero.length - 1) * 100)}% larger (${one.length} bytes instead of ${zero.length}), because every track has its own chunk header, name and End of Track event, and running status starts over in each track. Choose format 0 for hardware players and karaoke machines that only read type 0, and format 1 for DAWs and editors, which give each track its own lane. <a href="/tools/midi-player/?example=format-0-three-channels.mid">Play the format 0 file</a>, <a href="/tools/midi-file-analyzer/?example=format-0-three-channels.mid">open it in the analyzer</a>, or split it into separate files with the <a href="/tools/midi-track-splitter/">MIDI track splitter</a>.</p>

<h2 id="division">Division: PPQ or SMPTE</h2>
<p>If bit 15 of the division word is 0, the remaining 15 bits are <strong>ticks per quarter note</strong> (PPQ, also called TPQN). Common values are 96, 192, 480 and 960. Real time then depends on the tempo map: <code>seconds = ticks × microsecondsPerQuarter / PPQ / 1,000,000</code>, summed segment by segment across tempo changes. The <a href="/music-data-structures/#tempo-map">tempo map function</a> does exactly that, and the <a href="/tools/midi-tick-calculator/">MIDI tick calculator</a> converts single values.</p>
<p>If bit 15 is 1, the division is <strong>SMPTE</strong> time. The high byte is a negative frame rate in two’s complement (−24, −25, −29 for 29.97 drop-frame, or −30). The low byte is ticks per frame. <code>E7 28</code> means −25 fps × 40 ticks = 1000 ticks per second, which is millisecond resolution regardless of tempo. SMPTE files are rare, and many programs do not support them.</p>

<h2 id="vlq">Delta times and variable-length quantities</h2>
<p>Delta times and some lengths use a <strong>variable-length quantity</strong> (VLQ). The value is split into 7-bit groups, most significant group first. Every byte except the last has its high bit set. Values up to <code>0x0FFFFFFF</code> fit in four bytes, and readers should reject longer sequences.</p>
<figure><table>
<thead><tr><th>Value</th><th>Hex value</th><th>VLQ bytes</th></tr></thead>
<tbody>
<tr><td>0</td><td>00</td><td><code>00</code></td></tr>
<tr><td>127</td><td>7F</td><td><code>7F</code></td></tr>
<tr><td>128</td><td>80</td><td><code>81 00</code></td></tr>
<tr><td>480</td><td>1E0</td><td><code>83 60</code></td></tr>
<tr><td>16,383</td><td>3FFF</td><td><code>FF 7F</code></td></tr>
<tr><td>16,384</td><td>4000</td><td><code>81 80 00</code></td></tr>
<tr><td>268,435,455</td><td>FFFFFFF</td><td><code>FF FF FF 7F</code></td></tr>
</tbody></table></figure>
${snippet('smf-mini.mjs', 'vlq')}
<p>The same in C99, with a 4-byte limit and truncation check:</p>
${code(C_VLQ)}

<h2 id="events">Events inside a track</h2>
<p>Each event is <code>&lt;delta VLQ&gt; &lt;event&gt;</code>, and the event is one of three kinds:</p>
<ul>
<li><strong>MIDI channel message</strong>: the same bytes as on the wire, such as <code>90 3C 64</code>. See <a href="/midi-messages/">MIDI messages in bytes</a>.</li>
<li><strong>System exclusive</strong>: <code>F0 &lt;length VLQ&gt; &lt;bytes&gt;</code> or <code>F7 &lt;length VLQ&gt; &lt;bytes&gt;</code>.</li>
<li><strong>Meta event</strong>: <code>FF &lt;type&gt; &lt;length VLQ&gt; &lt;bytes&gt;</code>. This is file-only information such as tempo, names and markers, and is never sent to a device.</li>
</ul>
<p>Every track must end with End of Track (<code>FF 2F 00</code>). Its delta time sets the track’s length, which matters when a loop or pattern should end after the last note.</p>

<h3 id="running-status">Running status in files</h3>
<p>Channel messages in a file may omit the status byte when it repeats, just as on a cable. <code>00 90 3C 64 60 3C 00</code> is a Note On and then, 96 ticks later, a zero-velocity Note On for the same note. The second event has no status byte. The specification says sysex and meta events cancel running status, so a writer must repeat the status after them. Readers are often more tolerant. A writer that always includes the status byte is simplest and is always valid. A reader must handle running status, because many files use it.</p>

<h2 id="meta">Meta events</h2>
<figure><table>
<thead><tr><th>Bytes</th><th>Name</th><th>Data</th></tr></thead>
<tbody>
<tr><td><code>FF 00 02</code></td><td>Sequence number</td><td>16-bit number</td></tr>
<tr><td><code>FF 01 len</code></td><td>Text</td><td>Any text. Types 01–0F are all text events.</td></tr>
<tr><td><code>FF 02 len</code></td><td>Copyright notice</td><td>Text</td></tr>
<tr><td><code>FF 03 len</code></td><td>Sequence / track name</td><td>Text. In track 1 of format 1 it names the whole song.</td></tr>
<tr><td><code>FF 04 len</code></td><td>Instrument name</td><td>Text</td></tr>
<tr><td><code>FF 05 len</code></td><td>Lyric</td><td>Text, usually one syllable per event (<a href="/tools/midi-lyrics/">extract them</a>)</td></tr>
<tr><td><code>FF 06 len</code></td><td>Marker</td><td>Text, such as “Verse” or “Chorus”</td></tr>
<tr><td><code>FF 07 len</code></td><td>Cue point</td><td>Text</td></tr>
<tr><td><code>FF 20 01</code></td><td>MIDI channel prefix</td><td>Channel 0–15 for the meta and sysex events that follow</td></tr>
<tr><td><code>FF 21 01</code></td><td>MIDI port</td><td>Output port number. Widely used, though not in the original specification.</td></tr>
<tr><td><code>FF 2F 00</code></td><td>End of Track</td><td>None. Required, and must be last.</td></tr>
<tr><td><code>FF 51 03</code></td><td>Set Tempo</td><td>24-bit microseconds per quarter note</td></tr>
<tr><td><code>FF 54 05</code></td><td>SMPTE offset</td><td>hr mn se fr ff: the track’s start time</td></tr>
<tr><td><code>FF 58 04</code></td><td>Time signature</td><td>nn dd cc bb (below)</td></tr>
<tr><td><code>FF 59 02</code></td><td>Key signature</td><td>sf mi (below)</td></tr>
<tr><td><code>FF 7F len</code></td><td>Sequencer-specific</td><td>Starts with a manufacturer ID</td></tr>
</tbody></table></figure>
<p><strong>Set Tempo.</strong> <code>FF 51 03 07 A1 20</code> is 0x07A120 = 500,000 µs per quarter note, which is 120 BPM (<code>BPM = 60,000,000 / µs</code>). 100 BPM is 600,000 = <code>09 27 C0</code>. With no tempo event, players assume 120 BPM. Tempo is stored per quarter note, whatever the time signature.</p>
<p><strong>Time signature</strong> <code>FF 58 04 nn dd cc bb</code>:</p>
<ul>
<li><code>nn</code>: numerator.</li>
<li><code>dd</code>: denominator as a power of two (2 = quarter, 3 = eighth).</li>
<li><code>cc</code>: MIDI clocks per metronome click (24 clocks = one quarter note).</li>
<li><code>bb</code>: notated 32nd notes per MIDI quarter note, almost always 8.</li>
</ul>
<p>For example, <code>FF 58 04 06 03 24 08</code> is 6/8 with a click every 36 clocks, which is a dotted quarter. 4/4 with a click every quarter is <code>FF 58 04 04 02 18 08</code>.</p>
<p><strong>Key signature</strong> <code>FF 59 02 sf mi</code>. <code>sf</code> is a signed byte: negative for flats, positive for sharps (−7 to 7). <code>mi</code> is 0 for major and 1 for minor. <code>FF 59 02 FD 01</code> is three flats, minor: C minor. It labels the key only and does not change pitches.</p>

<h2 id="sysex">System exclusive in files: <code>F0</code> and <code>F7</code></h2>
<p>A file sysex event stores its length as a VLQ after the <code>F0</code>, then the remaining bytes, including the closing <code>F7</code>. “General MIDI System On” at tick 0 looks like this:</p>
<pre><code>00 F0 05 7E 7F 09 01 F7   delta 0, F0, length 5, then 7E 7F 09 01 F7</code></pre>
<p>An <code>F7 &lt;length&gt; &lt;bytes&gt;</code> event has two uses. It can continue a sysex message that was split into timed packets: the first packet omits the final <code>F7</code>, and the last continuation includes it. It can also act as an <em>escape</em> that sends arbitrary bytes, such as a Song Select (<code>00 F7 02 F3 01</code>), which a file could not otherwise contain.</p>

<h2 id="code">A complete small reader and writer</h2>
<p>The writer takes events with absolute ticks, sorts them stably (so events on the same tick keep the order you gave them), converts them to deltas and adds End of Track:</p>
${snippet('smf-mini.mjs', 'write')}
<p>This call produces the 42-byte file above, byte for byte (the site’s tests check this):</p>
<pre><code>const bytes = writeMidiFile({ ppq: 480, tracks: [[
  { tick: 0, bytes: tempoEvent(120) },
  { tick: 0, bytes: [0x90, 60, 100] },
  { tick: 480, bytes: [0x80, 60, 0] },
]] });
// Browser: URL.createObjectURL(new Blob([bytes], { type: 'audio/midi' }))
// Node:    fs.writeFileSync('middle-c-one-beat.mid', bytes)</code></pre>
<p>The reader handles running status, sysex, meta events and unknown chunks. It returns events with absolute ticks:</p>
${snippet('smf-mini.mjs', 'read')}
<p>Download the module as <a href="/assets/examples/smf-mini.mjs">smf-mini.mjs</a>. The site’s own tools use a stricter parser that also reports warnings, handles SMPTE division and RIFF-wrapped files, and builds tempo maps.</p>
<p>The same file written from Python with only the standard library:</p>
${code(PY_WRITE_MIDI)}

<h2 id="pitfalls">Common pitfalls</h2>
<ul>
<li><strong>Stale track length.</strong> Inserting events without updating the <code>MTrk</code> length corrupts every later chunk.</li>
<li><strong>Absolute ticks written as deltas</strong>, or the reverse. Positions drift further with each event.</li>
<li><strong>Missing End of Track</strong>, or events after it. Strict readers reject the file. Tolerant ones drop the trailing events.</li>
<li><strong>Same-tick order.</strong> When a note is re-struck on the same tick, write the Note Off before the new Note On. Otherwise the new note ends immediately or the old one sticks. The <a href="/music-data-structures/#ordering">ordering rules</a> cover this.</li>
<li><strong>Zero-velocity Note On.</strong> Readers that treat <code>9n kk 00</code> as a new note double every note.</li>
<li><strong>Tempo only in track 1.</strong> In format 1, tempo events belong in the first track. Some writers put them elsewhere, so tolerant readers collect tempo events from every track.</li>
<li><strong>Assumed PPQ.</strong> Hard-coding 96 or 480 instead of reading the header shifts every note.</li>
<li><strong>Text encoding.</strong> The format declares no character set. Names and lyrics may be ASCII, Latin-1, Shift JIS or UTF-8, so try UTF-8 and fall back.</li>
<li><strong>Ignoring the sustain pedal.</strong> Piano files often write short notes and hold them with CC 64. A player that skips controllers cuts every note at its Note Off and the music sounds choppy. Pedal state belongs to the channel, not the track, so a pedal in the left-hand track also holds right-hand notes on the same channel. A note released while the pedal is down sounds until the pedal comes up or the key is played again. The <a href="/tools/midi-player/#accuracy">MIDI player</a> applies the pedal and lets you switch it off to compare.</li>
<li><strong>Truncated files.</strong> A chunk length that runs past the end of the file is common in damaged downloads. Report the byte offset of the failure instead of a generic error.</li>
</ul>

<h2 id="try-it">Try it</h2>
<ul>
<li>Inspect any file, chunk by chunk, in the <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a>, and hear it in the <a href="/tools/midi-player/">online MIDI player</a>. The player names each part from its Track Name event (<code>FF 03</code>) and its instrument from the Program Change, so you can see how a format 1 file is laid out: the <a href="/tools/midi-player/?example=demo-bach-prelude-in-c.mid">Bach demo</a> keeps each hand in its own track on the same channel.</li>
<li>Download known-good <a href="/midi-test-files/">MIDI test files</a> (format 1 and 2, running status, tempo changes, SMPTE division, sysex and more) and run your parser against them.</li>
<li>Export a pattern from the <a href="/tools/step-sequencer/">step sequencer</a> and compare its bytes with this guide.</li>
<li>Shift every note in a file with the <a href="/tools/midi-transposer/">MIDI transposer</a>.</li>
</ul>
<p>Musical time in a file is separate from <a href="/web-audio-timing/">browser playback time</a>. For the in-memory model a sequencer uses between reading and writing, see <a href="/music-data-structures/">music data structures</a>.</p>`,
};
