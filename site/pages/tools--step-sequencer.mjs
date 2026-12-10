export default {
  path: "/tools/step-sequencer/",
  kind: "tool",
  order: 50,
  title: "16-step MIDI sequencer",
  description: "Program a 16-step melody in your browser, play it back with Web Audio scheduling, and export the pattern as a Standard MIDI File (.mid).",
  updated: "2026-12-01",
  card: { rank: 3, name: "16-step MIDI sequencer", summary: "Build a one-bar melody, hear it, and export a .mid file." },
  related: ['/web-audio-timing/', '/midi-files/', '/tools/midi-player/', '/tools/metronome/', '/tools/midi-chord-generator/'],
  scripts: ['/assets/tools.mjs'],
  content: `<h1>16-step MIDI sequencer</h1><p>Pick a note or rest on each sixteenth-note step. Play the bar or download it as a Standard MIDI File for your DAW.</p><form id="pattern"><label for="bpm">Tempo (BPM)</label> <input id="bpm" type="number" min="40" max="240" value="110" required><div id="sequence"></div><div class="actions"><button type="button" id="play">Play bar</button><button type="button" id="stop" disabled>Stop</button><button type="submit">Download MIDI</button></div><p id="status" role="status"></p><noscript>Enable JavaScript to play and export the pattern.</noscript></form><p>The export contains one track at 480 ticks per quarter note. Learn <a href="/midi-files/">how the file is encoded</a>.</p><h2>Try a one-bar melody</h2><p>Set the tempo to 120 BPM. Choose C on step 1, E on step 5, G on step 9 and E on step 13, using the same octave for all four notes. Leave the other steps as rests. Play the bar, then download the MIDI file and open it in your DAW.</p><h2>How long is a 16-step pattern?</h2><p>Sixteen sixteenth-note steps make four quarter-note beats. At 120 BPM, each beat is 500 milliseconds, each step is 125 milliseconds, and the full grid spans two seconds. At 480 ticks per quarter note, each step is 120 ticks and the grid spans 1,920 ticks. These are grid positions, not a guarantee that every note sounds for a full step.</p><p>Use the <a href="/tools/midi-tick-calculator/">MIDI tick calculator</a> to compare tempos, or inspect the exported events in the <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a>.</p>`,
};
