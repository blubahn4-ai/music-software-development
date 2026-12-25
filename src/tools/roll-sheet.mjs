// Lays a song out as printable piano-roll pages: bars run left to right in rows, like lines of sheet music.
// layoutSheet returns plain shapes, so one layout serves the preview, SVG, PNG and print. DOM-free; tested in Node.
import { noteName } from '../lib/smf.mjs';
import { barSegments, formatTime, timeSignatures } from './midi-file-common.mjs';
import { DRUM_CHANNEL } from './player-core.mjs';

/** Dark enough to stay readable on white paper, with white note names on top. */
export const PRINT_COLORS = ['#6b3fa0', '#b45309', '#0f766e', '#1d5fa8', '#b0256b', '#4d7c0f', '#7f1d1d', '#374151'];
export const PAGE_SIZES = { landscape: [1120, 792], portrait: [792, 1120] };
const MARGIN = 36;
const HEADER = 34;
const ROW_GAP = 26;
const KEYS = 34;
const isBlack = (pitch) => [1, 3, 6, 8, 10].includes(pitch % 12);

/**
 * Limits. Past them a sheet or a page is refused with a SheetLimitError that says what to change; notes are never
 * left out without saying so. A page over MAX_PAGE_NOTES would be a solid block and could freeze a phone.
 */
export const MAX_PAGES = 10_000;
export const MAX_PAGE_NOTES = 20_000;
export class SheetLimitError extends RangeError {}

/** Seconds in one step of a file on SMPTE time, which has no bars. */
export const STEP_SECONDS = 2;

/**
 * Where the bars are, worked out without listing them, so that a very long file costs nothing until it is drawn:
 * { unit: 'bar' | 'time', total, bar(i) }. bar(i) is { tick, end, label, beats: [tick] }, with i from 0.
 * A file on SMPTE time gets two-second steps instead of bars.
 */
export function barGrid(song) {
  const { division } = song.smf;
  let last = 1;
  // A note of no length still needs the bar that it starts in.
  for (const n of song.notes) last = Math.max(last, n.endTick, n.startTick + 1);
  if (division.type !== 'ppq') {
    const second = (division.framesPerSecond === 29 ? 29.97 : division.framesPerSecond) * division.ticksPerFrame;
    const step = second * STEP_SECONDS;
    return {
      unit: 'time',
      total: Math.ceil(last / step),
      bar: (i) => ({ tick: i * step, end: (i + 1) * step, label: formatTime(i * STEP_SECONDS, 0), beats: [i * step + second] }),
    };
  }
  let total = 0;
  const segments = barSegments(timeSignatures(song.smf), division.ticksPerQuarter).filter((s) => s.tick < last).map((s, i, all) => {
    const beat = (division.ticksPerQuarter * 4) / s.denominator;
    const length = beat * s.numerator;
    const until = all[i + 1]?.tick ?? Infinity; // a change in the middle of a bar cuts it short
    const segment = { tick: s.tick, beat, length, until, first: total };
    total += Math.ceil((Math.min(until, last) - s.tick) / length - 1e-9);
    return segment;
  });
  const bar = (i) => {
    let lo = 0;
    let hi = segments.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (segments[mid].first <= i) lo = mid;
      else hi = mid - 1;
    }
    const { tick: start, beat, length, until, first } = segments[lo];
    const tick = start + (i - first) * length;
    const end = Math.min(until, start + (i - first + 1) * length);
    const beats = [];
    for (let k = 1; tick + k * beat < end - beat * 1e-6; k++) beats.push(tick + k * beat);
    return { tick, end, label: String(i + 1), beats };
  };
  return { unit: 'bar', total, bar };
}

/** The bars from index `from` up to (not including) `to`, as a list. */
export const sheetBars = (song, grid = barGrid(song), from = 0, to = grid.total) => Array.from({ length: to - from }, (_, i) => grid.bar(from + i));

/** The notes that sound or start in [from, to) ticks. Notes are sorted by start; `ends[i]` is the latest end of notes 0 to i. */
function notesBetween(notes, ends, from, to) {
  const search = (test) => {
    let lo = 0;
    let hi = notes.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (test(mid)) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  };
  return notes.slice(search((i) => ends[i] >= from), search((i) => notes[i].startTick >= to)).filter((n) => n.endTick > from || n.startTick >= from);
}

/**
 * Pages of shapes: { width, height, pages: [{ shapes, bars: [first, last] }] }. A shape is a filled rectangle
 * { x, y, w, h, fill } or text { x, y, text, size, fill, anchor }. `shapes` is worked out each time it is read, so a
 * long sheet takes little memory. `from` and `to` choose bars, counted from 1. `notes` is the number of notes drawn,
 * `drums` the drum notes in those bars that are not. Throws SheetLimitError for more than MAX_PAGES pages; reading
 * `shapes` throws it for a page with more than MAX_PAGE_NOTES notes.
 */
export function layoutSheet(song, { barsPerRow = 4, rowsPerPage = 3, orientation = 'landscape', names = true, colour = true, drums = false, title = '', grid = barGrid(song), from = 1, to = grid.total } = {}) {
  const [width, height] = PAGE_SIZES[orientation];
  const first = Math.max(0, Math.min(grid.total, from) - 1);
  const end = Math.max(first + 1, Math.min(grid.total, to));
  const perPage = barsPerRow * rowsPerPage;
  const pageCount = Math.ceil((end - first) / perPage);
  if (pageCount > MAX_PAGES) throw new SheetLimitError(`This would be ${pageCount.toLocaleString('en')} pages. At most ${MAX_PAGES.toLocaleString('en')} can be laid out at once.`);
  const startTick = grid.bar(first).tick;
  const endTick = grid.bar(end - 1).end;
  const within = song.notes.filter((n) => n.startTick < endTick && (n.endTick > startTick || n.startTick >= startTick));
  const notes = drums ? within : within.filter((n) => n.channel !== DRUM_CHANNEL);
  const ends = new Float64Array(notes.length);
  let latest = 0;
  notes.forEach((n, i) => { ends[i] = latest = Math.max(latest, n.endTick); });
  const x0 = MARGIN + KEYS;
  const usable = width - MARGIN - x0;
  const rowHeight = (height - MARGIN * 2 - HEADER - ROW_GAP * rowsPerPage) / rowsPerPage;
  const pageShapes = (index) => {
    const at = first + index * perPage;
    const bars = sheetBars(song, grid, at, Math.min(end, at + perPage));
    const group = [];
    for (let i = 0; i < bars.length; i += barsPerRow) group.push(bars.slice(i, i + barsPerRow));
    const rowNotes = group.map((row) => notesBetween(notes, ends, row[0].tick, row.at(-1).end));
    const drawn = rowNotes.reduce((sum, list) => sum + list.length, 0);
    if (drawn > MAX_PAGE_NOTES) throw new SheetLimitError(`Page ${index + 1} would hold ${drawn.toLocaleString('en')} notes. At most ${MAX_PAGE_NOTES.toLocaleString('en')} fit on one page.`);
    const shapes = [{ x: 0, y: 0, w: width, h: height, fill: '#ffffff' }];
    const text = (x, y, value, size, fill = '#222222', anchor = 'start') => shapes.push({ x, y, text: value, size, fill, anchor });
    text(MARGIN, MARGIN + 14, title, 16);
    text(width - MARGIN, MARGIN + 14, `Page ${index + 1} of ${pageCount}`, 12, '#555555', 'end');
    group.forEach((row, r) => {
      const top = MARGIN + HEADER + ROW_GAP + r * (rowHeight + ROW_GAP);
      const from = row[0].tick;
      const to = row.at(-1).end;
      // A short last row keeps the scale of a full one instead of stretching its bars.
      const span = (to - from) + (barsPerRow - row.length) * (row.at(-1).end - row.at(-1).tick);
      const x = (tick) => x0 + ((tick - from) / span) * usable;
      const right = x(to);
      const inside = rowNotes[r];
      const { low, high } = rowRange(inside);
      const h = rowHeight / (high - low + 1);
      const y = (pitch) => top + (high - pitch) * h;
      for (let pitch = low; pitch <= high; pitch++) {
        if (isBlack(pitch)) shapes.push({ x: x0, y: y(pitch), w: right - x0, h, fill: '#f1eff5' });
        shapes.push({ x: MARGIN, y: y(pitch), w: KEYS - 2, h, fill: isBlack(pitch) ? '#3a3a3a' : '#fafafa' });
        if (!isBlack(pitch)) shapes.push({ x: MARGIN, y: y(pitch) + h - 0.5, w: KEYS - 2, h: 0.5, fill: '#999999' });
        if (pitch % 12 === 0) {
          shapes.push({ x: x0, y: y(pitch) + h - 0.5, w: right - x0, h: 1, fill: '#c9c4d6' });
        }
      }
      // The C labels go on last: in a low row they are taller than a key.
      for (let pitch = low; pitch <= high; pitch++) {
        if (pitch % 12) continue;
        const size = Math.max(7, Math.min(11, h * 1.1));
        if (size > h) shapes.push({ x: MARGIN, y: y(pitch) + h / 2 - size * 0.6, w: 16, h: size * 1.2, fill: '#fafafa' });
        text(MARGIN + 2, y(pitch) + h / 2 + size * 0.36, noteName(pitch), size);
      }
      for (const bar of row) {
        for (const t of bar.beats) shapes.push({ x: x(t), y: top, w: 0.6, h: rowHeight, fill: '#dcd8e6' });
        shapes.push({ x: x(bar.tick) - 0.75, y: top, w: 1.5, h: rowHeight, fill: '#77718a' });
        text(x(bar.tick) + 2, top - 5, bar.label, 11, '#444444');
      }
      shapes.push({ x: right - 0.75, y: top, w: 1.5, h: rowHeight, fill: '#77718a' });
      for (const n of inside) {
        const left = x(Math.max(from, n.startTick));
        const w = Math.max(2, x(Math.min(to, n.endTick)) - left - 1);
        const fill = colour ? PRINT_COLORS[(n.partIndex ?? 0) % PRINT_COLORS.length] : '#444444';
        shapes.push({ x: left, y: y(n.pitch) + h * 0.06, w, h: h * 0.88, fill });
        const label = noteName(n.pitch);
        const size = Math.min(12, h * 0.85);
        // Only the part of a note where it starts is named, and only where the name fits.
        if (names && n.channel !== DRUM_CHANNEL && n.startTick >= from && size >= 5.5 && w >= label.length * size * 0.62 + 2) text(left + 2, y(n.pitch) + h * 0.5 + size * 0.36, label, size, '#ffffff');
      }
    });
    return shapes;
  };
  const pages = Array.from({ length: pageCount }, (_, index) => ({
    get shapes() { return pageShapes(index); },
    bars: [grid.bar(first + index * perPage).label, grid.bar(Math.min(end, first + (index + 1) * perPage) - 1).label],
  }));
  return { width, height, pages, notes: notes.length, drums: within.length - notes.length, bars: [first + 1, end] };
}

/** Pitches to draw in one row: what is used plus a semitone each side, and at least an octave and a half. */
function rowRange(notes) {
  let low = 127;
  let high = 0;
  for (const n of notes) {
    if (n.pitch < low) low = n.pitch;
    if (n.pitch > high) high = n.pitch;
  }
  if (!notes.length) return { low: 55, high: 72 };
  low = Math.max(0, low - 1);
  high = Math.min(127, high + 1);
  while (high - low < 17) {
    if (low > 0) low--;
    if (high - low < 17 && high < 127) high++;
  }
  return { low, high };
}

const xml = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (v) => String(Math.round(v * 100) / 100);

/** One page as a standalone SVG document. */
export function pageToSvg(sheet, index) {
  const body = sheet.pages[index].shapes.map((s) => (s.text === undefined
    ? `<rect x="${num(s.x)}" y="${num(s.y)}" width="${num(s.w)}" height="${num(s.h)}" fill="${s.fill}"/>`
    : `<text x="${num(s.x)}" y="${num(s.y)}" font-size="${num(s.size)}" fill="${s.fill}"${s.anchor === 'end' ? ' text-anchor="end"' : ''}>${xml(s.text)}</text>`)).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sheet.width} ${sheet.height}" width="${sheet.width}" height="${sheet.height}" font-family="Arial, Helvetica, sans-serif">${body}</svg>`;
}

/** Draws one page on a canvas context at `scale` pixels per layout unit. */
export function drawPage(ctx, sheet, index, scale = 1) {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.textBaseline = 'alphabetic';
  for (const s of sheet.pages[index].shapes) {
    ctx.fillStyle = s.fill;
    if (s.text === undefined) ctx.fillRect(s.x, s.y, s.w, s.h);
    else {
      ctx.font = `${s.size}px Arial, Helvetica, sans-serif`;
      ctx.textAlign = s.anchor;
      ctx.fillText(s.text, s.x, s.y);
    }
  }
}
