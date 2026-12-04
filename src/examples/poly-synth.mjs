// A small polyphonic synthesizer with the Web Audio API, played by Web MIDI or the keyboard.
// Shown on /web-audio-synthesizer/ and used by its live demo. The voice pool, envelope and MIDI handling
// take their AudioContext and nodes as arguments, so test/synth.test.mjs runs them in Node with a fake context.

// #region pitch
/** Equal-tempered frequency of a MIDI note: A4 (note 69) = 440 Hz, 12 notes per octave. */
export const midiToFrequency = (note, a4 = 440) => a4 * 2 ** ((note - 69) / 12);
// #endregion pitch

// #region voices
/**
 * Keeps track of which notes are sounding. When every voice is busy, the oldest note is "stolen"
 * so a new note always plays. Re-pressing a note that is still sounding replaces it.
 */
export function createVoicePool(maxVoices = 8) {
  const active = new Map(); // note → voice, in start order (Map keeps insertion order)
  return {
    allocate(note) {
      let stolen = null;
      if (active.has(note)) {
        stolen = active.get(note);
        active.delete(note);
      } else if (active.size >= maxVoices) {
        const [oldestNote, oldest] = active.entries().next().value;
        active.delete(oldestNote);
        stolen = oldest;
      }
      const voice = { note };
      active.set(note, voice);
      return { voice, stolen };
    },
    release(note) {
      const voice = active.get(note) ?? null;
      active.delete(note);
      return voice;
    },
    notes: () => [...active.keys()],
    clear() {
      const all = [...active.values()];
      active.clear();
      return all;
    },
  };
}
// #endregion voices

// #region envelope
/**
 * Attack–decay–sustain on an AudioParam (normally a GainNode's gain), starting at time t in seconds.
 * Ramps are scheduled ahead on the audio clock, so they stay sample-accurate whatever the main thread is doing.
 */
export function startEnvelope(param, t, { attack, decay, sustain }, peak = 1) {
  param.cancelScheduledValues(t);
  param.setValueAtTime(0, t);
  param.linearRampToValueAtTime(peak, t + attack);
  param.linearRampToValueAtTime(peak * sustain, t + attack + decay);
}

/**
 * Release: hold whatever value the envelope has reached at t, then fade to silence.
 * cancelAndHoldAtTime avoids a click when a note is released during its attack or decay.
 * Returns the time the voice falls silent, so the oscillator can be stopped then.
 */
export function releaseEnvelope(param, t, release) {
  if (typeof param.cancelAndHoldAtTime === 'function') param.cancelAndHoldAtTime(t);
  else {
    param.cancelScheduledValues(t);
    param.setValueAtTime(param.value, t);
  }
  param.linearRampToValueAtTime(0, t + release);
  return t + release;
}
// #endregion envelope

// #region synth
/** Oscillator → low-pass filter → gain (envelope) per voice, all voices into one master gain. */
export function createSynth(ctx, options = {}) {
  const settings = {
    maxVoices: 8, wave: 'sawtooth', cutoff: 2400, attack: 0.01, decay: 0.25, sustain: 0.6, release: 0.35, volume: 0.25,
    ...options,
  };
  const master = ctx.createGain();
  master.gain.value = settings.volume;
  master.connect(ctx.destination);
  const pool = createVoicePool(settings.maxVoices);
  let pedal = false;
  const held = new Set(); // notes released while the sustain pedal was down

  function silence(voice, t, release) {
    if (!voice?.amp) return;
    const end = releaseEnvelope(voice.amp.gain, t, release);
    voice.osc.stop(end + 0.02);
  }

  function noteOn(note, velocity = 100, t = ctx.currentTime) {
    const { voice, stolen } = pool.allocate(note);
    silence(stolen, t, 0.005); // a very short release, so a stolen voice does not click
    held.delete(note);
    const osc = ctx.createOscillator();
    osc.type = settings.wave;
    osc.frequency.setValueAtTime(midiToFrequency(note), t);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(settings.cutoff, t);
    const amp = ctx.createGain();
    amp.gain.value = 0;
    osc.connect(filter).connect(amp).connect(master);
    startEnvelope(amp.gain, t, settings, (velocity / 127) ** 1.5); // a curve feels more natural than linear velocity
    osc.start(t);
    Object.assign(voice, { osc, filter, amp });
    return voice;
  }

  function noteOff(note, t = ctx.currentTime) {
    if (pedal) return void held.add(note);
    silence(pool.release(note), t, settings.release);
  }

  function setPedal(down, t = ctx.currentTime) {
    pedal = down;
    if (down) return;
    for (const note of held) silence(pool.release(note), t, settings.release);
    held.clear();
  }

  function allNotesOff(t = ctx.currentTime) {
    pedal = false;
    held.clear();
    for (const voice of pool.clear()) silence(voice, t, 0.02);
  }

  return { noteOn, noteOff, setPedal, allNotesOff, settings, notes: pool.notes };
}
// #endregion synth

// #region midi
/** Routes raw Web MIDI bytes to the synth: notes, sustain pedal (CC 64) and All Notes Off (CC 120/123). */
export function handleMidi(synth, [status, data1, data2], channel = null) {
  const type = status & 0xf0;
  if (channel !== null && (status & 0x0f) !== channel - 1) return;
  if (type === 0x90 && data2 > 0) synth.noteOn(data1, data2);
  else if (type === 0x80 || type === 0x90) synth.noteOff(data1); // note on with velocity 0 means note off
  else if (type === 0xb0 && data1 === 64) synth.setPedal(data2 >= 64);
  else if (type === 0xb0 && (data1 === 120 || data1 === 123)) synth.allNotesOff();
}
// #endregion midi
