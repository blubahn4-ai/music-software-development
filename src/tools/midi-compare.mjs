import { compareMidi, differencesCsv } from './compare-core.mjs';
import { parseSmf } from '../lib/smf.mjs';
import { errorMessage } from './midi-error.mjs';
import { fileSource, fetchSample, download, facts } from './file-tool.mjs';
import { track } from '../usage.mjs';

const $ = (id) => document.getElementById(id);
const root = $('cmp');
if (root) {
  const files = { a: null, b: null };
  let result = null;
  const error = $('cmp-error'), status = $('cmp-status');
  const MAX_ROWS = 300;
  const KIND = { added: 'Added', removed: 'Removed', moved: 'Moved', length: 'Length', velocity: 'Velocity' };
  const row = (cells) => { const tr = document.createElement('tr'); for (const c of cells) tr.append(Object.assign(document.createElement('td'), { textContent: String(c) })); return tr; };
  function run() {
    for (const k of ['a', 'b']) $(`cmp-${k}-name`).textContent = files[k] ? files[k].name : 'No file yet';
    if (!files.a || !files.b) { status.textContent = `Choose ${files.a ? 'file B' : files.b ? 'file A' : 'two MIDI files'} to compare.`; return; }
    error.textContent = '';
    const tolerance = $('cmp-tolerance').value;
    const source = files.a.source === files.b.source ? files.a.source : 'file';
    try {
      result = compareMidi(files.a.bytes, files.b.bytes, { basis: $('cmp-basis').value, tolerance: tolerance === '' ? undefined : Number(tolerance) });
    } catch (e) {
      result = null;
      $('cmp-report').hidden = true;
      error.textContent = `Could not compare: ${errorMessage(e)}`;
      status.textContent = '';
      track('midi-compare', 'error', source);
      return;
    }
    const n = result.notes;
    facts($('cmp-facts'), [
      ['Verdict', result.identical ? 'The files are musically identical on this basis.' : `${result.differences.length} note difference(s), ${result.metadata.length} metadata difference(s), ${result.controllers.length} controller count difference(s).`],
      ['Notes', `A has ${n.a}, B has ${n.b}. ${n.matched} paired: ${n.identical} identical, ${n.changed} changed. ${n.removed} only in A, ${n.added} only in B.`],
      ['Compared in', `${result.basis === 'beats' ? 'beats, so a different tempo or PPQ alone does not move notes' : 'seconds'}; timing tolerance: ${$('cmp-tolerance').selectedOptions[0].textContent.toLowerCase()}`],
    ]);
    $('cmp-meta').replaceChildren(...result.metadata.map((m) => row([m.what, m.a, m.b])));
    $('cmp-meta-wrap').hidden = !result.metadata.length;
    $('cmp-notes').replaceChildren(...result.differences.slice(0, MAX_ROWS).map((d) => row([KIND[d.kind], d.channel, d.note, d.a || '—', d.b || '—', d.detail])));
    $('cmp-notes-wrap').hidden = !result.differences.length;
    $('cmp-more').textContent = result.differences.length > MAX_ROWS ? `Showing the first ${MAX_ROWS} of ${result.differences.length}; the CSV has them all.` : '';
    $('cmp-cc').replaceChildren(...result.controllers.map((c) => row([c.channel, `CC ${c.controller}`, c.a, c.b])));
    $('cmp-cc-wrap').hidden = !result.controllers.length;
    $('cmp-report').hidden = false;
    status.textContent = result.identical ? 'No differences found.' : 'Differences listed below, earliest first.';
    track('midi-compare', 'run', source);
  }
  for (const k of ['a', 'b']) fileSource({ input: $(`cmp-${k}-file`), drop: $(`cmp-${k}-drop`), onFile: (f) => {
    // Say at once that a file cannot be read, not only after the second one was chosen.
    let problem = '';
    try { parseSmf(f.bytes); } catch (e) { problem = `File ${k.toUpperCase()}, ${f.name}: ${errorMessage(e)}`; track('midi-compare', 'error', f.source); }
    files[k] = problem ? null : f;
    result = null;
    $('cmp-report').hidden = true;
    error.textContent = problem;
    run();
  } });
  $('cmp-sample').addEventListener('click', async () => {
    try {
      [files.a, files.b] = await Promise.all([fetchSample('/downloads/compare-original.mid'), fetchSample('/downloads/compare-edited.mid')]);
      run();
    } catch (e) { error.textContent = e.message; }
  });
  $('cmp-swap').addEventListener('click', () => { [files.a, files.b] = [files.b, files.a]; run(); });
  for (const id of ['cmp-basis', 'cmp-tolerance']) $(id).addEventListener('change', run);
  $('cmp-csv').addEventListener('click', () => {
    if (!result) return;
    download(differencesCsv(result), 'midi-comparison.csv', 'text/csv');
    track('midi-compare', 'download', files.a?.source === files.b?.source ? files.a.source : 'file');
  });
  run();
}
