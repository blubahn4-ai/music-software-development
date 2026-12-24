// MIDI player with a piano roll and a falling-notes view. Pure layout and song-preparation helpers are exported for
// Node tests; the browser UI starts only when the page contains #mp. Files are read and played on the device only.
import { GM_PROGRAMS, extractNotes, noteName, parseSmf, singlePattern, tempoMap } from '../lib/smf.mjs';
import {
  barStartTicks, bindFilePicker, errorMessage, exampleName, formatTime, makeSampleMidi, nextFrame, readMidiFile, timeSignatures,
} from './midi-file-analyzer.mjs';
import { renderSong } from './wav-core.mjs';
import { damageNotice, download, reveal } from './file-tool.mjs';
import { track } from '../usage.mjs';
import { toolLinks, sendFile } from './handoff.mjs';
import { HIDDEN_LOOKAHEAD_SECONDS, LOOKAHEAD_SECONDS, PreviewSynth, TIMER_MS, lowerBoundByStart, notesInWindow } from './synth.mjs';
import {
  DRUM_CHANNEL, activeNotes, applyPlayback, buildCoverIndex, buildParts, firstSoundingIndex, keyboardLayout, pinchZoom, shortcutFor,
  stepSpeed,
} from './player-core.mjs';

// ---------------------------------------------------------------- pure helpers

/** One colour per part (index 0–15, then repeating), picked so the first few parts are easy to tell apart. */
export const CHANNEL_COLORS = [
  '#c77dff', '#ffd166', '#06d6a0', '#4cc9f0', '#f4a261', '#90be6d', '#f72585', '#a0c4ff',
  '#e9c46a', '#ff6b6b', '#80ffdb', '#b5179e', '#72efdd', '#fb8500', '#bdb2ff', '#caffbf',
];
export const partColor = (index) => CHANNEL_COLORS[index % CHANNEL_COLORS.length];

export const KEY_WIDTH = 46;
const isBlack = (pitch) => [1, 3, 6, 8, 10].includes(pitch % 12);

/** The pitch range to draw: the used range plus `margin` semitones each side, at least `minRows` rows, within 0–127. */
export function pitchRange(notes, margin = 2, minRows = 24) {
  if (!notes.length) return { low: 48, high: 71 };
  let low = 127;
  let high = 0;
  for (const n of notes) {
    if (n.pitch < low) low = n.pitch;
    if (n.pitch > high) high = n.pitch;
  }
  low = Math.max(0, low - margin);
  high = Math.min(127, high + margin);
  while (high - low + 1 < minRows && (low > 0 || high < 127)) {
    if (low > 0) low--;
    if (high - low + 1 < minRows && high < 127) high++;
  }
  return { low, high };
}

/**
 * The view: width/height in CSS pixels, the pitch range, pixels per second and the time at the left edge.
 * The first KEY_WIDTH pixels are the keyboard column.
 */
export function makeView({ width, height, low, high, pxPerSecond, scroll }) {
  const rows = high - low + 1;
  return { width, height, low, high, rows, rowHeight: height / rows, pxPerSecond, scroll, keyWidth: KEY_WIDTH };
}
export const timeToX = (view, t) => view.keyWidth + (t - view.scroll) * view.pxPerSecond;
export const xToTime = (view, x) => view.scroll + (x - view.keyWidth) / view.pxPerSecond;
export const pitchToY = (view, pitch) => (view.high - pitch) * view.rowHeight;
export const visibleSeconds = (view) => Math.max(0, view.width - view.keyWidth) / view.pxPerSecond;

/**
 * Auto-scroll: keeps the playhead inside the visible window by turning the page when it reaches 90% of the
 * width (or falls behind the left edge). Returns the new left-edge time, clamped to the song.
 */
export function followScroll(playhead, scroll, visible, duration) {
  let next = scroll;
  if (playhead > scroll + visible * 0.9 || playhead < scroll) next = playhead - visible * 0.1;
  return clampScroll(next, visible, duration);
}
export const clampScroll = (scroll, visible, duration) => Math.max(0, Math.min(scroll, Math.max(0, duration - visible * 0.5)));

/** Index range [from, to) of notes (sorted by start) that overlap the time window [t0, t1]. */
export function visibleSlice(notes, t0, t1, maxDuration, cover = null) {
  const from = cover ? firstSoundingIndex(cover, notes, t0, lowerBoundByStart) : lowerBoundByStart(notes, t0 - maxDuration);
  const to = lowerBoundByStart(notes, t1);
  return [from, to];
}

/** Falling-notes geometry: keyboard height and the y of the line where notes meet the keys. */
export function fallingGeometry(height) {
  const keyboard = Math.round(Math.max(44, Math.min(110, height * 0.2)));
  return { keyboard, hitY: height - keyboard };
}
/** y of time `time` in the falling view when the playhead is at `now` (later notes are higher up). */
export const fallY = (geometry, now, time, pxPerSecond) => geometry.hitY - (time - now) * pxPerSecond;

/**
 * Parses bytes and prepares everything the player needs. Damaged files are read as far as possible (`damage` says
 * what was wrong); SmfError is thrown only when nothing is readable. The tracks of a format 2 file are independent
 * patterns that must not sound together, so one is prepared at a time: `pattern` (0-based) of `patternCount`.
 */
export function prepareSong(bytes, { pattern = 0 } = {}) {
  const file = parseSmf(bytes, { recover: true });
  const patternCount = file.format === 2 ? file.tracks.length : 1;
  const smf = patternCount > 1 ? singlePattern(file, Math.min(pattern, patternCount - 1)) : file;
  const map = tempoMap(smf);
  const notes = extractNotes(smf, map);
  const { pedalled } = applyPlayback(smf, notes, map);
  const parts = buildParts(smf, notes);
  const indexOf = new Map(parts.map((p) => [p.key, p.index]));
  let lastTick = 0;
  for (const t of smf.tracks) if (t.events.length && t.events[t.events.length - 1].tick > lastTick) lastTick = t.events[t.events.length - 1].tick;
  let maxNoteDuration = 0;
  let lastEnd = 0;
  let lastSound = 0;
  let lowestNote = 127;
  let highestNote = 0;
  const channels = new Map();
  for (const n of notes) {
    n.partIndex = indexOf.get(n.part);
    if (n.end - n.start > maxNoteDuration) maxNoteDuration = n.end - n.start;
    if (n.end > lastEnd) lastEnd = n.end;
    if (n.soundEnd > lastSound) lastSound = n.soundEnd;
    if (n.pitch < lowestNote) lowestNote = n.pitch;
    if (n.pitch > highestNote) highestNote = n.pitch;
    const c = channels.get(n.channel) ?? { channel: n.channel, notes: 0, programs: new Set() };
    c.notes += 1;
    c.programs.add(n.program);
    channels.set(n.channel, c);
  }
  const duration = Math.max(map.ticksToSeconds(lastTick), lastEnd);
  const bars =
    smf.division.type === 'ppq'
      ? barStartTicks(timeSignatures(smf), smf.division.ticksPerQuarter, lastTick).map((b) => ({ bar: b.bar, time: map.ticksToSeconds(b.tick) }))
      : [];
  return {
    smf,
    damage: file.damage,
    patternCount,
    notes,
    duration,
    soundDuration: Math.max(duration, lastSound),
    maxNoteDuration,
    pedalled,
    bars,
    parts,
    cover: buildCoverIndex(notes, (n) => n.end),
    soundCover: buildCoverIndex(notes, (n) => n.soundEnd),
    tempos: map.changes,
    channels: [...channels.values()].sort((a, b) => a.channel - b.channel).map((c) => ({ ...c, programs: [...c.programs] })),
    lowestNote,
    highestNote,
    ...pitchRange(notes),
  };
}

// ---------------------------------------------------------------- practice helpers

/** Playback speeds offered for practice (the pitch does not change: notes are synthesized at their own pitch). */
export const SPEEDS = [0.25, 0.5, 0.6, 0.7, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 2];
export const TRANSPOSE_RANGE = 12;

/** The pitch a note is heard at after transposing; drums (channel 10) never move. null if outside 0–127. */
export function soundingPitch(note, transpose) {
  if (!transpose || note.channel === DRUM_CHANNEL) return note.pitch;
  const p = note.pitch + transpose;
  return p < 0 || p > 127 ? null : p;
}

/** Moves a time to the bar line at or before it ('down') or at or after it ('up'). Without bars, returns t. */
export function snapToBar(bars, t, direction, duration = Infinity) {
  if (!bars.length) return t;
  if (direction === 'down') {
    let best = 0;
    for (const b of bars) if (b.time <= t + 1e-6) best = b.time; else break;
    return best;
  }
  for (const b of bars) if (b.time >= t - 1e-6) return Math.min(b.time, duration);
  return duration;
}

/** The start of the bar after the one containing t (direction 1) or of the current/previous bar (direction -1). */
export function stepBar(bars, t, direction, duration) {
  if (!bars.length) return Math.max(0, Math.min(duration, t + direction * 2));
  if (direction > 0) {
    for (const b of bars) if (b.time > t + 0.05) return Math.min(b.time, duration);
    return duration;
  }
  let prev = 0;
  for (const b of bars) {
    if (b.time >= t - 0.25) break; // pressing back just after a bar line goes to the bar before
    prev = b.time;
  }
  return prev;
}

/** A valid loop from two marks (in any order), or null when they are missing or closer than 0.25 s. */
export function loopRange(a, b, duration) {
  if (a === null || b === null || a === undefined || b === undefined) return null;
  const start = Math.max(0, Math.min(a, b));
  const end = Math.min(duration, Math.max(a, b));
  return end - start >= 0.25 ? { start, end } : null;
}

/** The bar number a time falls in, for labels ("bar 5"). */
export function barAt(bars, t) {
  let bar = bars[0]?.bar ?? 1;
  for (const b of bars) if (b.time <= t + 1e-6) bar = b.bar; else break;
  return bar;
}

export function channelName(c) {
  if (c.channel === DRUM_CHANNEL) return 'Channel 10 · percussion';
  const names = c.programs.map((p) => GM_PROGRAMS[p]);
  return `Channel ${c.channel + 1} · ${names[0]}${names.length > 1 ? ` + ${names.length - 1} more` : ''}`;
}

// ---------------------------------------------------------------- drawing

function setupContext(canvas, width, height) {
  const ctx = canvas.getContext('2d');
  const dpr = canvas.width / width || 1;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#14131f';
  ctx.fillRect(0, 0, width, height);
  return ctx;
}

/** Pitches sounding at time t (written length), each with the colour of its part; the loudest part wins a key. */
function litKeys(song, t, audible) {
  const lit = new Map();
  if (!song) return lit;
  const from = firstSoundingIndex(song.cover, song.notes, t, lowerBoundByStart);
  for (const i of activeNotes(song.notes, t, 0, () => from)) {
    const n = song.notes[i];
    if (n.channel === DRUM_CHANNEL || !audible(n)) continue;
    lit.set(n.pitch, partColor(n.partIndex));
  }
  return lit;
}

function drawRoll(canvas, song, view, playhead, audible, loop = null) {
  const ctx = setupContext(canvas, view.width, view.height);
  const rh = view.rowHeight;
  // Row shading for black keys and octave lines.
  for (let p = view.low; p <= view.high; p++) {
    const y = pitchToY(view, p);
    if (isBlack(p)) {
      ctx.fillStyle = '#1b1a29';
      ctx.fillRect(view.keyWidth, y, view.width - view.keyWidth, rh);
    }
    if (p % 12 === 0) {
      ctx.fillStyle = '#34304a';
      ctx.fillRect(view.keyWidth, y + rh - 1, view.width - view.keyWidth, 1);
    }
  }
  const t0 = view.scroll;
  const t1 = xToTime(view, view.width);
  // Loop region (A–B), drawn under the notes.
  if (loop) {
    const x0 = Math.max(view.keyWidth, timeToX(view, loop.start));
    const x1 = Math.min(view.width, timeToX(view, loop.end));
    if (x1 > x0) {
      ctx.fillStyle = loop.on ? 'rgba(255, 209, 102, 0.16)' : 'rgba(255, 255, 255, 0.07)';
      ctx.fillRect(x0, 0, x1 - x0, view.height);
    }
    ctx.fillStyle = '#ffd166';
    for (const t of [loop.start, loop.end]) {
      const x = timeToX(view, t);
      if (x >= view.keyWidth && x <= view.width) ctx.fillRect(Math.round(x) - 1, 0, 2, view.height);
    }
  }
  const lit = litKeys(song, playhead, audible);
  if (song) {
    // Bar lines with numbers where there is room.
    let lastLabel = -Infinity;
    ctx.font = '11px system-ui, sans-serif';
    ctx.textBaseline = 'top';
    for (const b of song.bars) {
      if (b.time < t0 - 0.001) continue;
      if (b.time > t1) break;
      const x = Math.round(timeToX(view, b.time)) + 0.5;
      ctx.fillStyle = '#3b3654';
      ctx.fillRect(x, 0, 1, view.height);
      if (x - lastLabel > 28) {
        ctx.fillStyle = '#a59bbd';
        ctx.fillText(String(b.bar), x + 3, 2);
        lastLabel = x;
      }
    }
    // Notes.
    const [from, to] = visibleSlice(song.notes, t0, t1, song.maxNoteDuration, song.cover);
    const h = Math.max(1, rh - (rh > 4 ? 1 : 0));
    for (let i = from; i < to; i++) {
      const n = song.notes[i];
      if (n.end < t0 || n.pitch < view.low || n.pitch > view.high) continue;
      const x = timeToX(view, n.start);
      const w = Math.max(2, (n.end - n.start) * view.pxPerSecond - 1);
      ctx.globalAlpha = audible(n) ? 1 : 0.22;
      ctx.fillStyle = partColor(n.partIndex);
      ctx.fillRect(Math.max(view.keyWidth, x), pitchToY(view, n.pitch), Math.min(w, x + w - view.keyWidth), h);
    }
    ctx.globalAlpha = 1;
  }
  // Keyboard column; keys that are sounding light up in their part's colour.
  ctx.font = `${Math.min(11, Math.max(9, rh))}px system-ui, sans-serif`;
  ctx.textBaseline = 'middle';
  for (let p = view.low; p <= view.high; p++) {
    const y = pitchToY(view, p);
    ctx.fillStyle = lit.get(p) ?? (isBlack(p) ? '#2a2737' : '#ddd6ea');
    ctx.fillRect(0, y, view.keyWidth - 2, rh);
    if (rh >= 4) {
      ctx.fillStyle = '#8f87a3';
      ctx.fillRect(0, y + rh - 0.5, view.keyWidth - 2, 0.5);
    }
    if (p % 12 === 0 || rh >= 13) {
      ctx.fillStyle = isBlack(p) && !lit.has(p) ? '#f5efff' : '#161524';
      ctx.fillText(noteName(p), 4, y + rh / 2);
    }
  }
  ctx.fillStyle = '#484258';
  ctx.fillRect(view.keyWidth - 2, 0, 2, view.height);
  // Playhead.
  const px = timeToX(view, playhead);
  if (px >= view.keyWidth && px <= view.width) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(px) - 1, 0, 2, view.height);
  }
}

function drawFalling(canvas, song, size, now, pxPerSecond, audible, loop, cache) {
  const { width, height } = size;
  const ctx = setupContext(canvas, width, height);
  const g = fallingGeometry(height);
  const low = song?.low ?? 48;
  const high = song?.high ?? 71;
  if (!cache.layout || cache.width !== width || cache.low !== low || cache.high !== high) {
    Object.assign(cache, { layout: keyboardLayout(low, high, width), width, low, high });
  }
  const kb = cache.layout;
  const keyOf = (pitch) => kb.keys[pitch - kb.low];
  // Lanes: black-key lanes slightly darker, a line at every C.
  for (const k of kb.keys) {
    if (k.black) {
      ctx.fillStyle = '#1b1a29';
      ctx.fillRect(k.x, 0, k.width, g.hitY);
    } else if (k.pitch % 12 === 0) {
      ctx.fillStyle = '#34304a';
      ctx.fillRect(Math.round(k.x), 0, 1, g.hitY);
    }
  }
  const tTop = now + g.hitY / pxPerSecond;
  if (loop) {
    const y0 = Math.max(0, fallY(g, now, loop.end, pxPerSecond));
    const y1 = Math.min(g.hitY, fallY(g, now, loop.start, pxPerSecond));
    if (y1 > y0) {
      ctx.fillStyle = loop.on ? 'rgba(255, 209, 102, 0.14)' : 'rgba(255, 255, 255, 0.06)';
      ctx.fillRect(0, y0, width, y1 - y0);
    }
    ctx.fillStyle = '#ffd166';
    for (const t of [loop.start, loop.end]) {
      const y = fallY(g, now, t, pxPerSecond);
      if (y >= 0 && y <= g.hitY) ctx.fillRect(0, Math.round(y) - 1, width, 2);
    }
  }
  if (song) {
    ctx.font = '11px system-ui, sans-serif';
    ctx.textBaseline = 'bottom';
    for (const b of song.bars) {
      if (b.time < now - 0.001) continue;
      if (b.time > tTop) break;
      const y = Math.round(fallY(g, now, b.time, pxPerSecond)) + 0.5;
      ctx.fillStyle = '#3b3654';
      ctx.fillRect(0, y, width, 1);
      ctx.fillStyle = '#a59bbd';
      ctx.fillText(String(b.bar), 3, y - 1);
    }
    const [from, to] = visibleSlice(song.notes, now, tTop, song.maxNoteDuration, song.cover);
    // White-key notes first, so black-key notes (narrower) stay visible on top.
    for (const pass of [false, true]) {
      for (let i = from; i < to; i++) {
        const n = song.notes[i];
        if (n.end <= now) continue;
        const k = keyOf(n.pitch);
        if (!k || k.black !== pass) continue;
        const yTop = Math.max(0, fallY(g, now, n.end, pxPerSecond));
        const yBottom = Math.min(g.hitY, fallY(g, now, n.start, pxPerSecond));
        if (yBottom - yTop < 0.5) continue;
        ctx.globalAlpha = audible(n) ? 1 : 0.22;
        ctx.fillStyle = partColor(n.partIndex);
        const inset = k.width > 6 ? 1 : 0;
        ctx.fillRect(k.x + inset, yTop, Math.max(1, k.width - inset * 2), Math.max(2, yBottom - yTop - 1));
      }
    }
    ctx.globalAlpha = 1;
  }
  // Hit line and keyboard.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, g.hitY - 1, width, 2);
  const lit = litKeys(song, now, audible);
  const keyTop = g.hitY + 1;
  const whiteH = height - keyTop;
  ctx.font = `${Math.max(8, Math.min(11, kb.whiteWidth * 0.55))}px system-ui, sans-serif`;
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'center';
  for (const k of kb.keys) {
    if (k.black) continue;
    ctx.fillStyle = lit.get(k.pitch) ?? '#ddd6ea';
    ctx.fillRect(k.x + 0.5, keyTop, Math.max(1, k.width - 1), whiteH);
    if (k.pitch % 12 === 0 && kb.whiteWidth >= 13) {
      ctx.fillStyle = '#161524';
      ctx.fillText(noteName(k.pitch), k.x + k.width / 2, height - 3);
    }
  }
  for (const k of kb.keys) {
    if (!k.black) continue;
    ctx.fillStyle = lit.get(k.pitch) ?? '#2a2737';
    ctx.fillRect(k.x, keyTop, k.width, whiteH * 0.62);
  }
  ctx.textAlign = 'start';
}

// ---------------------------------------------------------------- browser UI

function initPlayer(root) {
  const $ = (id) => root.querySelector('#' + id);
  const status = $('mp-status');
  const alert = $('mp-error');
  const ui = $('mp-ui');
  const notice = $('mp-notice');
  const patternSelect = $('mp-pattern');
  const stage = $('mp-stage');
  const canvas = $('mp-roll');
  const playButton = $('mp-play');
  const stopButton = $('mp-stop');
  const seek = $('mp-seek');
  const timeText = $('mp-time');
  const zoom = $('mp-zoom');
  const follow = $('mp-follow');
  const volume = $('mp-volume');
  const pedalToggle = $('mp-pedal');
  const mixer = $('mp-channels');
  const wavButton = $('mp-wav');
  const wavStatus = $('mp-wav-status');
  const analyzeLink = $('mp-analyze');
  const fullButton = $('mp-full');
  const viewButtons = { roll: $('mp-view-roll'), falling: $('mp-view-falling') };
  const keysHelp = $('mp-keys');
  // The visitor's own file goes along to the analyzer (examples are passed by name in the link instead).
  analyzeLink.addEventListener('click', () => { if (fileBytes && !analyzeLink.search) sendFile(fileBytes, fileName, '/tools/midi-file-analyzer/'); });
  const speedSelect = $('mp-speed');
  const transposeSelect = $('mp-transpose');
  const loopToggle = $('mp-loop');
  const snapToggle = $('mp-snap');
  const loopStatus = $('mp-loop-status');
  let fileName = 'song.mid';
  let fileBytes = null;
  let rate = 1;
  let transpose = 0;
  let markA = null;
  let markB = null;
  let source = 'file'; // 'sample' | 'example' | 'demo' | 'file' | 'handoff', for aggregate counting only
  let counted = false; // count one 'play' per loaded song
  const usedFeatures = new Set(); // each feature is counted at most once per page view
  const feature = (action) => {
    if (usedFeatures.has(action)) return;
    usedFeatures.add(action);
    track('midi-player', action, source);
  };

  let song = null;
  let audio = null;
  let synth = null;
  let playing = false;
  let position = 0; // song seconds while stopped or paused
  let anchor = { song: 0, context: 0 }; // song time `song` is heard at AudioContext time `context`
  let nextIndex = 0;
  let timer = 0;
  let frame = 0;
  let scroll = 0;
  let seeking = false;
  let panning = false;
  let mode = 'roll';
  const fallingCache = {};
  const muted = new Set();
  const soloed = new Set();
  const partVolumes = new Map();
  let cssWidth = 0;
  let cssHeight = 0;

  const audible = (n) => !muted.has(n.part) && (soloed.size === 0 || soloed.has(n.part));
  const partAudible = (key) => !muted.has(key) && (soloed.size === 0 || soloed.has(key));
  const pedalOn = () => pedalToggle.checked;
  const until = (n) => (pedalOn() ? n.soundEnd : n.end);
  // Notes start 60 ms after a (re)start; until then the playhead holds at the start instead of reading slightly before it.
  const songTime = () => (playing ? anchor.song + Math.max(0, audio.currentTime - anchor.context) * rate : position);
  const toContext = (t) => anchor.context + (t - anchor.song) / rate;
  const activeLoop = () => (loopToggle.checked && song ? loopRange(markA, markB, song.duration) : null);
  const playNote = (n, when, end) => {
    const pitch = soundingPitch(n, transpose);
    if (pitch === null) return;
    synth.play(pitch === n.pitch ? n : { ...n, pitch }, when, end);
  };
  const view = () =>
    makeView({ width: cssWidth, height: cssHeight, low: song?.low ?? 48, high: song?.high ?? 71, pxPerSecond: Number(zoom.value), scroll });
  // The falling view reads better with time stretched a little more than the roll.
  const fallingSpeed = () => Number(zoom.value) * 1.6;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    cssWidth = Math.max(1, Math.round(rect.width));
    cssHeight = Math.max(1, Math.round(rect.height));
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    draw();
  }

  function draw() {
    if (!cssWidth) return;
    const t = songTime();
    const range = song ? loopRange(markA, markB, song.duration) : null;
    const loopMark = range ? { ...range, on: loopToggle.checked } : markA !== null ? { start: markA, end: markA, on: false } : null;
    if (mode === 'falling') {
      drawFalling(canvas, song, { width: cssWidth, height: cssHeight }, Math.min(t, song?.duration ?? 0), fallingSpeed(), audible, loopMark, fallingCache);
    } else {
      const v = view();
      if (song && follow.checked && (playing || seeking) && !panning) {
        scroll = followScroll(t, scroll, visibleSeconds(v), song.duration);
        v.scroll = scroll;
      }
      drawRoll(canvas, song, v, t, audible, loopMark);
    }
    if (song) {
      timeText.textContent = `${formatTime(Math.min(t, song.duration), 1)} / ${formatTime(song.duration, 1)}`;
      if (!seeking) {
        seek.value = String(Math.min(t, song.duration));
        seek.setAttribute('aria-valuetext', formatTime(Math.min(t, song.duration), 1));
      }
    }
  }

  function loop() {
    draw();
    frame = playing ? requestAnimationFrame(loop) : 0;
  }
  const redraw = () => {
    if (!frame) frame = requestAnimationFrame(() => {
      frame = 0;
      draw();
    });
  };

  function schedule() {
    if (!playing) return;
    const now = songTime();
    const ahead = document.hidden ? HIDDEN_LOOKAHEAD_SECONDS : LOOKAHEAD_SECONDS;
    const range = activeLoop();
    if (range && now >= range.end) {
      // Back to the loop start; notes past the loop end were never scheduled.
      synth.stopRun();
      startRun(range.start);
      return;
    }
    const { due, next } = notesInWindow(song.notes, nextIndex, now + ahead * rate);
    nextIndex = next;
    for (const n of due) {
      if (!audible(n)) continue;
      if (range && n.start >= range.end) continue;
      const end = toContext(range ? Math.min(until(n), range.end) : until(n));
      if (end <= audio.currentTime) continue;
      playNote(n, Math.max(audio.currentTime, toContext(n.start)), end);
    }
    // Let pedalled notes ring out after the last written note ends.
    if (!range && now >= (pedalOn() ? song.soundDuration : song.duration) + 0.3) finish();
  }

  function startRun(from) {
    synth.startRun();
    for (const [part, v] of partVolumes) synth.setPartVolume(part, v);
    anchor = { song: from, context: audio.currentTime + 0.06 };
    nextIndex = lowerBoundByStart(song.notes, from);
    const range = activeLoop();
    // Notes that started before `from` and are still sounding (held or pedalled) are heard from the new position.
    const first = firstSoundingIndex(song.soundCover, song.notes, from, lowerBoundByStart);
    for (let i = first; i < nextIndex; i++) {
      const n = song.notes[i];
      if (n.channel === DRUM_CHANNEL || !audible(n) || until(n) <= from + 0.05) continue;
      playNote(n, anchor.context, toContext(range ? Math.min(until(n), range.end) : until(n)));
    }
    schedule();
  }

  async function play() {
    if (!song || playing) return;
    try {
      if (!audio) {
        const Context = window.AudioContext || window.webkitAudioContext;
        audio = new Context({ latencyHint: 'interactive' });
        synth = new PreviewSynth(audio);
        synth.setVolume(Number(volume.value) / 100);
      }
      await audio.resume();
    } catch {
      status.textContent = 'Audio playback is not available in this browser.';
      track('midi-player', 'error', source);
      return;
    }
    if (position >= song.duration) position = 0;
    const range = activeLoop();
    if (range && (position < range.start || position >= range.end)) position = range.start;
    playing = true;
    startRun(position);
    clearInterval(timer);
    timer = setInterval(schedule, TIMER_MS);
    playButton.textContent = 'Pause';
    playButton.setAttribute('aria-pressed', 'true');
    status.textContent = `Playing from ${formatTime(position, 1)}.`;
    if (!counted) { counted = true; track('midi-player', 'play', source); }
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(loop);
  }

  function halt() {
    if (playing) position = Math.min(songTime(), song.duration);
    playing = false;
    clearInterval(timer);
    synth?.stopRun();
    playButton.textContent = 'Play';
    playButton.setAttribute('aria-pressed', 'false');
  }

  function pause() {
    if (!playing) return;
    halt();
    status.textContent = `Paused at ${formatTime(position, 1)}.`;
    redraw();
  }

  function stop() {
    halt();
    position = 0;
    scroll = 0;
    status.textContent = song ? 'Stopped.' : '';
    redraw();
  }

  function finish() {
    halt();
    position = song.duration;
    status.textContent = 'Reached the end.';
    redraw();
  }

  function seekTo(t) {
    if (!song) return;
    const target = Math.max(0, Math.min(song.duration, t));
    if (playing) {
      synth.stopRun();
      startRun(target);
    } else position = target;
    const v = view();
    const visible = visibleSeconds(v);
    if (target < scroll || target > scroll + visible) scroll = clampScroll(target - visible * 0.1, visible, song.duration);
    redraw();
  }

  /** Applies a new speed, transposition, pedal or loop setting without a gap in the music. */
  function restartAtCurrent() {
    if (!playing) return;
    const t = songTime();
    synth.stopRun();
    startRun(t);
  }

  function describeLoop() {
    if (!song) return;
    const range = loopRange(markA, markB, song.duration);
    const fmt = (t) => `${formatTime(t, 1)}${song.bars.length ? ` (bar ${barAt(song.bars, t)})` : ''}`;
    // A loop end on a bar line closes the bar before it.
    const fmtEnd = (t) => `${formatTime(t, 1)}${song.bars.length ? ` (end of bar ${barAt(song.bars, Math.max(0, t - 1e-3))})` : ''}`;
    if (range) loopStatus.textContent = `Loop ${loopToggle.checked ? 'on' : 'off'}: ${fmt(range.start)} to ${fmtEnd(range.end)}.`;
    else if (markA !== null) loopStatus.textContent = `Loop start set at ${fmt(markA)}. Now set the loop end.`;
    else loopStatus.textContent = 'No loop set. Move to where the passage starts and choose Set loop start.';
    loopToggle.disabled = !range;
  }
  function setMark(which) {
    if (!song) return;
    const t = Math.min(songTime(), song.duration);
    const snap = snapToggle.checked && song.bars.length;
    if (which === 'a') markA = snap ? snapToBar(song.bars, t, 'down', song.duration) : t;
    else markB = snap ? snapToBar(song.bars, t, 'up', song.duration) : t;
    if (markA !== null && markB !== null && loopRange(markA, markB, song.duration)) {
      loopToggle.checked = true;
      feature('loop');
    }
    describeLoop();
    redraw();
  }

  function refreshMixer() {
    for (const li of mixer.children) {
      const key = Number(li.dataset.part);
      if (!Number.isNaN(key)) li.classList.toggle('is-silent', !partAudible(key));
    }
  }

  function buildMixer() {
    mixer.replaceChildren();
    if (!song.parts.length) {
      const li = document.createElement('li');
      li.textContent = 'This file has no notes to play.';
      mixer.append(li);
      return;
    }
    const range = (lo, hi) => (lo === hi ? noteName(lo) : `${noteName(lo)}–${noteName(hi)}`);
    for (const p of song.parts) {
      const li = document.createElement('li');
      li.dataset.part = String(p.key);
      const swatch = document.createElement('span');
      swatch.className = 'mp-swatch';
      swatch.style.backgroundColor = partColor(p.index); // CSSOM, not an inline style attribute
      const text = document.createElement('span');
      text.className = 'mp-channel-name';
      const name = document.createElement('strong');
      name.textContent = p.label;
      const detail = document.createElement('span');
      detail.className = 'mp-part-detail';
      detail.textContent = `${p.detail} · ${p.notes} note${p.notes === 1 ? '' : 's'}${p.channel === DRUM_CHANNEL ? '' : ` · ${range(p.low, p.high)}`}`;
      text.append(name, detail);
      const buttons = document.createElement('span');
      buttons.className = 'mp-channel-buttons';
      for (const [label, set] of [['Mute', muted], ['Solo', soloed]]) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.className = 'mp-toggle';
        b.setAttribute('aria-pressed', 'false');
        b.setAttribute('aria-label', `${label} ${p.label} (${p.detail})`);
        b.addEventListener('click', () => {
          if (set.has(p.key)) set.delete(p.key);
          else set.add(p.key);
          b.setAttribute('aria-pressed', String(set.has(p.key)));
          refreshMixer();
          if (playing) synth.release((voice) => voice.part !== undefined && !partAudible(voice.part));
          feature('mixer');
          redraw();
        });
        buttons.append(b);
      }
      const level = document.createElement('label');
      level.className = 'mp-part-volume';
      const levelText = document.createElement('span');
      levelText.className = 'mp-part-volume-text';
      levelText.textContent = 'Volume';
      const slider = document.createElement('input');
      slider.setAttribute('aria-label', `Volume of ${p.label}`);
      slider.type = 'range';
      slider.min = '0';
      slider.max = '150';
      slider.step = '5';
      slider.value = '100';
      slider.setAttribute('aria-valuetext', '100%');
      slider.addEventListener('input', () => {
        const v = Number(slider.value) / 100;
        partVolumes.set(p.key, v);
        synth?.setPartVolume(p.key, v);
        slider.setAttribute('aria-valuetext', `${slider.value}%`);
        feature('mixer');
      });
      level.append(levelText, slider);
      li.append(swatch, text, buttons, level);
      mixer.append(li);
    }
  }

  async function load(bytes, name, from = 'file', pattern = 0) {
    stop();
    alert.replaceChildren();
    status.textContent = `Reading ${name}…`;
    await nextFrame();
    const started = performance.now();
    try {
      song = prepareSong(bytes, { pattern });
    } catch (error) {
      song = null;
      ui.hidden = true;
      status.textContent = '';
      const p = document.createElement('p');
      p.textContent = errorMessage(error);
      alert.append(p);
      if (from === 'file') reveal(alert);
      track('midi-player', 'error', from);
      return;
    }
    const readMs = performance.now() - started;
    muted.clear();
    soloed.clear();
    partVolumes.clear();
    fileName = name;
    fileBytes = bytes;
    source = from;
    markA = null;
    markB = null;
    loopToggle.checked = false;
    describeLoop();
    counted = false;
    track('midi-player', 'load', from);
    damageNotice(notice, song.damage, () => ({ bytes: fileBytes, name: fileName }));
    $('mp-patterns').hidden = song.patternCount < 2;
    patternSelect.replaceChildren(...Array.from({ length: song.patternCount }, (_, i) => new Option(`Pattern ${i + 1} of ${song.patternCount}`, String(i), i === pattern, i === pattern)));
    wavStatus.textContent = '';
    // The analyzer can open this site's test files directly; other files have to be chosen there again.
    const example = from === 'example' || from === 'demo' ? exampleName(name) : null;
    analyzeLink.href = example && example !== 'sample-song.mid' ? `/tools/midi-file-analyzer/?example=${example}` : '/tools/midi-file-analyzer/';
    position = 0;
    scroll = 0;
    ui.hidden = false;
    seek.max = String(Math.max(0.1, song.duration));
    seek.value = '0';
    const tempo = song.tempos.length
      ? song.tempos.length === 1
        ? `${song.tempos[0].bpm.toFixed(2)} BPM`
        : `${song.tempos.length} tempo changes`
      : song.smf.division.type === 'ppq'
        ? '120 BPM (no tempo events)'
        : 'SMPTE time';
    const partsText = `${song.parts.length} part${song.parts.length === 1 ? '' : 's'} on ${song.channels.length} channel${song.channels.length === 1 ? '' : 's'}`;
    $('mp-info').textContent = `${name}: ${song.notes.length} notes, ${partsText}, ${formatTime(song.duration, 1)}, ${tempo}` +
      (song.pedalled ? `. The sustain pedal holds ${song.pedalled} note${song.pedalled === 1 ? '' : 's'}.` : '.');
    describeCanvas();
    buildMixer();
    resize();
    status.textContent = `Loaded ${name}${readMs > 400 ? ` in ${(readMs / 1000).toFixed(1)} s` : ''}. ` +
      (song.notes.length ? 'Press Play or the space bar.' : 'It has no notes to play; the analyzer shows what it does contain.');
    if (from === 'file' || from === 'sample') {
      // Focus leaves the file box, where the space bar would open the file chooser again instead of playing.
      if (pattern === 0) playButton.focus({ preventScroll: true });
      reveal(ui);
    }
  }

  function describeCanvas() {
    if (!song) return;
    const what = mode === 'falling' ? 'Falling notes' : 'Piano roll';
    const how = mode === 'falling' ? 'Tap or click to play or pause.' : 'Click to move the playhead.';
    canvas.setAttribute(
      'aria-label',
      song.notes.length
        ? `${what} of ${song.notes.length} notes from ${noteName(song.lowestNote)} to ${noteName(song.highestNote)}, ${formatTime(song.duration, 1)} long. ${how}`
        : `Empty ${what.toLowerCase()}: this file has no notes.`,
    );
  }

  function setMode(next) {
    if (next === mode) return;
    mode = next;
    for (const [key, b] of Object.entries(viewButtons)) b.setAttribute('aria-pressed', String(key === mode));
    stage.classList.toggle('is-falling', mode === 'falling');
    if (mode === 'falling') feature('falling-notes');
    describeCanvas();
    resize();
  }
  viewButtons.roll.addEventListener('click', () => setMode('roll'));
  viewButtons.falling.addEventListener('click', () => setMode('falling'));

  // ---- full screen: the Fullscreen API where the browser allows it on an element, otherwise (iPhone) the stage
  // is expanded to fill the window with CSS.
  const nativeFull = () => document.fullscreenElement ?? document.webkitFullscreenElement ?? null;
  const isFull = () => nativeFull() === stage || stage.classList.contains('is-expanded');
  function syncFull() {
    const on = isFull();
    stage.classList.toggle('is-full', on);
    document.documentElement.classList.toggle('mp-locked', stage.classList.contains('is-expanded'));
    fullButton.textContent = on ? 'Exit full screen' : 'Full screen';
    requestAnimationFrame(resize);
  }
  async function toggleFull() {
    if (isFull()) {
      if (stage.classList.contains('is-expanded')) stage.classList.remove('is-expanded');
      else await (document.exitFullscreen?.() ?? document.webkitExitFullscreen?.());
      syncFull();
      return;
    }
    feature('fullscreen');
    const request = stage.requestFullscreen ?? stage.webkitRequestFullscreen;
    const enabled = document.fullscreenEnabled ?? document.webkitFullscreenEnabled;
    if (request && enabled !== false) {
      try {
        await request.call(stage);
        syncFull();
        return;
      } catch {
        // Fall through to the CSS version.
      }
    }
    stage.classList.add('is-expanded');
    syncFull();
    fullButton.focus();
  }
  fullButton.addEventListener('click', toggleFull);
  document.addEventListener('fullscreenchange', syncFull);
  document.addEventListener('webkitfullscreenchange', syncFull);

  bindFilePicker({
    input: $('mp-file'),
    zone: $('mp-drop'),
    onFile: async (file, meta) => {
      try {
        await load(await readMidiFile(file), file.name, meta?.source ?? 'file');
      } catch (error) {
        status.textContent = '';
        const p = document.createElement('p');
        p.textContent = errorMessage(error);
        alert.replaceChildren(p);
        track('midi-player', 'error', meta?.source ?? 'file');
      }
    },
  });
  patternSelect.addEventListener('change', async () => {
    await load(fileBytes, fileName, source, Number(patternSelect.value));
    patternSelect.focus({ preventScroll: true });
  });
  $('mp-sample').addEventListener('click', () => load(makeSampleMidi(), 'sample-song.mid', 'sample'));

  /** Loads one of this site's own files from /downloads/ (test files and demo songs). */
  function loadSiteFile(name, from) {
    status.textContent = `Loading ${name}…`;
    return fetch(`/downloads/${name}`)
      .then((res) => {
        if (!res.ok) throw new Error(`The file ${name} could not be loaded (HTTP ${res.status}).`);
        return res.arrayBuffer();
      })
      .then((buffer) => load(new Uint8Array(buffer), name, from))
      .catch((error) => {
        status.textContent = '';
        const p = document.createElement('p');
        p.textContent = error.message;
        alert.replaceChildren(p);
        track('midi-player', 'error', from);
      });
  }
  for (const b of root.querySelectorAll('button[data-demo]')) {
    b.addEventListener('click', async () => {
      const name = exampleName(b.dataset.demo);
      if (!name) return;
      await loadSiteFile(name, 'demo');
      if (song && fileName === name) {
        if (b.dataset.view) setMode(b.dataset.view);
        stage.scrollIntoView?.({ block: 'nearest' });
        playButton.focus({ preventScroll: true });
      }
    });
  }

  wavButton.addEventListener('click', async () => {
    if (!song) return;
    if (playing) pause();
    wavButton.disabled = true;
    const parts = song.parts.filter((p) => partAudible(p.key)).length;
    wavStatus.textContent = `Rendering ${parts} of ${song.parts.length} part(s) to WAV on your device…`;
    try {
      const result = await renderSong(song, { include: (channel, n) => audible(n), pedal: pedalOn(), volumes: partVolumes });
      const name = fileName.replace(/\.(mid|midi|rmi|kar)$/i, '') + '.wav';
      download(result.wav, name, 'audio/wav');
      track('midi-player', 'download', source);
      wavStatus.textContent = `Saved ${name}: ${formatTime(result.seconds, 1)}, ${result.notes} notes, ${(result.wav.length / 1048576).toFixed(1)} MB.` +
        (result.truncated ? ' The file was cut at 15 minutes.' : '');
    } catch (error) {
      wavStatus.textContent = `Could not render WAV: ${error.message}`;
      track('midi-player', 'error', source);
    } finally {
      wavButton.disabled = false;
    }
  });

  // Deep links: ?example=<one of this site's /downloads/ .mid files>, optionally &view=falling.
  const params = new URLSearchParams(location.search);
  if (params.get('view') === 'falling') setMode('falling');
  const example = exampleName(params.get('example'));
  if (example) loadSiteFile(example, example.startsWith('demo-') ? 'demo' : 'example');

  function setSpeed(value) {
    rate = Number(value) || 1;
    speedSelect.value = String(rate);
    restartAtCurrent();
    const single = song?.tempos.length === 1 ? ` (about ${Math.round(song.tempos[0].bpm * rate)} BPM)` : '';
    status.textContent = `Speed ${Math.round(rate * 100)}%${single}.`;
    feature('speed');
  }
  speedSelect.addEventListener('change', () => setSpeed(speedSelect.value));
  transposeSelect.addEventListener('change', () => {
    transpose = Number(transposeSelect.value) || 0;
    restartAtCurrent();
    status.textContent = transpose ? `Transposed ${transpose > 0 ? 'up' : 'down'} ${Math.abs(transpose)} semitone${Math.abs(transpose) === 1 ? '' : 's'} (drums unchanged).` : 'Original key.';
    feature('transpose');
  });
  pedalToggle.addEventListener('change', () => {
    restartAtCurrent();
    status.textContent = pedalToggle.checked ? 'Sustain pedal on: notes ring while the pedal is down.' : 'Sustain pedal off: every note stops at its written end.';
  });
  $('mp-loop-a').addEventListener('click', () => setMark('a'));
  $('mp-loop-b').addEventListener('click', () => setMark('b'));
  $('mp-loop-clear').addEventListener('click', () => { markA = null; markB = null; loopToggle.checked = false; describeLoop(); restartAtCurrent(); redraw(); });
  loopToggle.addEventListener('change', () => { describeLoop(); restartAtCurrent(); redraw(); });
  $('mp-hub').append(toolLinks('/tools/midi-player/', () => (fileBytes ? { bytes: fileBytes, name: fileName } : null), { exclude: ['/tools/midi-to-wav/'] }));
  playButton.addEventListener('click', () => (playing ? pause() : play()));
  stopButton.addEventListener('click', stop);
  $('mp-back').addEventListener('click', () => seekTo(songTime() - 5));
  $('mp-forward').addEventListener('click', () => seekTo(songTime() + 5));
  seek.addEventListener('pointerdown', () => (seeking = true));
  seek.addEventListener('pointerup', () => (seeking = false));
  seek.addEventListener('input', () => {
    seek.setAttribute('aria-valuetext', formatTime(Number(seek.value), 1));
    seekTo(Number(seek.value));
  });
  seek.addEventListener('change', () => (seeking = false));

  // ---- pointer gestures on the canvas: tap (roll: jump there; falling notes: play/pause), drag (roll: look
  // sideways; falling notes in full screen: scrub), two-finger pinch (zoom).
  const pointers = new Map();
  let gesture = null;
  const distance = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (!song || (e.pointerType === 'mouse' && e.button !== 0)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    canvas.setPointerCapture?.(e.pointerId);
    if (pointers.size === 1) gesture = { type: 'tap', x: e.clientX, y: e.clientY, scroll, time: songTime(), wasPlaying: playing };
    else if (pointers.size === 2) {
      gesture = { type: 'pinch', zoom: Number(zoom.value), distance: distance() };
      panning = false;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId) || !gesture) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (gesture.type === 'pinch' && pointers.size === 2) {
      zoom.value = String(pinchZoom(gesture.zoom, gesture.distance, distance(), Number(zoom.min), Number(zoom.max)));
      applyZoom();
      feature('touch');
      return;
    }
    const dx = e.clientX - gesture.x;
    const dy = e.clientY - gesture.y;
    if (gesture.type === 'tap' && Math.hypot(dx, dy) > 8) {
      gesture.type = 'drag';
      if (mode === 'falling' && gesture.wasPlaying) halt();
    }
    if (gesture.type !== 'drag') return;
    if (mode === 'roll') {
      panning = true;
      const v = view();
      scroll = clampScroll(gesture.scroll - dx / v.pxPerSecond, visibleSeconds(v), song.duration);
      redraw();
    } else {
      position = Math.max(0, Math.min(song.duration, gesture.time + dy / fallingSpeed()));
      redraw();
    }
  });
  const endPointer = (e) => {
    if (!pointers.delete(e.pointerId) || !gesture) return;
    if (e.type === 'pointerup' && gesture.type === 'tap') {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      if (mode === 'falling') {
        if (playing) pause(); else play();
      } else if (x > KEY_WIDTH) seekTo(xToTime(view(), x));
    }
    if (gesture.type === 'drag' && mode === 'falling') {
      if (gesture.wasPlaying) play(); else seekTo(position);
    }
    if (gesture.type === 'drag' && e.pointerType !== 'mouse') feature('touch');
    if (!pointers.size) {
      gesture = null;
      panning = false;
    } else if (gesture.type === 'pinch') gesture = null;
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!song) return;
      if (e.ctrlKey) {
        // Trackpad pinch (and Ctrl + wheel) zooms the roll instead of the page.
        e.preventDefault();
        zoom.value = String(Math.max(Number(zoom.min), Math.min(Number(zoom.max), Number(zoom.value) * Math.exp(-e.deltaY * 0.01))));
        applyZoom();
        return;
      }
      if (mode !== 'roll') return;
      const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
      if (!dx) return;
      e.preventDefault();
      const v = view();
      scroll = clampScroll(scroll + dx / v.pxPerSecond, visibleSeconds(v), song.duration);
      redraw();
    },
    { passive: false },
  );
  function applyZoom() {
    // Keep the playhead (or the centre of the view) in place while zooming.
    const t = songTime();
    const before = makeView({ ...view(), pxPerSecond: Number(zoom.dataset.last || zoom.value) });
    const anchorX = timeToX(before, t);
    const keep = anchorX >= KEY_WIDTH && anchorX <= cssWidth ? anchorX : (cssWidth + KEY_WIDTH) / 2;
    const keepTime = xToTime(before, keep);
    const after = view();
    scroll = clampScroll(keepTime - (keep - KEY_WIDTH) / after.pxPerSecond, visibleSeconds(after), song?.duration ?? 0);
    zoom.dataset.last = zoom.value;
    zoom.setAttribute('aria-valuetext', `${zoom.value} pixels per second`);
    redraw();
  }
  zoom.dataset.last = zoom.value;
  zoom.addEventListener('input', applyZoom);
  follow.addEventListener('change', redraw);
  volume.addEventListener('input', () => {
    synth?.setVolume(Number(volume.value) / 100);
    volume.setAttribute('aria-valuetext', volume.value + '%');
  });

  // ---- keyboard shortcuts (listed on the page under "Keyboard shortcuts").
  const zoomBy = (factor) => {
    zoom.value = String(Math.max(Number(zoom.min), Math.min(Number(zoom.max), Math.round(Number(zoom.value) * factor / 5) * 5)));
    applyZoom();
  };
  const actions = {
    play: () => (playing ? pause() : play()),
    back: () => seekTo(songTime() - 5),
    forward: () => seekTo(songTime() + 5),
    prevBar: () => seekTo(stepBar(song.bars, songTime(), -1, song.duration)),
    nextBar: () => seekTo(stepBar(song.bars, songTime(), 1, song.duration)),
    start: () => seekTo(activeLoop()?.start ?? 0),
    end: () => seekTo(song.duration),
    zoomIn: () => zoomBy(1.25),
    zoomOut: () => zoomBy(0.8),
    fullscreen: toggleFull,
    view: () => setMode(mode === 'roll' ? 'falling' : 'roll'),
    loop: () => {
      if (loopToggle.disabled) { status.textContent = 'Set a loop start and end first ([ and ]).'; return; }
      loopToggle.checked = !loopToggle.checked;
      describeLoop();
      restartAtCurrent();
      redraw();
    },
    loopStart: () => setMark('a'),
    loopEnd: () => setMark('b'),
    slower: () => setSpeed(stepSpeed(SPEEDS, rate, -1)),
    faster: () => setSpeed(stepSpeed(SPEEDS, rate, 1)),
    help: () => {
      keysHelp.open = true;
      keysHelp.querySelector('summary').focus();
      keysHelp.scrollIntoView?.({ block: 'nearest' });
    },
  };
  document.addEventListener('keydown', (e) => {
    const action = shortcutFor(e);
    if (!action || (!song && action !== 'help')) return;
    const target = e.target;
    if (target.closest?.('textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
    if (target.matches?.('input') && !target.matches('input[type="range"], input[type="checkbox"], input[type="file"]')) return;
    // Let focused controls keep their own keys: Space activates buttons and links, arrows move sliders. Sliders have
    // no use for Space, and nothing uses K, so those always play or pause.
    if (action === 'play' && e.key === ' ' && target.closest?.('button, a, summary, input:not([type="range"])')) return;
    if (['back', 'forward', 'prevBar', 'nextBar', 'start', 'end'].includes(action) && target.matches?.('input[type="range"]')) return;
    // Home and End scroll the page unless the player has the focus or fills the screen.
    if ((action === 'start' || action === 'end') && !root.contains(target) && !isFull()) return;
    if (action === 'fullscreen' && !e.isTrusted) return;
    e.preventDefault();
    actions[action]();
    if (action !== 'play' && action !== 'help') feature('shortcut');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && stage.classList.contains('is-expanded')) {
      stage.classList.remove('is-expanded');
      syncFull();
      fullButton.focus();
    }
  });
  new ResizeObserver(resize).observe(canvas);
  window.matchMedia?.(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener?.('change', resize);
}

if (typeof document !== 'undefined') {
  const root = document.querySelector('#mp');
  if (root) initPlayer(root);
}
