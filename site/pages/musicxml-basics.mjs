import { code, snippet } from '../../src/examples/source.mjs';
import { toMusicXml } from '../../src/examples/musicxml.mjs';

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
  title: 'MusicXML basics for programmers',
  description: 'Write MusicXML from code: a score-partwise skeleton, divisions and duration math, chords, ties, alter vs accidental, and a tested MIDI-ticks converter.',
  updated: '2026-12-02',
  card: { rank: 8, name: 'MusicXML basics', summary: 'Encode measures, chords, ties and accidentals, and convert MIDI ticks into MusicXML.', anchor: 'L003' },
  related: ['/music-data-structures/', '/midi-files/', '/music-sdk/', '/tools/midi-note/', '/tools/midi-chord-generator/'],
  content: `<h1>MusicXML basics for programmers</h1>
<p>MusicXML is the common exchange format for notation software. It represents a score as parts and measures. Unlike MIDI, it records what a musician reads: note spellings, ties, key signatures and printed note types. A note carries both a <code>&lt;duration&gt;</code> for timing and a <code>&lt;type&gt;</code> for its printed shape. A sequencer can derive both from tick positions, but it still has to choose a spelling such as C sharp or D flat, because MIDI does not record one.</p>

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
<p>MusicXML’s schema fixes the order of a note’s children. Notation programs vary in how strictly they enforce it, so always write the canonical order:</p>
${snippet('musicxml.mjs', 'note-xml')}
<p>The printed type comes from the length in quarter notes, and dotted values are 1.5 and 1.75 times a plain value. Anything else (a quarter tied to a sixteenth, a triplet) needs ties or a tuplet:</p>
${snippet('musicxml.mjs', 'note-type')}

<h2 id="convert">Converting MIDI ticks to MusicXML</h2>
<p>Putting the pieces together: this function converts one voice of tick-based notes into a complete document. Notes that start together become chords, gaps become rests, and anything crossing a barline is split and tied.</p>
${snippet('musicxml.mjs', 'convert')}
<p>Called like this:</p>
${code(USAGE)}
<p>it produces this output (generated by the function above when this page was built, then line-wrapped for reading):</p>
${code(generated)}
<p>The shortest unit needed is half a beat (the 1.5-beat rest and the eighth-note pieces), so divisions = 2. The last note starts halfway through beat 4 of bar 1, so it is split into two tied eighth notes. The rest that fills bar 2 is 3.5 beats long, which prints as a double-dotted half rest. The site’s tests check that each measure adds up to four quarter notes and that the tags balance.</p>

<h2 id="limits">What this example leaves out</h2>
<ul>
<li><strong>Multiple voices</strong> in one staff: write voice 1, then <code>&lt;backup&gt;</code> by a measure’s duration, then voice 2.</li>
<li><strong>Tuplets</strong>: <code>&lt;time-modification&gt;</code> plus <code>&lt;tuplet&gt;</code> notations. The durations are already correct if divisions allows them.</li>
<li><strong>Grand staff</strong>: <code>&lt;staves&gt;2&lt;/staves&gt;</code> in attributes and <code>&lt;staff&gt;</code> on each note.</li>
<li><strong>Pickup measures</strong>: <code>&lt;measure implicit="yes"&gt;</code>, often numbered 0.</li>
<li><strong>Spelling and key detection</strong>: MIDI key signature events (<code>FF 59</code>, see the <a href="/midi-files/#meta">MIDI file guide</a>) help when present.</li>
<li><strong>Beams, stems, dynamics and lyrics</strong>: notation programs infer reasonable beams if you omit them.</li>
</ul>
<p>The code on this page is in <a href="/assets/examples/musicxml.mjs">musicxml.mjs</a>. The full element reference is the <a href="https://www.w3.org/2021/06/musicxml40/">MusicXML 4.0 specification</a>. For the tick-based model this converter starts from, see <a href="/music-data-structures/">sequencer data structures</a>. To check a pitch’s MIDI number and name, use the <a href="/tools/midi-note/">note calculator</a>.</p>`,
};
