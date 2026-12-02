export default {
  path: "/music-data-structures/",
  kind: "guide",
  order: 80,
  title: "Music data structures for sequencers",
  description: "Represent musical notes, tracks and tempo maps in a simple sequencer.",
  updated: "2026-12-01",
  card: { rank: 2, name: "Music data structures", summary: "Model notes, tracks and tempo using integer ticks." },
  content: `<h1>Music data structures for sequencers</h1><p>Keep musical positions as integer ticks. At 480 ticks per quarter note, an eighth note is 240 ticks and a sixteenth note is 120. With that model you can edit tempo without rewriting any note positions.</p><h2>A note as a record</h2><pre><code>{ tick: 240, duration: 120, pitch: 64, velocity: 90, channel: 0 }</code></pre><p>The record represents E4 on MIDI channel 1. A track can own a sorted list of these records. When exporting, split each record into a start and a release. Sort all events by tick, putting release before a new start for the same pitch and channel at the same tick. Subtract the previous event tick to write each delta.</p><h2>Time and tempo</h2><p>At constant tempo, seconds equal ticks divided by ticks per quarter, multiplied by 60 divided by BPM. With tempo changes, store a sorted list of tempo events and sum the duration covered by each segment. Cache cumulative seconds per tempo segment if you need fast random access.</p><p>Compare this model with the <a href="/midi-files/">MIDI file representation</a> and the <a href="/web-audio-timing/">Web Audio playback clock</a>.</p>`,
};
