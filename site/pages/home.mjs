export default {
  path: '/',
  kind: 'home',
  order: 0,
  title: 'MIDI tutorials and browser tools',
  description: 'Learn MIDI messages, files and browser audio timing. Play notes and export melodies with free browser tools.',
  // {{GUIDE_CARDS}} and {{TOOL_CARDS}} are filled by build.mjs from each page's `card` metadata, in page order.
  // Historic fragments #L001–#L004 (2019 homepage) live on the guide cards via `card.anchor`.
  content: `<section class="hero"><h1>Build software that makes music.</h1><p>Learn how MIDI messages work, write a MIDI file, and turn code into audio you can hear in your browser.</p><a href="/tools/step-sequencer/">Open the step sequencer →</a></section><section id="guides"><h2>Programming guides</h2>{{GUIDE_CARDS}}</section><section id="tools"><h2>Browser tools</h2>{{TOOL_CARDS}}</section>`,
};
