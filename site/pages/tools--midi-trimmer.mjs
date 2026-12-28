import { splitEvery, trimMidi } from '../../src/tools/trim-core.mjs';
import { summarize, parseSmf } from '../../src/lib/smf.mjs';
import demos from '../demo-songs.mjs';

// The worked example is made at build time by the code the tool runs.
const song = demos.find((d) => d.file === 'demo-ode-to-joy-band.mid').bytes;
const whole = summarize(parseSmf(song));
const part = trimMidi(song, { unit: 'bars', from: 5, to: 8 });
const pieces = splitEvery(song, 4).pieces;

export default {
  path: '/tools/midi-trimmer/',
  kind: 'tool',
  order: 63,
  title: 'MIDI trimmer: cut a MIDI file by bars or seconds',
  description: 'Keep only the bars you need from a MIDI file, remove silence, or cut it into equal pieces. Tempo and instruments stay right. Free, no upload.',
  updated: '2026-12-27',
  card: { rank: 24.1, name: 'MIDI trimmer', summary: 'Keep some bars of a .mid file, remove silence, or cut it into pieces of equal length.' },
  features: ['Cut a MIDI file by bars or seconds', 'Remove silence at the start and end', 'Split a file every few bars and save a ZIP', 'Keeps the tempo, instruments and pedal in force at the cut', 'Files never leave the device'],
  related: ['/tools/midi-merger/', '/tools/midi-track-splitter/', '/tools/midi-player/', '/tools/midi-tempo-changer/', '/tools/printable-piano-roll/', '/midi-files/'],
  scripts: ['/assets/tools/midi-trimmer.mjs'],
  styles: ['/assets/tools/converters.css'],
  content: `<h1>MIDI trimmer</h1>
<p>Cut a MIDI file down to the bars you want, or split it into pieces of equal length for practice. The cut keeps the right speed, instruments and volume. Your file stays on your device.</p>
<section class="tool cv" id="trm" aria-labelledby="trm-heading">
<h2 id="trm-heading" class="visually-hidden">Trimmer</h2>
<div class="cv-drop" id="trm-drop">
<label for="trm-file">Choose a MIDI file (.mid or .midi)</label>
<input id="trm-file" type="file" accept=".mid,.midi,.kar,.rmi,audio/midi,audio/x-midi">
<p>Or drag a file onto this box.</p>
<div class="cv-buttons"><button type="button" id="trm-sample">Try it: keep bars 1 to 4 of Ode to Joy</button></div>
</div>
<p id="trm-status" role="status" aria-live="polite"></p>
<p id="trm-error" class="cv-error" role="alert"></p>
<div id="trm-options" class="cv-report" hidden>
<h3>Keep one part</h3>
<fieldset><legend>Measure in</legend>
<label class="cv-check"><input type="radio" name="trm-unit" id="trm-bars" checked> Bars</label>
<label class="cv-check"><input type="radio" name="trm-unit" id="trm-seconds"> Seconds</label>
</fieldset>
<div class="cv-row">
<div><label for="trm-from" id="trm-from-label">First bar to keep</label><input id="trm-from" type="number" min="1" step="1" inputmode="decimal"></div>
<div><label for="trm-to" id="trm-to-label">Last bar to keep</label><input id="trm-to" type="number" min="1" step="1" inputmode="decimal"></div>
<div><label for="trm-held">Notes already sounding at the start</label><select id="trm-held"><option value="restart" selected>Start them at the cut</option><option value="drop">Leave them out</option></select></div>
</div>
<div class="cv-buttons"><button type="button" id="trm-run">Trim</button><button type="button" id="trm-fit">Skip silence at both ends</button></div>
<div id="trm-split-box">
<h3>Or cut the whole file into pieces</h3>
<div class="cv-row"><div><label for="trm-every">Bars in each piece</label><input id="trm-every" type="number" min="1" step="1" value="8" inputmode="numeric"></div><button type="button" id="trm-split">Cut into pieces</button></div>
</div>
</div>
<div id="trm-report" class="cv-report" hidden>
<h3>Trimmed file</h3>
<dl id="trm-facts"></dl>
<div class="cv-buttons"><button type="button" id="trm-download">Download the trimmed file</button></div>
</div>
<div id="trm-pieces" class="cv-report" hidden>
<h3>Pieces</h3>
<div class="cv-buttons"><button type="button" id="trm-zip">Download all pieces as ZIP</button></div>
<ul id="trm-list" class="cv-list"></ul>
</div>
<noscript><p>The trimmer needs JavaScript, which runs only in your browser.</p></noscript>
</section>
<h2 id="how-to">How to cut a MIDI file</h2>
<ol>
<li>Choose your .mid file. The page shows how many bars and seconds it has.</li>
<li>Type the first and last bar to keep. Both are included, so 5 to 8 gives you four bars. Not sure which bars? The <a href="/tools/midi-player/">MIDI player</a> shows bar numbers above the notes.</li>
<li>Press <strong>Trim</strong>, then play the result or download it. Your original file isn’t changed.</li>
</ol>
<p>To remove an empty start or a long silent ending, press <strong>Skip silence at both ends</strong>, then <strong>Trim</strong>. In bars, it keeps whole bars so the beat stays in place. In seconds, it cuts right up to the first note.</p>
<h2 id="example">A worked example</h2>
<p>The sample is a ${pieces.at(-1).to}-bar band version of Ode to Joy with ${whole.notes.length} notes, ${whole.durationSeconds.toFixed(1)} seconds long. Its instruments, volume and tempo are set once, at the very start.</p>
<p>Keep bars 5 to 8 and you get ${part.notes} notes in ${part.durationSeconds.toFixed(1)} seconds. The flute is still a flute and the speed is still 116 BPM, because the trimmer writes those settings again at the start of the new file. Cut it every 4 bars instead and you get ${pieces.length} files with ${pieces.map((p) => p.notes).join(', ').replace(/, (\d+)$/, ' and $1')} notes, which adds up to all ${whole.notes.length}.</p>
<h2 id="settings">What the cut keeps</h2>
<p>A MIDI file sets each instrument, volume and tempo once and then relies on it. Cut out the middle of a song in a simple way and those settings are lost: everything turns into a piano at 120 BPM. So the trimmer looks at everything before the cut and starts the new file with:</p>
<ul>
<li>the tempo, time signature and key signature at that point</li>
<li>each channel’s instrument, bank, volume, pan, sustain pedal and other controllers</li>
<li>pitch bend and its range</li>
<li>track names and setup messages sent before the first note</li>
</ul>
<h2 id="held">Notes that cross the cut</h2>
<ul>
<li><strong>Already sounding at the start:</strong> they start again at the cut, so held chords aren’t missing. That includes notes that only the sustain pedal still holds, which last until the pedal comes up. Restarted notes play at their full loudness, not faded as in the song. Choose <em>Leave them out</em> if you’d rather have a clean start.</li>
<li><strong>Still sounding at the end:</strong> they’re shortened to end at the cut. A held pedal is released.</li>
<li><strong>Played a hair early (bars only):</strong> live playing often lands just before the beat. When you cut by bars, a note that starts up to a 32nd note ahead of the bar line counts with the bar it was meant for. Short leftovers from the bar before are dropped: up to a 32nd note of a held key, or an 8th note of a pedal lifted late.</li>
<li><strong>Cutting by seconds:</strong> the cut is exact. A note that crosses it is split at that point, however short the part that’s left.</li>
</ul>
<h2 id="pieces">Cut a song into practice pieces</h2>
<p>Set <strong>Bars in each piece</strong> and press <strong>Cut into pieces</strong>. You get one file for each group of bars, numbered so they sort in order, and a ZIP with all of them. That’s handy for piano apps that play a whole file. In the <a href="/tools/midi-player/#practice">MIDI player</a> you don’t need to cut anything: set a loop around the bars and slow it down.</p>
<h2 id="limits">Limits</h2>
<ul>
<li>Bar numbers come from the file’s time signatures. If a file has none, bars are counted in 4/4. A recording made without a metronome has bar lines that don’t match the music, so measure in seconds.</li>
<li>Bar 1 is the start of the file. If the song begins with a pickup, your sheet music may number bars one lower.</li>
<li>Files timed in seconds (SMPTE time) have no bars. They can be cut by seconds, but not into equal pieces.</li>
<li>Format 2 files hold separate patterns. Save them as files with the <a href="/tools/midi-track-splitter/">MIDI track splitter</a> first.</li>
<li>Up to 500 pieces at once.</li>
<li>System Exclusive messages sent before the cut but after the first note are left out. The page counts them for you.</li>
</ul>
<p>To put pieces back together or build a new order, use the <a href="/tools/midi-merger/">MIDI merger</a>. For one instrument instead of a few bars, use the <a href="/tools/midi-track-splitter/">MIDI track splitter</a>. The cutting code is the tested module <a href="/assets/tools/trim-core.mjs">trim-core.mjs</a>, and the <a href="/midi-files/">MIDI file format guide</a> explains the events it handles.</p>`,
};
