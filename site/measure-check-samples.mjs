// Sample files for the MusicXML measure-duration checker (/tools/musicxml-measure-checker/), served from /downloads/.
// test/measure-check.test.mjs checks each file against `expect`, so the page's claims cannot drift from the checker.

const head = (title, parts) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0">
  <work><work-title>${title}</work-title></work>
  <part-list>
${parts.map(([id, name]) => `    <score-part id="${id}"><part-name>${name}</part-name></score-part>`).join('\n')}
  </part-list>`;
const q = (step, octave, duration, type, extra = '') => `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>${duration}</duration>${extra}<type>${type}</type></note>`;

const pickup = `${head('Valid pickup measure', [['P1', 'Melody']])}
  <part id="P1">
    <!-- A one-beat pickup. implicit="yes" tells programs not to count it as bar 1. -->
    <measure number="0" implicit="yes">
      <attributes><divisions>2</divisions><key><fifths>0</fifths></key><time><beats>3</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>
      ${q('G', 4, 2, 'quarter')}
    </measure>
    <measure number="1">
      ${q('C', 5, 4, 'half')}
      ${q('E', 5, 1, 'eighth')}
      ${q('D', 5, 1, 'eighth')}
    </measure>
    <measure number="2">
      ${q('C', 5, 6, 'half', '').replace('</type>', '</type><dot/>')}
    </measure>
  </part>
</score-partwise>
`;

const voices = `${head('Two voices on two staves', [['P1', 'Piano']])}
  <part id="P1">
    <measure number="1">
      <attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves>
        <clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>
      <!-- Staff 1, voice 1: a half note and two quarters -->
      <note><pitch><step>E</step><octave>5</octave></pitch><duration>8</duration><voice>1</voice><type>half</type><staff>1</staff></note>
      <note><pitch><step>D</step><octave>5</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>
      <note><pitch><step>C</step><octave>5</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>
      <backup><duration>16</duration></backup>
      <!-- Staff 1, voice 2: four eighth-note pairs written as a whole-measure line of quarters with a chord -->
      <note><pitch><step>G</step><octave>4</octave></pitch><duration>4</duration><voice>2</voice><type>quarter</type><staff>1</staff></note>
      <note><chord/><pitch><step>C</step><octave>5</octave></pitch><duration>4</duration><voice>2</voice><type>quarter</type><staff>1</staff></note>
      <note><pitch><step>G</step><octave>4</octave></pitch><duration>12</duration><voice>2</voice><type>half</type><dot/><staff>1</staff></note>
      <backup><duration>16</duration></backup>
      <!-- Staff 2, voice 5: a grace note (no time) and a whole note -->
      <note><grace/><pitch><step>B</step><octave>2</octave></pitch><voice>5</voice><type>eighth</type><staff>2</staff></note>
      <note><pitch><step>C</step><octave>3</octave></pitch><duration>16</duration><voice>5</voice><type>whole</type><staff>2</staff></note>
    </measure>
    <measure number="2">
      <!-- forward: voice 2 is silent for two beats, without a printed rest -->
      <note><pitch><step>F</step><octave>5</octave></pitch><duration>16</duration><voice>1</voice><type>whole</type><staff>1</staff></note>
      <backup><duration>16</duration></backup>
      <forward><duration>8</duration><voice>2</voice><staff>1</staff></forward>
      <note><pitch><step>A</step><octave>4</octave></pitch><duration>8</duration><voice>2</voice><type>half</type><staff>1</staff></note>
      <backup><duration>16</duration></backup>
      <note><pitch><step>F</step><octave>2</octave></pitch><duration>16</duration><voice>5</voice><type>whole</type><staff>2</staff></note>
    </measure>
  </part>
</score-partwise>
`;

const wrong = `${head('Measures with the wrong length', [['P1', 'Flute'], ['P2', 'Cello']])}
  <part id="P1">
    <measure number="1">
      <attributes><divisions>2</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>
      ${['C', 'D', 'E', 'F'].map((s) => q(s, 5, 2, 'quarter')).join('\n      ')}
    </measure>
    <measure number="2">
      <!-- One eighth note too many: 4 quarters + 1 eighth in 4/4 -->
      ${['G', 'A', 'B', 'C'].map((s, i) => q(s, i === 3 ? 6 : 5, 2, 'quarter')).join('\n      ')}
      ${q('D', 6, 1, 'eighth')}
    </measure>
    <measure number="3">
      ${q('C', 6, 8, 'whole')}
    </measure>
  </part>
  <part id="P2">
    <measure number="1">
      <attributes><divisions>2</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>F</sign><line>4</line></clef></attributes>
      ${q('C', 3, 8, 'whole')}
    </measure>
    <measure number="2">
      ${q('G', 2, 8, 'whole')}
    </measure>
    <measure number="3">
      <!-- One quarter short: a dotted half in 4/4 -->
      ${q('C', 3, 6, 'half').replace('</type>', '</type><dot/>')}
    </measure>
  </part>
</score-partwise>
`;

const malformed = `${head('Malformed: a tag is never closed', [['P1', 'Melody']])}
  <part id="P1">
    <measure number="1">
      <attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type>
    </measure>
  </part>
</score-partwise>
`;

const text = (s) => new TextEncoder().encode(s);
export default [
  { file: 'measure-check-pickup.musicxml', xml: pickup, bytes: text(pickup), title: 'Valid pickup measure',
    description: 'A 3/4 melody that starts with a one-beat pickup marked implicit="yes", followed by two full measures. The checker reports the pickup as allowed and finds no problems.',
    expect: { ok: true, measures: 3, findings: [['P1', '0', 'info', 'under', '2/1']] } },
  { file: 'measure-check-two-voices.musicxml', xml: voices, bytes: text(voices), title: 'Several voices and two staves',
    description: 'A piano measure with two voices on the upper staff and one on the lower staff, joined by <backup>, with a chord, a grace note and a <forward>. Every voice fills 4/4, so the checker finds no problems.',
    expect: { ok: true, measures: 2, findings: [] } },
  { file: 'measure-check-wrong-length.musicxml', xml: wrong, bytes: text(wrong), title: 'Measures with the wrong length',
    description: 'Flute measure 2 has an extra eighth note (4½ beats in 4/4) and cello measure 3 is a quarter note short (a dotted half in 4/4). The checker reports both, with the part, the measure and the exact difference.',
    expect: { ok: false, measures: 6, findings: [['P1', '2', 'error', 'over', '1/2'], ['P2', '3', 'warning', 'under', '1/1']] } },
  { file: 'measure-check-malformed.musicxml', xml: malformed, bytes: text(malformed), title: 'Malformed file',
    description: 'A <note> element is opened but never closed, so the file is not well-formed XML. The checker stops and gives the line where the problem shows up.',
    expect: { error: /not well-formed XML on line 12, column 5: <\/measure> was found while <note> was still open/ } },
];
