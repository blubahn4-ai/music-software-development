const SAMPLES = [
  ['format-1-two-tracks.mid', 'Format 1: conductor track and a melody track'],
  ['tempo-changes.mid', 'Format 1: tempo changes'],
  ['format-0-three-channels.mid', 'Format 0: piano, bass and drums in one track'],
  ['format-2-two-patterns.mid', 'Format 2: two independent patterns'],
];
const row = (cells, tag = 'td') => `<tr>${cells.map((c, i) => (i === 0 ? `<th scope="row">${c}</th>` : `<${tag}>${c}</${tag}>`)).join('')}</tr>`;

export default {
  path: '/tools/midi-format-converter/',
  kind: 'tool',
  order: 55,
  title: 'MIDI type 0 vs type 1: compare and convert',
  description: 'What MIDI file format 0, 1 and 2 mean, how to tell them apart from the header bytes, and a free converter between type 0 and type 1 that runs in your browser.',
  updated: '2026-12-24',
  card: { rank: 20, name: 'MIDI format 0/1 converter', summary: 'Convert MIDI files between type 0 (one track) and type 1 (one track per part), with the formats explained.' },
  related: ['/midi-files/', '/tools/midi-file-analyzer/', '/tools/midi-to-musicxml/', '/midi-test-files/', '/midi-troubleshooting/', '/tools/midi-track-splitter/', '/tools/midi-compare/', '/tools/midi-merger/'],
  scripts: ['/assets/tools/midi-format-converter.mjs'],
  styles: ['/assets/tools/converters.css'],
  content: `<h1>MIDI type 0 vs type 1</h1>
<p>Every Standard MIDI File declares a format, also called a type: 0, 1 or 2. Most software reads both 0 and 1, but some players, keyboards, karaoke machines and drum pedals only accept type 0, and some editors work better with type 1. Choose a file below to see its type, then convert it. Files stay on your device.</p>
<section class="tool cv" id="fmt" aria-labelledby="fmt-heading">
<h2 id="fmt-heading">Convert a MIDI file</h2>
<div class="cv-drop" id="fmt-drop">
<label for="fmt-file">Choose a MIDI file (.mid, .midi, .kar or .rmi)</label>
<input id="fmt-file" type="file" accept=".mid,.midi,.kar,.rmi,audio/midi,audio/x-midi">
<p>Or drag a file onto this box, or try a sample:</p>
<div class="cv-row"><div><label for="fmt-sample-file">Sample</label><select id="fmt-sample-file">${SAMPLES.map(([f, l]) => `<option value="/downloads/${f}">${l}</option>`).join('')}</select></div><button type="button" id="fmt-sample">Load the sample</button></div>
</div>
<p id="fmt-status" role="status" aria-live="polite">Choose a file to see its format.</p>
<div id="fmt-notice" class="file-notice" role="status" hidden></div>
<p id="fmt-patterns" hidden>Format 2 files hold separate patterns that must not play together, so they are not merged. <a id="fmt-split" href="/tools/midi-track-splitter/">Save each pattern as its own type 0 file</a> instead.</p>
<div class="cv-buttons"><button type="button" id="fmt-to0" disabled>Convert to type 0 (one track)</button><button type="button" id="fmt-to1" disabled>Convert to type 1 (one track per channel)</button></div>
<p id="fmt-error" class="cv-error" role="alert"></p>
<div id="fmt-report" class="cv-report" hidden>
<dl id="fmt-facts"></dl>
<div class="cv-buttons"><button type="button" id="fmt-download">Download</button></div>
</div>
<noscript><p>The converter needs JavaScript, which runs only in your browser.</p></noscript>
</section>
<h2 id="formats">The three formats</h2>
<div class="table-scroll" role="region" aria-labelledby="formats-cap" tabindex="0"><table class="cv-table"><caption id="formats-cap">Standard MIDI File formats</caption>
<thead><tr><th scope="col">Format</th><th scope="col">Tracks</th><th scope="col">How they play</th><th scope="col">Typical use</th></tr></thead>
<tbody>
${row(['0', 'Exactly one', 'All 16 channels are mixed in a single track', 'Hardware song players, arranger keyboards, karaoke, ringtones, drum pedals'])}
${row(['1', 'One or more', 'All tracks start together and share one tempo map', 'DAW and notation exports: one track per instrument, with tempo and time signatures in the first track'])}
${row(['2', 'One or more', 'Each track is a separate pattern with its own timing', 'Rare: pattern-based sequencers and drum machines'])}
</tbody></table></div>
<p>Format 0 does not lose information that matters for playback. Every channel message keeps its channel, so the same piano, bass and drums play either way. What it loses is organization: there is one track name, and all instruments sit in one list of events. Format 1 keeps instruments apart, which is what a DAW shows as separate tracks.</p>
<h2 id="header">How to tell which format a file is</h2>
<p>The format is the 16-bit number after the header length. Every MIDI file begins with the 14-byte header chunk:</p>
<pre><code>4D 54 68 64   "MThd"
00 00 00 06   header length: 6
00 01         format: 1          (00 00 = format 0, 00 02 = format 2)
00 03         number of tracks: 3
01 E0         division: 480 ticks per quarter note</code></pre>
<p>In code: <code>const format = (bytes[8] &lt;&lt; 8) | bytes[9]</code>. A format 0 file must say 1 track. You can also open the file in the <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a>, which shows the format, every track and the header bytes. The <a href="/midi-files/">Standard MIDI File guide</a> explains the rest of the header and the track chunks.</p>
<h2 id="to-0">Converting type 1 to type 0</h2>
<p>Merging is lossless for playback. The converter takes every event from every track, keeps its absolute time in ticks, and writes them into one track in time order. Events that happen at the same tick keep their track order, so the tempo and time signature from the first track come before the first notes. Only the first track name is kept, and the End of Track markers are replaced by one at the end. The result is the same length and plays the same notes on the same channels.</p>
<h2 id="to-1">Converting type 0 to type 1</h2>
<p>Splitting needs a rule for where each event goes, because a type 0 file has no tracks to keep. The usual rule, used here and by most DAWs when they import a type 0 file, is one track per MIDI channel:</p>
<ul>
<li>Track 1 is the <strong>conductor track</strong>: the file’s name, tempo, time and key signatures, markers, lyrics and other text, and System Exclusive messages.</li>
<li>Every channel that is used gets its own track, named after the channel and its first General MIDI program, such as “Channel 2 (Electric Bass (finger))”. Channel 10 is named as drums.</li>
</ul>
<p>Channel prefix and port meta events are dropped, because each new track holds one channel. A type 1 file can also be split this way, which is useful when one track holds several channels.</p>
<h2 id="format-2">Format 2</h2>
<p>A format 2 file is a set of independent patterns, each with its own tempo, meant to be played one at a time or arranged by the software that made it. Merging the patterns into format 0 or 1 would make them play at the same time, which changes the music, so the converter declines. The <a href="/tools/midi-track-splitter/">MIDI track splitter</a> saves each pattern as its own type 0 file, with its own tempo, for software that cannot open format 2. The <a href="/midi-test-files/#format-2-two-patterns">format 2 test file</a> shows what a player should do with one.</p>
<h2 id="problems">When a converted file still will not load</h2>
<ul>
<li><strong>The device only reads short names.</strong> Some players need 8.3 file names (<code>SONG01.MID</code>).</li>
<li><strong>Too many events.</strong> Older hardware has small memory; remove controller data in a DAW.</li>
<li><strong>SMPTE timing.</strong> Most hardware expects ticks per quarter note; check the division in the analyzer.</li>
<li><strong>The file is damaged or is not MIDI.</strong> A cut-off download can still be converted as far as it can be read, and the converter says what was wrong. If the file is really an MP3, a ZIP or a web page with a .mid name, the error says so. RIFF (<code>.rmi</code>) and karaoke (<code>.kar</code>) files convert normally.</li>
</ul>
<p>More fixes are in <a href="/midi-troubleshooting/">MIDI troubleshooting</a>. To turn a file into notation instead, use the <a href="/tools/midi-to-musicxml/">MIDI to MusicXML converter</a>. The conversion code is the tested module <a href="/assets/tools/midi-format-core.mjs">midi-format-core.mjs</a>.</p>`,
};
