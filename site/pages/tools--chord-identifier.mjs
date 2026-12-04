import { identifyText } from '../../src/tools/chord-id-core.mjs';
import { piano } from '../data/piano.mjs';

const START = 'E3 G3 C4';
const initial = identifyText(START).slice(0, 8)
  .map((r) => `<li><strong>${r.symbol}</strong> — ${r.name}, ${r.inversion}. Tones: ${r.tones.join(' ')}${r.exact ? '' : ` (the ${r.missing.join(', ')} is left out, which is common)`}</li>`).join('');

export default {
  path: '/tools/chord-identifier/',
  kind: 'tool',
  order: 67,
  title: 'Chord identifier: name a chord from its notes',
  description: 'Type notes or MIDI numbers, or click a keyboard, to name the chord: triads, sevenths, ninths, inversions and slash chords, spelled correctly.',
  updated: '2026-12-04',
  card: { rank: 17, name: 'Chord identifier', summary: 'Name a chord from its notes, with inversions, slash chords and correct spelling.' },
  related: ['/tools/midi-chord-generator/', '/tools/midi-note/', '/music-data-structures/', '/tools/midi-file-analyzer/'],
  scripts: ['/assets/tools/chord-identifier.mjs'],
  styles: ['/assets/tools/calculators.css'],
  content: `<h1>Chord identifier</h1>
<p>Enter the notes of a chord, in any order, and get its name. Type note names (<code>C E G Bb</code>), names with octaves (<code>E3 C4 G4</code>) or MIDI note numbers (<code>60 64 67</code>), or click keys below. With octaves the lowest note is the bass, which decides the inversion; without them, the first note you type is treated as the bass.</p>
<section class="tool" id="chord-id-tool" aria-labelledby="chord-id-heading">
<h2 id="chord-id-heading" class="visually-hidden">Identifier</h2>
<label for="cid-input">Notes</label>
<input id="cid-input" type="text" value="${START}" autocomplete="off" spellcheck="false">
${piano(48, { pressed: true, label: 'Click keys to add or remove notes (C3 to B4)' })}
<div class="calc-actions"><button type="button" id="cid-play">Play the notes</button><button type="button" id="cid-clear">Clear</button></div>
<p id="cid-status" role="status" aria-live="polite">Possible names, most likely first.</p>
<ol id="cid-results" class="chord-results">${initial}</ol>
<noscript><p>The list shows the answer for ${START}. Enable JavaScript to identify other chords.</p></noscript>
</section>
<h2 id="how">How chord identification works</h2>
<p>The identifier reduces the notes to pitch classes, then tries each note as a possible root against a list of chord shapes: triads, suspended chords, sixths, sevenths, ninths, elevenths and thirteenths, plus altered dominants such as 7♭9. A shape matches when every note you played belongs to it. A seventh or larger chord may also match without its fifth, because players often leave the fifth out. Exact matches in root position are listed first.</p>
<p>The same notes often have more than one correct name. <code>A C E G</code> is A minor seventh, and also C sixth with A in the bass (C6/A). Which name is right depends on the music around it: the bass line and the key usually decide. The list shows each reading with its bass note, so you can choose.</p>
<h2 id="spelling">Spelling and enharmonics</h2>
<p>Chord tones are spelled from the root by letter, the way theory books write them: F♯ major is F♯ A♯ C♯, not F♯ B♭ C♯, and C♭ major is C♭ E♭ G♭. If you type a flat or sharp, the name keeps your spelling. MIDI numbers carry no spelling, so they are shown with sharps; type names if you need flats.</p>
<h2 id="inversions">Inversions and slash chords</h2>
<p>When the bass is the root, the chord is in root position. With the third in the bass it is in first inversion, written C/E; with the fifth in the bass it is in second inversion, C/G; and a seventh in the bass gives third inversion, such as G7/F. In a MIDI file the bass is simply the lowest note number sounding, which is how the <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a> and DAW chord-detection features decide it.</p>
<p>To go the other way, from a key and a progression to notes and a .mid file, use the <a href="/tools/midi-chord-generator/">MIDI chord generator</a>. For how notes and chords are stored in software, see <a href="/music-data-structures/">music data structures</a>.</p>`,
};
