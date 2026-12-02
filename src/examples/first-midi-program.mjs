// The first program from /midi-tutorial/: read notes from every input and play a C major arpeggio.
// Runs in a browser with Web MIDI; the `nav` and `log` parameters let the tests run it with fake ports.

// #region program
export async function firstMidiProgram(log = console.log, nav = globalThis.navigator) {
  const access = await nav.requestMIDIAccess(); // the browser asks the user first

  // 1. Read: print every Note On / Note Off from every connected input.
  for (const input of access.inputs.values()) {
    input.onmidimessage = (event) => {
      const [status, note, velocity] = event.data;
      const type = status >> 4; // high nibble: 9 = Note On, 8 = Note Off
      const channel = (status & 0x0f) + 1; // low nibble: 0–15, shown as 1–16
      if (type === 0x9 && velocity > 0) log(`Note On  ch ${channel} note ${note} velocity ${velocity}`);
      else if (type === 0x8 || type === 0x9) log(`Note Off ch ${channel} note ${note}`);
    };
  }

  // 2. Send: C4, E4, G4 on channel 1, one every 400 ms, each held for 350 ms.
  const output = access.outputs.values().next().value;
  if (!output) return log('No MIDI output found. Connect a synth or start a virtual port.');
  const now = performance.now();
  [60, 64, 67].forEach((note, i) => {
    output.send([0x90, note, 100], now + i * 400); // Note On, channel 1, velocity 100
    output.send([0x80, note, 0], now + i * 400 + 350); // Note Off for the same channel and note
  });
  log(`Sent 6 messages to ${output.name}`);
}
// #endregion program
