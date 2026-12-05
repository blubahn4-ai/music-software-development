import { checkMeasures, quarters, describeLength, MAX_BYTES } from './measure-check-core.mjs';
import { fileSource, fetchSample, facts } from './file-tool.mjs';
import { track } from '../usage.mjs';

const $ = (id) => document.getElementById(id);
const root = $('mxc');
if (root) {
  const error = $('mxc-error'), report = $('mxc-report'), status = $('mxc-status');
  const decode = (bytes) => {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
    return new TextDecoder().decode(bytes);
  };
  const LABELS = ['Status', 'Part', 'Measure', 'Voice', 'Expected', 'Found', 'Difference', 'Details'];
  const cell = (text, i) => { const td = Object.assign(document.createElement('td'), { textContent: text }); td.dataset.label = LABELS[i]; return td; };
  function run({ name, bytes, source }) {
    error.textContent = '';
    report.hidden = true;
    if (bytes.length > MAX_BYTES) { error.textContent = `${name} is larger than 10 MB, so it was not checked.`; return; }
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) { error.textContent = `${name} is a compressed .mxl file. Export uncompressed MusicXML (.musicxml) from your notation program and check that instead.`; return; }
    let result;
    try { result = checkMeasures(decode(bytes)); } catch (e) { error.textContent = `${name}: ${e.message}`; status.textContent = ''; track('musicxml-measure-checker', 'error', source); return; }
    track('musicxml-measure-checker', 'run', source);
    const problems = result.findings.filter((f) => f.severity !== 'info');
    facts($('mxc-facts'), [
      ['File', name],
      ['Title', result.title || '(none)'],
      ['Parts', result.parts.map((p) => `${p.name} (${p.measures} measures)`).join(', ')],
      ['Measures checked', String(result.measuresChecked)],
      ['Result', problems.length ? `${problems.length} problem${problems.length === 1 ? '' : 's'} found` : 'Every measure adds up to its time signature'],
    ]);
    $('mxc-rows').replaceChildren(...result.findings.map((f) => {
      const tr = document.createElement('tr');
      tr.className = `mxc-${f.severity}`;
      tr.append(...[
        f.severity === 'error' ? 'Error' : f.severity === 'warning' ? 'Check' : 'OK',
        f.partName,
        f.measure === String(f.index) ? f.measure : `${f.measure} (position ${f.index} in the part)`,
        f.voice ? `Voice ${f.voice}${f.staff !== '1' ? `, staff ${f.staff}` : ''}` : 'All voices',
        f.expected ? `${quarters(f.expected)} quarter notes${f.timeSignature ? ` (${f.timeSignature})` : ''}` : '—',
        f.actual ? `${quarters(f.actual)} quarter notes` : '—',
        f.difference ? `${f.direction === 'over' ? 'Over' : 'Under'} by ${describeLength(f.difference)}` : '—',
        f.message + (f.lastNote ? ` Last note: ${f.lastNote}.` : ''),
      ].map(cell));
      return tr;
    }));
    $('mxc-table').hidden = result.findings.length === 0;
    $('mxc-notes').replaceChildren(...result.notes.map((t) => Object.assign(document.createElement('li'), { textContent: t })));
    report.hidden = false;
    status.textContent = problems.length ? `Checked ${name}: ${problems.length} measure problem(s) found.` : `Checked ${name}: every measure adds up.`;
  }
  fileSource({ input: $('mxc-file'), drop: $('mxc-drop'), onFile: run });
  $('mxc-sample').addEventListener('click', async () => {
    try { run(await fetchSample($('mxc-sample-file').value)); } catch (e) { error.textContent = e.message; }
  });
}
