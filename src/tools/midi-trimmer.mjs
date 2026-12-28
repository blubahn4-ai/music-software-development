import { cutTicks, openForTrim, rangeToTicks, splitEvery } from './trim-core.mjs';
import { errorMessage } from './midi-error.mjs';
import { formatTime } from './midi-file-common.mjs';
import { download, facts, fetchSample, fileSource } from './file-tool.mjs';
import { addPlayResultLink } from './handoff.mjs';
import { track } from '../usage.mjs';

const $ = (id) => document.getElementById(id);
const root = $('trm');
if (root) {
  let loaded = null, song = null, result = null, split = null;
  const error = $('trm-error'), status = $('trm-status');
  const unit = () => ($('trm-seconds').checked ? 'seconds' : 'bars');
  const stem = () => loaded.name.replace(/\.(mid|midi|kar|rmi|smf)$/i, '');
  const count = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;
  const tenth = (s, round) => String(round(s * 10 + (round === Math.floor ? 1e-6 : -1e-6)) / 10);

  function clear() {
    result = null;
    split = null;
    $('trm-report').hidden = true;
    $('trm-pieces').hidden = true;
  }
  function show(file) {
    loaded = file;
    song = null;
    clear();
    error.textContent = '';
    try { song = openForTrim(file.bytes); } catch (e) {
      $('trm-options').hidden = true;
      status.textContent = '';
      error.textContent = `${file.name}: ${errorMessage(e)}`;
      track('midi-trimmer', 'error', file.source);
      return;
    }
    $('trm-bars').disabled = !song.ppq;
    $(song.ppq ? 'trm-bars' : 'trm-seconds').checked = true;
    $('trm-split-box').hidden = !song.ppq;
    $('trm-options').hidden = false;
    fill(true);
    status.textContent = `${file.name}: ${song.ppq ? `${count(song.bars, 'bar')}, ` : ''}${formatTime(song.seconds, 1)}, ${count(song.notes.length, 'note')}.${song.ppq ? '' : ' It counts in seconds, so it has no bars.'} Choose the part to keep.`;
    track('midi-trimmer', 'load', file.source);
  }
  /** Fills in From and To: the whole song, or only as far as it has notes. */
  function fill(whole) {
    const bars = unit() === 'bars';
    $('trm-from-label').textContent = bars ? 'First bar to keep' : 'Start, in seconds';
    $('trm-to-label').textContent = bars ? 'Last bar to keep' : 'End, in seconds';
    for (const id of ['trm-from', 'trm-to']) { $(id).step = bars ? '1' : 'any'; $(id).min = bars ? '1' : '0'; }
    const fit = !whole && song.notes.length;
    const [from, to] = bars ? (fit ? [song.firstBar, song.lastBar] : [1, song.bars]) : fit ? [tenth(song.firstSecond, Math.floor), tenth(song.lastSecond, Math.ceil)] : [0, tenth(song.seconds, Math.ceil)];
    $('trm-from').value = String(from);
    $('trm-to').value = String(to);
  }
  const fail = (e) => { clear(); error.textContent = errorMessage(e); track('midi-trimmer', 'error', loaded.source); };
  const held = () => $('trm-held').value;

  function trim() {
    if (!song) return;
    error.textContent = '';
    clear();
    const from = $('trm-from').value === '' ? NaN : Number($('trm-from').value), to = $('trm-to').value === '' ? NaN : Number($('trm-to').value);
    let label;
    try {
      const [a, b] = rangeToTicks(song, { unit: unit(), from, to });
      const bytes = cutTicks(song, a, b, { held: held(), bars: unit() === 'bars' });
      const last = unit() === 'bars' ? Math.min(to, song.bars) : to;
      label = unit() === 'bars' ? (from === last ? `bar ${from}` : `bars ${from} to ${last}`) : `${from} s to ${last} s`;
      result = { ...bytes, name: `${stem()}-${unit() === 'bars' ? `bars-${from}-${last}` : `${from}s-${last}s`}.mid` };
    } catch (e) { fail(e); return; }
    facts($('trm-facts'), [
      ['Kept', `${label}, ${formatTime(result.durationSeconds, 1)} long`],
      ['Notes', `${result.notes.toLocaleString('en-US')} of ${song.notes.length.toLocaleString('en-US')}`],
      ...(result.restarted ? [['At the start', `${count(result.restarted, 'note')} already sounding now start${result.restarted === 1 ? 's' : ''} at the cut`]] : []),
      ...(result.dropped ? [['At the start', `${count(result.dropped, 'note')} already sounding left out`]] : []),
      ...(result.shortened ? [['At the end', `${count(result.shortened, 'note')} shortened to end at the cut`]] : []),
      ...(result.skippedSysex ? [['Left out', `${count(result.skippedSysex, 'System Exclusive message')} from before the cut, after the first note`]] : []),
    ]);
    $('trm-report').hidden = false;
    status.textContent = `Kept ${label} of ${loaded.name}. Download the new file below, or play it first.`;
    track('midi-trimmer', 'run', loaded.source);
  }
  function cutUp() {
    if (!song) return;
    error.textContent = '';
    clear();
    try { split = splitEvery(loaded.bytes, Number($('trm-every').value), { baseName: loaded.name, held: held() }); } catch (e) { fail(e); return; }
    $('trm-list').replaceChildren(...split.pieces.map((p) => {
      const button = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Download' });
      button.setAttribute('aria-label', `Download ${p.label.toLowerCase()}`);
      button.addEventListener('click', () => { download(p.bytes, p.file, 'audio/midi'); track('midi-trimmer', 'download', loaded.source); });
      const li = document.createElement('li');
      li.append(button, ` ${p.label}: ${count(p.notes, 'note')}, ${formatTime(p.durationSeconds, 1)}`);
      return li;
    }));
    $('trm-pieces').hidden = false;
    status.textContent = `Cut ${loaded.name} into ${count(split.pieces.length, 'file')}.`;
    track('midi-trimmer', 'run', loaded.source);
  }

  fileSource({ input: $('trm-file'), drop: $('trm-drop'), onFile: show });
  $('trm-sample').addEventListener('click', async () => {
    try {
      show(await fetchSample('/downloads/demo-ode-to-joy-band.mid'));
      $('trm-to').value = '4';
      trim();
    } catch (e) { error.textContent = e.message; }
  });
  for (const id of ['trm-bars', 'trm-seconds']) $(id).addEventListener('change', () => { if (song) { clear(); fill(true); } });
  for (const id of ['trm-from', 'trm-to', 'trm-held', 'trm-every']) $(id).addEventListener('input', clear);
  $('trm-fit').addEventListener('click', () => { if (song) { clear(); fill(false); status.textContent = song.notes.length ? `Set to where the notes are: ${$('trm-from').value} to ${$('trm-to').value}. Press Trim.` : 'This file has no notes.'; } });
  $('trm-run').addEventListener('click', trim);
  for (const id of ['trm-from', 'trm-to']) $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') trim(); });
  $('trm-split').addEventListener('click', cutUp);
  $('trm-download').addEventListener('click', () => { if (result) { download(result.bytes, result.name, 'audio/midi'); track('midi-trimmer', 'download', loaded.source); } });
  $('trm-zip').addEventListener('click', () => { if (split) { download(split.zip, `${stem()}-pieces.zip`, 'application/zip'); track('midi-trimmer', 'download', loaded.source); } });
  addPlayResultLink($('trm-download'), () => (result ? { bytes: result.bytes, name: result.name } : null));
}
