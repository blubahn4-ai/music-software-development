export default {
  path: '/tools/midi-transposer/',
  kind: 'tool',
  order: 60,
  title: 'MIDI transposer: change the key of a MIDI file',
  description: 'Transpose a MIDI file by up to two octaves in your browser. Drums stay put, Note Offs stay matched and key signatures are respelled. Nothing is uploaded.',
  updated: '2026-12-02',
  card: { rank: 5, name: 'MIDI transposer', summary: 'Shift every note in a .mid file up or down, keep drums in place and download the result.' },
  related: ['/midi-messages/', '/tools/midi-note/', '/midi-files/', '/tools/midi-file-analyzer/', '/midi-test-files/', '/tools/midi-format-converter/', '/tools/midi-tempo-changer/', '/tools/midi-track-splitter/', '/tools/midi-player/', '/tools/midi-cleanup/'],
  scripts: ['/assets/tools/midi-transposer.mjs'],
  styles: ['/assets/tools/midi-transposer.css'],
  content: `<h1>MIDI transposer</h1>
<p>Open a Standard MIDI File, choose how many semitones to move it and download the transposed copy. The file is read and rewritten on your device; it is never uploaded.</p>
<section class="tool xp" aria-labelledby="xp-heading">
<h2 id="xp-heading">Transpose a file</h2>
<div class="xp-drop" id="xp-drop">
<label for="xp-file">MIDI file (.mid, .midi, .kar or .rmi)</label>
<input id="xp-file" type="file" accept=".mid,.midi,.kar,.rmi,audio/midi,audio/x-midi">
<p class="xp-hint">Or drop a file onto this box.</p>
</div>
<div class="xp-row">
<div class="xp-field">
<label for="xp-semitones">Semitones (−24 to +24)</label>
<input id="xp-semitones" type="number" min="-24" max="24" step="1" value="0" inputmode="numeric">
</div>
<div class="xp-buttons" role="group" aria-label="Quick steps">
<button type="button" data-step="-12">Octave down</button>
<button type="button" data-step="-1">−1</button>
<button type="button" data-step="1">+1</button>
<button type="button" data-step="12">Octave up</button>
</div>
</div>
<p id="xp-interval" class="xp-interval" aria-live="polite"></p>
<div class="xp-options">
<label class="xp-check"><input id="xp-drums" type="checkbox" checked> Leave channel 10 (General MIDI drums) unchanged</label>
<label class="xp-check"><input id="xp-keys" type="checkbox" checked> Update key signature events</label>
<fieldset>
<legend>Notes pushed outside MIDI range 0–127</legend>
<label class="xp-check"><input type="radio" name="xp-range" value="octave" checked> Move them back into range by octaves</label>
<label class="xp-check"><input type="radio" name="xp-range" value="drop"> Drop them</label>
</fieldset>
</div>
<div class="actions"><button type="button" id="xp-download" disabled>Download transposed file</button></div>
<p id="xp-status" role="status" aria-live="polite">Choose a MIDI file to begin.</p>
<div id="xp-report" class="xp-report" hidden>
<h3>Report</h3>
<dl id="xp-report-list"></dl>
<ul id="xp-warnings" class="xp-warnings"></ul>
</div>
<noscript><p>This tool needs JavaScript. It runs entirely in your browser.</p></noscript>
</section>
<h2>What transposing changes in the file</h2>
<p>A MIDI file stores pitch as a number from 0 to 127 in the first data byte of each note message, with 60 as middle C. Moving a song up three semitones adds 3 to that byte. The transposer does exactly that for three message types: Note On (status <code>9n</code>), Note Off (<code>8n</code>) and polyphonic aftertouch (<code>An</code>), the only channel messages that name a key. Program changes, controllers, pitch bend, tempo, lyrics and system exclusive data are copied through unchanged, with the same timing and in the same order. See <a href="/midi-messages/">how MIDI messages are encoded</a> for the byte layout, or check a note number with the <a href="/tools/midi-note/">MIDI note calculator</a>.</p>
<p>Every Note Off has to name the same key as the Note On it ends, or the note hangs. Because the new pitch depends only on the original pitch and channel, a Note Off (including a Note On with velocity 0, which most files use as a release) is always moved to the same place as its Note On. The tool writes a fresh file with the same format and time division, so the chunk lengths are recalculated and the output loads in any sequencer.</p>
<h2>Why drums are left alone</h2>
<p>In General MIDI, channel 10 plays the percussion kit. There each note number selects an instrument rather than a pitch: 36 is a bass drum, 38 a snare, 42 a closed hi-hat. Adding 3 would turn the snare (38) into a low floor tom (41) and the closed hi-hat (42) into a low tom (45), so the default is to skip channel 10. Clear the checkbox if your file uses channel 10 for a pitched part.</p>
<h2>Notes that fall off the keyboard</h2>
<p>A large shift can push a very low or very high note below 0 or above 127, which a MIDI file cannot store. By default such a note is moved by whole octaves until it fits, so it keeps its pitch class and still belongs to the new key. You can choose to remove those notes instead; their Note Offs and aftertouch are removed with them. The report counts both cases. When octave moves land a note on a pitch that is already sounding on the same channel, the report warns about the overlap, because some players end both notes at the first Note Off.</p>
<h2>Key signatures</h2>
<p>Key signature meta events tell notation software how to spell notes. When this option is on, each one is moved by the same interval and written with the fewest sharps or flats, keeping major or minor: D major up three semitones becomes F major, and A minor up two becomes B minor. At the six-accidental tie (F♯ or G♭ major, D♯ or E♭ minor), the tool keeps the original key's sharps or flats. Transposing by whole octaves leaves the key signature as it was.</p>
<p>Want test material? The <a href="/midi-test-files/">MIDI test files</a> include drum and full-range files that exercise each option.</p>`,
};
