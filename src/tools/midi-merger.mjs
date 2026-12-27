import { MAX_FILES, MAX_REPEATS, joinMidi, layerMidi } from './merge-core.mjs';
import { parseSmf, summarize } from '../lib/smf.mjs';
import { errorMessage } from './midi-error.mjs';
import { formatTime } from './midi-file-common.mjs';
import { damageNotice, download, facts, fetchSample, fileSource } from './file-tool.mjs';
import { addPlayResultLink } from './handoff.mjs';
import { track } from '../usage.mjs';

const $ = (id) => document.getElementById(id);
const root = $('mrg');
if (root) {
  let files = []; // { id, name, bytes, source, repeat, about, damage }
  let nextId = 1;
  let result = null;
  const error = $('mrg-error'), status = $('mrg-status'), list = $('mrg-list');
  const layering = () => $('mrg-layer').checked;
  const count = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;
  const node = (tag, props, ...children) => { const el = Object.assign(document.createElement(tag), props); el.append(...children); return el; };

  /** Any change makes the last result out of date, so it goes away. */
  function refresh() {
    result = null;
    $('mrg-report').hidden = true;
    $('mrg-files').hidden = !files.length;
    $('mrg-run').disabled = files.length < 2 && !(files.length === 1 && !layering() && files[0].repeat > 1);
    $('mrg-join-options').hidden = layering();
    $('mrg-layer-options').hidden = !layering();
    damageNotice($('mrg-notice'), files.flatMap((f) => f.damage.map((d) => `${f.name}: ${d}`)), null, 'A file is damaged. The part that can be read is merged; something may be missing.');
    if (!files.length) status.textContent = 'Choose two or more MIDI files.';
    else if (files.length === 1) status.textContent = `${files[0].name} added. Add at least one more file${layering() ? '' : ', or repeat this one'}.`;
    else status.textContent = `${files.length} files, ${layering() ? 'all starting together' : 'played in this order'}. Press Merge the files.`;
  }

  function draw() {
    list.replaceChildren(...files.map((f, i) => {
      const button = (text, label, action, disabled = false) => {
        const b = node('button', { type: 'button', textContent: text, disabled, className: 'mrg-move' });
        b.setAttribute('aria-label', `${label} ${f.name}`);
        b.addEventListener('click', () => {
          action();
          draw();
          // The list was rebuilt: keep the focus on the same button of the same file, or the nearest thing left.
          const item = list.querySelector(`[data-id="${f.id}"]`);
          const same = [...(item?.querySelectorAll('button') ?? [])].find((x) => x.textContent === text && !x.disabled) ?? item?.querySelector('button:not(:disabled)');
          (same ?? list.querySelector('button:not(:disabled)') ?? $('mrg-file')).focus();
        });
        return b;
      };
      const swap = (j) => () => { [files[i], files[j]] = [files[j], files[i]]; };
      const times = node('input', { type: 'number', min: '1', max: String(MAX_REPEATS), step: '1', value: String(f.repeat), inputMode: 'numeric' });
      times.addEventListener('change', () => { f.repeat = Math.max(1, Math.min(MAX_REPEATS, Math.round(Number(times.value)) || 1)); times.value = String(f.repeat); refresh(); });
      times.setAttribute('aria-label', `Times to play ${f.name}`);
      const item = node('li', {}, node('div', { className: 'mrg-name' }, node('strong', { textContent: f.name }), node('span', { textContent: f.about })),
        node('div', { className: 'mrg-controls' },
          ...(layering() ? [] : [node('label', { className: 'mrg-times' }, 'Times', times)]),
          button('Up', 'Move up', swap(i - 1), i === 0), button('Down', 'Move down', swap(i + 1), i === files.length - 1),
          button('Remove', 'Remove', () => { files.splice(i, 1); })));
      item.dataset.id = String(f.id);
      return item;
    }));
    refresh();
  }

  function add(file) {
    error.textContent = '';
    if (files.length >= MAX_FILES) { error.textContent = `At most ${MAX_FILES} files can be merged at once, so ${file.name} was not added.`; return; }
    try {
      const smf = parseSmf(file.bytes, { recover: true });
      if (smf.format === 2) throw new RangeError('This is a format 2 file, which holds separate patterns. Save its patterns as files with the MIDI track splitter first.');
      const s = summarize(smf);
      files.push({ ...file, id: nextId++, repeat: 1, damage: smf.damage, about: `${formatTime(s.durationSeconds, 1)}, ${count(s.notes.length, 'note')}, channel${s.channels.length === 1 ? '' : 's'} ${s.channels.map((c) => c.channel + 1).join(', ') || 'none'}` });
      track('midi-merger', 'load', file.source);
    } catch (e) {
      error.textContent = `${file.name}: ${errorMessage(e)}`;
      track('midi-merger', 'error', file.source);
    }
    draw();
  }

  function run() {
    error.textContent = '';
    const source = files.every((f) => f.source === files[0].source) ? files[0].source : 'file';
    try {
      result = layering()
        ? layerMidi(files, { separate: $('mrg-separate').checked })
        : joinMidi(files, { gapBars: Number($('mrg-gap').value), toBar: $('mrg-bar').checked, tracks: $('mrg-tracks').value });
    } catch (e) {
      result = null;
      $('mrg-report').hidden = true;
      error.textContent = `Could not merge: ${errorMessage(e)}`;
      track('midi-merger', 'error', source);
      return;
    }
    facts($('mrg-facts'), [
      ['Length', formatTime(result.durationSeconds, 1)],
      ['Notes', result.notes.toLocaleString('en-US')],
      ['File', `format 1, ${result.trackCount} tracks, ${result.ppq} ticks per quarter note`],
    ]);
    const lines = layering()
      ? result.moves.map((m) => `${m.name}: channel ${m.from + 1} is now channel ${m.to + 1}`)
      : result.sections.map((s) => `${formatTime(s.seconds, 1)}  ${s.name}${s.rounds > 1 ? ` (${s.round} of ${s.rounds})` : ''}`);
    $('mrg-lines-title').textContent = layering() ? 'Channels moved' : 'Where each song starts';
    $('mrg-lines').replaceChildren(...lines.map((text) => node('li', { textContent: text })));
    $('mrg-lines-box').hidden = !lines.length;
    $('mrg-warnings').replaceChildren(...result.warnings.map((text) => node('li', { textContent: text })));
    $('mrg-report').hidden = false;
    status.textContent = `Merged ${count(files.length, 'file')}. Download the new file below, or play it first.`;
    track('midi-merger', 'run', source);
  }

  fileSource({ input: $('mrg-file'), drop: $('mrg-drop'), onFile: add });
  $('mrg-sample').addEventListener('click', async () => {
    try {
      const samples = await Promise.all(['demo-bach-prelude-in-c.mid', 'demo-ode-to-joy-band.mid'].map((f) => fetchSample(`/downloads/${f}`)));
      files = [];
      samples.forEach(add);
      run();
    } catch (e) { error.textContent = e.message; }
  });
  $('mrg-clear').addEventListener('click', () => { files = []; error.textContent = ''; draw(); $('mrg-file').focus(); });
  for (const id of ['mrg-join', 'mrg-layer']) $(id).addEventListener('change', draw);
  for (const id of ['mrg-gap', 'mrg-bar', 'mrg-tracks', 'mrg-separate']) $(id).addEventListener('change', refresh);
  $('mrg-run').addEventListener('click', run);
  $('mrg-download').addEventListener('click', () => { if (result) { download(result.bytes, 'merged.mid', 'audio/midi'); track('midi-merger', 'download', 'file'); } });
  addPlayResultLink($('mrg-download'), () => (result ? { bytes: result.bytes, name: 'merged.mid' } : null));
  draw();
}
