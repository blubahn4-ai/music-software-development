// Live OscillatorNode controls for /web-audio-synthesizer/: hear a change at once and copy the code that makes it.
import { oscillatorCode } from './osc-code.mjs';

const root = document.querySelector('#osc-demo');
if (root) {
  const $ = (id) => document.getElementById(id);
  const button = $('osc-play');
  const status = $('osc-status');
  let ctx = null;
  let osc = null;
  let gain = null;

  const settings = () => ({ type: $('osc-type').value, frequency: Number($('osc-frequency').value), detune: Number($('osc-detune').value), level: Number($('osc-level').value) });

  function update() {
    const s = settings();
    $('osc-code').textContent = oscillatorCode(s);
    for (const [id, text] of [['osc-frequency', `${s.frequency} Hz`], ['osc-detune', `${s.detune} cents`], ['osc-level', String(s.level)]]) {
      root.querySelector(`output[for="${id}"]`).textContent = text;
      $(id).setAttribute('aria-valuetext', text);
    }
    if (!osc) return;
    osc.type = s.type;
    osc.frequency.setTargetAtTime(s.frequency, ctx.currentTime, 0.01);
    osc.detune.setTargetAtTime(s.detune, ctx.currentTime, 0.01);
    gain.gain.setTargetAtTime(s.level, ctx.currentTime, 0.01);
  }

  function stop() {
    if (!osc) return;
    gain.gain.setTargetAtTime(0, ctx.currentTime, 0.01);
    try { osc.stop(ctx.currentTime + 0.1); } catch { /* stopped before it had started */ }
    osc = null;
    button.textContent = 'Start the oscillator';
    status.textContent = 'Stopped.';
  }

  button.addEventListener('click', async () => {
    if (osc) { stop(); return; }
    try {
      ctx ??= new AudioContext();
      const s = settings();
      const node = ctx.createOscillator();
      gain = ctx.createGain();
      gain.gain.value = 0;
      node.type = s.type;
      node.frequency.value = s.frequency;
      node.detune.value = s.detune;
      node.connect(gain).connect(ctx.destination);
      osc = node;
      button.textContent = 'Stop the oscillator';
      await ctx.resume();
      if (osc !== node) return; // stopped again before the sound started
      gain.gain.setTargetAtTime(s.level, ctx.currentTime, 0.01);
      node.start();
      status.textContent = 'Playing. Change a control to hear and see the difference.';
    } catch {
      osc = null;
      button.textContent = 'Start the oscillator';
      status.textContent = 'Sound is not available in this browser.';
    }
  });
  for (const id of ['osc-type', 'osc-frequency', 'osc-detune', 'osc-level']) $(id).addEventListener('input', update);
  $('osc-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('osc-code').textContent);
      status.textContent = 'Code copied.';
    } catch {
      getSelection().selectAllChildren($('osc-code'));
      status.textContent = 'Copying was blocked, so the code is selected instead.';
    }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
}
