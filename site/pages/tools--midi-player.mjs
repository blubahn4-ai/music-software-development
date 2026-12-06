export default {
  path: '/tools/midi-player/',
  kind: 'tool',
  order: 54,
  title: 'MIDI player online with piano roll',
  description:
    'Play MIDI files online with a scrolling piano roll. Slow down, loop a passage, transpose, mute or solo channels and save as WAV. Free; nothing is uploaded.',
  updated: '2026-12-05',
  card: {
    rank: 4,
    name: 'MIDI player with piano roll',
    summary: 'Open a .mid file, watch its notes on a piano roll, and practise with slow-down, A–B loop, transpose and per-channel mute and solo.',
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
<fieldset class="mp-practice"><legend>Practice</legend>
<div class="mp-practice-row"><div><label for="mp-speed">Speed</label><select id="mp-speed"><option value="0.5">50%</option><option value="0.6">60%</option><option value="0.7">70%</option><option value="0.75">75%</option><option value="0.8">80%</option><option value="0.9">90%</option><option value="1" selected>100%</option><option value="1.1">110%</option><option value="1.25">125%</option><option value="1.5">150%</option></select></div>
<div><label for="mp-transpose">Transpose (semitones)</label><select id="mp-transpose"><option value="-12">-12</option><option value="-11">-11</option><option value="-10">-10</option><option value="-9">-9</option><option value="-8">-8</option><option value="-7">-7</option><option value="-6">-6</option><option value="-5">-5</option><option value="-4">-4</option><option value="-3">-3</option><option value="-2">-2</option><option value="-1">-1</option><option value="0" selected>0 (original key)</option><option value="1">+1</option><option value="2">+2</option><option value="3">+3</option><option value="4">+4</option><option value="5">+5</option><option value="6">+6</option><option value="7">+7</option><option value="8">+8</option><option value="9">+9</option><option value="10">+10</option><option value="11">+11</option><option value="12">+12</option></select></div></div>
<div class="mp-loop"><button type="button" id="mp-loop-a">Set loop start</button><button type="button" id="mp-loop-b">Set loop end</button><button type="button" id="mp-loop-clear" class="mp-secondary">Clear loop</button></div>
<div class="mp-practice-row"><div class="mp-check"><input id="mp-loop" type="checkbox" disabled><label for="mp-loop">Loop between start and end</label></div>
<div class="mp-check"><input id="mp-snap" type="checkbox" checked><label for="mp-snap">Snap loop to bar lines</label></div></div>
<p id="mp-loop-status" class="mp-hint" role="status" aria-live="polite">No loop set.</p>
<p class="mp-hint">Speed, transposition and the loop change only what you hear. To save a slower, faster or transposed file, open it in the tempo changer or the transposer below.</p>
</fieldset>
<div class="mp-export"><button type="button" id="mp-wav">Download as WAV</button> <a id="mp-analyze" href="/tools/midi-file-analyzer/">Inspect this file in the MIDI analyzer</a></div>
<p id="mp-wav-status" class="mp-hint" role="status" aria-live="polite"></p>
<div class="mp-hub"><h2 id="mp-hub-h">Do more with this file</h2><p class="mp-hint">Opens the same file in another tool on this site, without choosing it again. It is passed inside this browser tab only; nothing is uploaded.</p><div id="mp-hub" aria-labelledby="mp-hub-h"></div></div>
<p class="mp-hint">Click the roll to jump to that moment. Scroll sideways (or Shift + wheel) over the roll to look around. The space bar plays and pauses when the focus is not on a form control.</p>
<h2>Channels</h2>
<p>Colours match the notes in the roll. Mute silences a channel; Solo plays only the soloed channels.</p>
<ul id="mp-channels" class="mp-channels"></ul>
</div>
</section>
<p>Want the numbers behind the notes? Open the same file in the <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a>. Need something to play? Every file on the <a href="/midi-test-files/">MIDI test files</a> page has a “Play in the MIDI player” link, for example <a href="/tools/midi-player/?example=format-0-three-channels.mid">a short band arrangement with piano, bass and drums</a> or <a href="/tools/midi-player/?example=tempo-changes.mid">a file with three tempo changes</a>.</p>

<h2 id="practice">Practise a part: slow down, loop and transpose</h2>
<p>The player doubles as a practice tool for learning a part from a MIDI file:</p>
<ul>
<li><strong>Slow down or speed up</strong> from 50% to 150%. The pitch stays the same, because every note is synthesized at its own pitch rather than stretching a recording. For a file with one tempo, the status line shows the resulting BPM.</li>
<li><strong>Loop a passage:</strong> play or seek to where it starts and choose <em>Set loop start</em>, then move to where it ends and choose <em>Set loop end</em>. With <em>Snap loop to bar lines</em> on, the loop starts at the beginning of that bar and ends at the end of the bar, so it repeats in time. The loop is shaded yellow on the piano roll.</li>
<li><strong>Transpose</strong> up or down by up to an octave to play along in a comfortable key. Drums on channel 10 are not transposed.</li>
<li>Combine them with <strong>Solo</strong> to hear just the part you are learning, or <strong>Mute</strong> it to play it yourself over the backing.</li>
</ul>
<p>These settings change only what you hear. To save the change into a file, use the <a href="/tools/midi-tempo-changer/">tempo changer</a> or the <a href="/tools/midi-transposer/">transposer</a>; the <em>Do more with this file</em> links pass the open file along.</p>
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
