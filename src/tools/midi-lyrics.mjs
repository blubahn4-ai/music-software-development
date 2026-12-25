// The MIDI lyrics page: reads the words of a MIDI or karaoke file on the device and saves them as LRC, SRT or text.
import { parseSmf } from '../lib/smf.mjs';
import { track } from '../usage.mjs';
import { damageNotice, download, fetchSample, fileSource, rename, reveal } from './file-tool.mjs';
import { addPlayResultLink } from './handoff.mjs';
import { extractLyrics, lrcTime, patternsWithLyrics, toLrc, toSrt, toText } from './lyrics-core.mjs';
import { errorMessage } from './midi-error.mjs';

const root = document.getElementById('mly');
if (root) {
  const $ = (id) => document.getElementById(id);
  const status = $('mly-status');
  const error = $('mly-error');
  const result = $('mly-result');
  const encoding = $('mly-encoding');
  const source = $('mly-source');
  const pattern = $('mly-pattern');
  let file = null;
  let smf = null;
  let lyrics = null;
  let patterns = []; // for each pattern of the file, whether it has words

  const FORMATS = {
    lrc: { ext: '.lrc', make: () => toLrc(lyrics) },
    words: { ext: '.lrc', make: () => toLrc(lyrics, { words: true }) },
    srt: { ext: '.srt', make: () => toSrt(lyrics) },
    txt: { ext: '.txt', make: () => toText(lyrics) },
  };
  const chosen = () => FORMATS[$('mly-format').value];

  const chosenPattern = () => Number(pattern.value) || 0;
  /** What the page is showing, for messages and file names. */
  const label = () => (patterns.length > 1 ? `${file.name}, pattern ${chosenPattern() + 1} of ${patterns.length}` : file.name);

  function clear() {
    lyrics = null;
    result.hidden = true;
    source.replaceChildren();
    $('mly-output').textContent = '';
    $('mly-copied').textContent = '';
    status.textContent = '';
  }

  function render() {
    lyrics = extractLyrics(smf, { index: Number(source.value) || 0, encoding: encoding.value, pattern: chosenPattern() });
    $('mly-copied').textContent = '';
    $('mly-output').textContent = chosen().make();
    $('mly-guessed').hidden = !lyrics.guessed;
    const { lines } = lyrics;
    status.textContent = `${label()}: ${lines.length} line${lines.length === 1 ? '' : 's'} of lyrics, from ${lrcTime(lines[0]?.start ?? 0)} to ${lrcTime(lines.at(-1)?.end ?? 0)}.`;
  }

  /** Shows the chosen pattern (or the only song) from its first set of words. Returns false when it has none. */
  function showPattern() {
    clear();
    const { sources, lines } = extractLyrics(smf, { pattern: chosenPattern() });
    if (!lines.length) {
      status.textContent = patterns.some(Boolean) && patterns.length > 1
        ? `${label()} has no lyrics. Choose another pattern.`
        : `${file.name} has no lyrics inside${patterns.length > 1 ? `, in any of its ${patterns.length} patterns` : ''}. Many MIDI files hold only notes, even when the song has words.`;
      return false;
    }
    source.append(...sources.map((s, i) => new Option(`Track ${s.track + 1}${s.name ? `: ${s.name}` : ''} (${s.count} ${s.type} events)`, String(i))));
    $('mly-source-box').hidden = sources.length < 2;
    render();
    result.hidden = false;
    return true;
  }

  function open(next) {
    file = next;
    smf = null;
    patterns = [];
    clear();
    error.textContent = '';
    $('mly-notice').hidden = true;
    $('mly-pattern-box').hidden = true;
    pattern.replaceChildren();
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
    // A format 2 file opens at the first pattern that has words.
    patterns = patternsWithLyrics(smf);
    const first = Math.max(0, patterns.indexOf(true));
    pattern.replaceChildren(...patterns.map((has, i) => new Option(`Pattern ${i + 1} of ${patterns.length}${has ? '' : ' (no lyrics)'}`, String(i), i === first, i === first)));
    $('mly-pattern-box').hidden = patterns.length < 2 || !patterns.some(Boolean);
    if (!showPattern()) {
      if (file.source === 'file') reveal(status);
      return;
    }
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
  pattern.addEventListener('change', showPattern);
  $('mly-download').addEventListener('click', () => {
    download(chosen().make(), rename(file.name, `${patterns.length > 1 ? `-pattern-${chosenPattern() + 1}` : ''}${chosen().ext}`), 'text/plain;charset=utf-8');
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
