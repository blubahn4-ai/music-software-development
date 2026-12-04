import { code, snippet } from '../../src/examples/source.mjs';

const WORKLET = `// noise-processor.js: a separate same-origin file
class NoiseProcessor extends AudioWorkletProcessor {
  process(inputs, outputs) {
    for (const channel of outputs[0]) {
      for (let i = 0; i < channel.length; i++) channel[i] = (Math.random() * 2 - 1) * 0.1;
    }
    return true; // keep running
  }
}
registerProcessor('noise', NoiseProcessor);

// main thread
await context.audioWorklet.addModule('/noise-processor.js');
new AudioWorkletNode(context, 'noise').connect(context.destination);`;

const LATENCY = `const context = new AudioContext({ latencyHint: 'interactive' }); // or 'balanced', 'playback', or seconds
console.log('processing latency', context.baseLatency, 's');
console.log('output latency', context.outputLatency, 's'); // an estimate; may be 0 or missing in some browsers

// Which audio time is audible right now? Use it to draw a playhead in sync with what is heard.
const { contextTime } = context.getOutputTimestamp();`;

export default {
  path: '/web-audio-timing/',
  kind: 'guide',
  order: 30,
  title: 'Web Audio scheduling and timing in JavaScript',
  description: 'Play sound on time in the browser: the look-ahead scheduler pattern with tested code, click-free envelopes, baseLatency/outputLatency and AudioWorklet.',
  updated: '2026-12-02',
  card: { rank: 6, name: 'Web Audio timing', summary: 'Schedule notes on the audio clock with a look-ahead scheduler instead of trusting timers.', anchor: 'L002' },
  related: ['/music-data-structures/', '/web-midi-api/', '/tools/step-sequencer/', '/midi-troubleshooting/', '/music-sdk/', '/tools/metronome/', '/web-audio-synthesizer/', '/tools/midi-tick-calculator/'],
  content: `<h1>Web Audio scheduling and timing</h1>
<p>A browser music app has two clocks. <code>AudioContext.currentTime</code> counts seconds of audio rendered by the sound hardware. It is steady and sample-accurate when you schedule against it. <code>setTimeout</code>, <code>setInterval</code> and <code>requestAnimationFrame</code> run on the main thread, alongside layout, garbage collection and your own code, so their callbacks arrive late by varying amounts. Browsers also throttle timers heavily in background tabs.</p>
<p>The rule that follows from this: <strong>decide <em>when</em> a sound plays with the audio clock, and use timers only to wake up and plan ahead.</strong></p>

<h2 id="basics">Scheduling against the audio clock</h2>
<p>Start or resume the <code>AudioContext</code> from a user gesture such as a click, because browsers block audio that starts without one. Then pass absolute times to <code>start()</code>, <code>stop()</code> and the <code>AudioParam</code> automation methods:</p>
<pre><code>const secondsPerStep = 60 / bpm / 4;            // sixteenth notes
const start = context.currentTime + 0.03;
oscillator.start(start + stepIndex * secondsPerStep);
oscillator.stop(start + (stepIndex + 0.75) * secondsPerStep);</code></pre>
<p>At 120 BPM a quarter note takes half a second and a sixteenth takes 125 ms. Compute every time from one anchor (<code>start</code>) instead of adding a delay per step, so callback lateness never accumulates. The <a href="/tools/bpm-delay-calculator/">BPM to milliseconds calculator</a> gives the note lengths for any tempo.</p>

<h2 id="lookahead">The look-ahead scheduler</h2>
<p>Scheduling a whole song up front makes tempo changes, muting and stopping awkward. Scheduling each note just in time with a timer brings back the jitter. The standard compromise has two parts:</p>
<ul>
<li>A timer wakes up often, about every 25 ms. It never makes sound itself.</li>
<li>Each time it wakes, it schedules every note that starts within a short window, about the next 100 ms, at its exact audio-clock time.</li>
</ul>
<p>As long as the timer is never late by more than the window, timing is perfect.</p>
${snippet('lookahead-scheduler.mjs', 'scheduler')}
<figure><table>
<thead><tr><th>Setting</th><th>Smaller value</th><th>Larger value</th></tr></thead>
<tbody>
<tr><td><code>lookahead</code> (s)</td><td>Tempo, mute and stop respond faster</td><td>Survives longer main-thread stalls without dropouts</td></tr>
<tr><td><code>interval</code> (ms)</td><td>More wake-ups, more CPU</td><td>Must stay well below <code>lookahead</code>, or notes arrive late</td></tr>
</tbody></table></figure>
<p>The skip-ahead loop handles throttled background tabs. Without it, a timer that wakes up a second late would play every missed step at once. The site’s tests drive this scheduler with a fake clock. They check that each step is scheduled exactly once, at <code>start + n × step length</code>, never in the past, and never more than <code>lookahead</code> ahead.</p>

<h2 id="clicks">Envelopes: no clicks, no pops</h2>
<p>A speaker cone cannot jump instantly. If a waveform starts or stops at a non-zero value, you hear a click. Always ramp the gain up from silence and back down:</p>
${snippet('lookahead-scheduler.mjs', 'click')}
<p>Exponential ramps sound natural for decays, but they cannot reach exactly 0 (or start from it), so end at a small value such as 0.0001. For a note whose release time is not known in advance, use <code>gain.setTargetAtTime(0, releaseTime, 0.02)</code>. Call <code>cancelScheduledValues()</code> first if the note might still be in its attack.</p>

<h2 id="metronome">Putting it together: a metronome</h2>
${snippet('lookahead-scheduler.mjs', 'metronome')}
<p>Hear a finished version in the <a href="/tools/metronome/">online metronome</a>, which uses this pattern. The <a href="/tools/step-sequencer/">step sequencer</a> uses an oscillator with a gain envelope for every note. Try it at two tempos to hear the difference. For notes played live from a keyboard rather than a schedule, see <a href="/web-audio-synthesizer/">the Web Audio synthesizer tutorial</a>.</p>

<h2 id="stop">Implementing Stop</h2>
<p>Once notes are queued, they play unless you stop them. Route every voice for a playback run through one gain node. On Stop, ramp that gain to zero over a few milliseconds and disconnect it, so notes that are already scheduled cannot reach the output. Keep notes short-lived, and drop references once each one has ended (<code>onended</code>) so the run can be garbage-collected. Stop the scheduler’s timer first so it does not queue more.</p>

<h2 id="latency">Latency: baseLatency and outputLatency</h2>
<p>Scheduling makes notes <em>evenly spaced</em>. It does not make them <em>immediate</em>. Between <code>currentTime</code> and the sound reaching the listener are the context’s processing buffer (<code>baseLatency</code>) and the operating system and device output path (<code>outputLatency</code>). Bluetooth headphones add much more than wired outputs.</p>
${code(LATENCY)}
<ul>
<li>For a live instrument (key pressed, sound now), request <code>latencyHint: 'interactive'</code> and keep the audio graph light.</li>
<li>To align visuals or a MIDI device with what the listener hears, convert audio times with <code>getOutputTimestamp()</code>, which already accounts for output latency. This converts an audio time to the <code>performance.now()</code> timebase that <a href="/web-midi-api/#sending">Web MIDI’s <code>send()</code></a> uses:</li>
</ul>
${snippet('lookahead-scheduler.mjs', 'bridge')}
<p>Latency figures vary by browser, operating system and device. Measure on your target hardware rather than relying on published numbers. <code>outputLatency</code> in particular is an estimate, and some browsers report 0 or leave it undefined.</p>

<h2 id="worklet">AudioWorklet or main thread?</h2>
<figure><table>
<thead><tr><th>Job</th><th>Where</th><th>Why</th></tr></thead>
<tbody>
<tr><td>Deciding which notes play when (sequencing)</td><td>Main thread, look-ahead scheduler</td><td>Needs app state; timing is guaranteed by scheduling ahead</td></tr>
<tr><td>Oscillators, samples, filters, envelopes</td><td>Built-in nodes</td><td>Already run on the audio thread, implemented natively</td></tr>
<tr><td>Custom DSP (a new synth voice, analysis per sample)</td><td><code>AudioWorkletProcessor</code></td><td>Runs on the audio rendering thread in blocks of 128 frames</td></tr>
<tr><td>UI, MIDI input handling, file loading</td><td>Main thread</td><td>Needs the DOM and APIs not available in the worklet</td></tr>
</tbody></table></figure>
<p>An AudioWorklet’s <code>process()</code> runs on the real-time audio thread. At 48 kHz a 128-frame block is 2.67 ms of audio, so every call must finish well within that. Avoid allocating objects, avoid locks and don’t wait on anything. Send parameters with <code>AudioParam</code>s or <code>port.postMessage()</code>. The processor must be loaded from a module file, and on sites with a strict Content Security Policy (like this one), that file has to be same-origin:</p>
${code(WORKLET)}
<p>Inside the worklet, the globals <code>currentFrame</code>, <code>currentTime</code> and <code>sampleRate</code> let a processor start events on an exact sample. Use that if you sequence a custom synth from inside the worklet.</p>

<h2 id="numbers">Numbers worth knowing</h2>
<ul>
<li>Quarter note at 120 BPM: 500 ms. Sixteenth: 125 ms. MIDI clock (24 per quarter): 20.83 ms.</li>
<li>128 frames at 44.1 kHz: 2.90 ms; at 48 kHz: 2.67 ms.</li>
<li>A 3-byte MIDI message on a 5-pin DIN cable takes 0.96 ms to transmit (31,250 baud, 10 bits per byte).</li>
</ul>
<p>To convert ticks from a MIDI file to these seconds, see the <a href="/music-data-structures/#tempo-map">tempo map</a>. Full code for this guide is in <a href="/assets/examples/lookahead-scheduler.mjs">lookahead-scheduler.mjs</a>.</p>`,
};
