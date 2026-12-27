import demos from '../demo-songs.mjs';
import { SPEEDS } from '../../src/tools/midi-player.mjs';

const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const demoButtons = demos
  .map((d) => `<button type="button" class="mp-demo" data-demo="${d.file}" data-view="${d.view}" title="${escapeHtml(d.description)}"><span aria-hidden="true">▶ </span>${escapeHtml(d.button)}</button>`)
  .join('');
const speedOptions = SPEEDS.map((s) => `<option value="${s}"${s === 1 ? ' selected' : ''}>${Math.round(s * 100)}%</option>`).join('');
const transposeOptions = Array.from({ length: 25 }, (_, i) => i - 12)
  .map((v) => `<option value="${v}"${v === 0 ? ' selected' : ''}>${v === 0 ? '0 (original key)' : v > 0 ? `+${v}` : v}</option>`)
  .join('');
const SHORTCUTS = [
  ['Space or K', 'Play / pause'],
  ['← / →', 'Back / forward 5 seconds'],
  ['Shift + ← / →', 'Previous / next bar'],
  ['Home / End', 'Start (or loop start) / end'],
  ['[ / ]', 'Set loop start / loop end'],
  ['L', 'Loop on / off'],
  ['&lt; / &gt; (or , / .)', 'Slower / faster'],
  ['+ / −', 'Zoom in / out'],
  ['V', 'Switch piano roll / falling notes'],
  ['F', 'Full screen on / off (Esc leaves)'],
  ['?', 'Show this list'],
];

export default {
  path: '/tools/midi-player/',
  kind: 'tool',
  order: 54,
  title: 'MIDI player online – free piano roll MIDI viewer',
  description:
    'Play MIDI files online for free, with no account. Watch a piano roll or falling notes, slow down, loop, mute or solo tracks and export WAV. Files stay on your device.',
  updated: '2026-12-27',
  card: {
    rank: 1,
    name: 'MIDI player and viewer',
    summary: 'Play a .mid file on a piano roll or as falling piano notes, with track names and instruments, per-track volume, mute and solo, slow-down, A–B loop and transpose.',
  },
  features: [
    'Piano roll and falling-notes views with lit keys',
    'Full screen and keyboard shortcuts',
    'Track and instrument list with mute, solo and volume per part',
    'Sustain pedal, channel volume and expression applied',
    'Speed from 25% to 200% without changing pitch',
    'A–B loop snapped to bar lines',
    'Transpose by up to an octave',
    'Karaoke lyrics under the notes',
    'WAV download',
    'Built-in demo songs',
    'Files never leave the device',
  ],
  related: ['/tools/midi-file-analyzer/', '/tools/midi-to-wav/', '/tools/midi-tempo-changer/', '/tools/midi-track-splitter/', '/midi-test-files/', '/tools/musicxml-to-midi/', '/web-audio-timing/', '/tools/midi-cleanup/'],
  scripts: ['/assets/tools/midi-player.mjs'],
  styles: ['/assets/tools/midi-player.css'],
  content: `<h1>MIDI player online</h1>
<p>Play a MIDI file online for free, with no account or upload. Choose a .mid or .midi file and press <strong>Play</strong>, or tap a demo song to hear it at once. Notes scroll on a piano roll or fall onto a keyboard as they sound.</p>
<section class="tool mp" id="mp" aria-label="MIDI player">
<div class="mp-drop" id="mp-drop">
<label for="mp-file">Open a MIDI file (.mid, .midi, .kar or .rmi)</label>
<input id="mp-file" type="file" accept=".mid,.midi,.rmi,.kar,audio/midi,audio/x-midi">
<p><span class="mp-drag-hint">You can also drag a file onto this box. </span>It stays on your device.</p>
<div class="mp-demos" role="group" aria-labelledby="mp-demos-label"><p id="mp-demos-label" class="mp-demos-label">Or play a demo song now (public-domain pieces):</p>
<div class="mp-demo-list">${demoButtons}</div></div>
<button type="button" id="mp-sample" class="mp-secondary">Load the sample song</button>
</div>
<p id="mp-status" class="mp-status" role="status" aria-live="polite"></p>
<div id="mp-error" class="mp-error" role="alert"></div>
<noscript><p>This player needs JavaScript, which runs only in your browser.</p></noscript>
<div id="mp-ui" hidden>
<p id="mp-info" class="mp-info"></p>
<div id="mp-notice" class="file-notice" role="status" hidden></div>
<div id="mp-patterns" hidden><label for="mp-pattern">This format 2 file holds separate patterns, played one at a time</label><select id="mp-pattern"></select></div>
<div class="mp-stage" id="mp-stage">
<div class="mp-transport">
<button type="button" id="mp-play" aria-pressed="false">Play</button>
<button type="button" id="mp-stop" class="mp-secondary">Stop</button>
<button type="button" id="mp-back" class="mp-secondary mp-icon" aria-label="Back 5 seconds">−5 s</button>
<button type="button" id="mp-forward" class="mp-secondary mp-icon" aria-label="Forward 5 seconds">+5 s</button>
<span id="mp-time" class="mp-time">0:00.0 / 0:00.0</span>
<span class="mp-view-switch" role="group" aria-label="View"><button type="button" id="mp-view-roll" class="mp-toggle" aria-pressed="true">Piano roll</button><button type="button" id="mp-view-falling" class="mp-toggle" aria-pressed="false">Falling notes</button></span>
<button type="button" id="mp-full" class="mp-secondary">Full screen</button>
</div>
<div class="mp-seek"><label for="mp-seek">Position</label><input id="mp-seek" type="range" min="0" max="1" step="0.1" value="0"></div>
<div class="mp-roll-wrap"><canvas id="mp-roll" role="img" aria-label="Piano roll"></canvas></div>
<div id="mp-lyrics" class="mp-lyrics" role="group" aria-label="Lyrics" hidden><span class="mp-lyric-line"><span id="mp-lyric-sung"></span><span id="mp-lyric-rest"></span></span><span id="mp-lyric-next"></span></div>
</div>
<div class="mp-view">
<div><label for="mp-zoom">Zoom (pixels per second)</label><input id="mp-zoom" type="range" min="10" max="400" step="5" value="70" aria-valuetext="70 pixels per second"></div>
<div><label for="mp-volume">Volume</label><input id="mp-volume" type="range" min="0" max="100" step="1" value="70" aria-valuetext="70%"></div>
<div class="mp-check"><input id="mp-follow" type="checkbox" checked><label for="mp-follow">Follow the playhead</label></div>
<div class="mp-check"><input id="mp-pedal" type="checkbox" checked><label for="mp-pedal">Sustain pedal</label></div>
</div>
<fieldset class="mp-practice"><legend>Practice</legend>
<div class="mp-practice-row"><div><label for="mp-speed">Speed</label><select id="mp-speed">${speedOptions}</select></div>
<div><label for="mp-transpose">Transpose (semitones)</label><select id="mp-transpose">${transposeOptions}</select></div></div>
<div class="mp-loop"><button type="button" id="mp-loop-a">Set loop start</button><button type="button" id="mp-loop-b">Set loop end</button><button type="button" id="mp-loop-clear" class="mp-secondary">Clear loop</button></div>
<div class="mp-practice-row"><div class="mp-check"><input id="mp-loop" type="checkbox" disabled><label for="mp-loop">Loop between start and end</label></div>
<div class="mp-check"><input id="mp-snap" type="checkbox" checked><label for="mp-snap">Snap loop to bar lines</label></div></div>
<p id="mp-loop-status" class="mp-hint" role="status" aria-live="polite">No loop set.</p>
<p class="mp-hint">Speed, transposition and looping affect playback. WAV export starts at the beginning with the file’s original tempo and pitches.</p>
</fieldset>
<h2 id="mp-parts-h">Tracks and instruments</h2>
<p class="mp-hint">One row per track and channel, named from the file, with its General MIDI instrument. Colours match the notes. Mute silences a part, Solo plays only the soloed parts, and the slider sets its volume.</p>
<ul id="mp-channels" class="mp-channels" aria-labelledby="mp-parts-h"></ul>
<div class="mp-export"><button type="button" id="mp-wav">Download as WAV</button> <a id="mp-analyze" href="/tools/midi-file-analyzer/">Inspect this file in the MIDI analyzer</a></div>
<p id="mp-wav-status" class="mp-hint" role="status" aria-live="polite"></p>
<div class="mp-hub"><h2 id="mp-hub-h">Do more with this file</h2><p class="mp-hint">Opens the same file in another tool on this site, without choosing it again. It is passed inside this browser tab only; nothing is uploaded.</p><div id="mp-hub" aria-labelledby="mp-hub-h"></div></div>
<p class="mp-hint">Piano roll: click or tap to jump there, drag sideways or scroll sideways (Shift + wheel) to look around. Falling notes: tap to play or pause; in full screen, drag up or down to scrub. Pinch, or Ctrl + wheel, to zoom.</p>
</div>
<details id="mp-keys" class="mp-keys"><summary>Keyboard shortcuts</summary>
<dl>${SHORTCUTS.map(([k, v]) => `<dt><kbd>${k}</kbd></dt><dd>${v}</dd>`).join('')}</dl>
<p class="mp-hint">Shortcuts work when the focus is not in a text field. Space and the arrow keys keep their usual job on a focused button or slider.</p>
</details>
</section>
<section class="mp-quick" aria-labelledby="quick-answers">
<h2 id="quick-answers">Quick answers</h2>
<dl>
<dt>How do I play a MIDI file online and download it as WAV?</dt>
<dd>Open a MIDI file or choose a demo. Press <strong>Play</strong> to listen, or <strong>Download as WAV</strong> to save the audio. <a href="#how-to">Step by step</a></dd>
<dd>The WAV starts at the beginning and uses the file’s original tempo and pitches, even if you slowed or transposed playback. It includes only the parts you can hear with your current Mute and Solo settings, at their set volumes. <a href="#wav">WAV export details</a></dd>
<dt>How do I mute or isolate an instrument?</dt>
<dd>Under <em>Tracks and instruments</em>, press <strong>Mute</strong> to silence a part. Press <strong>Solo</strong> to hear only the parts you marked Solo. The slider in each row sets its volume. <a href="#mp-parts-h">Tracks and instruments</a></dd>
<dt>How do I slow down or loop part of a MIDI file?</dt>
<dd>Pick a value from <strong>Speed</strong>, from 25% to 200%; the pitch stays the same. A Speed below 100% slows playback. To loop, drag the <strong>Position</strong> slider to the start and press <strong>Set loop start</strong>, drag it to the end and press <strong>Set loop end</strong>. The loop turns on by itself; untick or tick <strong>Loop between start and end</strong> to switch it off or on. <strong>Clear loop</strong> removes it. <a href="#practice">Practice guide</a></dd>
</dl>
<p><a href="/tools/midi-player/?example=demo-ode-to-joy-band.mid">Load the Ode to Joy band demo</a>, with separate instruments you can mute or solo.</p>
</section>
<p>Want the numbers behind the notes? Open the same file in the <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a>. Need something to play? Every file on the <a href="/midi-test-files/">MIDI test files</a> page has a “Play in the MIDI player” link, for example <a href="/tools/midi-player/?example=format-0-three-channels.mid">a short band arrangement with piano, bass and drums</a> or <a href="/tools/midi-player/?example=tempo-changes.mid">a file with three tempo changes</a>.</p>

<h2 id="viewer">An online MIDI viewer as well as a player</h2>
<p>A MIDI file is a list of instructions, so seeing it helps as much as hearing it. The viewer shows:</p>
<ul>
<li><strong>Piano roll:</strong> time runs left to right and pitch bottom to top, with bar numbers, a playhead and the piano keys down the side. Zoom in to read a fast run, zoom out to see the shape of the whole song.</li>
<li><strong>Falling notes:</strong> notes drop onto a piano keyboard and light the keys as they sound, the way piano-learning apps show a song. Switch with the <em>Falling notes</em> button or the V key.</li>
<li><strong>Tracks and instruments:</strong> one row per part with the track name stored in the file, its General MIDI instrument (or drum kit on channel 10), its channel and note range. Many piano files keep the two hands as separate tracks on the same channel; they appear as separate rows, so you can solo one hand.</li>
<li><strong>Lyrics:</strong> a karaoke (.kar) file, or a MIDI file with lyric events, shows its words under the notes and marks each syllable as it is sung. Try the <a href="/tools/midi-player/?example=lyrics-karaoke-sample.mid">karaoke format example</a>, or save the words with the <a href="/tools/midi-lyrics/">MIDI lyrics extractor</a>.</li>
<li><strong>Details:</strong> the number of notes and parts, length, tempo or tempo changes, and how many notes the sustain pedal holds.</li>
</ul>
<p>For every event, byte by byte, use the <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a>.</p>

<h2 id="falling-notes">Falling notes and full screen</h2>
<p>The falling-notes view is the easiest way to follow a piano part: each note is a bar above the key it belongs to, and it reaches the keyboard exactly when it sounds. Its length is how long the key is held. Combine it with a slower speed and an A–B loop to learn a passage hand by hand. <strong>Full screen</strong> (or the F key) gives the view the whole screen, with Play, the time and the position slider still in reach. On an iPhone, where Safari cannot make part of a page full screen, the player fills the browser window instead; turn the phone sideways for a wider keyboard.</p>

<h2 id="practice">Practise a part: slow down, loop and transpose</h2>
<p>The player doubles as a practice tool for learning a part from a MIDI file:</p>
<ul>
<li><strong>Slow down or speed up</strong> from 25% to 200%. The pitch stays the same, because every note is synthesized at its own pitch rather than stretching a recording. For a file with one tempo, the status line shows the resulting BPM.</li>
<li><strong>Loop a passage:</strong> play or seek to where it starts and choose <em>Set loop start</em> (or press [), then move to where it ends and choose <em>Set loop end</em> (or ]). With <em>Snap loop to bar lines</em> on, the loop starts at the beginning of that bar and ends at the end of the bar, so it repeats in time. The loop is shaded yellow in both views.</li>
<li><strong>Transpose</strong> up or down by up to an octave to play along in a comfortable key. Drums on channel 10 are not transposed.</li>
<li>Combine them with <strong>Solo</strong> to hear just the part you are learning, or <strong>Mute</strong> it, or turn its volume down, to play it yourself over the backing.</li>
</ul>
<p>These settings change playback only, not the file or the WAV export. To save the change into a file, use the <a href="/tools/midi-tempo-changer/">tempo changer</a> or the <a href="/tools/midi-transposer/">transposer</a>; the <em>Do more with this file</em> links pass the open file along.</p>

<h2 id="how-to">How to play a MIDI file online</h2>
<ol>
<li>Choose a .mid or .midi file, drag it onto the box, or pick a demo song. Karaoke (.kar) and RIFF (.rmi) files work too.</li>
<li>Press <strong>Play</strong> or the space bar. Sound starts after this first click or key press, because browsers only allow audio once you interact with the page. If an iPhone plays nothing, check the ring/silent switch. The player asks iOS to treat it as music, which should work from iOS 17; older versions mute web audio in silent mode.</li>
<li>Watch the piano roll or the falling notes. Drag the Position slider, use −5 s and +5 s, or click the roll to jump.</li>
<li>Use <strong>Mute</strong>, <strong>Solo</strong> and the volume sliders under <em>Tracks and instruments</em> to hear one part, for example to learn a bass line or check the drums.</li>
<li>Press <strong>Download as WAV</strong> to render the parts selected by Mute and Solo, at their volume-slider levels, to an audio file. The WAV uses the file’s original tempo and pitches and starts at the beginning.</li>
</ol>

<h2 id="mobile">On a phone or tablet</h2>
<ul>
<li>Tap a demo song to hear it at once, or choose a file and press Play. The screen stays on while a song plays, if the browser allows it.</li>
<li>Tap the piano roll to jump; drag it sideways to look ahead. Pinch with two fingers to zoom either view.</li>
<li>In the falling-notes view, tap to play or pause.</li>
<li>Every button and slider is at least 44 pixels high, and the page never scrolls sideways.</li>
<li>Audio is generated as you listen, so a long file starts at once without downloading anything.</li>
</ul>

<h2 id="demos">The demo songs</h2>
<p>The demo buttons load and play short arrangements written for this player from public-domain music. Each one shows a different feature:</p>
<ul>
${demos.map((d) => `<li><strong>${escapeHtml(d.title)}</strong>: ${escapeHtml(d.description)} <a href="/tools/midi-player/?example=${d.file}${d.view === 'falling' ? '&amp;view=falling' : ''}">Open it</a> or <a href="/downloads/${d.file}" download>download ${d.file}</a>.</li>`).join('\n')}
</ul>

<h2 id="wav">Download a MIDI file as WAV</h2>
<p><strong>Download as WAV</strong> saves a mono, 16-bit, 44.1 kHz preview of the parts selected by Mute and Solo, at the levels set by their volume sliders, with the sustain pedal as set. The renderer uses the MIDI file’s original tempo and pitches and starts at the beginning, even if you set a practice speed, transposed the playback, or looped a section. Exports are limited to 15 minutes. To export a slower or transposed version, save the edited MIDI first with the <a href="/tools/midi-tempo-changer/">tempo changer</a> or <a href="/tools/midi-transposer/">transposer</a>, then reopen the edited file and export it. Because the synth uses simple waveforms rather than sampled instruments, the WAV is a sketch of the arrangement, not a finished mix.</p>

<h2 id="fix-files">Fix the file, then play it again</h2>
<ul>
<li>Too fast or too slow? Change the tempo with the <a href="/tools/midi-tempo-changer/">MIDI tempo changer</a>, or read why a file can <a href="/midi-troubleshooting/#wrong-tempo">import at the wrong tempo</a>.</li>
<li>Wrong key? Shift every note with the <a href="/tools/midi-transposer/">MIDI transposer</a>.</li>
<li>Sloppy timing, uneven velocities or drums you don’t want? Use <a href="/tools/midi-cleanup/">MIDI cleanup</a> to quantize, even out velocities and remove the drum channel.</li>
<li>Need one instrument on its own? Save each track or channel as a separate file with the <a href="/tools/midi-track-splitter/">MIDI track splitter</a>.</li>
<li>Want other instruments? Pick them in the <a href="/tools/midi-instrument-changer/">MIDI instrument changer</a>, which saves them in the file.</li>
<li>Only need a few bars, or a long silence gone? Use the <a href="/tools/midi-trimmer/">MIDI trimmer</a>.</li>
<li>Several files to play in a row? Join them with the <a href="/tools/midi-merger/">MIDI merger</a>.</li>
<li>Want it on paper? Make a <a href="/tools/printable-piano-roll/">printable piano roll</a> as PDF, PNG or SVG.</li>
<li>Have sheet music instead? Convert MusicXML first with the <a href="/tools/musicxml-to-midi/">MusicXML to MIDI converter</a>.</li>
<li>Notes that never stop? The <a href="/tools/midi-stuck-note-fixer/">MIDI stuck note fixer</a> tells a missing Note Off apart from a sustain pedal left down, and repairs it.</li>
</ul>

<h2 id="wont-play">If a file will not open or sounds incomplete</h2>
<ul>
<li><strong>“This file is damaged”</strong> means the player worked around a fault, such as a download that stopped early or a wrong track length, and plays what is left. The message says which track or byte. The <a href="/tools/midi-stuck-note-fixer/#damaged">stuck note fixer</a> can save a clean copy of the readable part.</li>
<li><strong>“This is not a readable MIDI file”</strong> usually means the file is something else with a .mid name: an MP3, a ZIP or a saved web page. The message names the type when it can be recognized.</li>
<li><strong>Several patterns:</strong> a format 2 file holds independent patterns with their own tempos. Choose one from the pattern list above the piano roll.</li>
<li><strong>No sound:</strong> press Play once, then check the page volume, the Mute and Solo buttons and, on an iPhone, the ring/silent switch. More checks are in the <a href="/midi-troubleshooting/#no-sound">MIDI troubleshooting guide</a>.</li>
</ul>

<h2>How the player turns ticks into seconds</h2>
<p>A MIDI file counts time in ticks, and the header says how many ticks make a quarter note. Seconds only appear once tempo is known, and tempo can change many times. The player gathers every Set Tempo event into a tempo map, then converts each note's start and end tick by adding up the time spent in each tempo region before it. A file with no tempo events plays at 120 BPM, the default the format defines. The <a href="/midi-files/">MIDI file format guide</a> explains delta times and the header in detail.</p>

<h2 id="accuracy">What the player reads from the file</h2>
<ul>
<li><strong>Sustain pedal (CC64):</strong> a note released while the pedal is down keeps sounding until the pedal comes up, or until the same key is played again. The roll still draws each note at its written length. Untick <em>Sustain pedal</em> to hear the written lengths only.</li>
<li><strong>Channel volume (CC7) and expression (CC11):</strong> set the balance between parts at the moment each note starts, using the General MIDI volume curve.</li>
<li><strong>Program changes:</strong> pick the instrument family for each note, even when a channel changes instrument halfway through.</li>
<li><strong>Pitch bend:</strong> slides and bends are heard, including while a note is held. The range is 2 semitones unless the file sets another one (RPN 0). Drums don’t bend. The piano roll still draws each note at its written pitch.</li>
<li><strong>Not yet:</strong> pan, modulation (vibrato) and fades inside a note. Each note keeps the level it started with.</li>
</ul>

<h2>How notes are scheduled</h2>
<p>Browser timers are not precise enough to start a note exactly on time, so the player never plays a note "now". A timer wakes up every 25 milliseconds and hands the audio engine every note that starts within the next 0.2 seconds, each stamped with an exact time on the audio clock. The audio thread then starts them sample-accurately, and late timer callbacks do not cause audible drift. The <a href="/web-audio-timing/">Web Audio timing guide</a> walks through this look-ahead pattern. To protect your speakers and the processor, at most 64 voices sound at once; on a very dense file the oldest notes are cut short to make room. Large files are indexed once when they open, so drawing and seeking stay quick even with tens of thousands of notes.</p>

<h2>Why it sounds different from your DAW</h2>
<p>A MIDI file holds instructions, not audio. What you hear depends on the instrument that receives them. A DAW or General MIDI sound module maps program 0 to a sampled piano and channel 10 to a drum kit; this page maps programs only to a few waveform families and plays drums as short synthetic hits. Use it to check timing, structure, pedalling and which parts play where, then use a full instrument for the real sound.</p>
`,
};
