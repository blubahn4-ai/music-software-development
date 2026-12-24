import { convertFormat } from './midi-format-core.mjs';
import { parseSmf } from '../lib/smf.mjs';
import { damageNotice, fileSource, fetchSample, download, facts, rename } from './file-tool.mjs';
import { track } from '../usage.mjs';
import { errorMessage } from './midi-error.mjs';
import { addPlayResultLink, sendFile } from './handoff.mjs';

const $ = (id) => document.getElementById(id);
const root = $('fmt');
if (root) {
  let loaded = null, result = null;
  const error = $('fmt-error'), report = $('fmt-report');
  function describe() {
    error.textContent = '';
    report.hidden = true;
    result = null;
    $('fmt-patterns').hidden = true;
    try {
      const smf = parseSmf(loaded.bytes, { recover: true });
      damageNotice($('fmt-notice'), smf.damage, () => loaded);
      const names = smf.tracks.map((t, i) => t.events.find((e) => e.metaType === 0x03)?.text || `Track ${i + 1}`);
      $('fmt-status').textContent = `${loaded.name} is format ${smf.format} with ${smf.tracks.length} track(s): ${names.join(', ')}.`;
      $('fmt-to0').disabled = (smf.format === 0 && smf.tracks.length === 1) || smf.format === 2;
      $('fmt-to1').disabled = smf.format === 2;
      $('fmt-patterns').hidden = smf.format !== 2;
    } catch (e) {
      $('fmt-status').textContent = 'Choose a file to see its format.';
      $('fmt-notice').hidden = true;
      error.textContent = `${loaded.name}: ${errorMessage(e)}`;
      track('midi-format-converter', 'error', loaded.source);
      $('fmt-to0').disabled = $('fmt-to1').disabled = true;
    }
  }
  function convert(target) {
    try { result = convertFormat(loaded.bytes, target); } catch (e) { error.textContent = e.message; track('midi-format-converter', 'error', loaded.source); return; }
    track('midi-format-converter', 'run', loaded.source);
    const out = parseSmf(result.bytes);
    facts($('fmt-facts'), [
      ['Before', `format ${result.from.format}, ${result.from.tracks} track(s), ${result.from.channelEvents} channel events`],
      ['After', `format ${result.to.format}, ${result.to.tracks} track(s), ${result.to.channelEvents} channel events`],
      ['Tracks now', out.tracks.map((t, i) => t.events.find((e) => e.metaType === 0x03)?.text || `Track ${i + 1}`).join(' · ')],
      ['Size', `${result.bytes.length.toLocaleString('en')} bytes`],
    ]);
    report.hidden = false;
    $('fmt-download').textContent = `Download format ${target} file`;
  }
  fileSource({ input: $('fmt-file'), drop: $('fmt-drop'), onFile: (f) => { loaded = f; describe(); } });
  $('fmt-sample').addEventListener('click', async () => {
    try { loaded = await fetchSample($('fmt-sample-file').value); describe(); } catch (e) { error.textContent = e.message; }
  });
  $('fmt-split').addEventListener('click', () => { if (loaded) sendFile(loaded.bytes, loaded.name, '/tools/midi-track-splitter/'); });
  $('fmt-to0').addEventListener('click', () => convert(0));
  $('fmt-to1').addEventListener('click', () => convert(1));
  $('fmt-download').addEventListener('click', () => { if (result) { download(result.bytes, rename(loaded.name, `-format-${result.to.format}.mid`), 'audio/midi'); track('midi-format-converter', 'download', loaded.source); } });
  addPlayResultLink($('fmt-download'), () => (result ? { bytes: result.bytes, name: rename(loaded.name, `-format-${result.to.format}.mid`) } : null));
}
