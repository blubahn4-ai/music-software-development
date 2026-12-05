import samples from '../musicxml-samples.mjs';

export default {
  path: '/tools/musicxml-to-midi/',
  kind: 'tool',
  order: 54,
  title: 'MusicXML to MIDI converter: .musicxml and .mxl',
  description: 'Convert MusicXML or compressed .mxl scores to a MIDI file in your browser. Follows repeats and endings, ties, voices, transposing instruments, tempo and dynamics.',
  updated: '2026-12-04',
  card: { rank: 19, name: 'MusicXML to MIDI converter', summary: 'Turn a .musicxml or .mxl score into a playable MIDI file, with repeats, ties, tempo and instruments.' },
  related: ['/tools/midi-to-musicxml/', '/musicxml-basics/', '/tools/musicxml-validator/', '/tools/midi-player/', '/tools/midi-file-analyzer/', '/midi-files/'],
  scripts: ['/assets/tools/musicxml-to-midi.mjs'],
  styles: ['/assets/tools/converters.css'],
  content: `<h1>MusicXML to MIDI converter</h1>
<p>Open a MusicXML score (<code>.musicxml</code>, <code>.xml</code> or compressed <code>.mxl</code>) exported from MuseScore, Finale, Sibelius, Dorico or a scanning app, and download it as a Standard MIDI File. The score is read and converted on your device; nothing is uploaded.</p>
<section class="tool cv" id="x2m" aria-labelledby="x2m-heading">
<h2 id="x2m-heading" class="visually-hidden">Converter</h2>
<div class="cv-drop" id="x2m-drop">
<label for="x2m-file">Choose a MusicXML file</label>
<input id="x2m-file" type="file" accept=".musicxml,.xml,.mxl,application/vnd.recordare.musicxml+xml,application/vnd.recordare.musicxml">
<p>Or drag a file onto this box, or try a sample:</p>
<div class="cv-row"><div><label for="x2m-sample-file">Sample</label><select id="x2m-sample-file">${samples.map((s) => `<option value="/downloads/${s.file}"${s.file === 'two-parts-repeat.musicxml' ? ' selected' : ''}>${s.title} (${s.file})</option>`).join('')}</select></div><button type="button" id="x2m-sample">Convert the sample</button></div>
</div>
<label class="cv-check"><input id="x2m-repeats" type="checkbox" checked> Play repeats and first/second endings</label>
<p id="x2m-status" role="status" aria-live="polite"></p>
<p id="x2m-error" class="cv-error" role="alert"></p>
<div id="x2m-report" class="cv-report" hidden>
<h3>Result</h3>
<dl id="x2m-facts"></dl>
<div class="table-scroll" role="region" aria-labelledby="x2m-parts-cap" tabindex="0"><table class="cv-table"><caption id="x2m-parts-cap">One MIDI track per part</caption><thead><tr><th scope="col">Part</th><th scope="col">Channel</th><th scope="col">Instrument</th><th scope="col">Notes</th></tr></thead><tbody id="x2m-parts"></tbody></table></div>
<ul id="x2m-warnings" class="cv-warnings"></ul>
<div class="cv-buttons"><button type="button" id="x2m-download">Download .mid</button></div>
<p>Listen to the result in the <a href="/tools/midi-player/">MIDI player</a> or check every event in the <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a>.</p>
</div>
<noscript><p>The converter needs JavaScript, which runs only in your browser.</p></noscript>
</section>
<h2 id="what">What the converter reads</h2>
<p>MusicXML describes notation, and part of it describes sound. This converter follows the parts that decide what you hear, as the <a href="https://www.w3.org/2021/06/musicxml40/tutorial/midi-compatible-part/">MusicXML tutorial’s MIDI-compatible subset</a> describes:</p>
<ul>
<li><strong>Timing.</strong> <code>&lt;divisions&gt;</code> and each note’s <code>&lt;duration&gt;</code> become ticks at 480 per quarter note. <code>&lt;chord/&gt;</code> notes start with the previous note; <code>&lt;backup&gt;</code> and <code>&lt;forward&gt;</code> move the position for second voices.</li>
<li><strong>Pitch.</strong> Step, alter and octave give the MIDI note (C4 = 60). A part’s <code>&lt;transpose&gt;</code> element is applied, so a B♭ clarinet part written in D sounds in C, as it should.</li>
<li><strong>Ties.</strong> A note with <code>&lt;tie type="stop"/&gt;</code> extends the note it is tied from instead of sounding again.</li>
<li><strong>Repeats.</strong> Forward and backward repeat barlines, <code>times</code> counts and numbered endings (1st and 2nd time bars) are played in order. D.C., D.S. and coda jumps are not followed; the converter tells you when a score has them.</li>
<li><strong>Tempo and dynamics.</strong> <code>&lt;sound tempo&gt;</code> becomes Set Tempo events. Dynamics marks (pp to ff) and <code>dynamics</code> attributes set note velocities.</li>
<li><strong>Instruments.</strong> Each part becomes a track named after the part, with its <code>&lt;midi-channel&gt;</code>, <code>&lt;midi-program&gt;</code>, volume and pan. Percussion parts use their <code>&lt;midi-unpitched&gt;</code> drum numbers on channel 10.</li>
<li><strong>Compressed files.</strong> A <code>.mxl</code> file is a ZIP archive; the converter opens <code>META-INF/container.xml</code> to find the score inside.</li>
</ul>
<p>Grace notes are left out because they have no written duration, and ornaments such as trills are not expanded. Partwise files are supported, which is what every current notation program exports; a timewise file has to be re-exported first. If a score will not convert or open, check it with the <a href="/tools/musicxml-validator/">MusicXML validator</a>, which lists each schema error by line and column.</p>
<h2 id="numbers">Program and channel numbers</h2>
<p>MusicXML counts MIDI programs and drum notes from 1, as instrument lists do, while the MIDI file stores them from 0. <code>&lt;midi-program&gt;1&lt;/midi-program&gt;</code> becomes program 0, Acoustic Grand Piano. Parts without a channel get the next free one, skipping channel 10 unless the part is percussion. The same off-by-one appears in MIDI channel numbers; see <a href="/tools/midi-file-analyzer/#channels">why channel numbers look off by one</a>.</p>
<h2 id="samples">Sample scores</h2>
<p>Each sample above is a small hand-written score that tests one feature, from a single whole note to repeats with endings, a transposing clarinet and an unpitched drum part. They are explained, with download links, in <a href="/musicxml-basics/#samples">MusicXML basics</a>. To go from MIDI to a score instead, use the <a href="/tools/midi-to-musicxml/">MIDI to MusicXML converter</a>. The conversion code is a tested module, <a href="/assets/tools/musicxml-to-midi-core.mjs">musicxml-to-midi-core.mjs</a>.</p>`,
};
