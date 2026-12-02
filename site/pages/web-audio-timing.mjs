export default {
  path: "/web-audio-timing/",
  kind: "guide",
  order: 30,
  title: "Schedule audio in JavaScript",
  description: "Use AudioContext.currentTime and schedule oscillator events with Web Audio.",
  updated: "2026-12-01",
  card: { rank: 7, name: "Schedule audio in JavaScript", summary: "Use the audio clock to play patterns without depending on timer accuracy.", anchor: "L002" },
  content: `<h1>Schedule audio in JavaScript</h1><p>Start or resume your audio context from a user gesture. Read <code>currentTime</code> in seconds, then schedule each note against that audio clock. A timer can refill a short scheduling window for long performances. Audio events already queued inside that window keep their timing if rendering briefly stalls.</p><pre><code>const secondsPerStep = 60 / bpm / 4;
const start = context.currentTime + 0.03;
oscillator.start(start + stepIndex * secondsPerStep);
oscillator.stop(start + (stepIndex + 0.75) * secondsPerStep);</code></pre><p>At 120 BPM a quarter takes half a second and a sixteenth takes 125 ms. Use one time anchor for the whole bar to avoid adding callback delay every step. A short gain ramp prevents sharp clicks when a tone starts or ends.</p><h2>Implement stop</h2><p>Route every voice for a playback run through one gain node. Disconnect that node on Stop so future notes that are already scheduled cannot reach the output. Keep the notes short and release references once the run ends.</p><p>Try the <a href="/tools/step-sequencer/">sequencer</a> at two tempos to hear the difference.</p>`,
};
