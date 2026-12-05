const table = (id, caption, heads, body) => `<div class="table-scroll" id="${id}-wrap" role="region" aria-labelledby="${id}-cap" tabindex="0" hidden><table class="cv-table"><caption id="${id}-cap">${caption}</caption><thead><tr>${heads.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody id="${id}">${body}</tbody></table></div>`;
const drop = (k, label) => `<div class="cv-drop" id="cmp-${k}-drop"><label for="cmp-${k}-file">${label}</label><input id="cmp-${k}-file" type="file" accept=".mid,.midi,.kar,.rmi,audio/midi,audio/x-midi"><p id="cmp-${k}-name">No file yet</p></div>`;

export default {
  path: '/tools/midi-compare/',
  kind: 'tool',
  order: 60,
  title: 'Compare MIDI files online: find what changed',
  description: 'Compare two MIDI files in your browser: added, removed and moved notes, length and velocity changes, tempo, programs and controllers. Export the differences as CSV.',
  updated: '2026-12-05',
  card: { rank: 25, name: 'MIDI compare', summary: 'See exactly which notes, tempos, programs and controllers differ between two MIDI files.' },
  related: ['/tools/midi-file-analyzer/', '/tools/midi-player/', '/tools/midi-tempo-changer/', '/midi-test-files/', '/midi-files/', '/tools/midi-cleanup/'],
  scripts: ['/assets/tools/midi-compare.mjs'],
  styles: ['/assets/tools/converters.css'],
  content: `<h1>Compare two MIDI files</h1>
<p>Open an original and an edited MIDI file to see what changed: notes added, removed or moved, lengths and velocities, and differences in tempo, time and key signatures, instruments and controllers. Both files are read on your device and never uploaded.</p>
<section class="tool cv" id="cmp" aria-labelledby="cmp-heading">
<h2 id="cmp-heading" class="visually-hidden">Compare</h2>
<div class="cv-row cmp-files">${drop('a', 'File A (original)')}${drop('b', 'File B (changed)')}</div>
<div class="cv-buttons"><button type="button" id="cmp-sample">Compare the sample pair</button><button type="button" id="cmp-swap">Swap A and B</button></div>
<div class="cv-row">
<div><label for="cmp-basis">Compare positions in</label><select id="cmp-basis"><option value="auto" selected>Beats (or seconds for SMPTE files)</option><option value="beats">Beats</option><option value="seconds">Seconds</option></select></div>
<div><label for="cmp-tolerance">Timing tolerance</label><select id="cmp-tolerance"><option value="0">Exact</option><option value="" selected>Small (1/32 beat or 15 ms)</option><option value="0.125">Loose (1/8 beat)</option></select></div>
</div>
<p id="cmp-status" role="status" aria-live="polite">Choose two MIDI files to compare.</p>
<p id="cmp-error" class="cv-error" role="alert"></p>
<div id="cmp-report" class="cv-report" hidden>
<h3>Result</h3>
<dl id="cmp-facts"></dl>
${table('cmp-meta', 'Header, tempo and instrument differences', ['What', 'File A', 'File B'], '')}
${table('cmp-notes', 'Note differences, earliest first', ['Change', 'Channel', 'Note', 'In A', 'In B', 'Details'], '')}
<p id="cmp-more"></p>
${table('cmp-cc', 'Controller messages per channel', ['Channel', 'Controller', 'Count in A', 'Count in B'], '')}
<div class="cv-buttons"><button type="button" id="cmp-csv">Download the differences as CSV</button></div>
</div>
<noscript><p>The comparison needs JavaScript, which runs only in your browser.</p></noscript>
</section>
<h2 id="how">How the comparison works</h2>
<p>Both files are parsed into notes with start times and lengths. Each note in file A is then paired with the nearest note of the <strong>same channel and key</strong> in file B, within one beat (or half a second). Paired notes are compared:</p>
<ul>
<li><strong>Moved</strong>: the start differs by more than the tolerance.</li>
<li><strong>Length</strong>: the note is held longer or shorter.</li>
<li><strong>Velocity</strong>: it is played louder or softer.</li>
</ul>
<p>Notes left without a partner are <strong>removed</strong> (only in A) or <strong>added</strong> (only in B). A note moved by more than the window shows up as one removed and one added note. A note moved to another channel or key does too, because it is a different note to a synth.</p>
<h2 id="beats-or-seconds">Beats or seconds?</h2>
<p>By default, positions are compared in <strong>beats</strong>. Re-saving a file at another resolution (480 vs 960 PPQ) or changing its tempo then does not mark every note as moved: the notes are still on the same beats, and the tempo change is listed once, under header and tempo differences. Choose <strong>seconds</strong> to compare what you actually hear, for example when checking a file against an audio recording. Files with SMPTE time have no beats, so they are always compared in seconds.</p>
<p>The tolerance absorbs tiny timing differences, such as a note nudged by a few ticks while editing. Choose <em>Exact</em> to report every difference, however small, or <em>Loose</em> to ignore anything under a 32nd note.</p>
<h2 id="also">What else is compared</h2>
<ul>
<li>Format, number of tracks, time division, track names and length.</li>
<li>Every tempo, time signature and key signature, with its position.</li>
<li>Program changes per channel, with General MIDI instrument names.</li>
<li>How many messages each controller sends per channel (for example sustain pedal CC 64 or volume CC 7), pitch bend and System Exclusive.</li>
</ul>
<h2 id="sample">The sample pair</h2>
<p><a href="/downloads/compare-original.mid" download>compare-original.mid</a> and <a href="/downloads/compare-edited.mid" download>compare-edited.mid</a> differ in exactly these ways: the tempo goes from 120 to 126 BPM; E4 is played softer; F4 starts an eighth note later; A4 is removed; D5 is added at the end; the last bass note is shortened; the bass instrument changes from program 32 to 33; and a sustain pedal press is added. Use them to check this tool, or your own diff code. Both are described on the <a href="/midi-test-files/#compare-original">MIDI test files</a> page.</p>
<h2 id="uses">When to use it</h2>
<ul>
<li>Check what an export, import or conversion changed, for example after a round trip through a DAW or notation program.</li>
<li>Review edits before replacing a file.</li>
<li>Test your own MIDI writer against a known-good file.</li>
<li>Compare two arrangements or takes of the same part.</li>
</ul>
<p>To look inside one file, use the <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a>; to hear either one, the <a href="/tools/midi-player/">MIDI player</a>. The comparison code is the tested module <a href="/assets/tools/compare-core.mjs">compare-core.mjs</a>.</p>`,
};
