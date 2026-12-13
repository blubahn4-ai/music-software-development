const SAMPLES = [
  ['format-0-three-channels.mid', 'Band arrangement: piano, bass and drums (format 0)'],
  ['format-1-two-tracks.mid', 'Melody with a conductor track (format 1)'],
  ['tempo-changes.mid', 'Tempo changes'],
  ['meta-events.mid', 'Key signature, 3/4 time and lyrics'],
];

export default {
  path: '/tools/midi-to-musicxml/',
  kind: 'tool',
  order: 53,
  title: 'MIDI to MusicXML converter (free, in your browser)',
  description: 'Convert a .mid file to MusicXML sheet music for MuseScore, Finale, Sibelius or Dorico. Quantizes rhythms, splits voices and keeps key, time and tempo. No upload.',
  updated: '2026-12-04',
  card: { rank: 18, name: 'MIDI to MusicXML converter', summary: 'Turn a MIDI file into a MusicXML score with parts, voices, ties, key, time signatures and tempo.' },
  related: ['/tools/musicxml-to-midi/', '/musicxml-basics/', '/tools/musicxml-validator/', '/tools/midi-file-analyzer/', '/tools/midi-format-converter/', '/midi-files/'],
  scripts: ['/assets/tools/midi-to-musicxml.mjs'],
  styles: ['/assets/tools/converters.css'],
  content: `<h1>MIDI to MusicXML converter</h1>
<p>Open a Standard MIDI File to get a MusicXML score you can open in MuseScore, Finale, Sibelius, Dorico, Flat or any other notation program. The file is converted by this page on your device and never uploaded.</p>
<p>Converting in the other direction? Use the <a href="/tools/musicxml-to-midi/">MusicXML to MIDI converter</a> to turn a score into a playable .mid file.</p>
<section class="tool cv" id="m2x" aria-labelledby="m2x-heading">
<h2 id="m2x-heading" class="visually-hidden">Converter</h2>
<div class="cv-drop" id="m2x-drop">
<label for="m2x-file">Choose a MIDI file (.mid or .midi)</label>
<input id="m2x-file" type="file" accept=".mid,.midi,.kar,audio/midi,audio/x-midi">
<p>Or drag a file onto this box, or try a sample:</p>
<div class="cv-row"><div><label for="m2x-sample-file">Sample</label><select id="m2x-sample-file">${SAMPLES.map(([f, l]) => `<option value="/downloads/${f}">${l}</option>`).join('')}</select></div><button type="button" id="m2x-sample">Convert the sample</button></div>
</div>
<div class="cv-row">
<div><label for="m2x-grid">Shortest note (quantize to)</label><select id="m2x-grid"><option value="0.5">Eighth note</option><option value="0.25" selected>Sixteenth note</option><option value="0.125">32nd note</option></select></div>
<div><label for="m2x-split">One part per</label><select id="m2x-split"><option value="auto" selected>Track (format 1) or channel (format 0)</option><option value="track">Track</option><option value="channel">Channel</option></select></div>
<label class="cv-check"><input id="m2x-drums" type="checkbox" checked> Include drums (channel 10)</label>
</div>
<p id="m2x-status" role="status" aria-live="polite"></p>
<p id="m2x-error" class="cv-error" role="alert"></p>
<div id="m2x-report" class="cv-report" hidden>
<h3>Result</h3>
<dl id="m2x-facts"></dl>
<div class="table-scroll" role="region" aria-labelledby="m2x-parts-cap" tabindex="0"><table class="cv-table"><caption id="m2x-parts-cap">Parts in the score</caption><thead><tr><th scope="col">Part</th><th scope="col">MIDI channel</th><th scope="col">Notes</th><th scope="col">Voices</th></tr></thead><tbody id="m2x-parts"></tbody></table></div>
<ul id="m2x-warnings" class="cv-warnings"></ul>
<div class="cv-buttons"><button type="button" id="m2x-download">Download .musicxml</button></div>
<details><summary>Preview the MusicXML</summary><pre class="cv-preview"><code id="m2x-preview"></code></pre></details>
</div>
<noscript><p>The converter needs JavaScript, which runs only in your browser.</p></noscript>
</section>
<h2 id="why">Why MIDI does not convert to notation perfectly</h2>
<p>A MIDI file records a performance: which key went down, when, and for how long, in ticks. Sheet music records decisions a MIDI file does not contain: note values, rests, voices, ties, enharmonic spelling and where beams go. A converter has to make those decisions, so every MIDI-to-notation tool, including the importers in MuseScore and Sibelius, produces a score you will want to tidy. This one makes them in a predictable way:</p>
<ul>
<li><strong>Quantizing.</strong> Note starts and ends are rounded to the nearest grid step. A sixteenth-note grid suits most music; choose eighth notes for a played-in file with loose timing, or 32nd notes for fast runs. Triplets are rounded to the straight grid.</li>
<li><strong>Chords and voices.</strong> Notes that start and end together become one chord. A note that overlaps another without lining up, such as a held bass note under a moving melody, goes into a second voice, up to four per part. Voices after the first are written after a <code>&lt;backup&gt;</code>, the way <a href="/musicxml-basics/#chords">MusicXML layers voices</a>.</li>
<li><strong>Note values.</strong> Lengths are split at barlines and into printable values (whole, half, quarter and so on, with dots), joined by ties.</li>
<li><strong>Spelling.</strong> If the file has a key signature event with flats, black keys are written as flats; otherwise as sharps. The clef is chosen from the part's range.</li>
<li><strong>Parts.</strong> A format 1 file gives one part per track, named from the track name. A format 0 file gives one part per channel, named from its General MIDI program. Channel 10 becomes a drum part with a percussion clef and a General MIDI drum sound for each note, so it plays back correctly.</li>
<li><strong>Meta events.</strong> Time signatures (and changes, at the next barline), the first key signature and every tempo change are written into the score, with a metronome mark and a <code>&lt;sound tempo&gt;</code> for playback.</li>
</ul>
<h2 id="tips">Getting a cleaner score</h2>
<p>Start from a quantized file if you can: a MIDI file exported from a DAW's piano roll converts far better than a live recording. Look at the file in the <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a> first to see its tracks, channels and time signature. If a single-track file holds a whole band, the <a href="/tools/midi-format-converter/">MIDI format converter</a> can split it into one track per channel. Piano music arrives on one staff; notation programs can split it across a grand staff (in MuseScore, select the part and use Tools → Explode, or set the part to piano and move notes between staves).</p>
<h2 id="opening">Opening the file</h2>
<p>MuseScore, Finale, Sibelius, Dorico, Notion, Flat and Noteflight all import uncompressed <code>.musicxml</code> files: use File → Open or File → Import. The output is MusicXML 4.0 <code>score-partwise</code>, the layout described in <a href="/musicxml-basics/">MusicXML basics</a>. To go the other way, convert a score back with the <a href="/tools/musicxml-to-midi/">MusicXML to MIDI converter</a>. The conversion code is a tested module, <a href="/assets/tools/midi-to-musicxml-core.mjs">midi-to-musicxml-core.mjs</a>, built on the functions explained in the MusicXML tutorial. Its output for every MIDI test file on this site passes the <a href="/tools/musicxml-validator/">MusicXML validator</a>, which checks files against the official 4.0 schema.</p>`,
};
