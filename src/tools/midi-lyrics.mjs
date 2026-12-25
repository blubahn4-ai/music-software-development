// The MIDI lyrics page: reads the words of a MIDI or karaoke file on the device and saves them as LRC, SRT or text.
import { parseSmf } from '../lib/smf.mjs';
import { track } from '../usage.mjs';
import { damageNotice, download, fetchSample, fileSource, rename, reveal } from './file-tool.mjs';
import { addPlayResultLink } from './handoff.mjs';
import { extractLyrics, lrcTime, toLrc, toSrt, toText } from './lyrics-core.mjs';
import { errorMessage } from './midi-error.mjs';

const root = document.getElementById('mly');
if (root) {
  const $ = (id) => document.getElementById(id);
  const status = $('mly-status');
  const error = $('mly-error');
  const result = $('mly-result');
  const encoding = $('mly-encoding');
  const source = $('mly-source');
  let file = null;
  let smf = null;
  let lyrics = null;

  const FORMATS = {
    lrc: { ext: '.lrc', make: () => toLrc(lyrics) },
    words: { ext: '.lrc', make: () => toLrc(lyrics, { words: true }) },
    srt: { ext: '.srt', make: () => toSrt(lyrics) },
    txt: { ext: '.txt', make: () => toText(lyrics) },
  };
  const chosen = () => FORMATS[$('mly-format').value];

  function render() {
    lyrics = extractLyrics(smf, { index: Number(source.value) || 0, encoding: encoding.value });
    $('mly-output').textContent = chosen().make();
    $('mly-guessed').hidden = !lyrics.guessed;
    const { lines } = lyrics;
    status.textContent = `${file.name}: ${lines.length} line${lines.length === 1 ? '' : 's'} of lyrics, from ${lrcTime(lines[0]?.start ?? 0)} to ${lrcTime(lines.at(-1)?.end ?? 0)}.`;
  }

  function open(next) {
    file = next;
    error.textContent = '';
    status.textContent = '';
    result.hidden = true;
    $('mly-notice').hidden = true;
    source.replaceChildren();
    encoding.value = 'auto';
    try {
      smf = parseSmf(file.bytes, { recover: true });
    } catch (e) {
      error.textContent = `${file.name}: ${errorMessage(e)}`;
      if (file.source === 'file') reveal(error);
      track('midi-lyrics', 'error', file.source);
      return;
    }
    damageNotice($('mly-notice'), smf.damage, () => file);
    const { sources } = extractLyrics(smf);
    if (!sources.length) {
      status.textContent = `${file.name} has no lyrics inside. Many MIDI files hold only notes, even when the song has words.`;
      if (file.source === 'file') reveal(status);
      return;
    }
    source.append(...sources.map((s, i) => new Option(`Track ${s.track + 1}${s.name ? `: ${s.name}` : ''} (${s.count} ${s.type} events)`, String(i))));
    $('mly-source-box').hidden = sources.length < 2;
    render();
    result.hidden = false;
    track('midi-lyrics', 'run', file.source);
    if (file.source === 'file' || file.source === 'sample') reveal(status);
  }

  fileSource({ input: $('mly-file'), drop: $('mly-drop'), onFile: open });
  for (const button of root.querySelectorAll('button[data-sample]')) {
    button.addEventListener('click', async () => {
      try { open(await fetchSample(button.dataset.sample)); } catch (e) { error.textContent = e.message; }
    });
  }
  for (const control of [source, encoding, $('mly-format')]) control.addEventListener('change', render);
  $('mly-download').addEventListener('click', () => {
    download(chosen().make(), rename(file.name, chosen().ext), 'text/plain;charset=utf-8');
    track('midi-lyrics', 'download', file.source);
  });
  $('mly-copy').addEventListener('click', async () => {
    const said = $('mly-copied');
    try {
      await navigator.clipboard.writeText($('mly-output').textContent);
      said.textContent = 'Copied.';
    } catch {
      getSelection().selectAllChildren($('mly-output'));
      said.textContent = 'Copying was blocked, so the text is selected instead: copy it with your keyboard or the menu.';
    }
  });
  addPlayResultLink($('mly-download'), () => file).textContent = 'Play this file in the MIDI player';
}
