const options = (list, chosen) => list.map((v) => `<option value="${v}"${v === chosen ? ' selected' : ''}>${v}</option>`).join('');

export default {
  path: '/tools/printable-piano-roll/',
  kind: 'tool',
  order: 62,
  title: 'Printable piano roll from MIDI: PDF, PNG or SVG',
  description: 'Turn a MIDI file into piano roll pages you can print or save as PDF, PNG or SVG, with bar numbers and note names. Free, in your browser, with no upload.',
  updated: '2026-12-25',
  card: { rank: 30, name: 'Printable piano roll', summary: 'Lay a MIDI file out as piano roll pages with bar numbers and note names, then print it or save PNG and SVG.' },
  features: ['Pages with rows of bars, like sheet music', 'Print or save as PDF', 'PNG and SVG download', 'Note names, colours per part, black and white', 'Files never leave the device'],
  related: ['/tools/midi-player/', '/tools/midi-to-musicxml/', '/tools/midi-track-splitter/', '/tools/midi-transposer/', '/tools/midi-note/'],
  scripts: ['/assets/tools/printable-piano-roll.mjs'],
  styles: ['/assets/tools/converters.css', '/assets/tools/printable-piano-roll.css'],
  content: `<h1>Printable piano roll from a MIDI file</h1>
<p>Open a MIDI file to get its piano roll as pages: a few bars per row, with bar numbers, a keyboard down the side and note names on the notes. Print the pages, save them as PDF, or download them as PNG or SVG images. Nothing is uploaded.</p>
<section class="tool cv" id="ppr" aria-labelledby="ppr-heading">
<h2 id="ppr-heading" class="visually-hidden">Piano roll pages</h2>
<div class="cv-drop" id="ppr-drop">
<label for="ppr-file">Choose a MIDI file (.mid, .midi, .kar or .rmi)</label>
<input id="ppr-file" type="file" accept=".mid,.midi,.kar,.rmi,audio/midi,audio/x-midi">
<p>Or see how it looks with a public-domain piece:</p>
<button type="button" id="ppr-sample">Load the Bach prelude</button>
</div>
<p id="ppr-status" role="status" aria-live="polite"></p>
<p id="ppr-error" class="cv-error" role="alert"></p>
<div id="ppr-notice" class="file-notice" role="status" hidden></div>
<div id="ppr-options" hidden>
<div id="ppr-pattern-box" hidden><label for="ppr-pattern">This format 2 file holds separate patterns</label><select id="ppr-pattern"></select></div>
<div class="cv-row">
<div><label for="ppr-bars">Bars per row</label><select id="ppr-bars">${options([1, 2, 4, 8, 16], 4)}</select></div>
<div><label for="ppr-rows">Rows per page</label><select id="ppr-rows">${options([1, 2, 3, 4, 5], 3)}</select></div>
<div><label for="ppr-orientation">Page</label><select id="ppr-orientation"><option value="landscape">Landscape</option><option value="portrait">Portrait</option></select></div>
</div>
<div class="cv-row">
<div><label for="ppr-from" id="ppr-from-label">From bar</label><input id="ppr-from" type="number" inputmode="numeric" min="0" step="any"></div>
<div><label for="ppr-to" id="ppr-to-label">To bar</label><input id="ppr-to" type="number" inputmode="numeric" min="1" step="any"></div>
</div>
<div class="cv-row">
<label class="cv-check"><input id="ppr-names" type="checkbox" checked> Note names</label>
<label class="cv-check"><input id="ppr-colour" type="checkbox" checked> A colour for each part</label>
<label class="cv-check"><input id="ppr-drums" type="checkbox"> Drums (channel 10)</label>
</div>
<div id="ppr-limit" class="file-notice ppr-limit" role="status" hidden></div>
<div id="ppr-sheet">
<div class="ppr-pager"><button type="button" id="ppr-prev">Previous page</button><button type="button" id="ppr-next">Next page</button><span id="ppr-page" aria-live="polite"></span></div>
<div id="ppr-preview" class="ppr-preview" role="region" aria-label="Page preview" tabindex="0"></div>
<div class="cv-buttons"><button type="button" id="ppr-print">Print or save as PDF</button><button type="button" id="ppr-png">Download this page as PNG</button><button type="button" id="ppr-svg">Download this page as SVG</button><button type="button" id="ppr-zip">Download all pages (SVG, ZIP)</button></div>
<p id="ppr-saving" role="status" aria-live="polite"></p>
</div>
</div>
<noscript><p>This tool needs JavaScript, which runs only in your browser.</p></noscript>
</section>
<h2 id="how-to">How to print a piano roll</h2>
<ol>
<li>Choose a MIDI file, or load the example.</li>
<li>Set <strong>Bars per row</strong>. Use 1 or 2 for fast music, and 8 or 16 to see the shape of a whole song.</li>
<li>Press <strong>Print or save as PDF</strong>. To get a PDF, choose <em>Save as PDF</em> as the printer in your browser’s print window.</li>
</ol>
<h2 id="read">How to read the page</h2>
<ul>
<li><strong>Left to right is time.</strong> Heavy vertical lines are bars, with the bar number above. Light lines are beats.</li>
<li><strong>Bottom to top is pitch.</strong> The strip at the left is a piano keyboard on its side, and each C is labelled. Middle C is C4.</li>
<li><strong>Length is duration.</strong> A note is as long as the key is held. The sustain pedal is not drawn.</li>
<li><strong>Each row has its own range.</strong> A row shows only the keys it needs, so notes stay large. Check the C label when you move to the next row.</li>
</ul>
<h2 id="format">PNG, SVG or PDF?</h2>
<figure><table>
<thead><tr><th>Format</th><th>Best for</th><th>Details</th></tr></thead>
<tbody>
<tr><td>PDF, through Print</td><td>Paper, or a tablet on the music stand</td><td>Up to 100 pages in one file</td></tr>
<tr><td>PNG</td><td>Slides, documents and messages</td><td>One page, 2240 × 1584 pixels in landscape</td></tr>
<tr><td>SVG</td><td>Editing in a drawing program, or any size of print</td><td>One page, or up to 500 pages in a ZIP file</td></tr>
</tbody></table></figure>
<h2 id="tips">Tips</h2>
<ul>
<li><strong>One hand or one instrument:</strong> save that track as its own file with the <a href="/tools/midi-track-splitter/">MIDI track splitter</a>, then open it here.</li>
<li><strong>Part of a song:</strong> set <strong>From bar</strong> and <strong>To bar</strong>. A file on SMPTE time has no bars, so you choose seconds instead.</li>
<li><strong>Very long files:</strong> more than 100 pages cannot be printed at once, and more than 500 cannot go in one ZIP. The page says so and suggests a range. Nothing is cut off without a message.</li>
<li><strong>Another key:</strong> use the <a href="/tools/midi-transposer/">MIDI transposer</a> first.</li>
<li><strong>Names missing on some notes:</strong> a name is printed only where it fits. Choose fewer bars per row.</li>
<li><strong>Bars in the wrong place:</strong> the bar lines follow the time signatures in the file, or 4/4 if it has none. The <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a> shows what is stored.</li>
<li><strong>Playing along:</strong> the <a href="/tools/midi-player/">MIDI player</a> shows the same notes as a moving piano roll or as falling notes, with sound.</li>
<li><strong>Sheet music instead:</strong> the <a href="/tools/midi-to-musicxml/">MIDI to MusicXML converter</a> makes a file for notation programs.</li>
</ul>`,
};
