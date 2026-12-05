import { changeTempo } from './tempo-change-core.mjs';
import { parseSmf, summarize } from '../lib/smf.mjs';
import { formatTime, errorMessage } from './midi-file-analyzer.mjs';
import { fileSource, fetchSample, download, facts, rename } from './file-tool.mjs';
import { track } from '../usage.mjs';
import { addPlayResultLink } from './handoff.mjs';

const $ = (id) => document.getElementById(id);
const root = $('tch');
if (root) {
  let loaded = null, result = null;
  const error = $('tch-error'), status = $('tch-status');
  const mode = () => root.querySelector('input[name="tch-mode"]:checked').value;
  const bpmText = (list) => (list.length ? list.map((b) => `${b} BPM`).join(', ') : 'none (players use 120 BPM)');
  function syncFields() {
    $('tch-factor-row').hidden = mode() !== 'scale';
    $('tch-bpm-row').hidden = mode() === 'scale';
  }
  function show(file) {
    loaded = file;
    error.textContent = '';
    $('tch-report').hidden = true;
    try {
      const s = summarize(parseSmf(file.bytes));
      const tempos = s.tempoChanges.map((c) => Math.round(c.bpm * 100) / 100);
      status.textContent = `${file.name}: ${formatTime(s.durationSeconds, 2)} long; tempo ${bpmText(tempos)}.`;
      if (tempos.length) $('tch-bpm').value = String(tempos[0]);
      $('tch-apply').disabled = false;
    } catch (e) {
      status.textContent = '';
      error.textContent = `${file.name}: ${errorMessage(e)}`;
      track('midi-tempo-changer', 'error', file.source);
      $('tch-apply').disabled = true;
    }
  }
  fileSource({ input: $('tch-file'), drop: $('tch-drop'), onFile: show });
  $('tch-sample').addEventListener('click', async () => { try { show(await fetchSample($('tch-sample-file').value)); } catch (e) { error.textContent = e.message; } });
  for (const r of root.querySelectorAll('input[name="tch-mode"]')) r.addEventListener('change', syncFields);
  $('tch-apply').addEventListener('click', () => {
    if (!loaded) return;
    error.textContent = '';
    try {
      result = changeTempo(loaded.bytes, { mode: mode(), factor: Number($('tch-factor').value) / 100, bpm: Number($('tch-bpm').value) });
    } catch (e) { error.textContent = e.message; $('tch-report').hidden = true; track('midi-tempo-changer', 'error', loaded.source); return; }
    track('midi-tempo-changer', 'run', loaded.source);
    facts($('tch-facts'), [
      ['Before', `${formatTime(result.before.durationSeconds, 2)}; tempo ${bpmText(result.before.tempos)}`],
      ['After', `${formatTime(result.after.durationSeconds, 2)}; tempo ${bpmText(result.after.tempos)}`],
      ['Notes', `${result.after.notes} (unchanged)`],
    ]);
    $('tch-report').hidden = false;
    status.textContent = `Changed the tempo of ${loaded.name}. Download the new file below.`;
  });
  $('tch-download').addEventListener('click', () => { if (result) track('midi-tempo-changer', 'download', loaded.source); if (result) download(result.bytes, rename(loaded.name, `-${mode() === 'scale' ? `${$('tch-factor').value}pct` : `${$('tch-bpm').value}bpm`}.mid`), 'audio/midi'); });
  addPlayResultLink($('tch-download'), () => (result ? { bytes: result.bytes, name: rename(loaded.name, '-tempo.mid') } : null));
  syncFields();
}
