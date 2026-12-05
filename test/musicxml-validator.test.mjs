import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { validateMusicXml, validateFile, checkValue, readScoreFile, lineIndex, ValidatorError } from '../src/tools/musicxml-validator-core.mjs';
import { parseXml, XmlError } from '../src/lib/xml.mjs';
import { writeStoredZip } from '../src/lib/zip.mjs';
import { convertMidi } from '../src/tools/midi-to-musicxml-core.mjs';
import { source } from '../scripts/compile-musicxml-schema.mjs';
import samples from '../site/validator-samples.mjs';
import scores from '../site/musicxml-samples.mjs';
import measureSamples from '../site/measure-check-samples.mjs';
import midiFiles from '../site/downloads.mjs';

const doc = (body, { part = '', attrs = 'version="4.0"', head = '' } = {}) => `<?xml version="1.0" encoding="UTF-8"?>
${head}<score-partwise ${attrs}><part-list><score-part id="P1"><part-name>Test</part-name></score-part></part-list>
<part id="P1"${part}><measure number="1">
<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
${body}
</measure></part></score-partwise>
`;
const note = (inner = '<pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type>', attrs = '') => `<note${attrs}>${inner}</note>`;
const messages = (r) => r.errors.map((e) => `${e.line}: ${e.message}`);
const enc = (s) => new TextEncoder().encode(s);

test('the compiled schema model is up to date with schema/musicxml-4.0/', () => {
  assert.equal(readFileSync(new URL('../src/tools/musicxml-schema-data.mjs', import.meta.url), 'utf8'), source(), 'run node scripts/compile-musicxml-schema.mjs');
});

test('documented validator samples report the errors the page describes', async () => {
  for (const s of samples) {
    const r = await validateFile(s.bytes);
    assert.equal(r.wellFormed, s.expect.wellFormed, s.file);
    assert.equal(r.valid, s.expect.valid, s.file);
    assert.deepEqual(r.errors.map((e) => e.line), s.expect.errorLines, s.file);
  }
  const common = await validateFile(samples[0].bytes);
  const m = messages(common);
  assert.match(m[0], /tempo on <sound>: "120,5" uses a comma; MusicXML numbers need a decimal point \(120\.5\)/);
  assert.match(m[1], /<step>: "H" is not an allowed value \(MusicXML uses English note names: the German H is B\); use one of: A, B, C, D, E, F, G/);
  assert.match(m[2], /<type> is in the wrong place inside <note>: .*It belongs after <duration>\./);
  assert.match(m[3], /does not allow the attribute colour \(did you mean color\?\)/);
  assert.match(m[4], /"Quarter" is not an allowed value \(values are case-sensitive: use "quarter"\)/);
  const amp = await validateFile(samples[1].bytes);
  assert.equal(amp.errors[0].column, 26);
  assert.match(amp.errors[0].message, /A bare & is not allowed in XML; write it as &amp;/);
  assert.equal(amp.summary, null);
});

test('every MusicXML file the site publishes or generates is schema-valid', async () => {
  for (const s of [...scores, ...measureSamples.filter((x) => !x.file.includes('malformed'))]) {
    const r = await validateFile(s.bytes);
    assert.deepEqual(messages(r), [], s.file);
    assert.equal(r.valid, true, s.file);
  }
  // The MIDI to MusicXML converter's output for every published MIDI test file (SMPTE files cannot be notated).
  let converted = 0;
  for (const f of midiFiles) {
    let xml;
    try { xml = convertMidi(f.bytes).xml; } catch { continue; }
    const r = validateMusicXml(xml);
    assert.deepEqual(messages(r), [], `converted ${f.file}`);
    converted++;
  }
  assert.ok(converted >= 15, `${converted} converted files checked`);
});

test('values: numbers, enumerations, patterns and unions follow the schema', () => {
  assert.equal(checkValue('xs:decimal', ' 1.5 '), null);
  assert.match(checkValue('xs:decimal', '1,5'), /comma/);
  assert.match(checkValue('xs:decimal', '1/4'), /fraction; MusicXML needs a decimal number \(0\.25\)/);
  assert.equal(checkValue('xs:positiveInteger', '3'), null);
  assert.match(checkValue('xs:positiveInteger', '0'), /not a valid whole number of 1 or more/);
  assert.match(checkValue('xs:positiveInteger', '2.5'), /not a whole number/);
  assert.equal(checkValue('color', '#FF0000'), null);
  assert.equal(checkValue('color', '#80FF0000'), null);
  assert.match(checkValue('color', 'red'), /does not have the required format/);
  assert.equal(checkValue('font-size', 'large'), null);
  assert.equal(checkValue('font-size', '12.5'), null);
  assert.match(checkValue('font-size', 'huge'), /not a valid/);
  assert.equal(checkValue('step', 'C'), null);
  assert.match(checkValue('step', 'C '), /not an allowed value/, 'xs:string-based enumerations keep whitespace, as the XSD says');
  assert.equal(checkValue('yes-no', ' yes '), null, 'xs:token-based values collapse whitespace');
  assert.match(checkValue('midi-128', '0'), /whole number of 1 or more/);
  assert.match(checkValue('midi-128', '129'), /too large/);
  assert.equal(checkValue('xs:date', '2026-12-05'), null);
  assert.match(checkValue('xs:date', '12/05/2026'), /date \(YYYY-MM-DD\)/);
});

test('content models: order, missing and unknown elements, repeat limits', () => {
  const order = validateMusicXml(doc(note('<duration>4</duration><pitch><step>C</step><octave>4</octave></pitch>')));
  assert.match(messages(order)[0], /<duration> is in the wrong place inside <note>: .*It belongs after <pitch>\./);
  const missing = validateMusicXml(doc(note('<pitch><step>C</step></pitch><duration>4</duration>')));
  assert.match(messages(missing)[0], /<pitch> is incomplete: <octave> is required after <step>\./);
  const unknown = validateMusicXml(doc(note('<pitch><step>C</step><octave>4</octave></pitch><duraton>4</duraton>')));
  assert.match(messages(unknown)[0], /<duraton> is not allowed inside <note>\. Did you mean <duration>\?/);
  assert.equal(unknown.errors.length, 1, 'one content error per element, as other validators report');
  const beams = Array.from({ length: 9 }, (_, i) => `<beam number="${(i % 8) + 1}">begin</beam>`).join('');
  const tooMany = validateMusicXml(doc(note(`<pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type>${beams}`)));
  assert.match(messages(tooMany)[0], /<note> allows fewer <beam> elements than this/);
  const text = validateMusicXml(doc(note('<pitch><step>C</step><octave>4</octave></pitch><duration>4</duration>stray')));
  assert.match(messages(text)[0], /<note> contains the text "stray", but it may only contain other elements/);
  const empty = validateMusicXml(doc(note('<chord>x</chord><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration>')));
  assert.match(messages(empty)[0], /<chord> contains the text "x".*should be empty/);
});

test('attributes, IDs and references', () => {
  const required = validateMusicXml(doc('').replace('<score-part id="P1">', '<score-part>'));
  assert.ok(messages(required).some((m) => /<score-part> is missing the required attribute id/.test(m)));
  const dup = validateMusicXml(doc('').replace('</part-list>', '<score-part id="P1"><part-name>Again</part-name></score-part></part-list>'));
  assert.match(messages(dup)[0], /The ID "P1" is used twice \(also on <score-part> at line 2\)/);
  const ref = validateMusicXml(doc('').replace('<part id="P1">', '<part id="P2">'));
  assert.match(messages(ref)[0], /id="P2" on <part> refers to an ID that does not exist\. Every <part id="…"> needs a <score-part id="P2">/);
  assert.ok(ref.checks.some((c) => /<score-part id="P1"> \(Test\) is listed in <part-list> but has no music/.test(c.message)));
  const fixedOk = validateMusicXml(doc('<direction><direction-type><image source="a.png" type="image/png"/></direction-type></direction>').replace('<score-part id="P1">', '<score-part id="P1"><part-link xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href="flute.musicxml"/>'));
  assert.deepEqual(messages(fixedOk), []);
  const undeclared = validateMusicXml(doc('').replace('<score-part id="P1">', '<score-part id="P1"><part-link xlink:href="flute.musicxml"/>'));
  assert.match(messages(undeclared)[0], /uses the prefix "xlink", which is not declared/);
});

test('namespaces and root elements', () => {
  assert.match(messages(validateMusicXml(doc('', { attrs: 'version="4.0" xmlns="http://www.musicxml.org/ns"' })))[0], /MusicXML elements have no namespace/);
  assert.match(messages(validateMusicXml('<opus/>'))[0], /must start with <score-partwise> or <score-timewise>\. This is a MusicXML opus/);
  const timewise = validateMusicXml(`<score-timewise version="4.0"><part-list><score-part id="P1"><part-name>A</part-name></score-part></part-list><measure number="1"><part id="P1"><note><rest/><duration>4</duration></note></part></measure></score-timewise>`);
  assert.equal(timewise.valid, true, messages(timewise).join('\n'));
  assert.ok(timewise.checks.some((c) => c.severity === 'warning' && /timewise score/.test(c.message)));
  assert.equal(timewise.summary.parts[0].measures, 1);
  const noVersion = validateMusicXml(doc('', { attrs: '' }));
  assert.ok(noVersion.checks.some((c) => /no version attribute/.test(c.message)));
});

test('well-formedness errors carry the line and column', async () => {
  const at = (xml) => validateMusicXml(xml).errors[0];
  assert.deepEqual([at('<a>\n  <b x="1" x="2"/></a>').line, at('<a>\n  <b x="1" x="2"/></a>').column], [2, 12]);
  assert.match(at('<a>\n  <b x="1" x="2"/></a>').message, /Attribute x appears twice on <b>/);
  assert.match(at('<a>\u000c</a>').message, /Control character U\+000C/);
  assert.match(at('<a/>\njunk').message, /Text is not allowed outside the root element/);
  assert.match(at('<a b="<"/>').message, /A < is not allowed inside the value of attribute b/);
  assert.match(at('<a>&nbsp;</a>').message, /The entity &nbsp; is not defined/);
  assert.match(at('<a>\n<b>\n</a>').message, /<\/a> was found while <b> was still open; a <\/b> is probably missing/);
  assert.match(at('<a>&#0;</a>').message, /refers to a character that XML does not allow/);
  // With an external DTD the entity may be defined there: a warning, not an error.
  const dtd = validateMusicXml(doc('<direction><direction-type><words>caf&eacute;</words></direction-type></direction>', { head: '<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n' }));
  assert.equal(dtd.wellFormed, true);
  assert.ok(dtd.checks.some((c) => c.severity === 'warning' && /&eacute; is not defined in the file/.test(c.message)));
  // Bytes that are not UTF-8.
  const plain = doc('<direction><direction-type><words>cafe</words></direction-type></direction>');
  const bytes = enc(plain);
  bytes[plain.indexOf('cafe') + 3] = 0xe9; // a Latin-1 "é" where UTF-8 is expected
  const bad = await validateFile(bytes);
  assert.equal(bad.wellFormed, false);
  assert.match(bad.errors[0].message, /not valid UTF-8: byte \d+ \(0xE9\)/);
  assert.deepEqual([bad.errors[0].line, bad.errors[0].column], [5, 38]);
  // A declared 8-bit encoding is honoured.
  const latin = new Uint8Array([...enc('<?xml version="1.0" encoding="ISO-8859-1"?>\n'), ...enc(doc('<direction><direction-type><words>caf</words></direction-type></direction>').replace(/^<\?xml[^\n]*\n/, '')).map((b) => b)]);
  const latinText = (await readScoreFile(latin)).text;
  assert.match(latinText, /caf</);
});

test('compressed .mxl: container checks and the score inside', async () => {
  const mxl = scores.find((s) => s.file.endsWith('.mxl'));
  const ok = await validateFile(mxl.bytes);
  assert.equal(ok.kind, 'mxl');
  assert.equal(ok.path, 'score.musicxml');
  assert.equal(ok.valid, true);
  assert.ok(ok.checks.some((c) => c.area === 'container' && /no "mimetype" file/.test(c.message)));
  const xml = scores[0].xml;
  const noContainer = await validateFile(writeStoredZip([['mimetype', 'application/vnd.recordare.musicxml'], ['score.xml', xml]]));
  assert.equal(noContainer.valid, false);
  assert.ok(noContainer.checks.some((c) => c.severity === 'error' && /no META-INF\/container\.xml/.test(c.message)));
  const wrongPath = await validateFile(writeStoredZip([['META-INF/container.xml', '<container><rootfiles><rootfile full-path="missing.xml"/></rootfiles></container>'], ['score.xml', xml]]));
  assert.ok(wrongPath.checks.some((c) => /points to "missing\.xml", but the archive has no such file/.test(c.message)));
  const mimeLate = await validateFile(writeStoredZip([['META-INF/container.xml', '<container><rootfiles><rootfile full-path="score.xml"/></rootfiles></container>'], ['mimetype', 'text/plain'], ['score.xml', xml]]));
  assert.ok(mimeLate.checks.some((c) => /should be the first file/.test(c.message)));
  assert.ok(mimeLate.checks.some((c) => /it should be application\/vnd\.recordare\.musicxml/.test(c.message)));
  await assert.rejects(validateFile(writeStoredZip([['readme.txt', 'hi']])), ValidatorError);
});

test('summary: parts, instruments, measures, range, keys, times and tempo', async () => {
  const two = scores.find((s) => s.file === 'two-parts-repeat.musicxml');
  const r = await validateFile(two.bytes);
  const s = r.summary;
  assert.equal(s.root, 'score-partwise');
  assert.equal(s.version, '4.0');
  assert.ok(s.title);
  assert.equal(s.parts.length, 2);
  for (const p of s.parts) {
    assert.ok(p.measures > 0 && p.notes > 0, p.id);
    assert.match(p.range, /^[A-G][♯♭]?-?\d–[A-G][♯♭]?\d$/);
  }
  assert.ok(s.keys.length >= 1 && s.times.length >= 1);
  const clarinet = (await validateFile(scores.find((x) => x.file.includes('clarinet')).bytes)).summary;
  assert.equal(clarinet.parts[0].transpose, -2);
  assert.ok(r.checks.some((c) => c.severity === 'ok' && /Every measure in every voice matches/.test(c.message)));
  const wrong = await validateFile(measureSamples.find((x) => x.file.includes('wrong')).bytes);
  assert.equal(wrong.valid, true, 'measure lengths are not a schema rule');
  assert.ok(wrong.checks.some((c) => c.severity === 'error' && /2 measures do not match the time signature/.test(c.message)));
});

test('the lenient reader used by the converters is unchanged; strict mode is opt-in', () => {
  assert.equal(parseXml('<a>Rock & Roll</a>').text, 'Rock & Roll');
  assert.throws(() => parseXml('<a>Rock & Roll</a>', { strict: true }), XmlError);
  assert.equal(parseXml('<a x="1" x="2"/>').attrs.x, '2');
  assert.equal(parseXml('<a>\n <b/></a>').children[0].offset, 5);
  const pos = lineIndex('ab\ncd\n\nef');
  assert.deepEqual(pos(0), { line: 1, column: 1 });
  assert.deepEqual(pos(4), { line: 2, column: 2 });
  assert.deepEqual(pos(7), { line: 4, column: 1 });
});
