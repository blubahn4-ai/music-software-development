// The oscillator example on /web-audio-synthesizer/, written for the settings chosen in the live demo. Used at build
// time for the first version of the code and in the browser when a control changes.

/** JavaScript that plays a quarter-second tone with these settings. */
export function oscillatorCode({ type = 'sine', frequency = 440, detune = 0, level = 0.1 } = {}) {
  return `async function playTone() {
  const ctx = new AudioContext();
  await ctx.resume();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const t = ctx.currentTime;
  osc.type = '${type}';
  osc.frequency.value = ${frequency};
${detune ? `  osc.detune.value = ${detune};\n` : ''}  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(${level}, t + 0.01);
  gain.gain.setValueAtTime(${level}, t + 0.23);
  gain.gain.linearRampToValueAtTime(0, t + 0.25);
  osc.connect(gain).connect(ctx.destination);
  osc.onended = () => { osc.disconnect(); gain.disconnect(); ctx.close(); };
  osc.start(t);
  osc.stop(t + 0.25);
}`;
}
