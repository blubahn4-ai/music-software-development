import samples from '../measure-check-samples.mjs';

export default {
  path: '/tools/musicxml-measure-checker/',
  kind: 'tool',
  order: 56,
  title: 'MusicXML measure duration checker',
  description: 'Find MusicXML measures that are too long or too short for their time signature. Reports the part, measure and voice and the exact difference. Runs in your browser.',
  updated: '2026-12-04',
  card: { rank: 21, name: 'MusicXML measure checker', summary: 'Find measures whose notes do not add up to the time signature, by part, measure and voice.' },
  related: ['/tools/musicxml-validator/', '/musicxml-basics/', '/tools/musicxml-to-midi/', '/tools/midi-to-musicxml/', '/tools/midi-file-analyzer/'],
  scripts: ['/assets/tools/musicxml-measure-checker.mjs'],
  styles: ['/assets/tools/converters.css'],
  content: `<h1>MusicXML measure duration checker</h1>
<p>When a MusicXML file imports with extra rests, notes pushed into the next bar or measures marked as too long, the cause is usually a measure whose durations do not add up to its time signature. Open the file here to find every such measure. The checker reports the part, the measure and the voice, what length the time signature expects, what the file contains, and how far over or under it is. It only reads the file: nothing is changed and nothing is uploaded.</p>
<section class="tool cv" id="mxc" aria-labelledby="mxc-heading">
<h2 id="mxc-heading" class="visually-hidden">Checker</h2>
<div class="cv-drop" id="mxc-drop">
<label for="mxc-file">Choose a MusicXML file (.musicxml or .xml, uncompressed, up to 10 MB)</label>
<input id="mxc-file" type="file" accept=".musicxml,.xml,application/vnd.recordare.musicxml+xml,text/xml,application/xml">
<p>Or drag a file onto this box, or try a sample:</p>
<div class="cv-row"><div><label for="mxc-sample-file">Sample</label><select id="mxc-sample-file">${samples.map((s) => `<option value="/downloads/${s.file}"${s.file.includes('wrong') ? ' selected' : ''}>${s.title}</option>`).join('')}</select></div><button type="button" id="mxc-sample">Check the sample</button></div>
</div>
<p id="mxc-status" role="status" aria-live="polite"></p>
<p id="mxc-error" class="cv-error" role="alert"></p>
<div id="mxc-report" class="cv-report" hidden>
<h3>Result</h3>
<dl id="mxc-facts"></dl>
<div class="table-scroll" id="mxc-table" role="region" aria-labelledby="mxc-cap" tabindex="0"><table class="cv-table"><caption id="mxc-cap">Measures that do not match their time signature</caption>
<thead><tr><th scope="col">Status</th><th scope="col">Part</th><th scope="col">Measure</th><th scope="col">Voice</th><th scope="col">Expected</th><th scope="col">Found</th><th scope="col">Difference</th><th scope="col">Details</th></tr></thead>
<tbody id="mxc-rows"></tbody></table></div>
<ul id="mxc-notes" class="cv-warnings"></ul>
</div>
<noscript><p>The checker needs JavaScript, which runs only in your browser.</p></noscript>
</section>
<h2 id="how">How the checker measures a bar</h2>
<p>MusicXML gives each note a <code>&lt;duration&gt;</code> in <em>divisions</em>, the number of units per quarter note set in <code>&lt;attributes&gt;</code>. The checker reads each measure the way notation programs do, with a cursor that starts at the barline:</p>
<ul>
<li>Each note or rest moves the cursor forward by its duration. A note with <code>&lt;chord/&gt;</code> starts with the previous note and does not move it.</li>
<li>Grace notes take no time.</li>
<li><code>&lt;backup&gt;</code> moves the cursor back, so a second voice or a second staff can start again from the barline; <code>&lt;forward&gt;</code> moves it ahead without a rest.</li>
<li>The measure’s length is the furthest point the cursor reaches. It is compared with the current time signature: 4/4 is 4 quarter notes, 6/8 is 3, and compound signatures such as 3+2/8 are added up.</li>
</ul>
<p>All arithmetic uses exact fractions, so triplets and unusual divisions never cause rounding errors. Lengths are reported in quarter notes, and differences also as note values, such as “an eighth note too long”.</p>
<h2 id="results">Reading the results</h2>
<ul>
<li><strong>Error: too long.</strong> The notes in the measure add up to more than the time signature allows. Notation programs either stretch the bar or move the extra notes into the next one, which shifts everything after it. Look at the last note listed for the measure; a wrong <code>&lt;duration&gt;</code> or a missing <code>&lt;chord/&gt;</code> is the usual cause.</li>
<li><strong>Check: too short.</strong> The measure holds less than its time signature. Programs fill the gap with rests. That is wrong in the middle of a piece, but normal for a pickup (anacrusis) and for the last bar that completes it.</li>
<li><strong>Check: a voice stops early.</strong> One voice ends before the others. Many programs show the gap as an extra or invisible rest; if the voice should continue, a note or rest is missing.</li>
<li><strong>OK: pickup measure.</strong> A short first measure marked <code>implicit="yes"</code> is a correctly written pickup. If your pickup is not marked, the checker suggests adding it.</li>
</ul>
<p>Measure numbers are the ones written in the file. When a file numbers measures unusually (for example two measures called 1), the table also gives the measure’s position in the part.</p>
<h2 id="samples">Sample files</h2>
<ul>${samples.map((s) => `<li><a href="/downloads/${s.file}" download>${s.file}</a>: ${s.description.replace(/</g, '&lt;')}</li>`).join('')}</ul>
<h2 id="limits">What it does not check</h2>
<p>This is a timing check, not a full validation. It does not compare the file with the MusicXML schema, check pitches, beams or ties, or follow repeats. For a full check against the MusicXML 4.0 schema, including compressed <code>.mxl</code> files, use the <a href="/tools/musicxml-validator/">MusicXML validator</a>. This checker reads uncompressed partwise files; a compressed <code>.mxl</code> file has to be exported uncompressed first. Measures in unmetered (senza-misura) time are listed but not measured. To learn the elements involved, see <a href="/musicxml-basics/#divisions">divisions and duration math</a> and <a href="/musicxml-basics/#voices">voices with backup and forward</a> in MusicXML basics. To hear a file, convert it with the <a href="/tools/musicxml-to-midi/">MusicXML to MIDI converter</a>. The checking code is the tested module <a href="/assets/tools/measure-check-core.mjs">measure-check-core.mjs</a>.</p>`,
};
