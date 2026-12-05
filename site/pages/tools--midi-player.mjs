export default {
  path: '/tools/midi-player/',
  kind: 'tool',
  order: 54,
  title: 'MIDI player online with piano roll',
  description:
    'Play MIDI files online with a scrolling piano roll, mute and solo per channel, seeking, and WAV download. Free, works on phones, and nothing is uploaded.',
  updated: '2026-12-05',
  card: {
    rank: 4,
    name: 'MIDI player with piano roll',
    summary: 'Open a .mid file, watch its notes on a piano roll and hear a quick preview with per-channel mute and solo.',
  },
  related: ['/tools/midi-file-analyzer/', '/tools/midi-to-wav/', '/tools/midi-tempo-changer/', '/tools/midi-track-splitter/', '/midi-test-files/', '/tools/musicxml-to-midi/', '/web-audio-timing/', '/tools/midi-cleanup/'],
  scripts: ['/assets/tools/midi-player.mjs'],
  styles: ['/assets/tools/midi-player.css'],
  content: `<h1>MIDI player with piano roll</h1>
<p>Open a Standard MIDI File (.mid) to see every note on a piano roll and hear it played back, or press <strong>Load the sample song</strong> to try it right away. The file is decoded and played on your device; it is never uploaded. The sound comes from a small built-in preview synth made of plain oscillators and noise bursts, so it shows you the notes, timing and dynamics, not the General MIDI instrument sounds a sound module or DAW would use.</p>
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
<div class="mp-export"><button type="button" id="mp-wav">Download as WAV</button> <a id="mp-analyze" href="/tools/midi-file-analyzer/">Inspect this file in the MIDI analyzer</a></div>
<p id="mp-wav-status" class="mp-hint" role="status" aria-live="polite"></p>
<p class="mp-hint">Click the roll to jump to that moment. Scroll sideways (or Shift + wheel) over the roll to look around. The space bar plays and pauses when the focus is not on a form control.</p>
<h2>Channels</h2>
<p>Colours match the notes in the roll. Mute silences a channel; Solo plays only the soloed channels.</p>
<ul id="mp-channels" class="mp-channels"></ul>
</div>
</section>
<p>Want the numbers behind the notes? Open the same file in the <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a>. Need something to play? Every file on the <a href="/midi-test-files/">MIDI test files</a> page has a “Play in the MIDI player” link, for example <a href="/tools/midi-player/?example=format-0-three-channels.mid">a short band arrangement with piano, bass and drums</a> or <a href="/tools/midi-player/?example=tempo-changes.mid">a file with three tempo changes</a>.</p>

<h2 id="how-to">How to play a MIDI file online</h2>
<ol>
<li>Choose a .mid or .midi file, drag it onto the box, or load the sample song. Karaoke (.kar) and RIFF (.rmi) files work too.</li>
<li>Press <strong>Play</strong> or the space bar. Sound starts after this first click or key press, because browsers only allow audio once you interact with the page. If an iPhone plays nothing, check the ring/silent switch: iOS mutes web audio in silent mode.</li>
<li>Watch the piano roll: each coloured bar is a note, its height the pitch and its length the duration. Drag the Position slider or click the roll to jump.</li>
<li>Use <strong>Mute</strong> and <strong>Solo</strong> under Channels to hear one part, for example to learn a bass line or check the drums on channel 10.</li>
<li>Press <strong>Download as WAV</strong> to save what you hear as an audio file. Muted channels are left out.</li>
</ol>

<h2 id="wav">Download a MIDI file as WAV</h2>
<p>The WAV export renders the song with the same preview synth you hear, faster than real time, using the browser’s offline audio engine. The result is a mono, 16-bit, 44.1 kHz WAV file, normalized to just under full scale, with one second of tail so the last notes ring out. Exports are limited to 15 minutes. Because the synth uses simple waveforms rather than sampled instruments, the WAV is a sketch of the arrangement, not a finished mix. For more control, the <a href="/tools/midi-to-wav/">MIDI to WAV converter</a> lets you choose which channels to include before rendering.</p>

<h2 id="fix-files">Fix the file, then play it again</h2>
<ul>
<li>Too fast or too slow? Change the tempo with the <a href="/tools/midi-tempo-changer/">MIDI tempo changer</a>, or read why a file can <a href="/midi-troubleshooting/#wrong-tempo">import at the wrong tempo</a>.</li>
<li>Wrong key? Shift every note with the <a href="/tools/midi-transposer/">MIDI transposer</a>.</li>
<li>Sloppy timing, uneven velocities or drums you don’t want? Use <a href="/tools/midi-cleanup/">MIDI cleanup</a> to quantize, even out velocities and remove the drum channel.</li>
<li>Need one instrument on its own? Save each track or channel as a separate file with the <a href="/tools/midi-track-splitter/">MIDI track splitter</a>.</li>
<li>Have sheet music instead? Convert MusicXML first with the <a href="/tools/musicxml-to-midi/">MusicXML to MIDI converter</a>.</li>
<li>Notes that never stop? The analyzer’s stuck-note check tells a missing Note Off apart from a sustain pedal left down.</li>
</ul>

<h2>How the player turns ticks into seconds</h2>
<p>A MIDI file counts time in ticks, and the header says how many ticks make a quarter note. Seconds only appear once tempo is known, and tempo can change many times. The player gathers every Set Tempo event into a tempo map, then converts each note's start and end tick by adding up the time spent in each tempo region before it. A file with no tempo events plays at 120 BPM, the default the format defines. The <a href="/midi-files/">MIDI file format guide</a> explains delta times and the header in detail.</p>

<h2>How notes are scheduled</h2>
<p>Browser timers are not precise enough to start a note exactly on time, so the player never plays a note "now". A timer wakes up every 25 milliseconds and hands the audio engine every note that starts within the next 0.2 seconds, each stamped with an exact time on the audio clock. The audio thread then starts them sample-accurately, and late timer callbacks do not cause audible drift. The <a href="/web-audio-timing/">Web Audio timing guide</a> walks through this look-ahead pattern. To protect your speakers and the processor, at most 64 voices sound at once; on a very dense file the oldest notes are cut short to make room.</p>

<h2>Why it sounds different from your DAW</h2>
<p>A MIDI file holds instructions, not audio. What you hear depends on the instrument that receives them. A DAW or General MIDI sound module maps program 0 to a sampled piano and channel 10 to a drum kit; this page maps programs only to a few waveform families and plays drums as short synthetic hits. It also ignores controllers such as sustain pedal, pitch bend, volume and pan, so held chords, slides and mixes will sound plainer than intended. Use it to check timing, structure and which parts play where, then use a full instrument for the real sound.</p>
`,
};
