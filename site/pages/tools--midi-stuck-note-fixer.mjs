export default {
  path: '/tools/midi-stuck-note-fixer/',
  kind: 'tool',
  order: 68,
  title: 'MIDI stuck note fixer: repair hanging notes',
  description: 'Fix stuck MIDI notes in your browser: add missing Note Offs, release a held sustain pedal, and save a clean copy of a damaged or cut-off MIDI file. No upload.',
  updated: '2026-12-24',
  card: { rank: 28, name: 'MIDI stuck note fixer', summary: 'Repair notes that never end, and damaged or cut-off MIDI files, with every change listed before you download.' },
  related: ['/tools/midi-file-analyzer/', '/midi-troubleshooting/', '/tools/midi-cleanup/', '/tools/midi-player/', '/tools/midi-compare/', '/midi-files/'],
  scripts: ['/assets/tools/midi-stuck-note-fixer.mjs'],
  styles: ['/assets/tools/converters.css'],
  content: `<h1>MIDI stuck note fixer</h1>
<p>A stuck (or hanging) MIDI note keeps sounding because its release is missing, the same key starts again before release, or sustain stays down. This free MIDI stuck note fixer finds the event, shows its track, channel and position, then lets you repair and download the file. It also rebuilds <a href="#damaged">damaged or cut-off files</a>. The file stays on your device.</p>
<section class="tool cv" id="snf" aria-labelledby="snf-heading">
<h2 id="snf-heading" class="visually-hidden">Stuck note fixer</h2>
<div class="cv-drop" id="snf-drop">
<label for="snf-file">Choose a MIDI file (.mid, .midi, .kar or .rmi)</label>
<input id="snf-file" type="file" accept=".mid,.midi,.kar,.rmi,audio/midi,audio/x-midi">
<p>Or drag a file onto this box, or <button type="button" id="snf-sample">load a sample with stuck notes</button></p>
</div>
<p id="snf-status" role="status" aria-live="polite">Choose a MIDI file to check for stuck notes.</p>
<p id="snf-error" class="cv-error" role="alert"></p>
<div id="snf-notice" class="file-notice" role="status" hidden></div>
<div id="snf-found" hidden>
<h3>What was found</h3>
<p id="snf-summary"></p>
<p id="snf-damaged"></p>
<div class="table-scroll" id="snf-problems-wrap" role="region" aria-labelledby="snf-problems-cap" tabindex="0" hidden><table class="cv-table"><caption id="snf-problems-cap">Problems, earliest first</caption><thead><tr><th scope="col">Problem</th><th scope="col">Track</th><th scope="col">Channel</th><th scope="col">Note</th><th scope="col">Starts at</th></tr></thead><tbody id="snf-problems"></tbody></table></div>
<p id="snf-problems-more"></p>
<p id="snf-orphans"></p>
<div id="snf-options" hidden>
<fieldset><legend>How to repair</legend>
<div class="cv-row">
<div><label for="snf-length">Missing Note Off: end the note after</label><select id="snf-length">
<option value="1/16">a sixteenth note</option>
<option value="1/8">an eighth note</option>
<option value="1/4" selected>a quarter note (one beat)</option>
<option value="1/2">a half note</option>
<option value="bar">four beats</option>
<option value="end">the end of the file</option>
</select></div>
</div>
<label class="cv-check"><input id="snf-repeated" type="checkbox" checked> End a note where the same key is struck again</label>
<label class="cv-check"><input id="snf-pedal" type="checkbox" checked> Release a sustain pedal that is never lifted</label>
<label class="cv-check"><input id="snf-zero" type="checkbox" checked> Lengthen zero-length notes to a 1/64 note</label>
<label class="cv-check"><input id="snf-reset" type="checkbox"> Also add sustain off and All Notes Off on every channel at the end</label>
</fieldset>
<div class="cv-buttons"><button type="button" id="snf-run">Repair</button></div>
</div>
</div>
<div id="snf-report" class="cv-report" hidden>
<h3>Before and after</h3>
<dl id="snf-facts"></dl>
<div class="table-scroll" id="snf-changes-wrap" role="region" aria-labelledby="snf-changes-cap" tabindex="0" hidden><table class="cv-table"><caption id="snf-changes-cap">Every change, earliest first</caption><thead><tr><th scope="col">Repair</th><th scope="col">Track</th><th scope="col">Channel</th><th scope="col">Note</th><th scope="col">Starts</th><th scope="col">Now ends</th><th scope="col">What changed</th></tr></thead><tbody id="snf-changes"></tbody></table></div>
<p id="snf-changes-more"></p>
<p id="snf-left"></p>
<div class="cv-buttons"><button type="button" id="snf-download">Download the repaired MIDI file</button></div>
</div>
<noscript><p>The stuck note fixer needs JavaScript, which runs only in your browser.</p></noscript>
</section>
<p><strong>Quick workflow:</strong> If you do not know why a note hangs, check the file first with the <a href="/tools/midi-file-analyzer/#stuck-notes">MIDI file analyzer</a>. Choose the missing-note length here, review the listed changes, then audition the repaired file in the <a href="/tools/midi-player/">online MIDI player</a>. A missing release has no original duration to recover, so listen before replacing your source file.</p>
<h2 id="repair-steps">How to fix stuck notes in a MIDI file</h2>
<ol><li>Choose your file or load the built-in stuck-note sample.</li><li>Check the Problems table for the track, channel, note and start position. Choose a suitable duration for missing Note Off events.</li><li>Press Repair and review the Before and after report. Download the repaired MIDI and audition it before replacing the original.</li></ol>
<p>If notes hang only during live playback, <a href="#live">check live MIDI troubleshooting</a> before repairing a file.</p>
<h2 id="damaged">Damaged or cut-off MIDI files</h2>
<p>Some files fail before stuck notes even matter: a download stopped early, a program closed before it wrote the track length, or a few bytes were overwritten. The fixer reads as much as it can, lists each fault with its track or byte position, and <strong>Repair</strong> writes a new file with correct track lengths and endings. A note that was sounding where the data stops gets a Note Off.</p>
<div class="table-scroll" role="region" aria-labelledby="snf-damage-cap" tabindex="0"><table class="cv-table"><caption id="snf-damage-cap">What can be recovered</caption><thead><tr><th scope="col">Damage</th><th scope="col">What is kept</th></tr></thead><tbody>
<tr><td>File ends early</td><td>Everything before the cut</td></tr>
<tr><td>Track length is zero or wrong</td><td>Usually everything: the track is read up to the next track or the end of the file</td></tr>
<tr><td>Extra bytes before the header or between tracks</td><td>Everything else; the extra bytes are left out</td></tr>
<tr><td>Unreadable byte inside a track</td><td>That track up to the bad byte, and all other tracks</td></tr>
<tr><td>Time division of 0</td><td>All events, at an assumed 480 ticks per quarter note. Correct the speed with the <a href="/tools/midi-tempo-changer/">tempo changer</a> if needed</td></tr>
</tbody></table></div>
<p>Notes that are missing from the file cannot be recovered, so if you can export or download the original again, do that first.</p>
<h2 id="causes">Why notes get stuck in a MIDI file</h2>
<p>MIDI does not store notes as “C4 for one beat”. It stores two separate events: a <strong>Note On</strong> when the key goes down and a <strong>Note Off</strong> when it comes up, each with a channel and a key number. A synthesizer starts a voice at the Note On and keeps it going until it receives a matching Note Off: same channel, same key. If that release never arrives, nothing tells the synth to stop. (A Note On with velocity 0 is also a release; files use it to save space with running status.)</p>
<div class="table-scroll" role="region" aria-labelledby="snf-causes-cap" tabindex="0"><table class="cv-table"><caption id="snf-causes-cap">The four causes the fixer repairs</caption><thead><tr><th scope="col">Problem</th><th scope="col">What the file contains</th><th scope="col">How it is repaired</th></tr></thead><tbody>
<tr><td>Missing Note Off</td><td>A Note On with no later release for that key and channel in the same track. Common after an export was interrupted, a recording stopped mid-note, or a hand-edited file lost a line.</td><td>A Note Off is added after the length you choose (one beat by default), but never past the end of the file.</td></tr>
<tr><td>Repeated Note On</td><td>The same key starts again while it is still sounding: On, On, Off, Off. Synths disagree about this. Some start a second voice and the first release stops only one, so one voice keeps ringing.</td><td>The first note is ended exactly where the key is struck again. If the file only had one release for the two notes (On, On, Off), that release is kept for the second note.</td></tr>
<tr><td>Sustain pedal left down</td><td>Controller 64 is set to 64 or more and never set back below 64. Every note played while it is down keeps sounding, even though each note has its Note Off.</td><td>A pedal release (controller 64 = 0) is added where the last note on that channel ends.</td></tr>
<tr><td>Zero-length note</td><td>The Note Off is on the same tick as its Note On. If a player handles the release first, the note starts after its own release and never ends.</td><td>The note is lengthened to a 1/64 note. If the same key starts again on that same tick, the empty note is removed.</td></tr>
</tbody></table></div>
<h2 id="pairing">How Note Offs are matched to notes</h2>
<p>When a key is struck several times before any release, the fixer, like most sequencers and the <a href="/tools/midi-file-analyzer/#stuck-notes">MIDI file analyzer</a>, gives each release to the <em>earliest</em> note still sounding on that key (first in, first out). So in On, On, Off, Off, the first release ends the first note. Notes are matched within one track, because a format 1 file keeps each part in its own track. If two tracks play the same key on the same channel at once, the analyzer still flags it after the repair. The fix there is to give one part its own channel, which changes the arrangement and is left to you.</p>
<h2 id="safe">What the repair never changes</h2>
<ul>
<li>Every other event that can be read is copied byte for byte: tempo, time signature, key signature, program changes, controllers, pitch bend, lyrics, markers and System Exclusive.</li>
<li>Notes that already end correctly keep their start, end and velocity. A file with no problems downloads unchanged.</li>
<li>Added releases are standard Note Off messages (status <code>8n</code>) with the default release velocity 64. When a release and a new note fall on the same tick, the release is written first, so it can never cut off the new note.</li>
<li>Each track still ends with its End of Track event. If an added release falls after it, End of Track moves to that tick.</li>
<li>Running the fixer on its own output finds nothing more to change.</li>
</ul>
<h2 id="choosing-length">Choosing a length for missing Note Offs</h2>
<p>A missing release means the file never said how long the note was meant to be, so any length is a guess. One beat suits most melodies and chords. A sixteenth or eighth note suits drums and short percussive parts, where the sound decays by itself anyway. “The end of the file” keeps a held pad or organ chord sounding to the end, which is usually what the part intended when the last release was lost. After repairing, listen in the <a href="/tools/midi-player/">MIDI player</a> and adjust if a note now ends too early.</p>
<h2 id="live">If notes hang while playing live, not in a file</h2>
<p>Notes that stick only on a keyboard, controller or DAW track are usually a lost message on a cable, a MIDI loop, or a pedal with reversed polarity, not a broken file. Send a “panic” (sustain off, All Sound Off and All Notes Off on all 16 channels). The <a href="/midi-troubleshooting/#stuck-notes">MIDI troubleshooting guide</a> walks through the checks and has the exact bytes.</p>
<h2 id="after">Check the result</h2>
<p>The report above lists every change with its position, and re-runs the file-wide check from the <a href="/tools/midi-file-analyzer/">analyzer</a> on the repaired file. To see every note side by side, open the original and the repaired file in <a href="/tools/midi-compare/">MIDI compare</a>. To tidy the file further, the <a href="/tools/midi-cleanup/">MIDI cleanup</a> tool can remove drums, even out velocities and quantize.</p>`,
};
