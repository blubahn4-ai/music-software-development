const SAMPLES = [
  ['format-0-three-channels.mid', 'Band arrangement: piano, bass and drums'],
  ['tempo-changes.mid', 'Three tempo changes'],
  ['program-changes-gm.mid', 'Five General MIDI instruments'],
  ['gm-percussion-35-81.mid', 'Every General MIDI drum sound'],
];

export default {
  path: '/tools/midi-to-wav/',
  kind: 'tool',
  order: 57,
  title: 'MIDI to WAV converter (free, in your browser)',
  description: 'Convert a MIDI file to a WAV audio file in your browser. Choose which channels to include; rendering happens on your device, with no upload and no sign-up.',
  updated: '2026-12-05',
  card: { rank: 22, name: 'MIDI to WAV converter', summary: 'Render a .mid file to a WAV audio file on your device, with the channels you choose.' },
  related: ['/tools/midi-player/', '/tools/midi-track-splitter/', '/tools/midi-tempo-changer/', '/tools/midi-file-analyzer/', '/web-audio-timing/'],
  scripts: ['/assets/tools/midi-to-wav.mjs'],
  styles: ['/assets/tools/converters.css'],
  content: `<h1>MIDI to WAV converter</h1>
<p>A MIDI file contains notes, not sound, so most audio players cannot open it. This converter plays the notes through a small built-in synthesizer and saves the result as a WAV file you can play anywhere. It renders on your device, faster than real time, and never uploads the file.</p>
<section class="tool cv" id="m2w" aria-labelledby="m2w-heading">
<h2 id="m2w-heading" class="visually-hidden">Converter</h2>
<div class="cv-drop" id="m2w-drop">
<label for="m2w-file">Choose a MIDI file (.mid, .midi, .kar or .rmi)</label>
<input id="m2w-file" type="file" accept=".mid,.midi,.kar,.rmi,audio/midi,audio/x-midi">
<p>Or drag a file onto this box, or try a sample:</p>
<div class="cv-row"><div><label for="m2w-sample-file">Sample</label><select id="m2w-sample-file">${SAMPLES.map(([f, l]) => `<option value="/downloads/${f}">${l}</option>`).join('')}</select></div><button type="button" id="m2w-sample">Load the sample</button></div>
</div>
<p id="m2w-status" role="status" aria-live="polite"></p>
<p id="m2w-error" class="cv-error" role="alert"></p>
<div id="m2w-options" hidden>
<fieldset><legend>Channels to include</legend><ul id="m2w-channels" class="cv-list"></ul></fieldset>
<div class="cv-row"><div><label for="m2w-rate">Sample rate</label><select id="m2w-rate"><option value="44100" selected>44,100 Hz (CD quality)</option><option value="48000">48,000 Hz (video)</option><option value="22050">22,050 Hz (smaller file)</option></select></div>
<button type="button" id="m2w-render">Convert to WAV</button></div>
</div>
<div id="m2w-report" class="cv-report" hidden><h3>Saved</h3><dl id="m2w-facts"></dl></div>
<noscript><p>The converter needs JavaScript, which runs only in your browser.</p></noscript>
</section>
<h2 id="how">How the conversion works</h2>
<p>The file is parsed and its tempo map applied, so every note gets a start and end time in seconds. The notes are then scheduled on the browser’s <code>OfflineAudioContext</code>, which runs the same Web Audio graph as live playback but as fast as the processor allows. The synth gives each note an oscillator with a short envelope and plays channel 10 as synthetic drums. The finished audio is normalized to just under full scale and written as 16-bit PCM WAV.</p>
<p>The <a href="/tools/midi-player/">online MIDI player</a> uses the same synth, so what you preview there is what you get here. The player’s <strong>Download as WAV</strong> button exports whatever is unmuted.</p>
<h2 id="sound">What it will and will not sound like</h2>
<p>The instruments are simple waveforms grouped by General MIDI family: sawtooth for strings and basses, square for organs, sine for flutes and triangle for most others. A piano will not sound like a sampled piano, The sustain pedal (CC 64), channel volume (CC 7) and expression (CC 11) are applied, as in the player; pitch bend, pan and modulation are not. The WAV is right for checking an arrangement, sharing a sketch, or making a guide track. For a realistic recording, load the MIDI file into a DAW or notation program with sampled instruments and export audio from there.</p>
<h2 id="tips">Tips</h2>
<ul>
<li><strong>One instrument only:</strong> untick the other channels, or split the file first with the <a href="/tools/midi-track-splitter/">MIDI track splitter</a>.</li>
<li><strong>Different speed:</strong> change the tempo with the <a href="/tools/midi-tempo-changer/">MIDI tempo changer</a>, then convert.</li>
<li><strong>Silent result:</strong> the file may have no notes, or only notes on muted channels. The <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a> shows what each channel contains.</li>
<li><strong>Size:</strong> mono 16-bit audio at 44.1 kHz is about 5 MB per minute. Songs are limited to 15 minutes.</li>
<li><strong>MP3:</strong> WAV is uncompressed and opens everywhere. Any audio editor, such as Audacity, can save it as MP3.</li>
</ul>
<p>The rendering code is the tested module <a href="/assets/tools/wav-core.mjs">wav-core.mjs</a>.</p>`,
};
