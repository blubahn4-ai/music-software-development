const field = (id, label, attrs, value) => `<div id="${id}-row"><label for="${id}">${label}</label><input id="${id}" type="number" ${attrs} value="${value}" inputmode="numeric"></div>`;
const range = (id, label, value) => `<div><label for="${id}">${label} <output for="${id}">${value}%</output></label><input id="${id}" type="range" min="0" max="100" step="5" value="${value}"></div>`;

export default {
  path: '/tools/midi-cleanup/',
  kind: 'tool',
  order: 61,
  title: 'MIDI cleanup: remove drums, velocity and quantize',
  description: 'Clean up a MIDI file in your browser: remove the drums or any channel, even out or scale velocities, and quantize timing, then compare before and after and download.',
  updated: '2026-12-05',
  card: { rank: 26, name: 'MIDI cleanup', summary: 'Remove drums, fix velocities and quantize a MIDI file, with a before-and-after comparison.' },
  related: ['/tools/midi-compare/', '/tools/midi-track-splitter/', '/tools/midi-player/', '/tools/midi-file-analyzer/', '/tools/midi-tempo-changer/', '/tools/midi-transposer/'],
  scripts: ['/assets/tools/midi-cleanup.mjs'],
  styles: ['/assets/tools/converters.css'],
  content: `<h1>MIDI cleanup</h1>
<p>Fix the three things most played-in or downloaded MIDI files need: take out the drums (or any other channel), even out the velocities, and pull the timing onto the beat. You see exactly which notes changed before you download the cleaned file. Everything happens on your device; the file is never uploaded.</p>
<section class="tool cv" id="mcl" aria-labelledby="mcl-heading">
<h2 id="mcl-heading" class="visually-hidden">Cleanup</h2>
<div class="cv-drop" id="mcl-drop">
<label for="mcl-file">Choose a MIDI file (.mid or .midi)</label>
<input id="mcl-file" type="file" accept=".mid,.midi,.kar,.rmi,audio/midi,audio/x-midi">
<p>Or drag a file onto this box, or <button type="button" id="mcl-sample">load the played-in sample</button></p>
</div>
<p id="mcl-status" role="status" aria-live="polite">Choose a MIDI file to clean up.</p>
<p id="mcl-error" class="cv-error" role="alert"></p>
<div id="mcl-options" hidden>
<fieldset><legend>1. Remove channels</legend><ul id="mcl-channels" class="cv-list"></ul></fieldset>
<fieldset><legend>2. Velocity</legend>
<div class="cv-row">
<div><label for="mcl-vel-mode">Change velocities</label><select id="mcl-vel-mode">
<option value="keep">Keep as they are</option>
<option value="compress" selected>Even out (move toward a target)</option>
<option value="scale">Scale by a percentage</option>
<option value="set">Set every note to one value</option>
<option value="range">Fit into a range</option>
</select></div>
${field('mcl-vel-target', 'Target velocity', 'min="1" max="127" step="1"', 90)}
${field('mcl-vel-amount', 'How much (%)', 'min="0" max="100" step="5"', 50)}
${field('mcl-vel-percent', 'Scale (%)', 'min="1" max="400" step="1"', 80)}
${field('mcl-vel-value', 'Velocity', 'min="1" max="127" step="1"', 100)}
<div id="mcl-vel-range-row"><label for="mcl-vel-min">Range</label><input id="mcl-vel-min" type="number" min="1" max="127" step="1" value="40" inputmode="numeric" aria-label="Lowest velocity"> <label for="mcl-vel-max" class="visually-hidden">Highest velocity</label><input id="mcl-vel-max" type="number" min="1" max="127" step="1" value="110" inputmode="numeric"></div>
</div></fieldset>
<fieldset><legend>3. Quantize</legend>
<label class="cv-check"><input id="mcl-q-on" type="checkbox" checked> Quantize note timing</label>
<div id="mcl-q-options" class="cv-row">
<div><label for="mcl-q-grid">Grid</label><select id="mcl-q-grid"><option value="1/4">Quarter notes</option><option value="1/8" selected>Eighth notes</option><option value="1/8T">Eighth-note triplets</option><option value="1/16">Sixteenth notes</option><option value="1/16T">Sixteenth-note triplets</option><option value="1/32">32nd notes</option></select></div>
${range('mcl-q-strength', 'Strength', 100)}
${range('mcl-q-swing', 'Swing', 0)}
<div><label for="mcl-q-ends">Note ends</label><select id="mcl-q-ends"><option value="keep-length" selected>Keep each note’s length</option><option value="quantize">Quantize ends too</option><option value="keep">Leave ends where they are</option></select></div>
<label class="cv-check"><input id="mcl-q-drums" type="checkbox" checked> Leave drums (channel 10) unquantized</label>
</div></fieldset>
<div class="cv-buttons"><button type="button" id="mcl-run">Clean up</button></div>
</div>
<div id="mcl-report" class="cv-report" hidden>
<h3>Before and after</h3>
<dl id="mcl-facts"></dl>
<div class="table-scroll" id="mcl-diff-wrap" role="region" aria-labelledby="mcl-diff-cap" tabindex="0" hidden><table class="cv-table"><caption id="mcl-diff-cap">What changed, earliest first</caption><thead><tr><th scope="col">Change</th><th scope="col">Channel</th><th scope="col">Note</th><th scope="col">Before</th><th scope="col">After</th><th scope="col">Details</th></tr></thead><tbody id="mcl-diff"></tbody></table></div>
<p id="mcl-more"></p>
<div class="cv-buttons"><button type="button" id="mcl-download">Download the cleaned MIDI file</button></div>
</div>
<noscript><p>The cleanup tool needs JavaScript, which runs only in your browser.</p></noscript>
</section>
<h2 id="remove-drums">Remove drums from a MIDI file</h2>
<p>In General MIDI, drums are on <strong>channel 10</strong>, and each note number picks a drum sound rather than a pitch. Removing channel 10 therefore deletes the whole drum kit and leaves the melody, chords and bass. That is useful for a backing track to play drums along with, for notation, where drums would appear as random pitches, or before converting to sheet music. The cleanup tool ticks channel 10 by default when the file has one. Untick it to keep the drums, or tick any other channel to remove that instrument instead. Program changes and controllers on removed channels go too, so nothing is left behind. To keep every part but in separate files, use the <a href="/tools/midi-track-splitter/">MIDI track splitter</a>.</p>
<p>This removes drums from a <em>MIDI file</em>, where the drums are separate note data. A recording (MP3 or WAV) has every instrument mixed into one waveform, so taking its drums out needs an audio stem-separation tool instead.</p>
<h2 id="velocity">Change MIDI velocity</h2>
<p>Velocity (1–127) is how hard each note was played, and most synths use it for loudness and tone. Played-in files often have a few notes much louder or softer than the rest. The options:</p>
<ul>
<li><strong>Even out</strong> (normalize) moves every velocity toward a target by a percentage: 50% halves each note’s distance from the target, keeping some expression, while 100% sets them all to the target.</li>
<li><strong>Scale</strong> multiplies every velocity (80% makes the part quieter, 120% louder), keeping the relative dynamics.</li>
<li><strong>Set</strong> gives every note the same velocity, the usual choice for drum machines and step sequences.</li>
<li><strong>Fit into a range</strong> maps the full range 1–127 onto, say, 40–110, so nothing is inaudible or harsh.</li>
</ul>
<p>Velocities are kept between 1 and 127. A velocity of 0 would turn a Note On into a Note Off, so the tool never writes it.</p>
<h2 id="quantize">Quantize a MIDI file</h2>
<p>Quantizing moves each note’s start toward the nearest line of a rhythmic grid. <strong>Strength</strong> sets how far: 100% snaps exactly onto the grid, 50% halves the timing error and keeps some human feel. <strong>Swing</strong> delays every second grid line, for a shuffled feel; 100% places the off-beat two thirds of the way through the beat, like a triplet. Choose triplet grids for music in triplets, otherwise notes are pulled to the wrong positions. By default each note keeps its length, so a note moved earlier also ends earlier; choose <em>Quantize ends too</em> to snap the ends to the grid as well. Drums are left alone by default because their timing is often intentional. Every note’s Note Off moves with its Note On, so quantizing never leaves a note hanging.</p>
<h2 id="check">Check the result</h2>
<p>The before-and-after table uses the same engine as <a href="/tools/midi-compare/">MIDI compare</a>, with no timing tolerance, so every moved note and changed velocity is listed. After downloading, play the file in the <a href="/tools/midi-player/">online MIDI player</a>, or open it in the <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a>, whose stuck-note check confirms that every note still ends. The <a href="/midi-test-files/#cleanup-sample">played-in sample</a> has timing up to 31 ticks off the grid, velocities from 38 to 122 and a drum part, so it shows all three operations. The code is the tested module <a href="/assets/tools/cleanup-core.mjs">cleanup-core.mjs</a>.</p>`,
};
