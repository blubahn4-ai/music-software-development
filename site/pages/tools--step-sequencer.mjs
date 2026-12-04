export default {
  path: "/tools/step-sequencer/",
  kind: "tool",
  order: 50,
  title: "16-step MIDI sequencer",
  description: "Program a 16-step melody in your browser, play it back with Web Audio scheduling, and export the pattern as a Standard MIDI File (.mid).",
  updated: "2026-12-01",
  card: { rank: 2, name: "16-step MIDI sequencer", summary: "Build a one-bar melody, hear it, and export a .mid file." },
  related: ['/web-audio-timing/', '/midi-files/', '/tools/midi-player/', '/tools/metronome/', '/tools/midi-chord-generator/'],
  scripts: ['/assets/tools.mjs'],
  content: `<h1>16-step MIDI sequencer</h1><p>Pick a note or rest on each sixteenth-note step. Play the bar or download it as a Standard MIDI File for your DAW.</p><form id="pattern"><label for="bpm">Tempo (BPM)</label> <input id="bpm" type="number" min="40" max="240" value="110" required><div id="sequence"></div><div class="actions"><button type="button" id="play">Play bar</button><button type="button" id="stop" disabled>Stop</button><button type="submit">Download MIDI</button></div><p id="status" role="status"></p><noscript>Enable JavaScript to play and export the pattern.</noscript></form><p>The export contains one track at 480 ticks per quarter note. Learn <a href="/midi-files/">how the file is encoded</a>.</p>`,
};
