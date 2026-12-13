import { snippet } from '../../src/examples/source.mjs';
import { piano } from '../data/piano.mjs';

const range = (id, label, min, max, value, step = 1) =>
  `<div><label for="${id}">${label} <output for="${id}">${value}</output></label><input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${value}"></div>`;

export default {
  path: '/web-audio-synthesizer/',
  kind: 'guide',
  order: 35,
  title: 'Web Audio API oscillator and synthesizer tutorial',
  description: 'Hear sine, square, triangle and sawtooth oscillators in a live Web Audio demo. Learn OscillatorNode, frequency, gain, ADSR and polyphonic JavaScript synthesis.',
  updated: '2026-12-11',
  card: { rank: 4, name: 'Web Audio synthesizer', summary: 'Build a polyphonic synth with ADSR envelopes and Web MIDI input, with tested code and a live demo.' },
  related: ['/web-audio-timing/', '/web-midi-api/', '/tools/midi-note/', '/tools/pitch-bend-calculator/'],
  scripts: ['/assets/tools/synth-demo.mjs'],
  styles: ['/assets/tools/calculators.css'],
  content: `<h1>Build a synthesizer in JavaScript with the Web Audio API</h1>
<p>This tutorial builds a small polyphonic synthesizer that runs in the browser with no libraries: oscillators, a low-pass filter, ADSR envelopes, voice allocation with stealing, a sustain pedal, and input from a MIDI keyboard through the Web MIDI API. The code is one module of about 150 lines, and the demo below runs exactly that code.</p>
<p><strong>What is a Web Audio API oscillator?</strong> An <code>OscillatorNode</code> generates a periodic waveform at a frequency in hertz. Choose a waveform and press a key in the demo to hear it, or jump to the <a href="#oscillator-example">minimal JavaScript example</a> below.</p>
<section class="tool" id="synth-demo" aria-labelledby="demo-heading">
<h2 id="demo-heading">Try it</h2>
<p>Click or touch the keys, or turn on computer-keyboard playing (A W S E D F T G Y H U J K: one octave from C4; Z and X shift the octave). Connect a MIDI keyboard with the button.</p>
${piano(60, { label: 'Synth keyboard, C4 to B5' })}
<div class="synth-controls">
<div><label for="s-wave">Waveform</label><select id="s-wave"><option value="sawtooth" selected>Sawtooth</option><option value="square">Square</option><option value="triangle">Triangle</option><option value="sine">Sine</option></select></div>
${range('s-cutoff', 'Cutoff (Hz)', 100, 12000, 2400, 10)}
${range('s-attack', 'Attack (ms)', 1, 2000, 10)}
${range('s-decay', 'Decay (ms)', 1, 2000, 250)}
${range('s-sustain', 'Sustain (%)', 0, 100, 60)}
${range('s-release', 'Release (ms)', 5, 4000, 350)}
</div>
<div class="calc-actions"><label class="calc-check"><input id="s-typing" type="checkbox"> Play with the computer keyboard</label><button type="button" id="s-midi">Connect MIDI keyboard</button><button type="button" id="s-panic">All notes off</button></div>
<p id="synth-status" role="status" aria-live="polite">Sound starts on your first key press (browsers only allow audio after a click or tap).</p>
<noscript><p>The demo needs JavaScript. The code below works the same in your own page.</p></noscript>
</section>
<h2 id="oscillator-example">Create a Web Audio API oscillator in JavaScript</h2>
<p>Call this function from a button click or key press in your own page. It creates a 440 Hz sine tone (A4) at low gain for a quarter of a second, with a short fade to avoid abrupt clicks. The live demo above already provides an interactive keyboard; this is a separate minimal example to copy.</p>
<pre><code>async function playTone() {
  const ctx = new AudioContext();
  await ctx.resume();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const t = ctx.currentTime;
  osc.type = 'sine';
  osc.frequency.value = 440;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(0.1, t + 0.01);
  gain.gain.setValueAtTime(0.1, t + 0.23);
  gain.gain.linearRampToValueAtTime(0, t + 0.25);
  osc.connect(gain).connect(ctx.destination);
  osc.onended = () =&gt; { osc.disconnect(); gain.disconnect(); ctx.close(); };
  osc.start(t);
  osc.stop(t + 0.25);
}</code></pre>
<figure><table><caption>Built-in oscillator waveforms</caption><thead><tr><th scope="col">Type</th><th scope="col">Sound</th></tr></thead><tbody><tr><td>sine</td><td>Pure fundamental</td></tr><tr><td>triangle</td><td>Softer, odd harmonics</td></tr><tr><td>square</td><td>Brighter, odd harmonics</td></tr><tr><td>sawtooth</td><td>Bright, even and odd harmonics</td></tr></tbody></table></figure>
<p>Use <code>frequency</code> for pitch, <code>detune</code> for cents and a separate gain node for loudness. An oscillator cannot be restarted once stopped; create a new oscillator for each note. See the <a href="https://developer.mozilla.org/en-US/docs/Web/API/OscillatorNode">OscillatorNode API reference</a> for parameters and custom waveforms. The <a href="/tools/midi-note/">MIDI note calculator</a> converts note numbers to frequencies.</p>
<h2 id="architecture">The signal path</h2>
<p>Each note gets its own small chain of audio nodes: an <code>OscillatorNode</code> makes the tone, a <code>BiquadFilterNode</code> set to low-pass softens it, and a <code>GainNode</code> shapes its volume over time (the envelope). All the voices feed one master gain, which feeds the speakers. Oscillators can only be started once, so a voice is created on note-on and thrown away after its release. Creating nodes is cheap; browsers handle hundreds per second.</p>
<p>Pitch comes from the MIDI note number with the equal-temperament formula, where note 69 is A4 at 440 Hz:</p>
${snippet('poly-synth.mjs', 'pitch')}
<h2 id="envelope">ADSR envelopes</h2>
<p>An envelope moves the voice’s gain through four stages: attack (rise to the peak), decay (fall to the sustain level), sustain (hold while the key is down) and release (fade after the key is let go). Web Audio schedules these ramps on the audio clock, so they are sample-accurate even if the page is busy.</p>
${snippet('poly-synth.mjs', 'envelope')}
<p>The release is where most hand-written synths click. If a key is released during the attack, the gain is somewhere in the middle of a ramp; cancelling the ramp and starting a new one from a stale value makes the level jump. <code>cancelAndHoldAtTime</code> freezes the gain at its exact current value first. Firefox did not support it for a long time, so the code falls back to setting the last known value.</p>
<h2 id="voices">Polyphony and voice stealing</h2>
<p>A synth needs to know which notes are sounding, so a note-off can find its voice, and it needs a limit, so a held sustain pedal plus a fast run cannot create hundreds of voices. When the limit is reached, the oldest note is stolen: it gets a 5 ms release so it does not click, and the new note takes its place. Pressing a key that is still sounding replaces that voice, the way most hardware synths behave.</p>
${snippet('poly-synth.mjs', 'voices')}
<h2 id="synth">Putting it together</h2>
${snippet('poly-synth.mjs', 'synth')}
<p>Velocity is mapped through a curve (<code>(velocity / 127) ** 1.5</code>) rather than linearly, because a linear velocity-to-gain map sounds too loud at soft playing. The sustain pedal does not stop note-offs from arriving; it remembers them and releases those notes when the pedal comes up.</p>
<h2 id="midi">Playing it from a MIDI keyboard</h2>
${snippet('poly-synth.mjs', 'midi')}
<p>Two details catch people out. A note-on with velocity 0 means note-off, and many keyboards send that instead of a real note-off message. And CC 64 values of 64 and above mean the pedal is down, not only 127. To connect the browser to a keyboard, request access and attach this handler to every input; the <a href="/web-midi-api/">Web MIDI API tutorial</a> covers permissions and hot-plugging, and its <code>watchInputs</code> helper is what the demo uses:</p>
<pre><code>const access = await navigator.requestMIDIAccess();
const synth = createSynth(new AudioContext());
for (const input of access.inputs.values()) input.onmidimessage = (e) =&gt; handleMidi(synth, e.data);</code></pre>
<h2 id="autoplay">Starting audio</h2>
<p>Browsers create an <code>AudioContext</code> in the “suspended” state until the user interacts with the page. Create or <code>resume()</code> it inside a click, key or touch handler, as the demo does on the first key press, or you will hear nothing and see no error.</p>
<h2 id="next">Where to go next</h2>
<ul>
<li><strong>Latency and timing</strong>: notes here play “now”. To play a sequence in time, schedule ahead on the audio clock as shown in <a href="/web-audio-timing/">Web Audio scheduling and timing</a>.</li>
<li><strong>Pitch bend</strong>: multiply the oscillator frequency by <code>2 ** (semitones / 12)</code>. The <a href="/tools/pitch-bend-calculator/">pitch bend calculator</a> converts the 14-bit MIDI value to semitones.</li>
<li><strong>Richer sound</strong>: detune two oscillators a few cents apart, or modulate the filter cutoff with its own envelope.</li>
<li><strong>Heavier DSP</strong>: custom oscillators or effects belong in an <code>AudioWorklet</code>, which runs your code on the audio thread.</li>
</ul>
<p>The module is <a href="/assets/examples/poly-synth.mjs">poly-synth.mjs</a>. Its voice pool, envelopes and MIDI routing are covered by automated tests that run against a recorded fake <code>AudioContext</code>.</p>`,
};
