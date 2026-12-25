import { code, snippet } from '../../src/examples/source.mjs';
import { toMusicXml } from '../../src/examples/musicxml.mjs';
import samples from '../musicxml-samples.mjs';

const SKELETON = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN"
  "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0">
  <part-list>
    <score-part id="P1">
      <part-name>Piano</part-name>
    </score-part>
  </part-list>
  <part id="P1">
    <measure number="1">
      <attributes>
        <divisions>1</divisions>
        <key><fifths>0</fifths></key>
        <time><beats>4</beats><beat-type>4</beat-type></time>
        <clef><sign>G</sign><line>2</line></clef>
      </attributes>
      <note>
        <pitch><step>C</step><octave>4</octave></pitch>
        <duration>4</duration>
        <type>whole</type>
      </note>
    </measure>
  </part>
</score-partwise>`;

const TWO_BEATS = `<measure number="1">
  <attributes>
    <divisions>4</divisions>
    <time><beats>2</beats><beat-type>4</beat-type></time>
  </attributes>
  <note>
    <pitch><step>C</step><alter>1</alter><octave>4</octave></pitch>
    <duration>4</duration><type>quarter</type>
  </note>
  <note>
    <rest/><duration>4</duration><type>quarter</type>
  </note>
</measure>`;

const CHORD = `<note>
  <pitch><step>C</step><octave>4</octave></pitch>
  <duration>1</duration><type>quarter</type>
</note>
<note>
  <chord/>
  <pitch><step>E</step><octave>4</octave></pitch>
  <duration>1</duration><type>quarter</type>
</note>
<note>
  <chord/>
  <pitch><step>G</step><octave>4</octave></pitch>
  <duration>1</duration><type>quarter</type>
</note>`;

const TIE = `<!-- last beat of measure 1 -->
<note>
  <pitch><step>G</step><octave>4</octave></pitch>
  <duration>1</duration>
  <tie type="start"/>
  <type>quarter</type>
  <notations><tied type="start"/></notations>
</note>
<!-- first beat of measure 2 -->
<note>
  <pitch><step>G</step><octave>4</octave></pitch>
  <duration>1</duration>
  <tie type="stop"/>
  <type>quarter</type>
  <notations><tied type="stop"/></notations>
</note>`;

const ACCIDENTALS = `<!-- key of G major: <key><fifths>1</fifths></key> -->
<note>  <!-- F sharp: sounding pitch raised, no sign printed (the key has it) -->
  <pitch><step>F</step><alter>1</alter><octave>4</octave></pitch>
  <duration>1</duration><type>quarter</type>
</note>
<note>  <!-- F natural: no alter, and a natural sign must be printed -->
  <pitch><step>F</step><octave>4</octave></pitch>
  <duration>1</duration><type>quarter</type>
  <accidental>natural</accidental>
</note>`;

const USAGE = `toMusicXml({
  ppq: 480,
  title: 'Converted',
  notes: [
    { tick: 0, duration: 480, pitch: 60 },     // C4 quarter
    { tick: 480, duration: 480, pitch: 64 },   // E4 + G4 chord
    { tick: 480, duration: 480, pitch: 67 },
    { tick: 1680, duration: 480, pitch: 72 },  // C5 across the barline
  ],
});`;


const VOICES = `<measure number="1">
  <!-- voice 1: a dotted half note -->
  <note><pitch><step>G</step><octave>3</octave></pitch><duration>3</duration><voice>1</voice><type>half</type><dot/></note>
  <!-- go back to the start of the measure -->
  <backup><duration>3</duration></backup>
  <!-- voice 2: quarter + half, under the same beats -->
  <note><pitch><step>G</step><octave>2</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type></note>
  <note><pitch><step>D</step><octave>3</octave></pitch><duration>2</duration><voice>2</voice><type>half</type></note>
</measure>`;

const REPEATS = `<measure number="1">
  <barline location="left"><repeat direction="forward"/></barline>
  ...
</measure>
<measure number="3">
  <barline location="left"><ending number="1" type="start">1.</ending></barline>
  ...
  <barline location="right"><ending number="1" type="stop"/><repeat direction="backward"/></barline>
</measure>
<measure number="4">
  <barline location="left"><ending number="2" type="start">2.</ending></barline>
  ...
  <barline location="right"><ending number="2" type="discontinue"/></barline>
</measure>`;

const TRANSPOSE = `<attributes>
  <key><fifths>2</fifths></key>          <!-- written in D major -->
  <transpose>
    <diatonic>-1</diatonic>              <!-- written D sounds C: one step down -->
    <chromatic>-2</chromatic>            <!-- two semitones down -->
  </transpose>
</attributes>`;

const PERCUSSION = `<score-part id="P1">
  <part-name>Drum Set</part-name>
  <score-instrument id="P1-X1"><instrument-name>Bass Drum</instrument-name></score-instrument>
  <midi-instrument id="P1-X1">
    <midi-channel>10</midi-channel>
    <midi-unpitched>37</midi-unpitched>   <!-- 1-based: MIDI note 36 -->
  </midi-instrument>
</score-part>
...
<note>
  <unpitched><display-step>F</display-step><display-octave>4</display-octave></unpitched>
  <duration>1</duration>
  <instrument id="P1-X1"/>
  <type>eighth</type>
</note>`;

const CONTAINER = `<?xml version="1.0" encoding="UTF-8"?>
<container>
  <rootfiles>
    <rootfile full-path="score.musicxml" media-type="application/vnd.recordare.musicxml+xml"/>
  </rootfiles>
</container>`;

const escapeHtml = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const sampleList = samples.map((x) => `<section class="tf-file" aria-labelledby="sample-${x.file.replace('.', '-')}">
<h3 id="sample-${x.file.replace('.', '-')}">${escapeHtml(x.title)}</h3>
<p>${escapeHtml(x.description)}</p>
<p>A correct converter plays ${x.expect.notes} note${x.expect.notes === 1 ? '' : 's'} in ${x.expect.parts} part${x.expect.parts === 1 ? '' : 's'} over ${x.expect.playedMeasures} measure${x.expect.playedMeasures === 1 ? '' : 's'}, lasting ${x.expect.durationSeconds} seconds; the first MIDI notes are ${x.expect.pitches.join(', ')}.</p>
<p class="tf-download"><a href="/downloads/${x.file}" download>Download ${x.file}</a> (${x.bytes.length.toLocaleString('en')} bytes)</p>
${x.file.endsWith('.musicxml') ? `<details><summary>Show the MusicXML</summary><pre><code>${escapeHtml(x.xml)}</code></pre></details>` : ''}
</section>`).join('\n');

// Generated at build time by the same function the page shows, so the output below is real.
const generated = toMusicXml({
  ppq: 480,
  title: 'Converted',
  notes: [
    { tick: 0, duration: 480, pitch: 60 },
    { tick: 480, duration: 480, pitch: 64 },
    { tick: 480, duration: 480, pitch: 67 },
    { tick: 1680, duration: 480, pitch: 72 },
  ],
})
  .replace(/(<measure[^>]*>)/g, '$1\n  ')
  .replace(/<\/attributes>/g, '</attributes>\n  ')
  .replace(/<\/note>(?!\n?<\/measure>)/g, '</note>\n  ')
  .replace(/<\/note><\/measure>/g, '</note>\n</measure>');

export default {
  path: '/musicxml-basics/',
  kind: 'guide',
  order: 100,
  title: 'MusicXML format: tutorial with example files',
  description: 'What a MusicXML file is, how to open one, and how it is built: a complete example, then divisions, chords, ties, voices and .mxl, with scores to download.',
  updated: '2026-12-24',
  card: { rank: 8, name: 'MusicXML basics', summary: 'Encode measures, chords, ties and accidentals, and convert MIDI ticks into MusicXML.', anchor: 'L003' },
  related: ['/tools/musicxml-validator/', '/tools/musicxml-measure-checker/', '/tools/midi-to-musicxml/', '/tools/musicxml-to-midi/', '/music-data-structures/', '/midi-files/', '/music-sdk/', '/tools/midi-chord-generator/'],
  content: `<h1>MusicXML format basics for programmers</h1>
<p class="answer-brief"><strong>What is MusicXML?</strong> MusicXML is an open, text-based file format for sheet music. Notation programs use it to exchange scores, because it keeps what a musician reads: measures, clefs, note spellings, ties and lyrics. Files end in <code>.musicxml</code> or <code>.xml</code>, or in <code>.mxl</code> when compressed. To open one, import it into a notation program such as MuseScore, or <a href="/tools/musicxml-to-midi/">convert it to MIDI</a> to hear it.</p>
<p>This guide builds a score step by step. MusicXML represents a score as parts and measures. Unlike MIDI, it records what a musician reads: note spellings, ties, key signatures and printed note types. A note carries both a <code>&lt;duration&gt;</code> for timing and a <code>&lt;type&gt;</code> for its printed shape. A sequencer can derive both from tick positions, but it still has to choose a spelling such as C sharp or D flat, because MIDI does not record one.</p>
<p>Have a file that will not open? Start with the <a href="/tools/musicxml-validator/">MusicXML validator</a> for XML and schema errors. If the file opens but has extra rests or uneven bars, use the <a href="/tools/musicxml-measure-checker/">measure duration checker</a>. To follow along without your own file, <a href="#samples">download the example scores</a>.</p>

<h2 id="midi-vs-musicxml">MIDI and MusicXML side by side</h2>
<p>In short, MIDI records what a synthesizer should play, and MusicXML records what a musician should read. Converting between them loses information in both directions, so check the result.</p>
<figure><table>
<thead><tr><th>Question</th><th>MIDI (.mid)</th><th>MusicXML (.musicxml, .mxl)</th></tr></thead>
<tbody>
<tr><td>Main purpose</td><td>Performance and playback: notes, timing, controllers</td><td>Notation: parts, measures, printed notes</td></tr>
<tr><td>How a pitch is stored</td><td>One number, such as 61; C♯4 and D♭4 are the same value</td><td>Step, alter and octave, so the spelling is kept</td></tr>
<tr><td>How time is stored</td><td>Delta ticks counted from the header's ticks per quarter note</td><td>Durations in <code>divisions</code> per quarter note, inside each measure</td></tr>
<tr><td>Drums</td><td>Note numbers on channel 10</td><td>Unpitched notes, mapped to a MIDI note</td></tr>
<tr><td>Typical tools</td><td>DAWs, samplers, <a href="/tools/midi-player/">the MIDI player</a></td><td>Notation software, <a href="/tools/musicxml-validator/">the MusicXML validator</a></td></tr>
</tbody></table></figure>
<p>To look inside a .mid file byte by byte, use the <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a> and the <a href="/midi-files/">MIDI file format guide</a>. To turn one into the other, use the <a href="/tools/midi-to-musicxml/">MIDI to MusicXML converter</a> or the <a href="/tools/musicxml-to-midi/">MusicXML to MIDI converter</a>.</p>
<h2 id="skeleton">A complete score-partwise document</h2>
<p>The <code>score-partwise</code> layout lists parts, and each part contains its measures. (The rarer <code>score-timewise</code> layout nests the other way.) This is a minimal valid file, one measure with a whole-note middle C:</p>
${code(SKELETON)}
<ul>
<li><code>&lt;part-list&gt;</code> declares each part once. Every <code>&lt;part id&gt;</code> must match a <code>&lt;score-part id&gt;</code>.</li>
<li><code>&lt;attributes&gt;</code> appears in the first measure and again wherever something changes. Its children go in this order: divisions, key, time, then clef.</li>
<li><code>&lt;fifths&gt;</code> is the key: 0 is C major or A minor, positive numbers count sharps, negative numbers count flats.</li>
<li>Uncompressed files usually use the <code>.musicxml</code> extension. <code>.mxl</code> is the zipped form.</li>
</ul>

<h2 id="divisions">Divisions and duration math</h2>
<p><code>&lt;divisions&gt;</code> is the number of duration units per quarter note, like PPQ in a MIDI file. Every <code>&lt;duration&gt;</code> must be a whole number, so choose divisions that make all your note lengths integers: <code>duration = quarters × divisions</code>.</p>
<figure><table>
<thead><tr><th>Note value</th><th>divisions = 1</th><th>divisions = 4</th><th>divisions = 12</th></tr></thead>
<tbody>
<tr><td>Whole</td><td>4</td><td>16</td><td>48</td></tr>
<tr><td>Quarter</td><td>1</td><td>4</td><td>12</td></tr>
<tr><td>Eighth</td><td>not possible</td><td>2</td><td>6</td></tr>
<tr><td>Eighth-note triplet</td><td>not possible</td><td>not possible</td><td>4</td></tr>
<tr><td>Sixteenth</td><td>not possible</td><td>1</td><td>3</td></tr>
</tbody></table></figure>
<p>Here is a two-beat measure. Four divisions make one quarter note, so a quarter note followed by a quarter rest fills the 2/4 measure:</p>
${code(TWO_BEATS)}
<p>To convert from MIDI ticks, find the largest tick unit that divides the PPQ and every duration you will write. That is a greatest common divisor, and divisions is PPQ divided by it. At 480 PPQ with durations of 480, 240 and 160 ticks (a quarter, an eighth and a triplet eighth), the GCD is 80, so divisions is 6. The durations become 6, 3 and 2. With four divisions per quarter you would divide tick durations by 120 instead, but the triplet would then come out as 1⅓, which is not allowed.</p>
${snippet('musicxml.mjs', 'divisions')}
<h3 id="check-durations">Check that every measure adds up</h3>
<p>Each measure’s durations must add up to its time signature: in 4/4 with divisions 4, that is 16. A measure that holds more or less is the most common reason a MusicXML file imports with extra rests or with notes pushed into the next bar. The free <a href="/tools/musicxml-measure-checker/">MusicXML measure duration checker</a> reads a file in your browser and lists every measure that is too long or too short, by part, measure and voice, with the exact difference. Pickup measures marked <code>implicit="yes"</code> are allowed to be short.</p>

<h2 id="pitch">Pitch, alter and accidentals</h2>
<p>A pitch is a <code>&lt;step&gt;</code> (A–G), an optional <code>&lt;alter&gt;</code> in semitones (1 sharp, −1 flat, 2 double sharp; decimals such as 0.5 for microtones), and an <code>&lt;octave&gt;</code>, where octave 4 starts at middle C. MIDI 61 can be C♯4 or D♭4. Choose by key: sharps in sharp keys, flats in flat keys.</p>
${snippet('musicxml.mjs', 'pitch')}
<p><code>&lt;alter&gt;</code> and <code>&lt;accidental&gt;</code> do different jobs, and confusing them is the most common MusicXML bug:</p>
<ul>
<li><code>&lt;alter&gt;</code> is the <strong>sounding</strong> pitch, and it is always required for a sharp or flat note, even when the key signature already implies it.</li>
<li><code>&lt;accidental&gt;</code> is the <strong>printed</strong> sign. Include it when a sign should appear on the page, such as a natural that cancels the key signature or a courtesy accidental.</li>
</ul>
${code(ACCIDENTALS)}

<h2 id="chords">Chords</h2>
<p>Notes in a chord are written one after another. Every note after the first starts with <code>&lt;chord/&gt;</code>, which means “starts at the same time as the previous note”. The time position does not advance for chord notes, so give them all the same duration.</p>
${code(CHORD)}

<h2 id="ties">Ties</h2>
<p>A note that crosses a barline, or has a length no single note value can show, is written as several notes joined by ties. Each tie needs two elements:</p>
<ul>
<li><code>&lt;tie&gt;</code> affects playback (the notes sound as one).</li>
<li><code>&lt;tied&gt;</code> inside <code>&lt;notations&gt;</code> draws the curve.</li>
</ul>
<p>Write both.</p>
${code(TIE)}
<p>Splitting at barlines is simple arithmetic on ticks. A middle piece of a long note both stops one tie and starts the next:</p>
${snippet('musicxml.mjs', 'split')}

<h2 id="note-order">Element order inside a note</h2>
<p>MusicXML’s schema fixes the order of a note’s children. Notation programs vary in how strictly they enforce it, so always write the canonical order. The <a href="/tools/musicxml-validator/">MusicXML validator</a> checks a file against the full 4.0 schema and says where a misplaced element belongs:</p>
${snippet('musicxml.mjs', 'note-xml')}
<p>The printed type comes from the length in quarter notes, and dotted values are 1.5 and 1.75 times a plain value. Anything else (a quarter tied to a sixteenth, a triplet) needs ties or a tuplet:</p>
${snippet('musicxml.mjs', 'note-type')}

<h2 id="voices">Two voices on one staff: backup and forward</h2>
<p>A measure is read left to right with a time cursor. Each note without <code>&lt;chord/&gt;</code> moves the cursor forward by its duration. To write a second rhythm under the first, such as a bass line under a held note, move the cursor back with <code>&lt;backup&gt;</code> and give the notes a different <code>&lt;voice&gt;</code>. <code>&lt;forward&gt;</code> moves the cursor ahead without printing a rest. In 3/4 with divisions 1:</p>
${code(VOICES)}
<p>After the second voice the cursor is back at 3, the end of the measure. Every voice in a measure should add up to the same length; when one does not, notation programs show the measure as too long or too short. Separate staves of a piano part work the same way, with <code>&lt;staff&gt;2&lt;/staff&gt;</code> on the notes of the lower staff. The <a href="/tools/musicxml-measure-checker/">measure checker</a> reports a voice that stops early.</p>
<h2 id="repeats">Repeats and first and second endings</h2>
<p>Repeat signs and volta brackets are <code>&lt;barline&gt;</code> elements. A forward repeat goes on the left barline of the first repeated measure, a backward repeat on the right barline of the last. An <code>&lt;ending&gt;</code> starts on the left barline of a first- or second-time bar and stops on its right barline; <code>type="discontinue"</code> draws the last ending without a closing hook.</p>
${code(REPEATS)}
<p>These measures play in the order 1, 2, 3, 1, 2, 4. A <code>times</code> attribute on the backward repeat (<code>&lt;repeat direction="backward" times="3"/&gt;</code>) plays the section more than twice. Software that turns a score into sound, such as the <a href="/tools/musicxml-to-midi/">MusicXML to MIDI converter</a>, has to unfold these marks into a list of measures.</p>
<h2 id="transpose">Transposing instruments</h2>
<p>MusicXML stores <em>written</em> pitch for transposing instruments, the way the player reads it. The part’s <code>&lt;transpose&gt;</code> element says how to get from written to sounding pitch. A B♭ clarinet sounds a major second lower than written:</p>
${code(TRANSPOSE)}
<p>A written D4 (MIDI 62) sounds as C4 (60): add <code>chromatic</code>, plus 12 × <code>octave-change</code> if present. Forgetting this is the most common reason a converted wind or brass part plays in the wrong key.</p>
<h2 id="percussion">Drum parts: unpitched notes</h2>
<p>Drum notes have no pitch. <code>&lt;unpitched&gt;</code> gives the position on the five-line staff, and <code>&lt;instrument&gt;</code> points to the instrument the note plays. The part list maps each instrument to a General MIDI drum with <code>&lt;midi-unpitched&gt;</code>, counted from 1:</p>
${code(PERCUSSION)}
<h2 id="mxl">Compressed MusicXML (.mxl)</h2>
<p>A <code>.mxl</code> file is a ZIP archive. It contains the score and a file <code>META-INF/container.xml</code> that names it, and may also contain images or other files. To read one, open the ZIP, read the container, and parse the file in its first <code>&lt;rootfile&gt;</code>:</p>
${code(CONTAINER)}
<p>Uncompressed files use the extension <code>.musicxml</code> (older files often use <code>.xml</code>) and the media type <code>application/vnd.recordare.musicxml+xml</code>. If an <code>.mxl</code> file will not open, the <a href="/tools/musicxml-validator/">validator</a> checks its container and the score inside.</p>

<h2 id="convert">Converting MIDI ticks to MusicXML</h2>
<p>Putting the pieces together: this function converts one voice of tick-based notes into a complete document. Notes that start together become chords, gaps become rests, and anything crossing a barline is split and tied.</p>
${snippet('musicxml.mjs', 'convert')}
<p>Called like this:</p>
${code(USAGE)}
<p>it produces this output (generated by the function above when this page was built, then line-wrapped for reading):</p>
${code(generated)}
<p>The shortest unit needed is half a beat (the 1.5-beat rest and the eighth-note pieces), so divisions = 2. The last note starts halfway through beat 4 of bar 1, so it is split into two tied eighth notes. The rest that fills bar 2 is 3.5 beats long, which prints as a double-dotted half rest. The site’s tests check that each measure adds up to four quarter notes and that the tags balance.</p>

<h2 id="extra-rests">Why MusicXML imports with extra rests</h2>
<p>When a score opens in MuseScore, Finale, Sibelius or Dorico with rests that were not in the original, notes pushed into the next bar, or bars flagged as too long, the file’s timing is usually inconsistent. Notation programs rebuild every measure from the <code>&lt;duration&gt;</code> values, so they have to fill or move whatever does not add up. The common causes:</p>
<ul>
<li><strong>A measure that does not add up.</strong> In 4/4 with <code>&lt;divisions&gt;4&lt;/divisions&gt;</code>, the durations must total 16. One wrong duration makes the program pad the bar with a rest or spill the extra notes over.</li>
<li><strong>A voice that stops early.</strong> After a <code>&lt;backup&gt;</code>, the second voice has to reach the end of the measure too, or the program inserts rests (often invisible ones) to fill it.</li>
<li><strong>A missing <code>&lt;chord/&gt;</code>.</strong> Without it, notes meant to sound together are placed one after another, so the measure becomes several times too long.</li>
<li><strong>A pickup without <code>implicit="yes"</code>.</strong> A short first bar that is not marked as a pickup gets padded with rests to a full bar.</li>
<li><strong>Rounded tuplets.</strong> With divisions that cannot express a triplet exactly (for example divisions 4 and three triplet eighths), exporters round the durations, and the measure ends up a unit short or long.</li>
<li><strong><code>&lt;duration&gt;</code> and <code>&lt;type&gt;</code> disagree.</strong> Timing comes from <code>&lt;duration&gt;</code>; the printed note value from <code>&lt;type&gt;</code>. A file can look right in the XML and still be timed wrong.</li>
</ul>
<p>To find the measure, open the file in the <a href="/tools/musicxml-measure-checker/">MusicXML measure duration checker</a>. It lists each measure that is too long or too short by part, measure and voice, with the exact difference, such as “an eighth note too long”. Fix the duration in the source program and export again, or correct the XML and re-check.</p>

<h2 id="samples">MusicXML example files</h2>
<p>These small scores each show one idea from this page. They are written by hand, free to use for any purpose, and the site’s tests convert every one to MIDI and check the result, so you can use them as fixtures for your own reader. Open them in MuseScore or another notation program, or convert them with the <a href="/tools/musicxml-to-midi/">MusicXML to MIDI converter</a> and hear the result in the <a href="/tools/midi-player/">online MIDI player</a>, where each part, voice, tie and repeat shows up on the piano roll.</p>
${sampleList}
<p>For larger and stranger test cases, the <a href="https://www.w3.org/2021/06/musicxml40/">MusicXML 4.0 specification</a> includes an example for every element, and the LilyPond project maintains an unofficial MusicXML test suite.</p>

<h2 id="limits">What this example leaves out</h2>
<ul>
<li><strong>Multiple voices</strong> in one staff: write voice 1, then <code>&lt;backup&gt;</code> by a measure’s duration, then voice 2, as shown <a href="#voices">above</a>. The <a href="/tools/midi-to-musicxml/">MIDI to MusicXML converter</a> does this for overlapping notes.</li>
<li><strong>Tuplets</strong>: <code>&lt;time-modification&gt;</code> plus <code>&lt;tuplet&gt;</code> notations. The durations are already correct if divisions allows them.</li>
<li><strong>Grand staff</strong>: <code>&lt;staves&gt;2&lt;/staves&gt;</code> in attributes and <code>&lt;staff&gt;</code> on each note.</li>
<li><strong>Pickup measures</strong>: <code>&lt;measure implicit="yes"&gt;</code>, often numbered 0.</li>
<li><strong>Spelling and key detection</strong>: MIDI key signature events (<code>FF 59</code>, see the <a href="/midi-files/#meta">MIDI file guide</a>) help when present.</li>
<li><strong>Beams, stems, dynamics and lyrics</strong>: notation programs infer reasonable beams if you omit them.</li>
</ul>
<p>The code on this page is in <a href="/assets/examples/musicxml.mjs">musicxml.mjs</a>. The full element reference is the <a href="https://www.w3.org/2021/06/musicxml40/">MusicXML 4.0 specification</a>. For the tick-based model this converter starts from, see <a href="/music-data-structures/">sequencer data structures</a>. To check a pitch’s MIDI number and name, use the <a href="/tools/midi-note/">note calculator</a>.</p>`,
};
