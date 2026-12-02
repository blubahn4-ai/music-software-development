export default {
  path: "/musicxml-basics/",
  kind: "guide",
  order: 100,
  title: "MusicXML basics for programmers",
  description: "Encode notes and rests and map tick-based durations into MusicXML divisions.",
  updated: "2026-12-01",
  card: { rank: 4, name: "MusicXML basics", summary: "Encode a measure, pitched notes and rests for notation software.", anchor: "L003" },
  content: `<h1>MusicXML basics for programmers</h1><p>MusicXML represents a score as parts and measures. A note can carry both a duration for timing and a type for its printed appearance. A sequencer can derive these from tick positions, but still needs to choose a spelling such as C sharp or D flat.</p><h2>A two-beat measure</h2><p>Put this measure inside a part. Four divisions make one quarter note. A quarter note followed by a quarter rest fills the 2/4 measure.</p><pre><code>&lt;measure number="1"&gt;
  &lt;attributes&gt;
    &lt;divisions&gt;4&lt;/divisions&gt;
    &lt;time&gt;&lt;beats&gt;2&lt;/beats&gt;&lt;beat-type&gt;4&lt;/beat-type&gt;&lt;/time&gt;
  &lt;/attributes&gt;
  &lt;note&gt;
    &lt;pitch&gt;&lt;step&gt;C&lt;/step&gt;&lt;alter&gt;1&lt;/alter&gt;&lt;octave&gt;4&lt;/octave&gt;&lt;/pitch&gt;
    &lt;duration&gt;4&lt;/duration&gt;&lt;type&gt;quarter&lt;/type&gt;
  &lt;/note&gt;
  &lt;note&gt;
    &lt;rest/&gt;&lt;duration&gt;4&lt;/duration&gt;&lt;type&gt;quarter&lt;/type&gt;
  &lt;/note&gt;
&lt;/measure&gt;</code></pre><h2>Convert from ticks</h2><p>With 480 ticks and four divisions per quarter, divide tick durations by 120. Choose a higher divisions value if your rhythms would yield fractional durations. For a chord, mark each additional simultaneous note with <code>&lt;chord/&gt;</code> so it shares the preceding note’s start.</p><p>See the <a href="https://www.w3.org/2021/06/musicxml40/">MusicXML reference</a> and compare its measure model with <a href="/music-data-structures/">sequencer data structures</a>.</p>`,
};
