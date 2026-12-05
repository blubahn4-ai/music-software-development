// Sample files for the MusicXML validator (/tools/musicxml-validator/), served from /downloads/.
// test/musicxml-validator.test.mjs checks each file against `expect`, so the page's claims cannot drift from the validator.

const text = (s) => new TextEncoder().encode(s);

// Five mistakes that real exporters and hand edits make, each of which the schema catches.
const commonErrors = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0">
  <work><work-title>Validator sample: common errors</work-title></work>
  <part-list>
    <score-part id="P1"><part-name>Flute</part-name></score-part>
  </part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>2</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>
      <direction placement="above"><direction-type><words>Lively</words></direction-type><sound tempo="120,5"/></direction>
      <note><pitch><step>H</step><octave>4</octave></pitch><duration>2</duration><type>quarter</type></note>
      <note><pitch><step>D</step><octave>5</octave></pitch><type>quarter</type><duration>2</duration></note>
      <note colour="red"><pitch><step>E</step><octave>5</octave></pitch><duration>2</duration><type>quarter</type></note>
      <note><pitch><step>F</step><octave>5</octave></pitch><duration>2</duration><type>Quarter</type></note>
    </measure>
  </part>
</score-partwise>
`;

// "Rock & Roll" with a bare ampersand: the most common reason a program says the file is not valid XML.
const ampersand = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0">
  <work><work-title>Rock & Roll</work-title></work>
  <part-list>
    <score-part id="P1"><part-name>Guitar</part-name></score-part>
  </part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>
      <note><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>
  </part>
</score-partwise>
`;

export default [
  {
    file: 'validator-common-errors.musicxml', xml: commonErrors, bytes: text(commonErrors), title: 'Five common schema errors',
    expect: { wellFormed: true, valid: false, errorLines: [11, 12, 13, 14, 15] },
  },
  {
    file: 'validator-ampersand.musicxml', xml: ampersand, bytes: text(ampersand), title: 'A bare & in the title',
    expect: { wellFormed: false, valid: false, errorLines: [4] },
  },
];
