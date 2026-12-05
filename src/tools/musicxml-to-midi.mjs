import { convertMusicXml, readMusicXmlBytes } from './musicxml-to-midi-core.mjs';
import { parseSmf, summarize, GM_PROGRAMS } from '../lib/smf.mjs';
import { fileSource, fetchSample, download, facts, rename } from './file-tool.mjs';
import { track } from '../usage.mjs';
import { addPlayResultLink } from './handoff.mjs';

const $ = (id) => document.getElementById(id);
const root = $('x2m');
if (root) {
  let loaded = null, result = null;
  const error = $('x2m-error'), report = $('x2m-report');
  async function run() {
    if (!loaded) return;
    error.textContent = '';
    try {
      const text = await readMusicXmlBytes(loaded.bytes);
      result = convertMusicXml(text, { unfoldRepeats: $('x2m-repeats').checked });
    } catch (e) {
      result = null;
      report.hidden = true;
      error.textContent = `Could not convert ${loaded.name}: ${e.message}`;
      track('musicxml-to-midi', 'error', loaded.source);
      return;
    }
    const sum = summarize(parseSmf(result.bytes));
    facts($('x2m-facts'), [
      ['File', loaded.name],
      ['Title', result.title || '(none)'],
      ['Parts', String(result.parts.length)],
      ['Measures', result.playedMeasures === result.measures ? String(result.measures) : `${result.measures} written, ${result.playedMeasures} played with repeats`],
      ['Notes', result.notes.toLocaleString('en')],
      ['Length', `${sum.durationSeconds.toFixed(2)} s`],
      ['MIDI file', `format 1, 480 ticks per quarter, ${result.bytes.length.toLocaleString('en')} bytes`],
    ]);
    $('x2m-parts').replaceChildren(...result.parts.map((p) => {
      const tr = document.createElement('tr');
      const program = p.channel === 9 ? 'Drums (channel 10)' : p.program !== null ? `${p.program + 1}. ${GM_PROGRAMS[p.program]}` : 'Not set (players use piano)';
      for (const v of [p.name, p.channel + 1, program, p.notes]) { const td = document.createElement('td'); td.textContent = String(v); tr.append(td); }
      return tr;
    }));
    $('x2m-warnings').replaceChildren(...result.warnings.map((w) => Object.assign(document.createElement('li'), { textContent: w })));
    report.hidden = false;
    track('musicxml-to-midi', 'run', loaded.source);
    $('x2m-status').textContent = `Converted ${loaded.name}: ${result.notes} notes in ${result.parts.length} part(s).`;
  }
  fileSource({ input: $('x2m-file'), drop: $('x2m-drop'), onFile: (f) => { loaded = f; run(); } });
  $('x2m-sample').addEventListener('click', async () => {
    try { loaded = await fetchSample($('x2m-sample-file').value); run(); } catch (e) { error.textContent = e.message; }
  });
  $('x2m-repeats').addEventListener('change', run);
  $('x2m-download').addEventListener('click', () => { if (result) { download(result.bytes, rename(loaded.name, '.mid'), 'audio/midi'); track('musicxml-to-midi', 'download', loaded.source); } });
  addPlayResultLink($('x2m-download'), () => (result ? { bytes: result.bytes, name: rename(loaded.name, '.mid') } : null));
}
