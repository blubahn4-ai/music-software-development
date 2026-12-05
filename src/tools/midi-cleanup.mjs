import { cleanMidi, channelSummary } from './cleanup-core.mjs';
import { compareMidi } from './compare-core.mjs';
import { errorMessage } from './midi-file-analyzer.mjs';
import { GM_PROGRAMS } from '../lib/smf.mjs';
import { fileSource, fetchSample, download, facts, rename } from './file-tool.mjs';
import { track } from '../usage.mjs';
import { addPlayResultLink } from './handoff.mjs';

const $ = (id) => document.getElementById(id);
const root = $('mcl');
if (root) {
  let loaded = null, result = null;
  const error = $('mcl-error'), status = $('mcl-status');
  const KIND = { added: 'Added', removed: 'Removed', moved: 'Moved', length: 'Length', velocity: 'Velocity' };
  const MAX_ROWS = 60;
  const num = (id) => Number($(id).value);
  function syncFields() {
    const mode = $('mcl-vel-mode').value;
    for (const [id, modes] of [['mcl-vel-percent-row', ['scale']], ['mcl-vel-value-row', ['set']], ['mcl-vel-target-row', ['compress']], ['mcl-vel-amount-row', ['compress']], ['mcl-vel-range-row', ['range']]]) $(id).hidden = !modes.includes(mode);
    $('mcl-q-options').hidden = !$('mcl-q-on').checked;
  }
  function show(file) {
    loaded = file;
    result = null;
    error.textContent = '';
    $('mcl-report').hidden = true;
    let summary;
    try { summary = channelSummary(file.bytes); } catch (e) {
      $('mcl-options').hidden = true; status.textContent = ''; error.textContent = `${file.name}: ${errorMessage(e)}`; track('midi-cleanup', 'error', file.source); return;
    }
    $('mcl-channels').replaceChildren(...summary.channels.map((c) => {
      const li = document.createElement('li');
      const label = document.createElement('label');
      label.className = 'cv-check';
      const box = Object.assign(document.createElement('input'), { type: 'checkbox', value: String(c.channel), checked: c.channel === 9 });
      const name = c.channel === 9 ? 'drums' : c.program !== undefined ? GM_PROGRAMS[c.program] : 'no program change';
      label.append(box, ` Remove channel ${c.channel + 1} (${name}), ${c.notes} notes${c.notes ? `, velocity ${c.minVelocity}–${c.maxVelocity}` : ''}`);
      li.append(label);
      return li;
    }));
    $('mcl-q-on').disabled = !summary.ppq;
    if (!summary.ppq) $('mcl-q-on').checked = false;
    $('mcl-options').hidden = false;
    syncFields();
    status.textContent = `${file.name}: format ${summary.format}, ${summary.channels.length} channel(s)${summary.ppq ? `, ${summary.ppq} ticks per quarter note` : ', SMPTE time (cannot be quantized)'}. Choose what to clean up.`;
    track('midi-cleanup', 'load', file.source);
  }
  function run() {
    if (!loaded) return;
    error.textContent = '';
    const options = {
      remove: [...$('mcl-channels').querySelectorAll('input:checked')].map((i) => Number(i.value)),
      velocity: { mode: $('mcl-vel-mode').value, percent: num('mcl-vel-percent'), value: num('mcl-vel-value'), target: num('mcl-vel-target'), amount: num('mcl-vel-amount'), min: num('mcl-vel-min'), max: num('mcl-vel-max') },
      quantize: $('mcl-q-on').checked ? { grid: $('mcl-q-grid').value, strength: num('mcl-q-strength'), swing: num('mcl-q-swing'), ends: $('mcl-q-ends').value, skipDrums: $('mcl-q-drums').checked } : null,
    };
    let comparison;
    try {
      result = cleanMidi(loaded.bytes, options);
      comparison = compareMidi(loaded.bytes, result.bytes, { tolerance: 0 });
    } catch (e) {
      result = null; $('mcl-report').hidden = true; error.textContent = `Could not clean up: ${errorMessage(e)}`; track('midi-cleanup', 'error', loaded.source); return;
    }
    const r = result.report;
    facts($('mcl-facts'), [
      ['Removed', options.remove.length ? `${r.removedNotes} notes (${r.removedEvents} events) on channel ${options.remove.map((c) => c + 1).join(', ')}` : 'nothing'],
      ['Velocity', options.velocity.mode === 'keep' ? 'unchanged' : `${r.velocityChanged} of ${r.notes} notes changed`],
      ['Quantize', options.quantize ? `${r.notesMoved} notes moved to the ${options.quantize.grid} grid${r.lengthsChanged ? `, ${r.lengthsChanged} lengths changed` : ''}` : 'off'],
      ['Before → after', `${comparison.notes.a} → ${comparison.notes.b} notes; ${comparison.notes.identical} unchanged, ${comparison.notes.changed} changed, ${comparison.notes.removed} removed`],
    ]);
    $('mcl-diff').replaceChildren(...comparison.differences.slice(0, MAX_ROWS).map((d) => {
      const tr = document.createElement('tr');
      for (const v of [KIND[d.kind], d.channel, d.note, d.a || '—', d.b || '—', d.detail]) tr.append(Object.assign(document.createElement('td'), { textContent: String(v) }));
      return tr;
    }));
    $('mcl-diff-wrap').hidden = !comparison.differences.length;
    $('mcl-more').textContent = comparison.differences.length > MAX_ROWS ? `Showing the first ${MAX_ROWS} of ${comparison.differences.length} changes. For the full list, compare the two files in the MIDI compare tool.` : '';
    $('mcl-report').hidden = false;
    status.textContent = `Cleaned ${loaded.name}. Check the changes below, then download.`;
    track('midi-cleanup', 'run', loaded.source);
  }
  fileSource({ input: $('mcl-file'), drop: $('mcl-drop'), onFile: show });
  $('mcl-sample').addEventListener('click', async () => { try { show(await fetchSample('/downloads/cleanup-sample.mid')); } catch (e) { error.textContent = e.message; } });
  for (const id of ['mcl-vel-mode', 'mcl-q-on']) $(id).addEventListener('change', syncFields);
  for (const id of ['mcl-q-strength', 'mcl-q-swing']) $(id).addEventListener('input', () => { root.querySelector(`output[for="${id}"]`).textContent = `${$(id).value}%`; });
  $('mcl-run').addEventListener('click', run);
  $('mcl-download').addEventListener('click', () => {
    if (!result) return;
    download(result.bytes, rename(loaded.name, '-clean.mid'), 'audio/midi');
    track('midi-cleanup', 'download', loaded.source);
  });
  addPlayResultLink($('mcl-download'), () => (result ? { bytes: result.bytes, name: rename(loaded.name, '-clean.mid') } : null));
  syncFields();
}
