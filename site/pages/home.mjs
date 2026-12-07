export default {
  path: '/',
  kind: 'home',
  order: 0,
  title: 'MIDI programming guides and free browser MIDI tools',
  description: 'Learn MIDI messages, files, Web MIDI and audio timing, then analyze, play, transpose or generate MIDI files with free tools that run in your browser.',
  // {{GUIDE_CARDS}} and {{TOOL_CARDS}} are filled by build.mjs from each page's `card` metadata, in page order.
  // Historic fragments #L001–#L004 (2019 homepage) live on the guide cards via `card.anchor`.
  content: `<section class="hero"><h1>Build software that makes music.</h1><p>Learn how MIDI messages work, write a MIDI file, and turn code into audio you can hear in your browser.</p><p class="hero-links"><a href="/tools/midi-player/">Play a MIDI file online →</a> <a href="/tools/midi-file-analyzer/">Analyze a MIDI file →</a> <a href="/tools/midi-chord-generator/">Generate chords as MIDI →</a> <a href="/tools/step-sequencer/">Open the step sequencer →</a></p><p>Files you open stay on your device: every tool runs locally in the browser, with no uploads or accounts.</p></section><section id="guides"><h2>Programming guides</h2>{{GUIDE_CARDS}}</section><section id="tools"><h2>Browser tools</h2>{{TOOL_CARDS}}</section>`,
};
