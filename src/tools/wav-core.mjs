// MIDI to WAV: renders a prepared song with the player's preview synth in an OfflineAudioContext,
// then encodes 16-bit PCM WAV. encodeWav and planRender are DOM-free and tested in Node;
// renderSong needs a browser (OfflineAudioContext) and is tested in Playwright.
import { PreviewSynth } from './synth.mjs';

/** Longest render allowed, in seconds (memory: about 10 MB of samples per minute of mono 44.1 kHz audio). */
export const MAX_SECONDS = 15 * 60;
/** Silence kept after the last note so releases and cymbals ring out. */
export const TAIL_SECONDS = 1;

// #region wav
/** 16-bit PCM WAV bytes for one or more equal-length Float32Array channels. */
export function encodeWav(channels, sampleRate) {
  const count = channels.length;
  const frames = channels[0]?.length ?? 0;
  const dataBytes = frames * count * 2;
  const out = new Uint8Array(44 + dataBytes);
  const view = new DataView(out.buffer);
  const ascii = (at, text) => { for (let i = 0; i < text.length; i++) out[at + i] = text.charCodeAt(i); };
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  view.setUint32(16, 16, true); // fmt chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, count, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * count * 2, true); // byte rate
  view.setUint16(32, count * 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  ascii(36, 'data');
  view.setUint32(40, dataBytes, true);
  let at = 44;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < count; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(at, s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff), true);
      at += 2;
    }
  }
  return out;
}
// #endregion wav

/**
 * Which notes to render and how long the file is. `include(channel, note)` mirrors the player's mute and solo.
 * Notes sound until `soundEnd` (sustain pedal) when the song has it and `pedal` is not false.
 */
export function planRender(song, include = () => true, pedal = true) {
  const notes = song.notes.filter((n) => include(n.channel, n));
  const until = (n) => (pedal && n.soundEnd !== undefined ? n.soundEnd : n.end);
  let end = Math.max(song.duration, 0);
  for (const n of notes) if (until(n) > end) end = until(n);
  const seconds = Math.min(MAX_SECONDS, end + TAIL_SECONDS);
  return { notes: notes.filter((n) => n.start < MAX_SECONDS), seconds, truncated: end + TAIL_SECONDS > MAX_SECONDS, until };
}

/** Scales the samples so the loudest peak sits at `target` (about −1 dBFS). Returns the gain applied. */
export function normalize(samples, target = 0.89) {
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  if (peak === 0) return 1;
  const gain = target / peak;
  for (let i = 0; i < samples.length; i++) samples[i] *= gain;
  return gain;
}

/** Renders a prepareSong() result to WAV bytes. Mono, because the preview synth has no panning. */
export async function renderSong(song, { sampleRate = 44100, include, pedal = true, volumes, OfflineContext = globalThis.OfflineAudioContext } = {}) {
  if (!OfflineContext) throw new Error('This browser cannot render audio offline.');
  const plan = planRender(song, include, pedal);
  const ctx = new OfflineContext(1, Math.max(1, Math.ceil(plan.seconds * sampleRate)), sampleRate);
  const synth = new PreviewSynth(ctx);
  for (const [part, v] of volumes ?? []) synth.setPartVolume(part, v);
  synth.startRun();
  for (const n of plan.notes) synth.play(n, n.start, plan.until(n));
  const buffer = await ctx.startRendering();
  const samples = buffer.getChannelData(0);
  normalize(samples);
  return { wav: encodeWav([samples], sampleRate), seconds: plan.seconds, notes: plan.notes.length, truncated: plan.truncated };
}
