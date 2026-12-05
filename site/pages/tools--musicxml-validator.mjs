import samples from '../validator-samples.mjs';
import scores from '../musicxml-samples.mjs';

// Results of the one-time comparison with libxml2 (lxml 6.1.3), December 5, 2026. See docs/GROWTH-SPRINT-4-2026-12-05.md.
const VERIFIED = { real: 265, realAgree: 264, mutants: 533, mutantsAgree: 529, mutantsLines: 396, malformed: 60, malformedLines: 53 };

export default {
  path: '/tools/musicxml-validator/',
  kind: 'tool',
  order: 55,
  title: 'MusicXML validator: check a file for errors',
  description: 'Validate MusicXML (.musicxml, .xml or .mxl) against the official MusicXML 4.0 schema in your browser. Errors by line and column, with how to fix them. No upload.',
  updated: '2026-12-05',
  card: { rank: 27, name: 'MusicXML validator', summary: 'Check a .musicxml or .mxl file against the official 4.0 schema, with each error by line and column.' },
  related: ['/musicxml-basics/', '/tools/musicxml-measure-checker/', '/tools/musicxml-to-midi/', '/tools/midi-to-musicxml/'],
  scripts: ['/assets/tools/musicxml-validator.mjs'],
  styles: ['/assets/tools/converters.css'],
  content: `<h1>MusicXML validator</h1>
<p>When MuseScore, Finale, Sibelius or Dorico says a file is “not a valid MusicXML file”, or imports it with parts or notes missing, the file usually breaks one of MusicXML’s rules. Open it here to see every problem with its line and column, in plain words and with the fix. The validator checks the file against the official <strong>MusicXML 4.0 schema</strong>, which also covers older files: <a href="https://www.musicxml.com/for-developers/">valid MusicXML 1.0 to 3.1 files are also valid 4.0 files</a>. It reads compressed <code>.mxl</code> files, and summarizes what the score contains. It runs entirely in your browser: the file is not uploaded.</p>
<section class="tool cv" id="mxv" aria-labelledby="mxv-heading">
<h2 id="mxv-heading" class="visually-hidden">Validator</h2>
<div class="cv-drop" id="mxv-drop">
<label for="mxv-file">Choose a MusicXML file (.musicxml, .xml or compressed .mxl, up to 20 MB)</label>
<input id="mxv-file" type="file" accept=".musicxml,.xml,.mxl,application/vnd.recordare.musicxml+xml,application/vnd.recordare.musicxml,text/xml,application/xml">
<p>Or drag a file onto this box, or try a sample:</p>
<div class="cv-row"><div><label for="mxv-sample-file">Sample</label><select id="mxv-sample-file">${samples.map((s) => `<option value="/downloads/${s.file}"${s.file.includes('common') ? ' selected' : ''}>${s.title}</option>`).join('')}${scores.filter((s) => /two-parts|\.mxl$/.test(s.file)).map((s) => `<option value="/downloads/${s.file}">Valid: ${s.title}</option>`).join('')}</select></div><button type="button" id="mxv-sample">Check the sample</button></div>
<details class="mxv-paste"><summary>Paste MusicXML text instead</summary>
<label for="mxv-text">MusicXML text</label>
<textarea id="mxv-text" rows="8" spellcheck="false" autocomplete="off" placeholder="&lt;?xml version=&quot;1.0&quot; encoding=&quot;UTF-8&quot;?&gt;&#10;&lt;score-partwise version=&quot;4.0&quot;&gt;…"></textarea>
<div class="calc-actions"><button type="button" id="mxv-check-text">Check the text</button></div>
</details>
</div>
<p id="mxv-status" role="status" aria-live="polite"></p>
<p id="mxv-error" class="cv-error" role="alert"></p>
<div id="mxv-report" class="cv-report" hidden>
<h3>Result</h3>
<p id="mxv-verdict" class="mxv-verdict"></p>
<dl id="mxv-facts"></dl>
<div id="mxv-errors-wrap"><h4 id="mxv-errors-cap">Schema errors</h4><ol id="mxv-errors" class="mxv-errors"></ol></div>
<div id="mxv-checks-wrap"><h4>Beyond the schema</h4><ul id="mxv-checks" class="mxv-checks"></ul></div>
<div class="table-scroll" id="mxv-parts-wrap" role="region" aria-labelledby="mxv-parts-cap" tabindex="0"><table class="cv-table"><caption id="mxv-parts-cap">Parts</caption>
<thead><tr><th scope="col">ID</th><th scope="col">Part</th><th scope="col">Instrument</th><th scope="col">MIDI program</th><th scope="col">Measures</th><th scope="col">Notes</th><th scope="col">Written range</th><th scope="col">Staves</th></tr></thead>
<tbody id="mxv-parts"></tbody></table></div>
<div class="calc-actions"><button type="button" id="mxv-download">Download the report (.txt)</button></div>
</div>
<noscript><p>The validator needs JavaScript, which runs only in your browser.</p></noscript>
</section>
<h2 id="what">What the validator checks</h2>
<ol>
<li><strong>Readable bytes.</strong> The file must be UTF-8 (or UTF-16, or the encoding its first line declares). A score saved as Windows-1252 without saying so fails here, often on an accented name in the title or lyrics.</li>
<li><strong>Well-formed XML.</strong> Every tag closed and nested properly, attribute values quoted and not repeated, and special characters escaped. If this fails, no program can open the file, so the validator stops and shows the first problem.</li>
<li><strong>The MusicXML schema.</strong> Every element is allowed where it appears and in the required order; required elements and attributes are present; values are in range and spelled exactly (<code>quarter</code>, not <code>Quarter</code>); numbers use a decimal point; IDs are unique and every <code>&lt;part id&gt;</code> matches a <code>&lt;score-part&gt;</code>.</li>
<li><strong>The .mxl container.</strong> For compressed files: the <code>META-INF/container.xml</code> that names the score, the file it points to, and the <code>mimetype</code> entry.</li>
<li><strong>Beyond the schema.</strong> Parts listed in <code>&lt;part-list&gt;</code> but never written, parts with different numbers of measures, a missing <code>version</code> attribute, timewise scores that most programs cannot import, and measures whose notes do not add up to the time signature (the <a href="/tools/musicxml-measure-checker/">measure checker</a> lists each one).</li>
</ol>
<p>The summary shows the title, credits, the program that wrote the file, the parts with their instruments, MIDI programs, measure and note counts and written range, and the key, time and tempo marks.</p>
<h2 id="common-errors">Fixing the most common MusicXML errors</h2>
<h3 id="ampersand">“A bare &amp; is not allowed” (not a valid MusicXML file)</h3>
<p>An ampersand in a title, a part name, lyrics or a rights line must be written <code>&amp;amp;</code>. A raw <code>&amp;</code>, as in <code>&lt;work-title&gt;Rock &amp; Roll&lt;/work-title&gt;</code>, makes the whole file unreadable, and programs report it as a fatal error at a line and column. The same applies to <code>&lt;</code>, which must be <code>&amp;lt;</code>. Fix it in a text editor at the reported line, or rename the title in the program that exported the file and export again.</p>
<h3 id="order">“… is in the wrong place”: element order</h3>
<p>MusicXML fixes the order of child elements. Inside a <code>&lt;note&gt;</code> it is: <code>&lt;grace&gt;</code> or <code>&lt;cue&gt;</code>, <code>&lt;chord&gt;</code>, the <code>&lt;pitch&gt;</code>, <code>&lt;unpitched&gt;</code> or <code>&lt;rest&gt;</code>, <code>&lt;duration&gt;</code>, <code>&lt;tie&gt;</code>, <code>&lt;instrument&gt;</code>, <code>&lt;voice&gt;</code>, <code>&lt;type&gt;</code>, <code>&lt;dot&gt;</code>, <code>&lt;accidental&gt;</code>, <code>&lt;time-modification&gt;</code>, <code>&lt;stem&gt;</code>, <code>&lt;notehead&gt;</code>, <code>&lt;staff&gt;</code>, <code>&lt;beam&gt;</code>, <code>&lt;notations&gt;</code> and <code>&lt;lyric&gt;</code>. Inside a <code>&lt;pitch&gt;</code> the order is step, alter, octave. Hand-edited files and small converters often get this wrong; the validator says where the element belongs (“It belongs after &lt;duration&gt;”). See <a href="/musicxml-basics/#note-order">element order inside a note</a>.</p>
<h3 id="values">Wrong values: case, note names and decimal commas</h3>
<ul>
<li>Values are case-sensitive: <code>&lt;type&gt;quarter&lt;/type&gt;</code>, <code>&lt;stem&gt;up&lt;/stem&gt;</code>, <code>yes</code> and <code>no</code>.</li>
<li><code>&lt;step&gt;</code> takes English note names A to G. The German H is B.</li>
<li>Numbers need a decimal point: <code>tempo="120.5"</code>, never <code>120,5</code> (a common result of a program running in a European locale). Fractions are not allowed either: 0.25, not 1/4.</li>
<li><code>&lt;duration&gt;</code> and <code>&lt;divisions&gt;</code> must be positive; <code>&lt;octave&gt;</code> runs from 0 to 9.</li>
</ul>
<h3 id="parts">Parts that do not match the part list</h3>
<p>Every <code>&lt;part id="P1"&gt;</code> needs a matching <code>&lt;score-part id="P1"&gt;</code> in <code>&lt;part-list&gt;</code>, and each ID may be used once. When a part is missing from the list, programs drop its music or refuse the file. A <code>&lt;score-part&gt;</code> without music is allowed by the schema, but shows up as an empty staff, so the validator flags it.</p>
<h3 id="attributes">Attributes a program does not recognize</h3>
<p>Some programs write their own attributes or misspell standard ones (<code>colour</code> for <code>color</code>). They are schema errors. Notation programs differ in how strictly they read files: some skip what they do not understand, others stop. A file that passes the validator is one that every program should read the same way.</p>
<h3 id="mxl">Compressed .mxl files that do not open</h3>
<p>An <code>.mxl</code> file is a ZIP archive. Programs find the score through <code>META-INF/container.xml</code>; if that file is missing, or names a file that is not in the archive, they cannot open it. If you rebuild an archive by hand, put the <code>container.xml</code> in a <code>META-INF</code> folder and make its <code>&lt;rootfile full-path&gt;</code> match the score’s file name. See <a href="/musicxml-basics/#mxl">compressed MusicXML</a>.</p>
<h2 id="valid-but-wrong">Valid, but still imports wrongly?</h2>
<p>The schema checks structure, not music. A file can be valid and still hold a measure with one beat too many, a tie with no end, or a transposition the importing program reads differently. For timing, the most common cause of extra rests, use the <a href="/tools/musicxml-measure-checker/">measure duration checker</a> (its summary already appears under “Beyond the schema”). To hear what the file actually contains, convert it with the <a href="/tools/musicxml-to-midi/">MusicXML to MIDI converter</a>; <a href="/musicxml-basics/#extra-rests">why MusicXML imports with extra rests</a> explains the usual fixes.</p>
<h2 id="how">How this validator works, and how it was tested</h2>
<p>The rules come from the official MusicXML 4.0 XSD published by the W3C Music Notation Community Group (<a href="https://www.w3.org/2021/06/musicxml40/listings/">schema listings</a>). A build script compiles the schema into a compact model of element orders, attributes and value types; in the browser each element’s content is matched against its model with a small state machine. Element positions come from a strict XML reader that records where each tag starts.</p>
<p>Before release, the results were compared with libxml2, the XML library behind <code>xmllint</code>:</p>
<ul>
<li>${VERIFIED.real} real files (the LilyPond MusicXML test suite and the OpenSheetMusicDisplay test scores): the same valid or invalid verdict for ${VERIFIED.realAgree}, and the same error lines for every file both found invalid.</li>
<li>${VERIFIED.mutants} copies of those files with random damage (elements deleted, swapped, renamed or duplicated, and bad values and attributes): the same verdict for ${VERIFIED.mutantsAgree}, and the same first error line for all ${VERIFIED.mutantsLines} that both found invalid.</li>
<li>${VERIFIED.malformed} files with broken XML (bare ampersands, unclosed tags, control characters, duplicate attributes, invalid UTF-8): the same answer to “is this well-formed?” for all ${VERIFIED.malformed}, and the same error line for all ${VERIFIED.malformedLines} broken ones.</li>
</ul>
<p>The differences are deliberate: the XSD standard requires every ID reference to point to an existing ID, which libxml2 does not check, so this validator reports a <code>&lt;part&gt;</code> without a <code>&lt;score-part&gt;</code> and libxml2 does not. Like libxml2, it reports only the first ordering error inside each element, because everything after a misplaced element tends to fail too. The validating code is <a href="/assets/tools/musicxml-validator-core.mjs">musicxml-validator-core.mjs</a>.</p>
<h2 id="command-line">Validating MusicXML on your own computer</h2>
<p>To check many files, or as part of a build, validate with <code>xmllint</code> (part of libxml2: included with macOS, and in the libxml2-utils or libxml2 package on Linux). Download the schema files <code>musicxml.xsd</code>, <code>xml.xsd</code> and <code>xlink.xsd</code> from the W3C listing into one folder, change the two <code>schemaLocation</code> URLs at the top of <code>musicxml.xsd</code> to the local file names, then run:</p>
<pre><code>xmllint --noout --schema musicxml.xsd score.musicxml</code></pre>
<p>It prints <code>score.musicxml validates</code> or one line per error. For a compressed file, unzip it first and validate the file named in <code>META-INF/container.xml</code>. In Python, the lxml library does the same:</p>
<pre><code>from lxml import etree
schema = etree.XMLSchema(etree.parse("musicxml.xsd"))
doc = etree.parse("score.musicxml")
print(schema.validate(doc), [(e.line, e.message) for e in schema.error_log])</code></pre>
<h2 id="samples">Sample files</h2>
<ul>
<li><a href="/downloads/validator-common-errors.musicxml" download>validator-common-errors.musicxml</a>: one flute measure with five common mistakes: a decimal comma in a tempo, the German note name H, <code>&lt;type&gt;</code> before <code>&lt;duration&gt;</code>, a <code>colour</code> attribute and <code>Quarter</code> with a capital Q. The validator reports all five, one per line.</li>
<li><a href="/downloads/validator-ampersand.musicxml" download>validator-ampersand.musicxml</a>: the title “Rock &amp; Roll” with an unescaped ampersand, so the file is not well-formed XML.</li>
<li>Valid files to compare with: the <a href="/musicxml-basics/#samples">MusicXML example files</a>, including a compressed <code>.mxl</code>.</li>
</ul>`,
};
