import { code, snippet } from '../../src/examples/source.mjs';

const SHAPES = `// Editing model: what a sequencer or piano roll stores.
Song  = { ppq: 480,
          tempos: [{ tick: 0, bpm: 120 }],
          timeSignatures: [{ tick: 0, numerator: 4, denominator: 4 }],
          tracks: [Track] }
Track = { id, name, channel: 0, program: 0,
          notes: [Note],                  // sorted by tick
          controllers: [{ tick, controller, value }] }
Note  = { id, tick: 240, duration: 120, pitch: 64, velocity: 90, channel: 0 }`;

export default {
  path: '/music-data-structures/',
  kind: 'guide',
  order: 80,
  title: 'Music data structures for sequencers',
  description: 'Model notes, tracks and tempo in integer ticks: a tested tempo map with multiple tempo changes, note pairing, quantization and piano-roll lookups.',
  updated: '2026-12-02',
  card: { rank: 7, name: 'Music data structures', summary: 'Ticks, tempo maps, note pairing, event ordering and quantization for sequencers and piano rolls.' },
  related: ['/midi-files/', '/web-audio-timing/', '/musicxml-basics/', '/tools/step-sequencer/', '/midi-messages/', '/tools/midi-chord-generator/', '/tools/midi-to-musicxml/'],
  content: `<h1>Music data structures for sequencers</h1>
<p>Keep musical positions as integer <strong>ticks</strong>. At 480 ticks per quarter note (PPQ), an eighth note is 240 ticks and a sixteenth note is 120. With that model you can change the tempo without rewriting any note positions. Integers also make equality exact, so “these two notes start together” never fails because of floating-point error. MIDI files use the same model, so import and export become simple translations.</p>
<p>Choose a PPQ that the subdivisions you need divide evenly. 480 = 2⁵ × 3 × 5 handles sixteenths, triplets and quintuplets. 960 adds one more level of binary subdivision.</p>
<figure><table>
<thead><tr><th>Note value at 480 PPQ</th><th>Ticks</th></tr></thead>
<tbody>
<tr><td>Whole</td><td>1920</td></tr>
<tr><td>Quarter</td><td>480</td></tr>
<tr><td>Dotted eighth</td><td>360</td></tr>
<tr><td>Eighth</td><td>240</td></tr>
<tr><td>Eighth-note triplet</td><td>160</td></tr>
<tr><td>Sixteenth</td><td>120</td></tr>
<tr><td>Sixteenth-note triplet</td><td>80</td></tr>
<tr><td>Thirty-second</td><td>60</td></tr>
</tbody></table></figure>

<h2 id="records">Notes, tracks and songs</h2>
${code(SHAPES)}
<p>The note record above represents E4 (MIDI 64) on MIDI channel 1, starting on the second eighth note. A track owns a list of these records, sorted by start tick. Give every note a stable <code>id</code>, so that selection, undo and collaborative edits can refer to a note even after it moves.</p>
<p>Notes with durations are the <em>editing</em> model. Playback and file export need the <em>event</em> model: a flat, sorted list of Note On and Note Off events. Convert at the boundaries, and keep the editing model as the source of truth.</p>

<h2 id="tempo-map">Tempo map: ticks to seconds</h2>
<p>At a constant tempo, <code>seconds = ticks / ppq × 60 / bpm</code>. With tempo changes, the timeline splits into segments, each with its own seconds-per-tick. Precompute where each segment starts in both ticks and seconds. A conversion is then a binary search followed by one multiplication, in either direction:</p>
${snippet('timeline.mjs', 'tempo-map')}
<p>A worked example at 480 PPQ: 100 BPM from tick 0, 150 BPM from tick 1920 (bar 2) and 75 BPM from tick 3840 (bar 3).</p>
<figure><table>
<thead><tr><th>Tick</th><th>Segment</th><th>Seconds</th></tr></thead>
<tbody>
<tr><td>1920</td><td>4 beats × 0.6 s</td><td>2.4</td></tr>
<tr><td>3840</td><td>2.4 + 4 beats × 0.4 s</td><td>4.0</td></tr>
<tr><td>4320</td><td>4.0 + 1 beat × 0.8 s</td><td>4.8</td></tr>
</tbody></table></figure>
<p>The site’s tests check these values. They also check the map against the tempo map that the site’s MIDI file library builds from a file containing the same tempo events. MIDI files store tempo as microseconds per quarter note, so convert with <code>bpm = 60,000,000 / µs</code>, or store microseconds directly to avoid rounding. <code>secondsToTicks</code> is what a playhead needs: it maps the audio clock back to a musical position.</p>
<p>Bars and beats need a second map with the same shape: time-signature changes, each with its starting tick and bar number. Within one time signature, <code>ticksPerBar = ppq × 4 × numerator / denominator</code>.</p>

<h2 id="pairing">Pairing Note On and Note Off</h2>
<p>MIDI input and files deliver separate start and end events. To build note records, keep a queue of sounding notes for each channel and pitch, and close the oldest one when its release arrives. A Note On with velocity 0 is a release.</p>
${snippet('timeline.mjs', 'pair-notes')}
<p>Return the leftovers rather than discarding them. An unterminated note was never released, and an orphan release had nothing to release. Both usually mean a channel mismatch or a truncated recording, and they explain <a href="/midi-troubleshooting/#stuck-notes">stuck notes</a>. Repeated notes on one pitch can overlap, so you must choose between first-in-first-out and last-in-first-out pairing. FIFO is a common choice, and it is what this site’s MIDI file library uses.</p>

<h2 id="ordering">Ordering events on the same tick</h2>
<p>A sort by tick alone is not enough. When several events share a tick, use this order:</p>
<ol>
<li>Tempo, time-signature and key-signature changes, so that what follows is timed and labelled correctly.</li>
<li>Program and bank changes, so the new sound is selected before it plays.</li>
<li>Controllers and pitch bend.</li>
<li>Note Offs before Note Ons, so a re-struck note is released and then attacked rather than the reverse.</li>
</ol>
${snippet('timeline.mjs', 'event-order')}
<p>Drop zero-length notes before export. Their Off would sort before their On, and the note would never end. JavaScript’s <code>sort</code> is stable, so events that compare equal keep their insertion order.</p>

<h2 id="quantize">Quantization</h2>
<p>Quantizing moves note starts toward a grid. At 480 PPQ a sixteenth grid is 120 ticks and an eighth-triplet grid is 160. Strength below 1 moves notes only part of the way, which keeps some of the human feel. Quantize starts and keep durations unless the user asks otherwise:</p>
${snippet('timeline.mjs', 'quantize')}
<p>Swing is a quantize target that is not evenly spaced. For eighth-note swing, every second eighth moves later. At 480 PPQ a “2:1” triplet swing moves the off-beat from 240 to 320 ticks after the beat. Store the unquantized positions if your editor offers undoable or adjustable quantize.</p>

<h2 id="piano-roll">Structures for a piano roll</h2>
<p>A piano roll needs four operations to be fast: draw the visible notes, hit-test a click, edit a note, and play from any position.</p>
<ul>
<li><strong>Sorted array per track</strong>, ordered by start tick. Drawing a viewport is a binary search plus a scan. Notes that started before the viewport but are still sounding are found by looking back by the longest note’s duration.</li>
<li><strong>Coordinates</strong> come straight from ticks: <code>x = (tick − scrollTick) × pixelsPerTick</code>, <code>y = (127 − pitch) × rowHeight</code>. Invert them to hit-test a click.</li>
<li><strong>Selection</strong> is a <code>Set</code> of note ids, not of array indices, which change on every insert.</li>
<li><strong>Undo</strong> works well as a list of commands (<code>{ type: 'move', ids, dTick, dPitch }</code>) or as immutable snapshots of the changed track.</li>
<li><strong>Playback from position</strong> converts the start time with <code>secondsToTicks</code>, then binary-searches the event list. Before the first note plays, send the most recent program and controller values before that point (“chasing”).</li>
</ul>
${snippet('timeline.mjs', 'visible')}
<p>For very dense tracks with long notes, replace the look-back with an interval tree, or with buckets per bar. For typical songs, a sorted array is simpler and fast enough.</p>
<p>All of the code on this page is in <a href="/assets/examples/timeline.mjs">timeline.mjs</a> and covered by tests. Compare this model with the <a href="/midi-files/">MIDI file representation</a>, see how its timing drives the <a href="/web-audio-timing/">Web Audio playback clock</a>, or turn it into notation with <a href="/musicxml-basics/">MusicXML</a>.</p>`,
};
