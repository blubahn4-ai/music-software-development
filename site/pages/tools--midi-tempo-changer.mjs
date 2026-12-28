const SAMPLES = [
  ['tempo-changes.mid', 'Three tempo changes (120, 60, 240 BPM)'],
  ['format-0-three-channels.mid', 'Band arrangement at 120 BPM'],
  ['format-1-two-tracks.mid', 'Melody with a conductor track'],
];

export default {
  path: '/tools/midi-tempo-changer/',
  kind: 'tool',
  order: 58,
  title: 'MIDI tempo changer: change the BPM of a MIDI file',
  description: 'Speed up, slow down or set the BPM of a MIDI file, or flatten its tempo changes while keeping every note in time. Runs in your browser; nothing is uploaded.',
  updated: '2026-12-05',
  card: { rank: 23, name: 'MIDI tempo changer', summary: 'Change a MIDI file’s BPM by percent or to a fixed value, or flatten tempo changes without moving the notes.' },
  related: ['/midi-troubleshooting/', '/tools/midi-player/', '/tools/midi-file-analyzer/', '/tools/midi-tick-calculator/', '/tools/midi-transposer/', '/tools/midi-compare/', '/tools/midi-cleanup/', '/tools/midi-merger/', '/tools/midi-trimmer/'],
  scripts: ['/assets/tools/midi-tempo-changer.mjs'],
  styles: ['/assets/tools/converters.css'],
  content: `<h1>MIDI tempo changer</h1>
<p>Change how fast a MIDI file plays, then download the new file. You can scale every tempo by a percentage, set one fixed BPM, or flatten a file’s tempo changes into a single tempo without moving any note in time. The file is changed on your device and never uploaded.</p>
<section class="tool cv" id="tch" aria-labelledby="tch-heading">
<h2 id="tch-heading" class="visually-hidden">Tempo changer</h2>
<div class="cv-drop" id="tch-drop">
<label for="tch-file">Choose a MIDI file (.mid or .midi)</label>
<input id="tch-file" type="file" accept=".mid,.midi,.kar,.rmi,audio/midi,audio/x-midi">
<p>Or drag a file onto this box, or try a sample:</p>
<div class="cv-row"><div><label for="tch-sample-file">Sample</label><select id="tch-sample-file">${SAMPLES.map(([f, l]) => `<option value="/downloads/${f}">${l}</option>`).join('')}</select></div><button type="button" id="tch-sample">Load the sample</button></div>
</div>
<p id="tch-status" role="status" aria-live="polite"></p>
<fieldset><legend>How to change the tempo</legend>
<label class="cv-check"><input type="radio" name="tch-mode" value="scale" checked> Speed up or slow down everything by a percentage</label>
<label class="cv-check"><input type="radio" name="tch-mode" value="set"> Set one BPM for the whole file (notes stay on their beats)</label>
<label class="cv-check"><input type="radio" name="tch-mode" value="keep-time"> Flatten to one BPM and keep every note at the same time</label>
</fieldset>
<div class="cv-row">
<div id="tch-factor-row"><label for="tch-factor">New speed (% of original)</label><input id="tch-factor" type="number" min="5" max="800" step="1" value="110" inputmode="numeric"></div>
<div id="tch-bpm-row" hidden><label for="tch-bpm">New tempo (BPM)</label><input id="tch-bpm" type="number" min="4" max="1000" step="any" value="120" inputmode="decimal"></div>
<button type="button" id="tch-apply" disabled>Change tempo</button>
</div>
<p id="tch-error" class="cv-error" role="alert"></p>
<div id="tch-report" class="cv-report" hidden><h3>Result</h3><dl id="tch-facts"></dl><div class="cv-buttons"><button type="button" id="tch-download">Download the new MIDI file</button></div></div>
<noscript><p>The tempo changer needs JavaScript, which runs only in your browser.</p></noscript>
</section>
<h2 id="modes">Which option to choose</h2>
<p>A MIDI file stores note positions in ticks (fractions of a beat) and stores tempo separately, as Set Tempo events. So “changing the tempo” can mean three different things:</p>
<ul>
<li><strong>Percentage:</strong> every Set Tempo event is multiplied, so 110% plays everything 10% faster and keeps any tempo changes in proportion. Use it to practise a piece slower or to nudge a backing track. A file with no tempo events is treated as 120 BPM, the standard default.</li>
<li><strong>One BPM:</strong> all tempo events are replaced by one at the start. Notes stay on the same beats and bars, so a song that sped up or slowed down will now play evenly at the new tempo. Use it when you want a steady tempo for a DAW project.</li>
<li><strong>Flatten and keep timing:</strong> also leaves a single tempo, but moves every event so that it still happens at the same second as before. The music sounds identical; only the beat grid changes. Use it for a DAW that ignores tempo maps, or to line a MIDI file up with an audio recording.</li>
</ul>
<p>Try all three on the <a href="/midi-test-files/#tempo-changes">tempo changes test file</a> (120, 60 and 240 BPM over three bars, 7 seconds). At 200%, it lasts 3.5 seconds. Set to 60 BPM, its 12 beats last 12 seconds. Flattened to 100 BPM, it still lasts 7 seconds, and every note keeps its time to within one tick.</p>
<h2 id="details">What changes inside the file</h2>
<p>Only Set Tempo events (<code>FF 51 03</code>), and in the flatten mode the event times, are rewritten. Notes, velocities, controllers, program changes, lyrics and the file’s format and resolution are kept. The tempo stays in the track that held it, normally the first track of a format 1 file. Tempos are limited to 4–1,000 BPM. Files with SMPTE time division have no tempo to change, because their ticks are fixed fractions of a second.</p>
<p>To check the result, open it in the <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a>, which lists every tempo event, or play it in the <a href="/tools/midi-player/">MIDI player</a>. To convert single values by hand, use the <a href="/tools/midi-tick-calculator/">MIDI tick calculator</a>. If a file plays at the wrong speed only after importing it into a DAW, the problem is usually the import, not the file; see <a href="/midi-troubleshooting/#wrong-tempo">MIDI imports at the wrong tempo</a>. The code is the tested module <a href="/assets/tools/tempo-change-core.mjs">tempo-change-core.mjs</a>.</p>`,
};
