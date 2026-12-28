const SAMPLES = [
  ['format-0-three-channels.mid', 'Band arrangement in one track (split by channel)'],
  ['format-1-two-tracks.mid', 'Format 1 with a melody track'],
  ['program-changes-gm.mid', 'One channel, five instruments'],
];

export default {
  path: '/tools/midi-track-splitter/',
  kind: 'tool',
  order: 59,
  title: 'MIDI track splitter: split by track or channel',
  description: 'Split a MIDI file into one file per track or per channel, each keeping the tempo and time signatures. Download parts one at a time or as a ZIP. No upload.',
  updated: '2026-12-27',
  card: { rank: 24, name: 'MIDI track splitter', summary: 'Save each track or channel of a MIDI file as its own .mid file, with the tempo map kept.' },
  related: ['/tools/midi-trimmer/', '/tools/midi-merger/', '/tools/midi-instrument-changer/', '/tools/midi-format-converter/', '/tools/midi-player/', '/tools/midi-to-wav/', '/tools/midi-file-analyzer/', '/midi-files/', '/tools/midi-cleanup/'],
  scripts: ['/assets/tools/midi-track-splitter.mjs'],
  styles: ['/assets/tools/converters.css'],
  content: `<h1>MIDI track splitter</h1>
<p>Save each instrument of a MIDI file as a separate file: one per track, or one per MIDI channel. Every part keeps the song’s tempo map, time and key signatures, so it plays at the right speed and lines up with the others when you import them together. Files are split on your device and never uploaded.</p>
<section class="tool cv" id="spl" aria-labelledby="spl-heading">
<h2 id="spl-heading" class="visually-hidden">Splitter</h2>
<div class="cv-drop" id="spl-drop">
<label for="spl-file">Choose a MIDI file (.mid or .midi)</label>
<input id="spl-file" type="file" accept=".mid,.midi,.kar,.rmi,audio/midi,audio/x-midi">
<p>Or drag a file onto this box, or try a sample:</p>
<div class="cv-row"><div><label for="spl-sample-file">Sample</label><select id="spl-sample-file">${SAMPLES.map(([f, l]) => `<option value="/downloads/${f}">${l}</option>`).join('')}</select></div><button type="button" id="spl-sample">Load the sample</button></div>
</div>
<div class="cv-row"><div><label for="spl-by">Split by</label><select id="spl-by"><option value="track" selected>Track</option><option value="channel">MIDI channel</option></select></div></div>
<p id="spl-status" role="status" aria-live="polite"></p>
<p id="spl-error" class="cv-error" role="alert"></p>
<div id="spl-report" class="cv-report" hidden>
<h3>Parts</h3>
<ul id="spl-parts" class="cv-list"></ul>
<div class="cv-buttons"><button type="button" id="spl-zip">Download all parts as ZIP</button></div>
</div>
<noscript><p>The splitter needs JavaScript, which runs only in your browser.</p></noscript>
</section>
<h2 id="track-or-channel">Track or channel?</h2>
<p><strong>Tracks</strong> are how a DAW or notation program organised the file when it was exported; a format 1 file usually has one track per instrument, plus a first “conductor” track with only tempo and time signatures (which is not offered as a part, because it has no notes). <strong>Channels</strong> are how the notes are addressed to instruments: 16 per file, with channel 10 reserved for drums in General MIDI. A format 0 file has a single track with every channel mixed in, so split it by channel. If one track holds several channels, splitting by channel separates them too. The <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a> shows which tracks use which channels.</p>
<h2 id="split-by-channel">How to split a MIDI file by channel</h2>
<ol>
<li>Choose your .mid file above, or load a sample. Nothing is uploaded.</li>
<li>Set <strong>Split by</strong> to <strong>MIDI channel</strong>. The list then shows one part for each channel that has any channel messages. Each is labelled with its General MIDI instrument name from the file’s first program change, “Drums” for channel 10, or “no program change” when the file never sets one.</li>
<li>Download each part, or choose <strong>Download all parts as ZIP</strong>. Each file keeps the tempo map and time signatures.</li>
</ol>
<p>Use channel splitting for format 0 files, which have one track, and for any track that mixes several instruments. Channel 10 is the drum channel in General MIDI, so its part is the drum kit.</p>
<h2 id="kept">What each part keeps</h2>
<ul>
<li><strong>Timing:</strong> every Set Tempo, time signature and key signature event, plus markers and SysEx, go into a conductor track in each part. The parts are as long as the original song, so they line up when you import them together.</li>
<li><strong>The part itself:</strong> by track, every event of that track (notes, controllers, program changes, pitch bend, lyrics); by channel, every channel message on that channel from any track.</li>
<li><strong>Names:</strong> each file is named after the original, the part number and its track name or General MIDI instrument, for example <code>song-02-channel-2-electric-bass-finger.mid</code>.</li>
</ul>
<p>Each part is a format 1 file with two tracks. The ZIP stores the files uncompressed, which keeps it simple and quick to open. In a format 2 file each track is already a separate pattern, so every pattern is saved whole, as a format 0 file with its own tempo.</p>
<h2 id="uses">Common uses</h2>
<ul>
<li>Practise one part: split, then play just that file in the <a href="/tools/midi-player/">MIDI player</a> or render it with the <a href="/tools/midi-to-wav/">MIDI to WAV converter</a>.</li>
<li>Load stems into a DAW, sampler or hardware that takes one part per file.</li>
<li>Turn one part into sheet music with the <a href="/tools/midi-to-musicxml/">MIDI to MusicXML converter</a>.</li>
<li>Put parts back together, or add a part from another file, with the <a href="/tools/midi-merger/">MIDI merger</a>.</li>
<li>Cut by time instead, for example every 8 bars, with the <a href="/tools/midi-trimmer/">MIDI trimmer</a>.</li>
<li>Keep everything in one file but in separate tracks instead: use the <a href="/tools/midi-format-converter/">format 0 to format 1 converter</a>.</li>
</ul>
<p>The splitting code is the tested module <a href="/assets/tools/split-core.mjs">split-core.mjs</a>.</p>`,
};
