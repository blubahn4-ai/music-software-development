import assert from 'node:assert/strict';
import test from 'node:test';
import { checkMeasures, MeasureCheckError, describeLength, quarters, frac, MAX_BYTES } from '../src/tools/measure-check-core.mjs';
import samples from '../site/measure-check-samples.mjs';
import scores from '../site/musicxml-samples.mjs';

const score = (measures, { time = '<time><beats>4</beats><beat-type>4</beat-type></time>', divisions = 1 } = {}) => `<?xml version="1.0"?>
<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Test</part-name></score-part></part-list>
<part id="P1">${measures.map((m, i) => `<measure number="${i + 1}">${i === 0 ? `<attributes><divisions>${divisions}</divisions>${time}</attributes>` : ''}${m}</measure>`).join('')}</part></score-partwise>`;
const n = (d, extra = '') => `<note>${extra}<pitch><step>C</step><octave>4</octave></pitch><duration>${d}</duration></note>`;
const pick = (r) => r.findings.map((f) => [f.part, f.measure, f.severity, f.direction, f.difference ? `${f.difference.n}/${f.difference.d}` : null]);

test('the four documented fixtures: pickup, voices, wrong length, malformed', () => {
  assert.equal(samples.length, 4);
  for (const s of samples) {
    if (s.expect.error) {
      assert.throws(() => checkMeasures(s.xml), (e) => e instanceof MeasureCheckError && s.expect.error.test(e.message), s.file);
      continue;
    }
    const r = checkMeasures(s.xml);
    assert.equal(r.ok, s.expect.ok, `${s.file} ok`);
    assert.equal(r.measuresChecked, s.expect.measures, `${s.file} measures`);
    assert.deepEqual(pick(r), s.expect.findings, `${s.file} findings`);
  }
  const wrong = checkMeasures(samples.find((s) => s.file.includes('wrong')).xml);
  assert.equal(wrong.findings[0].partName, 'Flute');
  assert.equal(wrong.findings[0].lastNote, 'D6, duration 1');
  assert.match(wrong.findings[0].message, /^An eighth note too long: the measure holds 4 1\/2 quarter notes but 4\/4 allows 4\./);
  assert.match(wrong.findings[1].message, /^A quarter note too short: .* 4\/4 needs 4\./);
});

test('every MusicXML sample on the site passes', () => {
  for (const s of scores.filter((x) => x.file.endsWith('.musicxml'))) assert.deepEqual(checkMeasures(s.xml).findings.filter((f) => f.severity !== 'info'), [], s.file);
});

test('voices: a voice that stops early is reported with its voice and staff', () => {
  const r = checkMeasures(score([`${n(4, '')}<backup><duration>4</duration></backup><note><pitch><step>E</step><octave>4</octave></pitch><duration>3</duration><voice>2</voice><staff>2</staff></note>`]));
  assert.deepEqual(r.findings.map((f) => [f.severity, f.voice, f.staff, quarters(f.difference)]), [['warning', '2', '2', '1']]);
  assert.match(r.findings[0].message, /Voice 2 on staff 2 stops a quarter note before the end/);
  assert.equal(r.ok, false);
});

test('chords, grace notes, forward and exact fractions for triplets', () => {
  // Divisions 3: a triplet eighth is 1, so three of them fill one beat exactly.
  const triplets = `${n(1)}${n(1)}${n(1)}${n(3)}${n(3, '<chord/>')}${n(1, '<grace/>').replace('<duration>1</duration>', '')}<forward><duration>6</duration></forward>`;
  assert.deepEqual(checkMeasures(score([triplets], { divisions: 3 })).findings, []);
  const off = checkMeasures(score([`${n(1)}${n(1)}${n(9)}`], { divisions: 3 }));
  assert.equal(describeLength(off.findings[0].difference), 'a triplet eighth note');
});

test('time signatures: compound, changes and unmetered', () => {
  const compound = '<time><beats>3+2</beats><beat-type>8</beat-type></time>';
  assert.deepEqual(checkMeasures(score([n(5)], { time: compound, divisions: 2 })).findings, []);
  const change = score([n(4), `<attributes><time><beats>3</beats><beat-type>4</beat-type></time></attributes>${n(3)}`, n(4)]);
  // Measure 2 switches to 3/4 and is correct; measure 3 still has four beats, so it is one quarter over.
  assert.deepEqual(pick(checkMeasures(change)), [['P1', '3', 'error', 'over', '1/1']]);
  const free = checkMeasures(score([n(7)], { time: '<time><senza-misura/></time>' }));
  assert.deepEqual(free.findings, []);
  assert.match(free.notes[0], /senza-misura/);
});

test('pickup rules: unmarked short first measure gets a hint, backup before the start is an error', () => {
  const r = checkMeasures(score([n(1), n(4)]));
  assert.match(r.findings[0].message, /If this is a pickup, mark the measure implicit="yes"/);
  const back = checkMeasures(score([`${n(4)}<backup><duration>5</duration></backup>${n(4)}`]));
  assert.equal(back.findings[0].severity, 'error');
  assert.match(back.findings[0].message, /<backup> moves a quarter note before the start/);
});

test('files the checker refuses', () => {
  const bad = (text, re) => assert.throws(() => checkMeasures(text), (e) => e instanceof MeasureCheckError && re.test(e.message));
  bad('<score-timewise/>', /timewise/);
  bad('<html><body/></html>', /root element is <html>/);
  bad('<score-partwise><part-list/></score-partwise>', /no <part>/);
  bad('<score-partwise><part id="P1"><measure', /not well-formed XML on line 1/);
  bad('x'.repeat(MAX_BYTES + 1), /larger than 10 MB/);
  const noDivisions = checkMeasures('<score-partwise><part id="P1"><measure number="1"><note><rest/><duration>4</duration></note></measure></part></score-partwise>');
  assert.match(noDivisions.findings[0].message, /no <divisions>/);
  assert.equal(quarters(frac(9, 2)), '4 1/2');
});
