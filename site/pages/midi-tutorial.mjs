export default {
  path: "/midi-tutorial/",
  kind: "guide",
  order: 70,
  title: "MIDI tutorial for programmers",
  description: "Learn the MIDI signal chain, note numbers, channels and how to export your first MIDI pattern.",
  updated: "2026-12-01",
  card: { rank: 1, name: "MIDI tutorial", summary: "Follow a note from a keyboard through a MIDI message, synthesizer and file.", anchor: "L001" },
  content: `<h1>MIDI tutorial for programmers</h1><p>Start with one event. Pressing middle C can send note number 60, channel 1 and velocity 100. An instrument decides what sound to make. Releasing that key should send an event for the same channel and pitch.</p><h2>Try it in three steps</h2><ol><li>Open the <a href="/tools/midi-note/">note calculator</a> and compare 60 with 72. Both are C, and the second is one octave higher.</li><li>Read the <a href="/midi-messages/">three message bytes</a> and identify which number changes when you move to another MIDI channel.</li><li>Make a pattern in the <a href="/tools/step-sequencer/">step sequencer</a>, download the MIDI, and import it into a DAW track with an instrument assigned.</li></ol><h2>Live messages and files</h2><p>Live receivers act when messages arrive or at their supplied timestamp. A Standard MIDI File adds delta times and other track data so a player can reconstruct the order and rhythm. Read <a href="/midi-files/">the file-format walkthrough</a> to see exactly where the timing goes.</p><h2>When you get silence</h2><p>Check the receiving instrument, routing and channel. If the file imports but playback is silent, assign an instrument. If releases disappear, log channel and note number together to find the mismatch.</p>`,
};
