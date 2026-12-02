export default {
  path: "/music-sdk/",
  kind: "guide",
  order: 90,
  title: "Music software SDKs and APIs",
  description: "Compare Web Audio, Web MIDI and native C++ options for building music software.",
  updated: "2026-12-01",
  card: { rank: 3, name: "Music software SDKs", summary: "Choose browser or native libraries for audio and MIDI.", anchor: "L004" },
  content: `<h1>Music software SDKs and APIs</h1><p>Choose an API based on where sound is made, how MIDI enters the app, and where users will run it. These are starting points for a new project.</p><p>Looking for the Music Notation Library (MNL) SDK formerly described at this address? See <a href="https://www.arpegemusic.com/music-sdk.htm">Arpege Music’s MNL SDK page</a>.</p><h2>Browser audio and MIDI</h2><p>Use <a href="https://webaudio.github.io/web-audio-api/">Web Audio</a> to generate or process sound. It supplies a graph of nodes and a clock for scheduling. The <a href="/tools/step-sequencer/">sequencer</a> uses an oscillator and a gain envelope for every note. Use <a href="https://webaudio.github.io/web-midi-api/">Web MIDI</a> when you need hardware ports. Check support and handle unavailable access before showing device controls.</p><h2>Native applications and plug-ins</h2><p><a href="https://juce.com/">JUCE</a> provides C++ application and plug-in building blocks. Check its licensing against how you plan to distribute the project. For a hardware MIDI layer, <a href="https://www.music.mcgill.ca/~gary/rtmidi/">RtMidi</a> provides cross-platform MIDI input and output. Pair it with an audio engine if your app generates sound.</p><h2>Keep portable code separate</h2><p>Put note and tempo data, MIDI encoding and scheduling rules in modules that can run without hardware. Build adapters around the platform API. That lets you test an exported pattern byte for byte before you open a device.</p>`,
};
