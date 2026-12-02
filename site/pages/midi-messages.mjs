export default {
  path: "/midi-messages/",
  kind: "guide",
  order: 10,
  title: "MIDI messages in bytes",
  description: "Decode MIDI 1.0 Note On, Note Off and Control Change with hex examples.",
  updated: "2026-12-01",
  card: { rank: 5, name: "MIDI messages in bytes", summary: "Read Note On, Note Off and Control Change messages." },
  content: `<h1>MIDI messages in bytes</h1><p>A MIDI keyboard sends performance instructions. A synthesizer interprets them to produce sound. In MIDI 1.0 channel messages, the high nibble of the status byte identifies the message type and the low nibble identifies a channel from 0 to 15. Interfaces usually label those channels 1 to 16.</p><h2>Play and release middle C</h2><pre><code>90 3C 64   Note On, channel 1, note 60, velocity 100
80 3C 00   Note Off, channel 1, note 60, release velocity 0
90 3C 00   Another encoding for releasing the same note</code></pre><p>The bytes above are hex. The high bit is set on the status byte and clear on the data bytes. To extract the human-facing channel number, compute <code>(status &amp; 0x0f) + 1</code>. If you ever hear a stuck note, look for mismatched channels or a missing release, including the zero-velocity Note On encoding.</p><h2>Change a control</h2><pre><code>B0 40 7F   Sustain pedal on, channel 1
B0 40 00   Sustain pedal off, channel 1</code></pre><p>Control Change uses one data byte for the controller number and one for its value. Controller 64 (hex 40) is the sustain switch. Values 0–63 mean off and 64–127 mean on.</p><p>Try <a href="/tools/midi-note/">the note calculator</a> to find note numbers, then see how these messages fit inside <a href="/midi-files/">a MIDI file</a>.</p>`,
};
