import { convertMidi } from './midi-to-musicxml-core.mjs';
import { fileSource, fetchSample, download, facts, rename } from './file-tool.mjs';
import { errorMessage } from './midi-error.mjs';
import { track } from '../usage.mjs';

const $ = (id) => document.getElementById(id);
const root = $('m2x');
if (root) {
  let loaded = null, result = null;
  const error = $('m2x-error'), report = $('m2x-report');
  function run() {
    if (!loaded) return;
    error.textContent = '';
    try {
      result = convertMidi(loaded.bytes, { grid: Number($('m2x-grid').value), splitBy: $('m2x-split').value, includeDrums: $('m2x-drums').checked });
    } catch (e) {
      result = null;
      report.hidden = true;
      error.textContent = `Could not convert ${loaded.name}. ${errorMessage(e)}`;
      track('midi-to-musicxml', 'error', loaded.source);
      return;
    }
    facts($('m2x-facts'), [
      ['File', loaded.name],
      ['Parts', String(result.parts.length)],
      ['Measures', String(result.measures)],
      ['Divisions per quarter', String(result.divisions)],
      ['Size', `${new TextEncoder().encode(result.xml).length.toLocaleString('en')} bytes of MusicXML`],
    ]);
    $('m2x-parts').replaceChildren(...result.parts.map((p) => {
      const tr = document.createElement('tr');
      for (const v of [p.name, p.channel + 1, p.notes, p.voices]) { const td = document.createElement('td'); td.textContent = String(v); tr.append(td); }
      return tr;
    }));
    $('m2x-warnings').replaceChildren(...result.warnings.map((w) => Object.assign(document.createElement('li'), { textContent: w })));
    const lines = result.xml.replace(/></g, '>\n<').split('\n');
    $('m2x-preview').textContent = lines.slice(0, 80).join('\n') + (lines.length > 80 ? `\n… ${lines.length - 80} more lines in the download` : '');
    report.hidden = false;
    track('midi-to-musicxml', 'run', loaded.source);
    $('m2x-status').textContent = `Converted ${loaded.name}: ${result.parts.length} part(s), ${result.measures} measure(s).`;
  }
  fileSource({ input: $('m2x-file'), drop: $('m2x-drop'), onFile: (f) => { loaded = f; run(); } });
  $('m2x-sample').addEventListener('click', async () => {
    try { loaded = await fetchSample($('m2x-sample-file').value); run(); } catch (e) { error.textContent = e.message; }
  });
  for (const id of ['m2x-grid', 'm2x-split', 'm2x-drums']) $(id).addEventListener('change', run);
  $('m2x-download').addEventListener('click', () => { if (result) { download(result.xml, rename(loaded.name, '.musicxml'), 'application/vnd.recordare.musicxml+xml'); track('midi-to-musicxml', 'download', loaded.source); } });
}
