// Small helpers shared by the MIDI player, the analyzer and the file tools: opening a file, the sample song, times and
// bar lines. Kept apart from midi-file-analyzer.mjs so that the other tools do not download the analyzer's code.
import { channelBytes, metaBytes, tempoMeta, textMeta, timeSignatureMeta, writeSmf } from '../lib/smf.mjs';
import { errorMessage } from './midi-error.mjs';
import { takeFile } from './handoff.mjs';
import { allowSameFile, guardStrayDrops, revealProblem } from './file-tool.mjs';

export { errorMessage };

export const MAX_FILE_BYTES = 32 * 1024 * 1024;

// ---------------------------------------------------------------- sample file

/**
 * A short demo song written with writeSmf: format 1, 480 PPQ, a tempo track with a tempo change, a time and key
 * signature, a melody track (program change + CC 7) and a bass-and-drums track (channels 2 and 10).
 */
export function makeSampleMidi() {
  const q = 480;
  const bar = q * 4;
  const conductor = [
    { tick: 0, bytes: textMeta(0x03, 'Tempo map') },
    { tick: 0, bytes: tempoMeta(100) },
    { tick: 0, bytes: timeSignatureMeta(4, 4) },
    { tick: 0, bytes: metaBytes(0x59, [0, 0]) },
    { tick: 2 * bar, bytes: tempoMeta(120) },
    { tick: 2 * bar, bytes: textMeta(0x06, 'Faster') },
    { tick: 4 * bar, bytes: [0xff, 0x2f, 0x00] },
  ];
  const melody = [
    { tick: 0, bytes: textMeta(0x03, 'Melody') },
    { tick: 0, bytes: channelBytes('programChange', 0, 11) },
    { tick: 0, bytes: channelBytes('controlChange', 0, 7, 100) },
  ];
  // C – Am – F – G, one arpeggio figure per bar, with a held last note.
  const figures = [[64, 67, 72, 67], [69, 72, 76, 72], [65, 69, 72, 69], [67, 71, 74]];
  figures.forEach((figure, b) =>
    figure.forEach((pitch, i) => {
      const start = b * bar + i * q;
      const length = b === 3 && i === 2 ? 2 * q : q - 40;
      melody.push({ tick: start, bytes: channelBytes('noteOn', 0, pitch, 84 + (i === 0 ? 16 : 0)) });
      melody.push({ tick: start + length, bytes: channelBytes('noteOff', 0, pitch, 64) });
    }),
  );
  const rhythm = [
    { tick: 0, bytes: textMeta(0x03, 'Bass and drums') },
    { tick: 0, bytes: channelBytes('programChange', 1, 33) },
  ];
  [48, 45, 41, 43].forEach((root, b) => {
    for (const [offset, pitch] of [[0, root], [2 * q, root + 7]]) {
      const start = b * bar + offset;
      rhythm.push({ tick: start, bytes: channelBytes('noteOn', 1, pitch, 96) });
      rhythm.push({ tick: start + 2 * q - 60, bytes: channelBytes('noteOff', 1, pitch, 0) });
    }
    for (let eighth = 0; eighth < 8; eighth++) {
      const start = b * bar + (eighth * q) / 2;
      const hits = [42];
      if (eighth === 0 || eighth === 4) hits.push(36);
      if (eighth === 2 || eighth === 6) hits.push(38);
      for (const pitch of hits) {
        // Note On with velocity 0 as the note-off, as many sequencers write it.
        rhythm.push({ tick: start, bytes: channelBytes('noteOn', 9, pitch, pitch === 42 ? 70 : 110) });
        rhythm.push({ tick: start + 60, bytes: channelBytes('noteOn', 9, pitch, 0) });
      }
    }
  });
  return writeSmf({ format: 1, division: q, tracks: [conductor, melody, rhythm] });
}

// ---------------------------------------------------------------- formatting

/** Seconds as m:ss.mmm (rounded to the millisecond). */
export function formatTime(seconds, decimals = 3) {
  const s = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const scale = 10 ** decimals;
  const total = Math.round(s * scale);
  const minutes = Math.floor(total / (60 * scale));
  const rest = total - minutes * 60 * scale;
  const whole = Math.floor(rest / scale);
  const fraction = decimals ? '.' + String(rest - whole * scale).padStart(decimals, '0') : '';
  return minutes + ':' + String(whole).padStart(2, '0') + fraction;
}

export function formatBytes(n) {
  if (n < 1024) return n + (n === 1 ? ' byte' : ' bytes');
  const size = n < 1024 * 1024 ? (n / 1024).toFixed(1) + ' KB' : (n / 1024 / 1024).toFixed(2) + ' MB';
  return size + ' (' + n.toLocaleString('en-US') + ' bytes)';
}

// ---------------------------------------------------------------- bars and beats

/** Time signature changes (deduplicated, last one at a tick wins), from the tracks that drive timing. */
export function timeSignatures(smf) {
  const tracks = smf.format === 2 ? smf.tracks.slice(0, 1) : smf.tracks;
  const list = tracks
    .flatMap((t) => t.events)
    .filter((e) => e.kind === 'meta' && e.metaType === 0x58 && e.numerator > 0 && e.denominator >= 1 && e.denominator <= 128)
    .map((e) => ({ tick: e.tick, numerator: e.numerator, denominator: e.denominator }))
    .sort((a, b) => a.tick - b.tick);
  const out = [];
  for (const s of list) {
    if (out.length && out[out.length - 1].tick === s.tick) out[out.length - 1] = s;
    else out.push(s);
  }
  return out;
}

/** Stretches of bars with one time signature: [{ tick, bar, numerator, denominator }], the first at tick 0. */
export function barSegments(signatures, ticksPerQuarter) {
  const segments = [{ tick: 0, bar: 1, numerator: 4, denominator: 4 }];
  for (const s of signatures) {
    const last = segments[segments.length - 1];
    if (s.tick === last.tick) {
      last.numerator = s.numerator;
      last.denominator = s.denominator;
      continue;
    }
    const barTicks = (last.numerator * ticksPerQuarter * 4) / last.denominator;
    // A change in the middle of a bar starts a new bar.
    segments.push({ tick: s.tick, bar: last.bar + Math.ceil((s.tick - last.tick) / barTicks - 1e-9), numerator: s.numerator, denominator: s.denominator });
  }
  return segments;
}

/** Returns tick => { bar, beat, ticks } (bar and beat count from 1; ticks past the beat). PPQ files only. */
export function makeBarCounter(signatures, ticksPerQuarter) {
  const segments = barSegments(signatures, ticksPerQuarter);
  return (tick) => {
    let seg = segments[0];
    for (const s of segments) if (s.tick <= tick) seg = s;
    const beatTicks = (ticksPerQuarter * 4) / seg.denominator;
    const barTicks = seg.numerator * beatTicks;
    const rel = tick - seg.tick;
    const within = rel - Math.floor(rel / barTicks) * barTicks;
    return { bar: seg.bar + Math.floor(rel / barTicks), beat: Math.floor(within / beatTicks) + 1, ticks: Math.round(within % beatTicks) };
  };
}

export function formatPosition({ bar, beat, ticks }) {
  return `bar ${bar}, beat ${beat}` + (ticks ? ` + ${ticks} ticks` : '');
}

/** Bar start ticks up to and including lastTick (at most `limit` bars), for drawing bar lines. */
export function barStartTicks(signatures, ticksPerQuarter, lastTick, limit = 10000) {
  const segments = barSegments(signatures, ticksPerQuarter);
  const out = [];
  segments.forEach((seg, i) => {
    const barTicks = (seg.numerator * ticksPerQuarter * 4) / seg.denominator;
    const until = i + 1 < segments.length ? segments[i + 1].tick : lastTick + 1;
    for (let t = seg.tick, bar = seg.bar; t < until && out.length < limit; t += barTicks, bar++) out.push({ tick: Math.round(t), bar });
  });
  return out;
}

/** The tick where `bar` (from 1) starts. PPQ files only; a time signature in the middle of a bar starts a new bar. */
export function barToTick(signatures, ticksPerQuarter, bar) {
  const segments = barSegments(signatures, ticksPerQuarter);
  let seg = segments[0];
  for (const s of segments) if (s.bar <= bar) seg = s;
  return Math.round(seg.tick + ((bar - seg.bar) * seg.numerator * ticksPerQuarter * 4) / seg.denominator);
}

// ---------------------------------------------------------------- opening files

/** A deep-linked example name, or null. Only plain file names of this site's .mid test files are accepted. */
export const exampleName = (value) => (typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,60}\.mid$/.test(value) ? value : null);

/** Reads a File/Blob into bytes, rejecting files that are far too large to be MIDI. */
export async function readMidiFile(file) {
  if (file.size > MAX_FILE_BYTES) throw new Error(`This file is ${formatBytes(file.size)}; MIDI files are rarely over a few megabytes, so it was not opened.`);
  if (file.size === 0) throw new Error('This file is empty (0 bytes), so there is nothing to open. If you downloaded it, download it again.');
  return new Uint8Array(await file.arrayBuffer());
}

/** Wires a file input and a drop zone to `onFile(file)`. Dropping a file elsewhere on the page does nothing. */
export function bindFilePicker({ input, zone, onFile }) {
  const hasFiles = (e) => [...(e.dataTransfer?.types ?? [])].includes('Files');
  allowSameFile(input);
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (file) onFile(file);
  });
  zone.addEventListener('dragover', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    zone.classList.add('is-over');
  });
  zone.addEventListener('dragleave', (e) => {
    if (!zone.contains(e.relatedTarget)) zone.classList.remove('is-over');
  });
  zone.addEventListener('drop', (e) => {
    e.preventDefault();
    zone.classList.remove('is-over');
    const file = e.dataTransfer?.files?.[0];
    if (file) onFile(file);
  });
  // A file passed from another tool on this site (see handoff.mjs) opens straight away.
  const handed = typeof sessionStorage === 'undefined' ? null : takeFile();
  if (handed) setTimeout(async () => {
    await onFile(new File([handed.bytes], handed.name), { source: 'handoff' });
    revealProblem(input.closest('section'));
  }, 0);
  // Keep the browser from navigating away to a file dropped next to the zone.
  guardStrayDrops();
}

/** Lets the status message paint before a long synchronous parse. */
export const nextFrame = () => new Promise((resolve) => setTimeout(resolve, 30));
