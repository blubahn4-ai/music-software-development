import { prepareSong, channelName } from './midi-player.mjs';
import { renderSong } from './wav-core.mjs';
import { formatTime, errorMessage } from './midi-file-analyzer.mjs';
import { fileSource, fetchSample, download, facts, rename } from './file-tool.mjs';
import { track } from '../usage.mjs';

const $ = (id) => document.getElementById(id);
const root = $('m2w');
if (root) {
  let loaded = null, song = null;
  const error = $('m2w-error'), status = $('m2w-status'), list = $('m2w-channels'), button = $('m2w-render');
  function show(file) {
    loaded = file;
    error.textContent = '';
    $('m2w-report').hidden = true;
    try { song = prepareSong(file.bytes); } catch (e) { song = null; $('m2w-options').hidden = true; error.textContent = `${file.name}: ${errorMessage(e)}`; status.textContent = ''; track('midi-to-wav', 'error', file.source); return; }
    track('midi-to-wav', 'load', file.source);
    list.replaceChildren(...song.channels.map((c) => {
      const li = document.createElement('li');
      const label = document.createElement('label');
      label.className = 'cv-check';
      const box = Object.assign(document.createElement('input'), { type: 'checkbox', checked: true, value: String(c.channel) });
      label.append(box, ` ${channelName(c)} — ${c.notes} notes`);
      li.append(label);
      return li;
    }));
    $('m2w-options').hidden = false;
    status.textContent = `${file.name}: ${song.notes.length} notes on ${song.channels.length} channel(s), ${formatTime(song.duration, 1)}. Choose channels, then render.` +
      (song.damage.length ? ' The file is damaged, so only the part that could be read is rendered.' : '') +
      (song.patternCount > 1 ? ` This format 2 file holds ${song.patternCount} separate patterns; the first is rendered. Save the others as files with the MIDI track splitter.` : '');
  }
  fileSource({ input: $('m2w-file'), drop: $('m2w-drop'), onFile: show });
  $('m2w-sample').addEventListener('click', async () => { try { show(await fetchSample($('m2w-sample-file').value)); } catch (e) { error.textContent = e.message; } });
  button.addEventListener('click', async () => {
    if (!song) return;
    const chosen = new Set([...list.querySelectorAll('input:checked')].map((i) => Number(i.value)));
    if (!chosen.size) { error.textContent = 'Choose at least one channel to render.'; return; }
    error.textContent = '';
    button.disabled = true;
    status.textContent = `Rendering ${chosen.size} channel(s) on your device…`;
    try {
      const result = await renderSong(song, { include: (ch) => chosen.has(ch), sampleRate: Number($('m2w-rate').value) });
      const name = rename(loaded.name, '.wav');
      download(result.wav, name, 'audio/wav');
      track('midi-to-wav', 'download', loaded.source);
      facts($('m2w-facts'), [
        ['File', name],
        ['Length', `${formatTime(result.seconds, 1)} (including 1 s of tail)${result.truncated ? ', cut at 15 minutes' : ''}`],
        ['Notes rendered', result.notes.toLocaleString('en')],
        ['Format', `WAV, 16-bit PCM, mono, ${Number($('m2w-rate').value).toLocaleString('en')} Hz`],
        ['Size', `${(result.wav.length / 1048576).toFixed(2)} MB`],
      ]);
      $('m2w-report').hidden = false;
      status.textContent = `Saved ${name}.`;
    } catch (e) {
      error.textContent = `Could not render: ${e.message}`;
      track('midi-to-wav', 'error', loaded.source);
      status.textContent = '';
    } finally {
      button.disabled = false;
    }
  });
}
