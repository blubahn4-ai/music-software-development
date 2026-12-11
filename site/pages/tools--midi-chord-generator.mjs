export default {
  path: '/tools/midi-chord-generator/',
  kind: 'tool',
  order: 61,
  title: 'Free MIDI chord generator and progression builder',
  description: 'Create MIDI chords and chord progressions in your browser. Choose a key, hear the notes, see MIDI numbers and download a free .mid file for your DAW.',
  updated: '2026-12-11',
  card: { rank: 6, name: 'MIDI chord generator', summary: 'Pick a key and Roman numerals, hear the chords and export them as a MIDI file.' },
  related: ['/midi-files/', '/music-data-structures/', '/tools/midi-note/', '/tools/step-sequencer/', '/tools/midi-player/', '/tools/midi-transposer/', '/tools/chord-identifier/'],
  scripts: ['/assets/tools/midi-chord-generator.mjs'],
  styles: ['/assets/tools/midi-chord-generator.css'],
  content: `<h1>MIDI chord generator</h1>
<p>Choose a key, then build a single chord or a progression from the chords that belong to it. Each chord is shown with its Roman numeral, its name, correctly spelled notes and MIDI note numbers. Listen to it here, then export a Standard MIDI File for your DAW.</p>
<form class="tool cg" id="cg-form" aria-labelledby="cg-heading">
<h2 id="cg-heading">Build chords</h2>
<div class="cg-grid">
<div><label for="cg-tonic">Key</label><select id="cg-tonic"></select></div>
<div><label for="cg-mode">Mode</label><select id="cg-mode"><option value="major">Major</option><option value="minor">Natural minor</option></select></div>
<div class="cg-wide"><label for="cg-preset">Start from a preset</label><select id="cg-preset"></select></div>
</div>
<h3 id="cg-list-heading">Chords</h3>
<ol id="cg-chords" class="cg-chords" aria-labelledby="cg-list-heading"></ol>
<div class="actions"><button type="button" id="cg-add">Add chord</button></div>
<h3>Voicing and playback</h3>
<div class="cg-grid">
<div><label for="cg-octave">Root octave</label><select id="cg-octave"><option value="2">2 (C2–B2)</option><option value="3">3 (C3–B3)</option><option value="4" selected>4 (C4–B4)</option><option value="5">5 (C5–B5)</option></select></div>
<div class="cg-wide"><label for="cg-voicing">Voicing</label><select id="cg-voicing"></select></div>
<div><label for="cg-beats">Beats per chord</label><input id="cg-beats" type="number" min="1" max="16" step="1" value="4" required></div>
<div><label for="cg-bpm">Tempo (BPM)</label><input id="cg-bpm" type="number" min="20" max="300" step="1" value="96" required></div>
<div><label for="cg-velocity">Velocity (1–127)</label><input id="cg-velocity" type="number" min="1" max="127" step="1" value="90" required></div>
</div>
<div class="actions"><button type="button" id="cg-play">Play</button><button type="button" id="cg-stop" disabled>Stop</button><button type="submit" id="cg-export">Download MIDI</button></div>
<p id="cg-status" role="status" aria-live="polite"></p>
<noscript><p>This tool needs JavaScript. It runs entirely in your browser.</p></noscript>
</form>
<h2 id="cg-result-heading">Result</h2>
<ol id="cg-result" class="cg-result" aria-labelledby="cg-result-heading"></ol>
<h2 id="midi-chord-example">What is a MIDI chord? Try C major</h2>
<p>A MIDI chord is a group of note-on events whose notes sound together. For example, C major in root position uses MIDI notes 60 (C4), 64 (E4) and 67 (G4). MIDI stores pitches and timing, not recorded audio.</p>
<ol><li>Select C as the key, Major as the mode, and octave 4.</li><li>Keep one chord in the list and choose I (C major), Major or Diatonic quality, and Root position for inversion. Set Voicing to Close. Remove any extra chords.</li><li>Choose four beats per chord and 120 BPM. Press Play, then Download MIDI.</li></ol>
<p>At 120 BPM, four beats last two seconds; at 480 ticks per quarter note, the chord spans 1,920 ticks. Open the exported file in the <a href="/tools/midi-player/">online MIDI player</a> to hear and view the notes, or check their MIDI events in the <a href="/tools/midi-file-analyzer/">file analyzer</a>. If you already know the notes but not the chord name, try the <a href="/tools/chord-identifier/">chord identifier</a>.</p>
<h2>How chords are stacked</h2>
<p>A triad is three notes built by skipping every other letter of the scale: a root, the third above it and the fifth above that. The letters are fixed by the stacking (C–E–G, D–F–A, E♯–G♯–B), and the sharps or flats come from the key. That is why the same sounding pitch can have two names: in F♯ major the seventh chord of the scale starts on E♯, not F, because its root is the seventh letter after F♯.</p>
<p>The size of each third decides the quality. A major third (4 semitones) under a minor third (3) gives a major triad; minor under major gives a minor triad; two minor thirds give a diminished triad, and two major thirds an augmented one. Stack one more third and you have a seventh chord. Its name combines the triad with the seventh above the root: a major triad plus a minor seventh is a dominant seventh, a minor triad plus a minor seventh is a minor seventh, and a diminished triad plus a minor seventh is half-diminished. A ninth adds yet another third, while an added-ninth chord keeps the triad and adds only the ninth. Suspended chords replace the third with the second or fourth.</p>
<h2>Chords that belong to a key</h2>
<p>Building a triad on each degree of a major scale always produces the same pattern: major on I, IV and V; minor on ii, iii and vi; diminished on vii°. Roman numerals record that pattern, with capitals for major chords and lower case for minor and diminished ones, so a progression such as I–V–vi–IV can move to any key. In E♭ major, IV is A♭ major (A♭–C–E♭); in G major it is C major (C–E–G).</p>
<p>The natural minor scale uses the same notes as its relative major but starts on that scale's sixth degree, so the pattern is shifted: i, ii°, III, iv, v, VI and VII. Many pieces in minor raise the seventh note to make the v chord major; use the quality menu to change v to major for that sound. Adding sevenths to every degree gives Imaj7, ii7, iii7, IVmaj7, V7, vi7 and viiø7 in major.</p>
<h2>Why inversions matter</h2>
<p>An inversion puts a note other than the root in the bass: first inversion has the third lowest, second inversion the fifth, and third inversion (only for four-note chords) the seventh. The chord keeps its name, written with a slash for the bass note, such as C/E. Inversions let each voice move as little as possible between chords. Going from C major (C–E–G) to F major in second inversion (C–F–A) keeps C in place and moves the other two notes by one or two semitones, which sounds smoother than jumping every note up to F–A–C. Try the same progression in root position and with inversions, and compare the MIDI numbers.</p>
<h2>What the MIDI file contains</h2>
<p>The export is a format 1 file at 480 ticks per quarter note. Track 1 holds the track name, tempo, a 4/4 time signature, the key signature and one marker per chord. Track 2 sets the program to Acoustic Grand Piano on channel 1 and holds the notes. Each chord lasts exactly its number of beats, and at every chord change all Note Offs are written before the next Note Ons at the same tick, so repeated notes restart cleanly. Read <a href="/midi-files/">how a Standard MIDI File is laid out</a>, or see how chords and notes can be modeled in code in <a href="/music-data-structures/">music data structures</a>.</p>`,
};
