import { splitMidi, splitPatterns } from './split-core.mjs';
import { parseSmf } from '../lib/smf.mjs';
import { errorMessage } from './midi-error.mjs';
import { fileSource, fetchSample, download, rename } from './file-tool.mjs';
import { track } from '../usage.mjs';

const $ = (id) => document.getElementById(id);
const root = $('spl');
if (root) {
  let loaded = null, result = null, patterns = false; // patterns: a format 2 file, saved one pattern per file
  const error = $('spl-error'), status = $('spl-status'), list = $('spl-parts');
  function run() {
    if (!loaded) return;
    error.textContent = '';
    try {
      result = patterns ? splitPatterns(loaded.bytes, { baseName: loaded.name }) : splitMidi(loaded.bytes, { by: $('spl-by').value, baseName: loaded.name });
    } catch (e) {
      result = null;
      $('spl-report').hidden = true;
      error.textContent = `${loaded.name}: ${errorMessage(e)}`;
      track('midi-track-splitter', 'error', loaded.source);
      status.textContent = '';
      return;
    }
    list.replaceChildren(...result.parts.map((p) => {
      const li = document.createElement('li');
      const button = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Download' });
      button.addEventListener('click', () => { download(p.bytes, p.file, 'audio/midi'); track('midi-track-splitter', 'download', loaded.source); });
      const text = document.createElement('span');
      text.textContent = `${p.label}: ${p.notes} notes${p.by === 'track' && p.channels.length ? ` on channel ${p.channels.map((c) => c + 1).join(', ')}` : ''} — ${p.file}`;
      li.append(button, ' ', text);
      return li;
    }));
    $('spl-report').hidden = false;
    track('midi-track-splitter', 'run', loaded.source);
    status.textContent = patterns
      ? `${loaded.name} is a format 2 file: ${result.parts.length} separate pattern(s). Each is saved as a format 0 file with its own tempo, which other programs can open.`
      : `${loaded.name}: ${result.parts.length} part(s). Each file keeps the song's tempo map and time signatures.`;
  }
  // A format 0 file has a single track, so splitting by channel is the only useful choice.
  const use = (f) => {
    loaded = f;
    patterns = false;
    try {
      const { format } = parseSmf(f.bytes);
      if (format === 0) $('spl-by').value = 'channel';
      patterns = format === 2;
    } catch { /* run() reports the error */ }
    $('spl-by').disabled = patterns;
    run();
  };
  fileSource({ input: $('spl-file'), drop: $('spl-drop'), onFile: use });
  $('spl-sample').addEventListener('click', async () => { try { use(await fetchSample($('spl-sample-file').value)); } catch (e) { error.textContent = e.message; } });
  $('spl-by').addEventListener('change', run);
  $('spl-zip').addEventListener('click', () => { if (result) { download(result.zip, rename(loaded.name, '-parts.zip'), 'application/zip'); track('midi-track-splitter', 'download', loaded.source); } });
}
