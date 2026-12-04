export default {
  path: '/tools/midi-player/',
  kind: 'tool',
  order: 54,
  title: 'MIDI player online with piano roll',
  description:
    'Play a MIDI file in your browser with a scrolling piano roll, per-channel mute and solo, seeking and zoom. A simple preview synth; nothing is uploaded.',
  updated: '2026-12-02',
  card: {
    rank: 4,
    name: 'MIDI player with piano roll',
    summary: 'Open a .mid file, watch its notes on a piano roll and hear a quick preview with per-channel mute and solo.',
  },
  related: ['/web-audio-timing/', '/midi-files/', '/tools/step-sequencer/', '/tools/midi-file-analyzer/', '/midi-test-files/', '/tools/musicxml-to-midi/'],
  scripts: ['/assets/tools/midi-player.mjs'],
  styles: ['/assets/tools/midi-player.css'],
  content: `<h1>MIDI player with piano roll</h1>
<p>Open a Standard MIDI File to see every note on a piano roll and hear it played back. The file is decoded and played on your device; it is never uploaded. The sound comes from a small built-in preview synth made of plain oscillators and noise bursts, so it shows you the notes, timing and dynamics, not the General MIDI instrument sounds a sound module or DAW would use.</p>
<section class="tool mp" id="mp" aria-label="MIDI player">
<div class="mp-drop" id="mp-drop">
<label for="mp-file">Open a MIDI file (.mid, .midi or .rmi)</label>
<input id="mp-file" type="file" accept=".mid,.midi,.rmi,.kar,audio/midi,audio/x-midi">
<p>You can also drag a file onto this box.</p>
<button type="button" id="mp-sample">Load the sample song</button>
</div>
<p id="mp-status" class="mp-status" role="status" aria-live="polite"></p>
<div id="mp-error" class="mp-error" role="alert"></div>
<noscript><p>This player needs JavaScript, which runs only in your browser.</p></noscript>
<div id="mp-ui" hidden>
<p id="mp-info" class="mp-info"></p>
<div class="mp-transport">
<button type="button" id="mp-play" aria-pressed="false">Play</button>
<button type="button" id="mp-stop">Stop</button>
<span id="mp-time" class="mp-time">0:00.0 / 0:00.0</span>
</div>
<div class="mp-seek"><label for="mp-seek">Position</label><input id="mp-seek" type="range" min="0" max="1" step="0.1" value="0"></div>
<div class="mp-roll-wrap"><canvas id="mp-roll" role="img" aria-label="Piano roll"></canvas></div>
<div class="mp-view">
<div><label for="mp-zoom">Zoom (pixels per second)</label><input id="mp-zoom" type="range" min="10" max="400" step="5" value="70"></div>
<div><label for="mp-volume">Volume</label><input id="mp-volume" type="range" min="0" max="100" step="1" value="70" aria-valuetext="70%"></div>
<div class="mp-check"><input id="mp-follow" type="checkbox" checked><label for="mp-follow">Follow the playhead</label></div>
</div>
<p class="mp-hint">Click the roll to jump to that moment. Scroll sideways (or Shift + wheel) over the roll to look around. The space bar plays and pauses when the focus is not on a form control.</p>
<h2>Channels</h2>
<p>Colours match the notes in the roll. Mute silences a channel; Solo plays only the soloed channels.</p>
<ul id="mp-channels" class="mp-channels"></ul>
</div>
</section>
<p>Want the numbers behind the notes? Open the same file in the <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a>. Need something to play? The <a href="/midi-test-files/">MIDI test files</a> page has small files built for checking software.</p>

<h2>How the player turns ticks into seconds</h2>
<p>A MIDI file counts time in ticks, and the header says how many ticks make a quarter note. Seconds only appear once tempo is known, and tempo can change many times. The player gathers every Set Tempo event into a tempo map, then converts each note's start and end tick by adding up the time spent in each tempo region before it. A file with no tempo events plays at 120 BPM, the default the format defines. The <a href="/midi-files/">MIDI file format guide</a> explains delta times and the header in detail.</p>

<h2>How notes are scheduled</h2>
<p>Browser timers are not precise enough to start a note exactly on time, so the player never plays a note "now". A timer wakes up every 25 milliseconds and hands the audio engine every note that starts within the next 0.2 seconds, each stamped with an exact time on the audio clock. The audio thread then starts them sample-accurately, and late timer callbacks do not cause audible drift. The <a href="/web-audio-timing/">Web Audio timing guide</a> walks through this look-ahead pattern. To protect your speakers and the processor, at most 64 voices sound at once; on a very dense file the oldest notes are cut short to make room.</p>

<h2>Why it sounds different from your DAW</h2>
<p>A MIDI file holds instructions, not audio. What you hear depends on the instrument that receives them. A DAW or General MIDI sound module maps program 0 to a sampled piano and channel 10 to a drum kit; this page maps programs only to a few waveform families and plays drums as short synthetic hits. It also ignores controllers such as sustain pedal, pitch bend, volume and pan, so held chords, slides and mixes will sound plainer than intended. Use it to check timing, structure and which parts play where, then use a full instrument for the real sound.</p>
`,
};
