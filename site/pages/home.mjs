export default {
  path: '/',
  kind: 'home',
  order: 0,
  title: 'MIDI programming guides and free browser MIDI tools',
  description: 'Compose a short MIDI melody, generate chords, play or inspect MIDI files, and learn MIDI programming with free tools that run in your browser.',
  // {{GUIDE_CARDS}} and {{TOOL_CARDS}} are filled by build.mjs from each page's `card` metadata, in page order.
  // Historic fragments #L001–#L004 (2019 homepage) live on the guide cards via `card.anchor`.
  content: `<section class="hero"><h1>Build software that makes music.</h1><p>Learn how MIDI messages work, write a MIDI file, and turn code into audio you can hear in your browser.</p><p class="hero-links"><a href="/tools/midi-player/">Play a MIDI file online →</a> <a href="/tools/midi-file-analyzer/">Analyze a MIDI file →</a> <a href="/tools/midi-chord-generator/">Generate chords as MIDI →</a> <a href="/tools/step-sequencer/">Compose a MIDI melody online →</a></p><p>Files you open stay on your device: every tool runs locally in the browser, with no uploads or accounts.</p><h2>Compose or edit MIDI online</h2><p>To create a short MIDI melody, use the <a href="/tools/step-sequencer/">16-step MIDI composer</a>: choose notes and rests, set a tempo, listen and download the pattern. For multi-note chords, use the <a href="/tools/midi-chord-generator/">MIDI chord generator</a>. To work with an existing file, <a href="/tools/midi-player/">play it</a>, <a href="/tools/midi-file-analyzer/">inspect its events</a> or <a href="/tools/midi-transposer/">change its key</a>. These are focused tools, not a full multitrack MIDI editor or DAW.</p></section><section id="guides"><h2>Programming guides</h2>{{GUIDE_CARDS}}</section><section id="tools"><h2>Browser tools</h2>{{TOOL_CARDS}}</section>`,
};
