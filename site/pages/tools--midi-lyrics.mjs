import { ENCODINGS, extractLyrics, toLrc, toSrt } from '../../src/tools/lyrics-core.mjs';
import { parseSmf } from '../../src/lib/smf.mjs';
import samples from '../lyrics-samples.mjs';

// The output shown on the page is made at build time from the sample file, by the code the tool runs.
const example = extractLyrics(parseSmf(samples[0].bytes));
const escapeHtml = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const firstLines = (text, n) => escapeHtml(text.split('\n').slice(0, n).join('\n'));

export default {
  path: '/tools/midi-lyrics/',
  kind: 'tool',
  order: 61,
  title: 'MIDI lyrics extractor: .kar and .mid to LRC or SRT',
  description: 'Get the lyrics out of a MIDI or karaoke (.kar) file as timed LRC, SRT subtitles or plain text. Free, in your browser, with no upload.',
  updated: '2026-12-25',
  card: { rank: 29, name: 'MIDI lyrics extractor', summary: 'Save the words inside a .mid or .kar file as LRC, SRT subtitles or plain text, with their times.' },
  features: ['Reads lyric events and karaoke text events', 'LRC, word-timed LRC, SRT and plain text', 'Text encodings for Western, Cyrillic, Japanese, Chinese and Korean files', 'Files never leave the device'],
  related: ['/tools/midi-player/', '/tools/midi-file-analyzer/', '/midi-files/', '/tools/midi-to-musicxml/', '/midi-troubleshooting/'],
  scripts: ['/assets/tools/midi-lyrics.mjs'],
  styles: ['/assets/tools/converters.css'],
  content: `<h1>Extract lyrics from a MIDI or karaoke file</h1>
<p>Open a .mid or .kar file to see the words stored inside it, each line with the time it is sung. Copy them, or save them as LRC, SRT subtitles or plain text. The file is read on your device and is not uploaded.</p>
<section class="tool cv" id="mly" aria-labelledby="mly-heading">
<h2 id="mly-heading" class="visually-hidden">Lyrics extractor</h2>
<div class="cv-drop" id="mly-drop">
<label for="mly-file">Choose a MIDI file (.mid, .midi, .kar or .rmi)</label>
<input id="mly-file" type="file" accept=".mid,.midi,.kar,.rmi,audio/midi,audio/x-midi">
<p>Or try a small example:</p>
<div class="cv-buttons">${samples.map((s) => `<button type="button" data-sample="/downloads/${s.file}">${s.title}</button>`).join('')}</div>
</div>
<p id="mly-status" role="status" aria-live="polite"></p>
<p id="mly-error" class="cv-error" role="alert"></p>
<div id="mly-notice" class="file-notice" role="status" hidden></div>
<div id="mly-pattern-box" hidden><label for="mly-pattern">This format 2 file holds separate patterns, each with its own words and tempo</label><select id="mly-pattern"></select></div>
<div id="mly-result" hidden>
<div class="cv-row">
<div><label for="mly-format">Save as</label><select id="mly-format"><option value="lrc">LRC, timed lines</option><option value="words">LRC, timed syllables</option><option value="srt">SRT subtitles</option><option value="txt">Plain text, no times</option></select></div>
<div><label for="mly-encoding">Text encoding</label><select id="mly-encoding">${ENCODINGS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></div>
<div id="mly-source-box" hidden><label for="mly-source">Words from</label><select id="mly-source"></select></div>
</div>
<p id="mly-guessed" hidden>This file does not mark where lines end, so they are guessed from pauses and length. Check them before you use them.</p>
<pre id="mly-output" class="cv-preview" aria-label="Lyrics"></pre>
<div class="cv-buttons"><button type="button" id="mly-copy">Copy</button><button type="button" id="mly-download">Download</button></div>
<p id="mly-copied" role="status" aria-live="polite"></p>
</div>
<noscript><p>This tool needs JavaScript, which runs only in your browser.</p></noscript>
</section>
<h2 id="how-to">How to get lyrics out of a MIDI file</h2>
<ol>
<li>Choose the file. If it holds no words, the tool says so: most MIDI files contain only notes.</li>
<li>Pick a format. LRC suits music players, SRT suits video editors, and plain text suits a lyric sheet.</li>
<li>If letters look wrong, change <strong>Text encoding</strong> until the words read correctly.</li>
<li>Press <strong>Copy</strong> or <strong>Download</strong>. To hear the song with its words on screen, open it in the <a href="/tools/midi-player/">MIDI player</a>.</li>
</ol>
<h2 id="formats">LRC and SRT compared</h2>
<p>These are the first two lines of the karaoke example in both formats, made by this tool.</p>
<p>LRC, with minutes, seconds and hundredths before each line (<a href="https://en.wikipedia.org/wiki/LRC_(file_format)">format description</a>):</p>
<pre><code>${firstLines(toLrc(example), 3)}</code></pre>
<p>SRT, with a number, a start and an end time for each line:</p>
<pre><code>${firstLines(toSrt(example), 7)}</code></pre>
<p>A MIDI file stores when a syllable starts, not when a line should leave the screen. In SRT a line therefore stays until the next one begins, or for up to four seconds after its last syllable.</p>
<h2 id="where">Where a MIDI file keeps its words</h2>
<figure><table>
<thead><tr><th>Kind of file</th><th>Event</th><th>How lines are marked</th></tr></thead>
<tbody>
<tr><td>Standard MIDI file, often from notation software</td><td>Lyric, <code>FF 05</code></td><td>Carriage return and line feed characters, or no marks at all</td></tr>
<tr><td>Karaoke file, usually named .kar</td><td>Text, <code>FF 01</code></td><td><code>/</code> and <code>\\</code> before the first syllable of a line</td></tr>
</tbody></table></figure>
<p>Both kinds are described in this <a href="https://midi.org/community/midi-specifications/how-many-midi-karaoke-formats-exist">MIDI Association forum thread</a>. A .kar file is otherwise an ordinary MIDI file, so it also opens in the player and the analyzer.</p>
<p>Programs do not agree on which of the two slashes ends a line and which ends a verse. A song has more lines than verses, so this tool counts both marks in your file and treats the rarer one as the verse break.</p>
<p>A hyphen at the end of a syllable means that the word continues, so <code>no-</code>, <code>ta-</code>, <code>tion</code> becomes “notation”. If a file stores no spaces, the tool adds them between words.</p>
<h2 id="encoding">Why some letters come out wrong</h2>
<p>MIDI files do not record which character set their text uses. A Russian or Japanese karaoke file made years ago probably uses a local one, and shows as random accented letters when it is read as Western text. The automatic setting tries UTF-8 first. For anything else, choose the language from the list and check that the words make sense.</p>
<h2 id="problems">If no lyrics are found</h2>
<ul>
<li><strong>The file has only notes.</strong> The tool cannot work out words from a melody.</li>
<li><strong>The words are remarks.</strong> Text events also carry credits and comments. They count as lyrics only if the file is marked as karaoke, the track is named Words or Lyrics, or the lines start with a slash. To read every text event, use the <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a> and choose <em>Text meta events</em>.</li>
<li><strong>The words are in another pattern.</strong> A format 2 file holds independent patterns with their own words and tempos. Choose one from the pattern list above the lyrics.</li>
<li><strong>The file is damaged.</strong> A notice lists what could not be read, and the rest is shown.</li>
</ul>
<p>Lyrics are usually protected by copyright. Extracting them for your own use does not give you the right to publish them.</p>
<p>Example files: ${samples.map((s) => `<a href="/downloads/${s.file}" download>${s.file}</a>`).join(' and ')}. They repeat one note and describe themselves, so you can use them to test your own reader. The <a href="/midi-files/#meta">MIDI file format guide</a> lists every meta event.</p>`,
};
