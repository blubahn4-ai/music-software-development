import { MAX_FILES, MAX_REPEATS, joinMidi, layerMidi } from '../../src/tools/merge-core.mjs';
import demos from '../demo-songs.mjs';

// The worked example is made at build time by the code the tool runs.
const get = (file) => ({ name: file, bytes: demos.find((d) => d.file === file).bytes });
const songs = [get('demo-bach-prelude-in-c.mid'), get('demo-ode-to-joy-band.mid')];
const joined = joinMidi(songs);
const layered = layerMidi(songs);
const second = joined.sections[1].seconds.toFixed(1);

export default {
  path: '/tools/midi-merger/',
  kind: 'tool',
  order: 62,
  title: 'Merge MIDI files online: join or layer .mid files',
  description: 'Combine two or more MIDI files into one. Play songs one after another, each at its own tempo, or stack parts together. Free, in your browser, no upload.',
  updated: '2026-12-27',
  card: { rank: 24.2, name: 'MIDI merger', summary: 'Combine several .mid files into one: one after another, or on top of each other.' },
  features: ['Join MIDI files one after another', 'Layer MIDI files on top of each other', 'Each song keeps its own tempo, time signature and instruments', 'Reorder and repeat files', 'Files never leave the device'],
  related: ['/tools/midi-trimmer/', '/tools/midi-track-splitter/', '/tools/midi-instrument-changer/', '/tools/midi-player/', '/tools/midi-format-converter/', '/midi-files/'],
  scripts: ['/assets/tools/midi-merger.mjs'],
  styles: ['/assets/tools/converters.css'],
  content: `<h1>Merge MIDI files</h1>
<p>Combine two or more MIDI files into one .mid file. Join songs so they play one after another, or layer parts so they play together. Your files stay on your device.</p>
<section class="tool cv" id="mrg" aria-labelledby="mrg-heading">
<h2 id="mrg-heading" class="visually-hidden">Merger</h2>
<div class="cv-drop" id="mrg-drop">
<label for="mrg-file">Add MIDI files (.mid or .midi)</label>
<input id="mrg-file" type="file" multiple accept=".mid,.midi,.kar,.rmi,audio/midi,audio/x-midi">
<p>Pick several at once, add more later, or drag them onto this box.</p>
<div class="cv-buttons"><button type="button" id="mrg-sample">Try it with two sample songs</button></div>
</div>
<p id="mrg-status" role="status" aria-live="polite">Choose two or more MIDI files.</p>
<p id="mrg-error" class="cv-error" role="alert"></p>
<div id="mrg-notice" class="file-notice" role="status" hidden></div>
<div id="mrg-files" hidden>
<h3>Files</h3>
<ol id="mrg-list" class="mrg-list"></ol>
<div class="cv-buttons"><button type="button" id="mrg-clear">Remove all</button></div>
</div>
<fieldset><legend>How to combine them</legend>
<label class="cv-check"><input type="radio" name="mrg-mode" id="mrg-join" checked> One after another (join songs)</label>
<label class="cv-check"><input type="radio" name="mrg-mode" id="mrg-layer"> On top of each other (layer parts)</label>
</fieldset>
<div id="mrg-join-options">
<label class="cv-check"><input type="checkbox" id="mrg-bar" checked> Start each song on a new bar</label>
<div class="cv-row">
<div><label for="mrg-gap">Silence between songs</label><select id="mrg-gap"><option value="0" selected>None</option><option value="1">1 bar</option><option value="2">2 bars</option><option value="4">4 bars</option></select></div>
<div><label for="mrg-tracks">Tracks in the new file</label><select id="mrg-tracks"><option value="channel" selected>One per MIDI channel</option><option value="keep">Keep every track separate</option></select></div>
</div>
</div>
<div id="mrg-layer-options" hidden>
<label class="cv-check"><input type="checkbox" id="mrg-separate" checked> Give each file its own channels, so instruments don’t clash</label>
</div>
<div class="cv-buttons"><button type="button" id="mrg-run" disabled>Merge the files</button></div>
<div id="mrg-report" class="cv-report" hidden>
<h3>Merged file</h3>
<dl id="mrg-facts"></dl>
<ul id="mrg-warnings" class="cv-warnings"></ul>
<div class="cv-buttons"><button type="button" id="mrg-download">Download merged.mid</button></div>
<div id="mrg-lines-box"><h4 id="mrg-lines-title">Where each song starts</h4><ul id="mrg-lines" class="cv-list"></ul></div>
</div>
<noscript><p>The merger needs JavaScript, which runs only in your browser.</p></noscript>
</section>
<h2 id="how-to">How to merge MIDI files</h2>
<ol>
<li>Add your .mid files. You can pick several at once.</li>
<li>Put them in order with <strong>Up</strong> and <strong>Down</strong>. To play one more than once, change <strong>Times</strong>.</li>
<li>Choose <strong>One after another</strong> for a medley or a backing track made of parts. Choose <strong>On top of each other</strong> for parts of the same song, such as a bass file and a drum file.</li>
<li>Press <strong>Merge the files</strong>, then play the result or download it.</li>
</ol>
<h2 id="example">A worked example</h2>
<p>The two sample songs show what changes. The Bach prelude is one piano at 66 BPM. Ode to Joy is a band at 116 BPM, and its flute uses the same MIDI channel as the piano: channel 1.</p>
<ul>
<li><strong>Joined:</strong> Ode to Joy starts at ${second} seconds, on the first beat of a new bar. The tempo changes from 66 to 116 BPM there, and channel 1 changes from piano to flute. All ${joined.notes} notes are kept.</li>
<li><strong>Layered:</strong> both start at zero and follow the first file’s 66 BPM, so the band plays much slower than it should. The page warns you about that. The flute moves to channel ${layered.moves[0].to + 1}, because channel 1 is taken. These two songs aren’t meant to be layered; parts exported from one song are.</li>
</ul>
<h2 id="joined">What happens when you join songs</h2>
<p>Pasting one MIDI file after another often goes wrong. The second song plays at the first one’s speed, or with its instruments, or too quietly because the first song faded out. This tool handles those cases:</p>
<ul>
<li><strong>Tempo and time signature:</strong> each song keeps its own. A file with no tempo plays at 120 BPM in 4/4, which is what the format says it means.</li>
<li><strong>Instruments and volume:</strong> before each song, every channel it uses is set back to its starting state. That covers instrument, volume, pan, pedal and pitch bend.</li>
<li><strong>Hanging notes:</strong> notes and pedals still held at the end of a song are released there.</li>
<li><strong>Different resolutions:</strong> files can count time in different steps (ticks per quarter note). The new file uses a step that fits them all. If no practical one exists, notes move by less than a millisecond and the page says so.</li>
<li><strong>Song names:</strong> a marker with the file name is placed where each song starts.</li>
</ul>
<p>With <strong>Start each song on a new bar</strong> ticked, a song that ends partway through a bar is followed by silence up to the next bar line. Untick it to start the next song the moment the last one ends.</p>
<h2 id="layered">What happens when you layer parts</h2>
<p>All files start together. Tempo, time signature and key signature come from the first file in the list, so put the one with the right tempo on top. Files are lined up by beats, not seconds.</p>
<p>A MIDI channel plays one instrument at a time, and there are 16 of them. If two files use the same channel, the later one moves to a free channel. Drums always stay on channel 10. When no channel is free, the parts share one, and the page tells you which.</p>
<h2 id="limits">Limits</h2>
<ul>
<li>Up to ${MAX_FILES} files and ${MAX_REPEATS} repeats each, with one million events in the result.</li>
<li>Format 2 files hold separate patterns, so they’re refused. The <a href="/tools/midi-track-splitter/">MIDI track splitter</a> saves each pattern as a file you can merge.</li>
<li>Files timed in seconds (SMPTE time) can be joined, but not layered.</li>
<li>This merges MIDI only. It can’t join MP3 or WAV recordings.</li>
<li>Settings sent as System Exclusive messages are copied, but can’t be undone for the next song, because every synth has its own.</li>
</ul>
<h2 id="uses">Other jobs</h2>
<ul>
<li>Only need part of a song? Cut it first with the <a href="/tools/midi-trimmer/">MIDI trimmer</a>, then join the pieces.</li>
<li>Want one track instead of several in the same file? The <a href="/tools/midi-format-converter/">MIDI format converter</a> turns type 1 into type 0.</li>
<li>Songs at different speeds that should match? Set one BPM with the <a href="/tools/midi-tempo-changer/">MIDI tempo changer</a> first.</li>
</ul>
<p>How files store tempo and tracks is explained in the <a href="/midi-files/">MIDI file format guide</a>. The official documents are at the <a href="https://midi.org/specifications">MIDI Association</a>. The code is the tested module <a href="/assets/tools/merge-core.mjs">merge-core.mjs</a>.</p>`,
};
