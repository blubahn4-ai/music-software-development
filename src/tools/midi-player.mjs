// MIDI player with a canvas piano roll. Pure layout and song-preparation helpers are exported for Node tests;
// the browser UI starts only when the page contains #mp.
import { GM_PROGRAMS, extractNotes, noteName, parseSmf, tempoMap } from '../lib/smf.mjs';
import {
  barStartTicks, bindFilePicker, errorMessage, exampleName, formatTime, makeSampleMidi, nextFrame, readMidiFile, timeSignatures,
} from './midi-file-analyzer.mjs';
import { renderSong } from './wav-core.mjs';
import { download } from './file-tool.mjs';
import { track } from '../usage.mjs';
import { toolLinks, sendFile } from './handoff.mjs';
import {
  HIDDEN_LOOKAHEAD_SECONDS, LOOKAHEAD_SECONDS, PreviewSynth, TIMER_MS, lowerBoundByStart, notesInWindow, sustainedAt,
} from './synth.mjs';

// ---------------------------------------------------------------- pure helpers

/** One colour per channel (index 0–15), picked so commonly used channels (1, 2, 10) are easy to tell apart. */
export const CHANNEL_COLORS = [
  '#c77dff', '#ffd166', '#06d6a0', '#4cc9f0', '#f4a261', '#90be6d', '#f72585', '#a0c4ff',
  '#e9c46a', '#ff6b6b', '#80ffdb', '#b5179e', '#72efdd', '#fb8500', '#bdb2ff', '#caffbf',
];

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
export function visibleSlice(notes, t0, t1, maxDuration) {
  const from = lowerBoundByStart(notes, t0 - maxDuration);
  const to = lowerBoundByStart(notes, t1);
  return [from, to];
}

/** Attaches the program active on each note's channel when it starts (Program Change events from all tracks). */
export function assignPrograms(smf, notes) {
  const changes = Array.from({ length: 16 }, () => []);
  for (const t of smf.tracks) for (const e of t.events) if (e.kind === 'channel' && e.type === 'programChange') changes[e.channel].push(e);
  for (const list of changes) list.sort((a, b) => a.tick - b.tick);
  for (const n of notes) {
    let program = 0;
    for (const c of changes[n.channel]) {
      if (c.tick > n.startTick) break;
      program = c.program;
    }
    n.program = program;
  }
  return notes;
}

/** Parses bytes and prepares everything the player needs. Throws SmfError for unreadable files. */
export function prepareSong(bytes) {
  const smf = parseSmf(bytes);
  const map = tempoMap(smf);
  const notes = assignPrograms(smf, extractNotes(smf, map));
  const lastTick = Math.max(0, ...smf.tracks.map((t) => (t.events.length ? t.events[t.events.length - 1].tick : 0)));
  let maxNoteDuration = 0;
  let lastEnd = 0;
  const channels = new Map();
  for (const n of notes) {
    maxNoteDuration = Math.max(maxNoteDuration, n.end - n.start);
    lastEnd = Math.max(lastEnd, n.end);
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
    notes,
    duration,
    maxNoteDuration,
    bars,
    tempos: map.changes,
    channels: [...channels.values()].sort((a, b) => a.channel - b.channel).map((c) => ({ ...c, programs: [...c.programs] })),
    lowestNote: notes.reduce((m, n) => Math.min(m, n.pitch), 127),
    highestNote: notes.reduce((m, n) => Math.max(m, n.pitch), 0),
    ...pitchRange(notes),
  };
}

// ---------------------------------------------------------------- practice helpers

/** Playback speeds offered for practice (the pitch does not change: notes are synthesized at their own pitch). */
export const SPEEDS = [0.5, 0.6, 0.7, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5];
export const TRANSPOSE_RANGE = 12;

/** The pitch a note is heard at after transposing; drums (channel 10) never move. null if outside 0–127. */
export function soundingPitch(note, transpose) {
  if (!transpose || note.channel === 9) return note.pitch;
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
  if (c.channel === 9) return 'Channel 10 · percussion';
  const names = c.programs.map((p) => GM_PROGRAMS[p]);
  return `Channel ${c.channel + 1} · ${names[0]}${names.length > 1 ? ` + ${names.length - 1} more` : ''}`;
}

// ---------------------------------------------------------------- drawing

function drawRoll(canvas, song, view, playhead, audible, loop = null) {
  const ctx = canvas.getContext('2d');
  const dpr = canvas.width / view.width || 1;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#14131f';
  ctx.fillRect(0, 0, view.width, view.height);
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
  // Bar lines with numbers where there is room.
  if (song) {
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
    const [from, to] = visibleSlice(song.notes, t0, t1, song.maxNoteDuration);
    const h = Math.max(1, rh - (rh > 4 ? 1 : 0));
    for (let i = from; i < to; i++) {
      const n = song.notes[i];
      if (n.end < t0 || n.pitch < view.low || n.pitch > view.high) continue;
      const x = timeToX(view, n.start);
      const w = Math.max(2, (n.end - n.start) * view.pxPerSecond - 1);
      ctx.globalAlpha = audible(n.channel) ? 1 : 0.22;
      ctx.fillStyle = CHANNEL_COLORS[n.channel];
      ctx.fillRect(Math.max(view.keyWidth, x), pitchToY(view, n.pitch), Math.min(w, x + w - view.keyWidth), h);
    }
    ctx.globalAlpha = 1;
  }
  // Keyboard column.
  ctx.font = `${Math.min(11, Math.max(9, rh))}px system-ui, sans-serif`;
  ctx.textBaseline = 'middle';
  for (let p = view.low; p <= view.high; p++) {
    const y = pitchToY(view, p);
    ctx.fillStyle = isBlack(p) ? '#2a2737' : '#ddd6ea';
    ctx.fillRect(0, y, view.keyWidth - 2, rh);
    if (rh >= 4) {
      ctx.fillStyle = '#8f87a3';
      ctx.fillRect(0, y + rh - 0.5, view.keyWidth - 2, 0.5);
    }
    if (p % 12 === 0 || rh >= 13) {
      ctx.fillStyle = isBlack(p) ? '#f5efff' : '#161524';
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

// ---------------------------------------------------------------- browser UI

function initPlayer(root) {
  const $ = (id) => root.querySelector('#' + id);
  const status = $('mp-status');
  const alert = $('mp-error');
  const ui = $('mp-ui');
  const canvas = $('mp-roll');
  const playButton = $('mp-play');
  const stopButton = $('mp-stop');
  const seek = $('mp-seek');
  const timeText = $('mp-time');
  const zoom = $('mp-zoom');
  const follow = $('mp-follow');
  const volume = $('mp-volume');
  const mixer = $('mp-channels');
  const wavButton = $('mp-wav');
  const wavStatus = $('mp-wav-status');
  const analyzeLink = $('mp-analyze');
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
  let source = 'file'; // 'sample' | 'example' | 'file', for aggregate counting only
  let counted = false; // count one 'play' per loaded song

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
  const muted = new Set();
  const soloed = new Set();
  let cssWidth = 0;
  let cssHeight = 0;

  const audible = (channel) => !muted.has(channel) && (soloed.size === 0 || soloed.has(channel));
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
    const v = view();
    if (song && follow.checked && (playing || seeking)) {
      scroll = followScroll(t, scroll, visibleSeconds(v), song.duration);
      v.scroll = scroll;
    }
    const range = song ? loopRange(markA, markB, song.duration) : null;
    drawRoll(canvas, song, v, t, audible, range ? { ...range, on: loopToggle.checked } : markA !== null ? { start: markA, end: markA, on: false } : null);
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
      if (!audible(n.channel)) continue;
      if (range && n.start >= range.end) continue;
      const end = toContext(range ? Math.min(n.end, range.end) : n.end);
      if (end <= audio.currentTime) continue;
      playNote(n, Math.max(audio.currentTime, toContext(n.start)), end);
    }
    if (!range && now >= song.duration + 0.3) finish();
  }

  function startRun(from) {
    synth.startRun();
    anchor = { song: from, context: audio.currentTime + 0.06 };
    nextIndex = lowerBoundByStart(song.notes, from);
    const range = activeLoop();
    for (const n of sustainedAt(song.notes, from, song.maxNoteDuration)) {
      if (audible(n.channel) && n.channel !== 9) playNote(n, anchor.context, toContext(range ? Math.min(n.end, range.end) : n.end));
    }
    schedule();
  }

  async function play() {
    if (!song || playing) return;
    try {
      if (!audio) {
        audio = new AudioContext({ latencyHint: 'interactive' });
        synth = new PreviewSynth(audio);
        synth.setVolume(Number(volume.value) / 100);
      }
      await audio.resume();
    } catch {
      status.textContent = 'Audio playback is not available in this browser.';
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

  /** Applies a new speed or transposition without a gap in the music. */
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
    if (markA !== null && markB !== null && loopRange(markA, markB, song.duration)) loopToggle.checked = true;
    describeLoop();
    redraw();
  }

  function buildMixer() {
    mixer.replaceChildren();
    if (!song.channels.length) {
      const li = document.createElement('li');
      li.textContent = 'This file has no notes to play.';
      mixer.append(li);
      return;
    }
    for (const c of song.channels) {
      const li = document.createElement('li');
      const swatch = document.createElement('span');
      swatch.className = 'mp-swatch';
      swatch.style.backgroundColor = CHANNEL_COLORS[c.channel]; // CSSOM, not an inline style attribute
      const name = document.createElement('span');
      name.className = 'mp-channel-name';
      name.textContent = `${channelName(c)} (${c.notes} notes)`;
      const buttons = document.createElement('span');
      buttons.className = 'mp-channel-buttons';
      for (const [label, set] of [['Mute', muted], ['Solo', soloed]]) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.className = 'mp-toggle';
        b.setAttribute('aria-pressed', 'false');
        b.setAttribute('aria-label', `${label} channel ${c.channel + 1}`);
        b.addEventListener('click', () => {
          if (set.has(c.channel)) set.delete(c.channel);
          else set.add(c.channel);
          b.setAttribute('aria-pressed', String(set.has(c.channel)));
          for (const other of mixer.children) {
            const ch = Number(other.dataset.channel);
            if (!Number.isNaN(ch)) other.classList.toggle('is-silent', !audible(ch));
          }
          if (playing) synth.release((voice) => !audible(voice.channel));
          redraw();
        });
        buttons.append(b);
      }
      li.dataset.channel = String(c.channel);
      li.append(swatch, name, buttons);
      mixer.append(li);
    }
  }

  async function load(bytes, name, from = 'file') {
    stop();
    alert.replaceChildren();
    status.textContent = `Reading ${name}…`;
    await nextFrame();
    try {
      song = prepareSong(bytes);
    } catch (error) {
      song = null;
      ui.hidden = true;
      status.textContent = '';
      const p = document.createElement('p');
      p.textContent = errorMessage(error);
      alert.append(p);
      track('midi-player', 'error', from);
      return;
    }
    muted.clear();
    soloed.clear();
    fileName = name;
    fileBytes = bytes;
    source = from;
    markA = null;
    markB = null;
    loopToggle.checked = false;
    describeLoop();
    counted = false;
    track('midi-player', 'load', from);
    wavStatus.textContent = '';
    // The analyzer can open this site's test files directly; other files have to be chosen there again.
    const example = from === 'example' ? exampleName(name) : null;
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
    $('mp-info').textContent = `${name}: ${song.notes.length} notes on ${song.channels.length} channel(s), ${formatTime(song.duration, 1)}, ${tempo}.`;
    canvas.setAttribute(
      'aria-label',
      song.notes.length
        ? `Piano roll of ${song.notes.length} notes from ${noteName(song.lowestNote)} to ${noteName(song.highestNote)}, ${formatTime(song.duration, 1)} long. Click to move the playhead.`
        : 'Empty piano roll: this file has no notes.',
    );
    buildMixer();
    resize();
    status.textContent = `Loaded ${name}. Press Play or the space bar.`;
  }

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
      }
    },
  });
  $('mp-sample').addEventListener('click', () => load(makeSampleMidi(), 'sample-song.mid', 'sample'));
  wavButton.addEventListener('click', async () => {
    if (!song) return;
    if (playing) pause();
    wavButton.disabled = true;
    const parts = song.channels.filter((c) => audible(c.channel)).length;
    wavStatus.textContent = `Rendering ${parts} of ${song.channels.length} channel(s) to WAV on your device…`;
    try {
      const result = await renderSong(song, { include: audible });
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

  // Deep links from the test files page: ?example=<one of this site's /downloads/ .mid files>.
  const example = exampleName(new URLSearchParams(location.search).get('example'));
  if (example) {
    status.textContent = `Loading the test file ${example}…`;
    fetch(`/downloads/${example}`)
      .then((res) => {
        if (!res.ok) throw new Error(`The test file ${example} could not be loaded (HTTP ${res.status}).`);
        return res.arrayBuffer();
      })
      .then((buffer) => load(new Uint8Array(buffer), example, 'example'))
      .catch((error) => {
        status.textContent = '';
        const p = document.createElement('p');
        p.textContent = error.message;
        alert.replaceChildren(p);
      });
  }
  speedSelect.addEventListener('change', () => {
    rate = Number(speedSelect.value) || 1;
    restartAtCurrent();
    const single = song?.tempos.length === 1 ? ` (about ${Math.round(song.tempos[0].bpm * rate)} BPM)` : '';
    status.textContent = `Speed ${Math.round(rate * 100)}%${single}.`;
  });
  transposeSelect.addEventListener('change', () => {
    transpose = Number(transposeSelect.value) || 0;
    restartAtCurrent();
    status.textContent = transpose ? `Transposed ${transpose > 0 ? 'up' : 'down'} ${Math.abs(transpose)} semitone${Math.abs(transpose) === 1 ? '' : 's'} (drums unchanged).` : 'Original key.';
  });
  $('mp-loop-a').addEventListener('click', () => setMark('a'));
  $('mp-loop-b').addEventListener('click', () => setMark('b'));
  $('mp-loop-clear').addEventListener('click', () => { markA = null; markB = null; loopToggle.checked = false; describeLoop(); redraw(); });
  loopToggle.addEventListener('change', () => { describeLoop(); restartAtCurrent(); redraw(); });
  $('mp-hub').append(toolLinks('/tools/midi-player/', () => (fileBytes ? { bytes: fileBytes, name: fileName } : null), { exclude: ['/tools/midi-to-wav/'] }));
  playButton.addEventListener('click', () => (playing ? pause() : play()));
  stopButton.addEventListener('click', stop);
  seek.addEventListener('pointerdown', () => (seeking = true));
  seek.addEventListener('pointerup', () => (seeking = false));
  seek.addEventListener('input', () => {
    seek.setAttribute('aria-valuetext', formatTime(Number(seek.value), 1));
    seekTo(Number(seek.value));
  });
  seek.addEventListener('change', () => (seeking = false));
  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    if (x > KEY_WIDTH) seekTo(xToTime(view(), x));
  });
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!song) return;
      const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
      if (!dx) return;
      e.preventDefault();
      const v = view();
      scroll = clampScroll(scroll + dx / v.pxPerSecond, visibleSeconds(v), song.duration);
      redraw();
    },
    { passive: false },
  );
  zoom.addEventListener('input', () => {
    // Keep the playhead (or the centre of the view) in place while zooming.
    const t = songTime();
    const before = view();
    const anchorX = timeToX(before, t);
    const keep = anchorX >= KEY_WIDTH && anchorX <= cssWidth ? anchorX : (cssWidth + KEY_WIDTH) / 2;
    const keepTime = xToTime(before, keep);
    const after = view();
    scroll = clampScroll(keepTime - (keep - KEY_WIDTH) / after.pxPerSecond, visibleSeconds(after), song?.duration ?? 0);
    redraw();
  });
  follow.addEventListener('change', redraw);
  volume.addEventListener('input', () => {
    synth?.setVolume(Number(volume.value) / 100);
    volume.setAttribute('aria-valuetext', volume.value + '%');
  });
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' && e.key !== ' ') return;
    if (!song || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest?.('input, select, textarea, button, a, summary, [contenteditable]:not([contenteditable="false"])')) return;
    e.preventDefault();
    if (playing) pause();
    else play();
  });
  new ResizeObserver(resize).observe(canvas);
  window.matchMedia?.(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener?.('change', resize);
}

if (typeof document !== 'undefined') {
  const root = document.querySelector('#mp');
  if (root) initPlayer(root);
}
