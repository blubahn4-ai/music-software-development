// A deliberately simple Web Audio preview synth and the look-ahead scheduling helpers the MIDI player uses.
// Importing this module touches no browser API; an AudioContext is only used once PreviewSynth is constructed.
import { bendsFor } from './player-core.mjs';

/** How far ahead of the audio clock notes are scheduled (seconds) while the tab is visible. */
export const LOOKAHEAD_SECONDS = 0.2;
/** Background tabs throttle timers to about once a second, so schedule further ahead there. */
export const HIDDEN_LOOKAHEAD_SECONDS = 1.5;
/** How often the scheduler timer runs (milliseconds). */
export const TIMER_MS = 25;
/** Upper limit on simultaneously sounding voices; the oldest voice is cut when a new note needs room. */
export const MAX_VOICES = 64;

const ATTACK = 0.005;
const RELEASE = 0.06;
const MIN_LENGTH = 0.03;

export const midiToHz = (note) => 440 * 2 ** ((note - 69) / 12);

/** Peak gain for a Note On velocity (1–127). Curved so quiet notes stay audible but dense chords do not clip. */
export function velocityGain(velocity) {
  const v = Math.max(0, Math.min(127, velocity)) / 127;
  return 0.015 + 0.12 * v ** 1.5;
}

/** First index whose note starts at or after `time` (notes sorted by start). */
export function lowerBoundByStart(notes, time) {
  let lo = 0;
  let hi = notes.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (notes[mid].start < time) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Notes due in the scheduling window: every note from `index` that starts before `until`.
 * Returns { due, next } where `next` is the index to continue from on the following timer tick.
 */
export function notesInWindow(notes, index, until) {
  const due = [];
  let i = index;
  while (i < notes.length && notes[i].start < until) due.push(notes[i++]);
  return { due, next: i };
}

/**
 * Notes that began before `time` and are still sounding at it (used after a seek, so held notes are heard).
 * `maxDuration` bounds the backwards search; notes must be sorted by start.
 */
export function sustainedAt(notes, time, maxDuration) {
  const out = [];
  const from = lowerBoundByStart(notes, time - maxDuration - 1e-9);
  for (let i = from; i < notes.length && notes[i].start < time; i++) if (notes[i].end > time + 0.05) out.push(notes[i]);
  return out;
}

/**
 * Voice stealing: given voices ({ start, end }) and the start time of a new note, returns the voice to cut,
 * or null when fewer than `limit` voices are still sounding at that time. The oldest sounding voice is chosen.
 */
export function pickVoiceToSteal(voices, time, limit = MAX_VOICES) {
  let count = 0;
  let oldest = null;
  for (const v of voices) {
    if (v.end <= time) continue;
    count += 1;
    if (!oldest || v.start < oldest.start || (v.start === oldest.start && v.end < oldest.end)) oldest = v;
  }
  return count >= limit ? oldest : null;
}

/** Oscillator settings for a General MIDI program number: a rough family-based choice, not an instrument model. */
export function waveformFor(program = 0) {
  if (program >= 32 && program <= 39) return { type: 'sawtooth', level: 0.9, filter: 6 }; // basses
  if (program >= 16 && program <= 23) return { type: 'square', level: 0.55, filter: 8 }; // organs, accordions
  if (program >= 80 && program <= 87) return { type: 'sawtooth', level: 0.6, filter: 10 }; // synth leads
  if (program >= 40 && program <= 55) return { type: 'sawtooth', level: 0.55, filter: 5 }; // strings, ensembles
  if (program >= 72 && program <= 79) return { type: 'sine', level: 1.1, filter: 0 }; // pipes, flutes
  return { type: 'triangle', level: 1, filter: 0 };
}

/** Short synthetic percussion sounds for channel 10 (index 9), chosen from the GM percussion key number. */
export function drumVoice(note) {
  if (note === 35 || note === 36) return { kind: 'kick', duration: 0.28 };
  if (note === 38 || note === 40 || note === 37 || note === 39) return { kind: 'snare', duration: 0.16 };
  if (note === 42 || note === 44) return { kind: 'hat', duration: 0.05 };
  if (note === 46) return { kind: 'hat', duration: 0.3 };
  if ([41, 43, 45, 47, 48, 50].includes(note)) return { kind: 'tom', duration: 0.3, hz: 70 + (note - 41) * 14 };
  if ([49, 51, 52, 53, 55, 57, 59].includes(note)) return { kind: 'cymbal', duration: 0.7 };
  return { kind: 'click', duration: 0.07 };
}

/**
 * The preview synth. Every note gets its own oscillator (or noise burst for percussion) with a short envelope.
 * Voices go through a per-run gain node so stopping can silence everything at once by disconnecting it.
 */
export class PreviewSynth {
  constructor(context) {
    this.context = context;
    this.master = context.createGain();
    this.master.gain.value = 0.7;
    this.limiter = context.createDynamicsCompressor();
    this.limiter.threshold.value = -10;
    this.limiter.ratio.value = 8;
    this.master.connect(this.limiter).connect(context.destination);
    this.run = null;
    this.parts = new Map(); // part key → GainNode inside the current run
    this.partVolumes = new Map(); // part key → 0–1.5, kept across runs
    this.voices = [];
    this.stolen = 0;
    const length = Math.floor(context.sampleRate * 0.8);
    this.noise = context.createBuffer(1, length, context.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  }

  setVolume(value) {
    this.master.gain.setTargetAtTime(Math.max(0, Math.min(1, value)), this.context.currentTime, 0.02);
  }

  startRun() {
    this.stopRun();
    this.run = this.context.createGain();
    this.run.connect(this.master);
    this.parts = new Map();
    this.stolen = 0;
  }

  /** Volume for one part (a track and channel), 0 to 1.5 (1 is unchanged). Applies at once to sounding notes. */
  setPartVolume(part, value) {
    const v = Math.max(0, Math.min(1.5, Number(value) || 0));
    this.partVolumes.set(part, v);
    this.parts.get(part)?.gain.setTargetAtTime(v, this.context.currentTime, 0.02);
  }

  /** The node a note connects to: its part's gain inside the current run, or the run itself for notes without a part. */
  #destination(note) {
    if (note.part === undefined) return this.run;
    let node = this.parts.get(note.part);
    if (!node) {
      node = this.context.createGain();
      node.gain.value = this.partVolumes.get(note.part) ?? 1;
      node.connect(this.run);
      this.parts.set(note.part, node);
    }
    return node;
  }

  /** Silences immediately: disconnects the run's gain node and cancels every scheduled source. */
  stopRun() {
    if (this.run) this.run.disconnect();
    for (const v of this.voices) {
      try {
        v.source.stop();
      } catch {
        // Already stopped.
      }
    }
    this.run = null;
    this.parts = new Map();
    this.voices = [];
  }

  /** Releases voices that are sounding or scheduled for which `predicate(voice)` is true (used by mute/solo). */
  release(predicate) {
    const now = this.context.currentTime;
    this.voices = this.voices.filter((v) => {
      if (!predicate(v)) return true;
      try {
        v.gain.gain.cancelScheduledValues(now);
        v.gain.gain.setTargetAtTime(0, now, 0.01);
        v.source.stop(now + 0.06);
      } catch {
        // Already stopped.
      }
      return false;
    });
  }

  #admit(start, end, note, source, gain) {
    const now = this.context.currentTime;
    this.voices = this.voices.filter((v) => v.end > now);
    const victim = pickVoiceToSteal(this.voices, start, MAX_VOICES);
    if (victim) {
      this.stolen += 1;
      try {
        victim.gain.gain.cancelScheduledValues(start);
        victim.gain.gain.setTargetAtTime(0, start, 0.005);
        victim.source.stop(start + 0.03);
      } catch {
        // Already stopped.
      }
      this.voices.splice(this.voices.indexOf(victim), 1);
    }
    this.voices.push({ start, end, channel: note.channel, part: note.part, source, gain });
  }

  /**
   * Schedules one note. `when` and `until` are AudioContext times; `note` is an extractNotes() note. `clock` relates the
   * two for pitch bend: song time `song` is heard at context time `context`, at `rate` song seconds a second.
   */
  play(note, when, until, clock = { song: 0, context: 0, rate: 1 }) {
    if (!this.run) return;
    if (note.channel === 9) return this.#drum(note, when);
    const ctx = this.context;
    const off = Math.max(until, when + MIN_LENGTH);
    const end = off + RELEASE * 4;
    const sound = waveformFor(note.program);
    const peak = velocityGain(note.velocity) * sound.level * (note.level ?? 1);
    const osc = ctx.createOscillator();
    osc.type = sound.type;
    osc.frequency.value = midiToHz(note.pitch);
    if (note.bend) {
      const songTime = (t) => clock.song + (t - clock.context) * clock.rate;
      const { cents, changes } = bendsFor(note.bend, songTime(when), songTime(end));
      osc.detune.setValueAtTime(cents, when);
      for (const b of changes) osc.detune.setValueAtTime(b.cents, clock.context + (b.time - clock.song) / clock.rate);
    }
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(peak, when + ATTACK);
    gain.gain.setTargetAtTime(peak * 0.55, when + ATTACK, 0.3);
    gain.gain.setTargetAtTime(0, off, RELEASE / 3);
    let head = osc;
    if (sound.filter) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = Math.min(9000, midiToHz(note.pitch) * sound.filter);
      head = osc.connect(filter);
    }
    head.connect(gain).connect(this.#destination(note));
    osc.start(when);
    osc.stop(end);
    this.#admit(when, end, note, osc, gain);
  }

  #drum(note, when) {
    const ctx = this.context;
    const voice = drumVoice(note.pitch);
    const peak = velocityGain(note.velocity) * 1.6 * (note.level ?? 1);
    const end = when + voice.duration + 0.02;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(peak, when + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + voice.duration);
    let source;
    if (voice.kind === 'kick' || voice.kind === 'tom') {
      source = ctx.createOscillator();
      source.type = 'sine';
      const top = voice.kind === 'kick' ? 150 : voice.hz * 1.4;
      const bottom = voice.kind === 'kick' ? 45 : voice.hz;
      source.frequency.setValueAtTime(top, when);
      source.frequency.exponentialRampToValueAtTime(bottom, when + voice.duration * 0.5);
      source.connect(gain);
    } else {
      source = ctx.createBufferSource();
      source.buffer = this.noise;
      const filter = ctx.createBiquadFilter();
      if (voice.kind === 'snare') {
        filter.type = 'bandpass';
        filter.frequency.value = 1800;
        filter.Q.value = 0.7;
      } else if (voice.kind === 'click') {
        filter.type = 'bandpass';
        filter.frequency.value = 3200;
        filter.Q.value = 1.5;
      } else {
        filter.type = 'highpass';
        filter.frequency.value = voice.kind === 'hat' ? 7000 : 5000;
      }
      source.connect(filter).connect(gain);
    }
    gain.connect(this.#destination(note));
    source.start(when);
    source.stop(end);
    this.#admit(when, end, note, source, gain);
  }
}
