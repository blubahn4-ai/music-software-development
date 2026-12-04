// MusicXML sample files for /musicxml-basics/ and the converters. Written by hand so each one shows one idea,
// served from /downloads/<file>. test/musicxml.test.mjs converts every file and checks the facts in `expect`.

const HEAD = (title) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0">
  <work><work-title>${title}</work-title></work>`;
const n = (step, octave, duration, type, extra = '') => `<note>${extra.includes('<chord/>') ? '<chord/>' : ''}<pitch><step>${step[0]}</step>${step[1] === '#' ? '<alter>1</alter>' : step[1] === 'b' ? '<alter>-1</alter>' : ''}<octave>${octave}</octave></pitch><duration>${duration}</duration>${extra.replace('<chord/>', '')}<type>${type}</type></note>`;

const helloWorld = `${HEAD('Hello, MusicXML')}
  <part-list>
    <score-part id="P1"><part-name>Piano</part-name></score-part>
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
</score-partwise>
`;

const scaleAndChords = `${HEAD('Scale, chords and a tie')}
  <part-list>
    <score-part id="P1">
      <part-name>Piano</part-name>
      <score-instrument id="P1-I1"><instrument-name>Acoustic Grand Piano</instrument-name></score-instrument>
      <midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument>
    </score-part>
  </part-list>
  <part id="P1">
    <measure number="1">
      <attributes>
        <divisions>2</divisions>
        <key><fifths>0</fifths></key>
        <time><beats>4</beats><beat-type>4</beat-type></time>
        <clef><sign>G</sign><line>2</line></clef>
      </attributes>
      <direction placement="above">
        <direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>100</per-minute></metronome></direction-type>
        <sound tempo="100"/>
      </direction>
      ${['C', 'D', 'E', 'F'].map((s) => n(s, 4, 2, 'quarter')).join('\n      ')}
    </measure>
    <measure number="2">
      ${n('G', 4, 2, 'quarter')}
      ${n('A', 4, 2, 'quarter')}
      ${n('B', 4, 1, 'eighth')}
      ${n('C', 5, 1, 'eighth')}
      ${n('D', 5, 2, 'quarter')}
    </measure>
    <measure number="3">
      <!-- A C major chord: the second and third notes carry <chord/> and start with the first. -->
      ${n('C', 4, 4, 'half')}
      ${n('E', 4, 4, 'half', '<chord/>')}
      ${n('G', 4, 4, 'half', '<chord/>')}
      <!-- G7, with the top note tied into the next bar. -->
      ${n('G', 3, 4, 'half')}
      ${n('B', 3, 4, 'half', '<chord/>')}
      ${n('F', 4, 4, 'half', '<chord/>')}
      <note><chord/><pitch><step>D</step><octave>5</octave></pitch><duration>4</duration><tie type="start"/><type>half</type><notations><tied type="start"/></notations></note>
    </measure>
    <measure number="4">
      <note><pitch><step>D</step><octave>5</octave></pitch><duration>2</duration><tie type="stop"/><type>quarter</type><notations><tied type="stop"/></notations></note>
      ${n('C', 5, 2, 'quarter')}
      <note><rest/><duration>4</duration><type>half</type></note>
      <barline location="right"><bar-style>light-heavy</bar-style></barline>
    </measure>
  </part>
</score-partwise>
`;

const twoPartsRepeat = `${HEAD('Two parts with a repeat')}
  <part-list>
    <score-part id="P1">
      <part-name>Flute</part-name>
      <score-instrument id="P1-I1"><instrument-name>Flute</instrument-name></score-instrument>
      <midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>74</midi-program><volume>80</volume></midi-instrument>
    </score-part>
    <score-part id="P2">
      <part-name>Piano</part-name>
      <score-instrument id="P2-I1"><instrument-name>Piano</instrument-name></score-instrument>
      <midi-instrument id="P2-I1"><midi-channel>2</midi-channel><midi-program>1</midi-program><pan>-45</pan></midi-instrument>
    </score-part>
  </part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>1</divisions><key><fifths>1</fifths></key><time><beats>3</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>
      <barline location="left"><repeat direction="forward"/></barline>
      <direction placement="below"><direction-type><dynamics><p/></dynamics></direction-type></direction>
      ${n('G', 5, 1, 'quarter')}
      ${n('F#', 5, 1, 'quarter')}
      ${n('E', 5, 1, 'quarter')}
    </measure>
    <measure number="2">
      <note><pitch><step>D</step><octave>5</octave></pitch><duration>3</duration><type>half</type><dot/></note>
    </measure>
    <measure number="3">
      <barline location="left"><ending number="1" type="start">1.</ending></barline>
      ${n('A', 5, 3, 'half')}
      <barline location="right"><ending number="1" type="stop"/><repeat direction="backward"/></barline>
    </measure>
    <measure number="4">
      <barline location="left"><ending number="2" type="start">2.</ending></barline>
      <direction placement="below"><direction-type><dynamics><f/></dynamics></direction-type></direction>
      ${n('G', 5, 3, 'half')}
      <barline location="right"><bar-style>light-heavy</bar-style><ending number="2" type="discontinue"/></barline>
    </measure>
  </part>
  <part id="P2">
    <measure number="1">
      <attributes><divisions>1</divisions><key><fifths>1</fifths></key><time><beats>3</beats><beat-type>4</beat-type></time><clef><sign>F</sign><line>4</line></clef></attributes>
      <barline location="left"><repeat direction="forward"/></barline>
      <note><pitch><step>G</step><octave>3</octave></pitch><duration>3</duration><voice>1</voice><type>half</type><dot/></note>
      <backup><duration>3</duration></backup>
      <note><pitch><step>G</step><octave>2</octave></pitch><duration>1</duration><voice>2</voice><type>quarter</type></note>
      <note><pitch><step>D</step><octave>3</octave></pitch><duration>2</duration><voice>2</voice><type>half</type></note>
    </measure>
    <measure number="2">
      <note><pitch><step>B</step><octave>3</octave></pitch><duration>3</duration><voice>1</voice><type>half</type><dot/></note>
    </measure>
    <measure number="3">
      <barline location="left"><ending number="1" type="start">1.</ending></barline>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>3</duration><voice>1</voice><type>half</type><dot/></note>
      <barline location="right"><ending number="1" type="stop"/><repeat direction="backward"/></barline>
    </measure>
    <measure number="4">
      <barline location="left"><ending number="2" type="start">2.</ending></barline>
      <note><pitch><step>G</step><octave>3</octave></pitch><duration>3</duration><voice>1</voice><type>half</type><dot/></note>
      <barline location="right"><bar-style>light-heavy</bar-style><ending number="2" type="discontinue"/></barline>
    </measure>
  </part>
</score-partwise>
`;

const clarinet = `${HEAD('B-flat clarinet: written and sounding pitch')}
  <part-list>
    <score-part id="P1">
      <part-name>Clarinet in B♭</part-name>
      <score-instrument id="P1-I1"><instrument-name>Clarinet</instrument-name></score-instrument>
      <midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>72</midi-program></midi-instrument>
    </score-part>
  </part-list>
  <part id="P1">
    <measure number="1">
      <attributes>
        <divisions>1</divisions>
        <!-- Written in D major so that it sounds in C major. -->
        <key><fifths>2</fifths></key>
        <time><beats>4</beats><beat-type>4</beat-type></time>
        <clef><sign>G</sign><line>2</line></clef>
        <transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose>
      </attributes>
      ${n('D', 4, 1, 'quarter')}
      ${n('E', 4, 1, 'quarter')}
      ${n('F#', 4, 1, 'quarter')}
      ${n('G', 4, 1, 'quarter')}
    </measure>
  </part>
</score-partwise>
`;

const drum = (id, step, octave, duration, type, extra = '') => `<note>${extra}<unpitched><display-step>${step}</display-step><display-octave>${octave}</display-octave></unpitched><duration>${duration}</duration><instrument id="${id}"/><voice>1</voice><type>${type}</type></note>`;
const percussion = `${HEAD('Drum beat with unpitched notes')}
  <part-list>
    <score-part id="P1">
      <part-name>Drum Set</part-name>
      <score-instrument id="P1-X1"><instrument-name>Bass Drum</instrument-name></score-instrument>
      <score-instrument id="P1-X2"><instrument-name>Snare</instrument-name></score-instrument>
      <score-instrument id="P1-X3"><instrument-name>Closed Hi-Hat</instrument-name></score-instrument>
      <midi-instrument id="P1-X1"><midi-channel>10</midi-channel><midi-unpitched>37</midi-unpitched></midi-instrument>
      <midi-instrument id="P1-X2"><midi-channel>10</midi-channel><midi-unpitched>39</midi-unpitched></midi-instrument>
      <midi-instrument id="P1-X3"><midi-channel>10</midi-channel><midi-unpitched>43</midi-unpitched></midi-instrument>
    </score-part>
  </part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>2</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>percussion</sign></clef></attributes>
      <direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>96</per-minute></metronome></direction-type><sound tempo="96"/></direction>
      ${[0, 1, 2, 3].map((beat) => `${drum('P1-X3', 'G', 5, 1, 'eighth')}\n      ${drum(beat % 2 ? 'P1-X2' : 'P1-X1', beat % 2 ? 'C' : 'F', beat % 2 ? 5 : 4, 1, 'eighth', '<chord/>')}\n      ${drum('P1-X3', 'G', 5, 1, 'eighth')}`).join('\n      ')}
    </measure>
  </part>
</score-partwise>
`;

// ---------------------------------------------------------------- compressed .mxl (a ZIP with META-INF/container.xml)
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (bytes) => { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
/** A ZIP archive with stored (uncompressed) entries, which every MusicXML reader accepts. */
export function storedZip(files) {
  const enc = new TextEncoder();
  const local = [], central = [];
  let offset = 0;
  const u16 = (v) => [v & 0xff, (v >> 8) & 0xff];
  const u32 = (v) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff];
  for (const [name, text] of files) {
    const data = enc.encode(text), nameBytes = enc.encode(name), crc = crc32(data);
    // version 20, flags 0, method 0 (stored), fixed DOS date 2026-12-04 00:00
    const common = [...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(((2026 - 1980) << 9) | (12 << 5) | 4), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nameBytes.length), ...u16(0)];
    const header = [0x50, 0x4b, 0x03, 0x04, ...common, ...nameBytes];
    central.push([0x50, 0x4b, 0x01, 0x02, ...u16(20), ...common, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset), ...nameBytes]);
    local.push(...header, ...data);
    offset += header.length + data.length;
  }
  const dir = central.flat();
  return Uint8Array.from([...local, ...dir, 0x50, 0x4b, 0x05, 0x06, ...u16(0), ...u16(0), ...u16(central.length), ...u16(central.length), ...u32(dir.length), ...u32(offset), ...u16(0)]);
}
const CONTAINER = `<?xml version="1.0" encoding="UTF-8"?>
<container><rootfiles><rootfile full-path="score.musicxml" media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>
`;

const text = (s) => new TextEncoder().encode(s);
export default [
  {
    file: 'hello-world.musicxml', xml: helloWorld, bytes: text(helloWorld), title: 'Hello world: one whole note',
    description: 'The smallest complete score: one part, one measure, divisions 1 and a whole-note middle C. It is the skeleton explained at the top of this page.',
    expect: { parts: 1, notes: 1, playedMeasures: 1, pitches: [60], durationSeconds: 2 },
  },
  {
    file: 'scale-and-chords.musicxml', xml: scaleAndChords, bytes: text(scaleAndChords), title: 'Scale, chords and a tie',
    description: 'Divisions 2 (so eighth notes are 1), a tempo of 100 BPM, a scale with two eighth notes, two four-note chords written with <chord/>, and a D5 tied over the barline into bar 4.',
    expect: { parts: 1, notes: 17, playedMeasures: 4, pitches: [60, 62, 64, 65, 67], durationSeconds: 9.6 },
  },
  {
    file: 'two-parts-repeat.musicxml', xml: twoPartsRepeat, bytes: text(twoPartsRepeat), title: 'Two parts, two voices, a repeat with endings',
    description: 'Flute and piano in 3/4 and G major. The piano has two voices in bar 1, separated by <backup>. Bars 1–2 repeat with a first ending (bar 3) and a second ending (bar 4), so the bars play in the order 1, 2, 3, 1, 2, 4. Dynamics change from p to f, and the parts set MIDI programs, volume and pan.',
    expect: { parts: 2, notes: 20, playedMeasures: 6, pitches: [79, 78, 76, 74, 81], durationSeconds: 9 },
  },
  {
    file: 'transposing-clarinet.musicxml', xml: clarinet, bytes: text(clarinet), title: 'A transposing instrument',
    description: 'A B♭ clarinet part written as D, E, F♯, G in D major. The <transpose> element (chromatic −2) says it sounds a major second lower, so a correct converter plays C, D, E, F: MIDI 60, 62, 64, 65.',
    expect: { parts: 1, notes: 4, playedMeasures: 1, pitches: [60, 62, 64, 65], durationSeconds: 2 },
  },
  {
    file: 'drum-beat-unpitched.musicxml', xml: percussion, bytes: text(percussion), title: 'Drums with unpitched notes',
    description: 'A one-bar rock beat on a percussion clef. Notes use <unpitched> with a display position on the staff, and each points to an <instrument>. The part list maps those instruments to General MIDI drums with <midi-unpitched> (numbered from 1, so 37 is note 36, Bass Drum 1).',
    expect: { parts: 1, notes: 12, playedMeasures: 1, pitches: [36, 42, 42, 38, 42], durationSeconds: 2.5 },
  },
  {
    file: 'scale-and-chords.mxl', xml: scaleAndChords, bytes: storedZip([['META-INF/container.xml', CONTAINER], ['score.musicxml', scaleAndChords]]), title: 'The same score, compressed (.mxl)',
    description: 'A compressed MusicXML file is a ZIP archive. META-INF/container.xml names the score file inside it. This archive holds the “Scale, chords and a tie” score and opens in any program that reads .mxl.',
    expect: { parts: 1, notes: 17, playedMeasures: 4, pitches: [60, 62, 64, 65, 67], durationSeconds: 9.6 },
  },
];
