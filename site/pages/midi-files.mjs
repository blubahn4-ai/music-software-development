export default {
  path: "/midi-files/",
  kind: "guide",
  order: 20,
  title: "Write a Standard MIDI File",
  description: "Build a format 0 MIDI file with a header chunk, tempo, note events and variable-length delta times.",
  updated: "2026-12-01",
  card: { rank: 6, name: "Write a Standard MIDI File", summary: "Build a format 0 track and translate musical time into ticks." },
  content: `<h1>Write a Standard MIDI File</h1><p>A format 0 file has one track. Its <code>MThd</code> header gives the format, track count and time division. Its <code>MTrk</code> chunk starts with the byte length of the track data. Store chunk lengths and fixed-width header fields in big-endian order.</p><h2>A one-beat middle C</h2><pre><code>4D 54 68 64 00 00 00 06 00 00 00 01 01 E0
4D 54 72 6B 00 00 00 14
00 FF 51 03 07 A1 20   Tempo 500,000 µs/quarter (120 BPM)
00 90 3C 64            Note On
83 60 80 3C 00         Note Off after 480 ticks
00 FF 2F 00            End of Track</code></pre><p>Tick division 480 means one quarter note spans 480 ticks. A delta time measures ticks since the last event. The two bytes <code>83 60</code> encode 480 as <code>(3 × 128) + 96</code>. The high bit signals a following byte.</p><p>To add a sixteenth-note rest before the first note, replace its delta <code>00</code> with <code>78</code> (120 ticks). Both deltas occupy one byte, so the track length stays the same. If an edit adds bytes, recalculate the track chunk length before saving.</p><p>Export a working file from the <a href="/tools/step-sequencer/">sequencer</a>, then compare its event bytes with this example. Musical time in the exported file is separate from <a href="/web-audio-timing/">browser playback time</a>.</p>`,
};
