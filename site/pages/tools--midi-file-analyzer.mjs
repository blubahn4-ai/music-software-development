export default {
  path: '/tools/midi-file-analyzer/',
  kind: 'tool',
  order: 52,
  title: 'MIDI file analyzer: tracks, tempo and events',
  description:
    'Open a .mid file in your browser to see its format, tracks, channels, tempo map and every event with byte offsets. Export events to CSV. Nothing is uploaded.',
  updated: '2026-12-02',
  card: {
    rank: 3,
    name: 'MIDI file analyzer',
    summary: 'Inspect the tracks, channels, tempo changes and raw events of any Standard MIDI File, locally in your browser.',
  },
  related: ['/midi-files/', '/midi-messages/', '/music-data-structures/', '/tools/midi-note/', '/tools/midi-player/', '/midi-troubleshooting/', '/midi-test-files/', '/tools/midi-tick-calculator/'],
  scripts: ['/assets/tools/midi-file-analyzer.mjs'],
  styles: ['/assets/tools/midi-file-analyzer.css'],
  content: `<h1>MIDI file analyzer</h1>
<p>Open a Standard MIDI File to see how it is built: its format, timing resolution, tempo map, tracks and channels, and a searchable list of every event with its byte position. The file is read and decoded by this page on your device. It is never uploaded.</p>
<section class="tool mfa" id="mfa" aria-label="MIDI file analyzer">
<div class="dropzone" id="mfa-drop">
<label for="mfa-file">Choose a MIDI file (.mid, .midi or .rmi)</label>
<input id="mfa-file" type="file" accept=".mid,.midi,.rmi,.kar,audio/midi,audio/x-midi">
<p>You can also drag a file onto this box.</p>
<button type="button" id="mfa-sample">Load a sample file</button>
</div>
<p id="mfa-status" class="mfa-status" role="status" aria-live="polite"></p>
<div id="mfa-error" class="mfa-error" role="alert"></div>
<noscript><p>This analyzer needs JavaScript, which runs only in your browser.</p></noscript>
<div id="mfa-results" hidden>
<h2>Summary</h2>
<dl id="mfa-summary" class="mfa-summary"></dl>
<h2>Tracks</h2>
<div class="scroll-x" role="region" aria-label="Tracks table" tabindex="0">
<table id="mfa-tracks"><thead><tr><th scope="col">Track</th><th scope="col">Name</th><th scope="col">Events</th><th scope="col">Notes</th><th scope="col">Channels</th><th scope="col">Programs (as stored, 0–127)</th><th scope="col">Bytes</th></tr></thead><tbody></tbody></table>
</div>
<h2>Channels</h2>
<p>Channels are shown as 1–16, the way instruments and DAWs label them. Inside the file the same channels are stored as the numbers 0–15.</p>
<div class="scroll-x" role="region" aria-label="Channels table" tabindex="0">
<table id="mfa-channels"><thead><tr><th scope="col">Channel</th><th scope="col">Events</th><th scope="col">Notes</th><th scope="col">Note range</th><th scope="col">Programs (General MIDI names)</th></tr></thead><tbody></tbody></table>
</div>
<h2>Event inspector</h2>
<div class="mfa-filters">
<div><label for="mfa-track">Track</label><select id="mfa-track"></select></div>
<div><label for="mfa-type">Event type</label><select id="mfa-type">
<option value="all">All events</option>
<option value="notes">Notes (Note On and Note Off)</option>
<option value="controlChange">Control Change</option>
<option value="programChange">Program Change</option>
<option value="pitchBend">Pitch bend</option>
<option value="aftertouch">Aftertouch</option>
<option value="meta">All meta events</option>
<option value="timing">Tempo, time and key signatures</option>
<option value="text">Text meta events (names, lyrics, markers)</option>
<option value="sysex">System exclusive</option>
</select></div>
<div><label for="mfa-channel">Channel</label><select id="mfa-channel">
<option value="-1">Any channel</option>
<option value="0">1</option><option value="1">2</option><option value="2">3</option><option value="3">4</option>
<option value="4">5</option><option value="5">6</option><option value="6">7</option><option value="7">8</option>
<option value="8">9</option><option value="9">10 (percussion)</option><option value="10">11</option><option value="11">12</option>
<option value="12">13</option><option value="13">14</option><option value="14">15</option><option value="15">16</option>
</select></div>
<div><button type="button" id="mfa-csv">Download filtered events as CSV</button></div>
</div>
<p id="mfa-count" aria-live="polite"></p>
<div class="scroll-x" id="mfa-events-wrap" role="region" aria-label="Event list" tabindex="0">
<table id="mfa-events"><thead><tr><th scope="col" id="mfa-track-col" hidden>Track</th><th scope="col">Tick</th><th scope="col">Delta</th><th scope="col">Time (s)</th><th scope="col">Byte offset</th><th scope="col">Type</th><th scope="col">Channel</th><th scope="col">Details</th></tr></thead><tbody></tbody></table>
</div>
<button type="button" id="mfa-more" hidden>Show more</button>
</div>
</section>
<p>No MIDI file at hand? Try the downloads on the <a href="/midi-test-files/">MIDI test files</a> page, or listen to a file in the <a href="/tools/midi-player/">MIDI player with piano roll</a>.</p>

<h2>Format 0, 1 and 2</h2>
<p>The header chunk states one of three layouts. A <strong>format 0</strong> file has a single track and every channel lives in it, which is what simple hardware and ringtone players expect. <strong>Format 1</strong>, the usual export from a DAW, holds several tracks that start together; by convention the first track is a "conductor" track with the tempo and time signature changes. <strong>Format 2</strong> is rare: each track is a separate pattern with its own timing. The byte layout of the header and track chunks is covered step by step in the <a href="/midi-files/">MIDI file format guide</a>.</p>

<h2>Ticks, seconds and the tempo map</h2>
<p>Events are not stamped with seconds. Each one stores a <em>delta</em>: the number of ticks since the previous event in the same track. The header says how many ticks make a quarter note, and Set Tempo events say how many microseconds a quarter note lasts from that point on. To place an event in time you add up the deltas to get an absolute tick, then walk through the tempo changes before it, converting each stretch at its own speed. That list of changes is the tempo map, and it is why the Time column above can grow unevenly while the Tick column grows steadily. Files that use SMPTE division skip all of this: their ticks are fixed fractions of a second. The <a href="/music-data-structures/">music data structures guide</a> shows how to store notes and tempo changes so this conversion stays cheap.</p>

<h2>Why channel numbers look off by one</h2>
<p>A channel message keeps its channel in the low four bits of the status byte, so the stored value runs from 0 to 15. People and instruments count channels from 1 to 16. Both describe the same channel: stored 9 is channel 10, the General MIDI drum channel. Program numbers have the same split: files store 0–127 while many instrument lists print 1–128, which is why this page shows the stored number next to the General MIDI name. The <a href="/midi-messages/">MIDI messages guide</a> breaks down every status byte. If a file opens here but behaves strangely in your software, the <a href="/midi-troubleshooting/">MIDI troubleshooting guide</a> lists common causes.</p>
`,
};
