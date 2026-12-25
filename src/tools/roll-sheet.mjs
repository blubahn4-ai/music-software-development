// Lays a song out as printable piano-roll pages: bars run left to right in rows, like lines of sheet music.
// layoutSheet returns plain shapes, so one layout serves the preview, SVG, PNG and print. DOM-free; tested in Node.
import { noteName } from '../lib/smf.mjs';
import { barStartTicks, formatTime, timeSignatures } from './midi-file-common.mjs';
import { DRUM_CHANNEL } from './player-core.mjs';

/** Dark enough to stay readable on white paper, with white note names on top. */
export const PRINT_COLORS = ['#6b3fa0', '#b45309', '#0f766e', '#1d5fa8', '#b0256b', '#4d7c0f', '#7f1d1d', '#374151'];
export const PAGE_SIZES = { landscape: [1120, 792], portrait: [792, 1120] };
const MARGIN = 36;
const HEADER = 34;
const ROW_GAP = 26;
const KEYS = 34;
const isBlack = (pitch) => [1, 3, 6, 8, 10].includes(pitch % 12);

/** Bars as [{ tick, end, label, beats: [tick] }]. A file on SMPTE time has no bars, so it gets two-second steps. */
export function sheetBars(song) {
  const { smf } = song;
  let last = 1;
  for (const n of song.notes) if (n.endTick > last) last = n.endTick;
  if (smf.division.type !== 'ppq') {
    const fps = smf.division.framesPerSecond === 29 ? 29.97 : smf.division.framesPerSecond;
    const second = fps * smf.division.ticksPerFrame;
    return Array.from({ length: Math.ceil(last / (second * 2)) }, (_, i) => ({
      tick: i * second * 2, end: (i + 1) * second * 2, label: formatTime(i * 2, 0), beats: [i * second * 2 + second],
    }));
  }
  const ppq = smf.division.ticksPerQuarter;
  const signatures = timeSignatures(smf);
  const at = (tick) => signatures.filter((s) => s.tick <= tick).at(-1) ?? { numerator: 4, denominator: 4 };
  const starts = barStartTicks(signatures, ppq, last - 1);
  return starts.map((b, i) => {
    const { numerator, denominator } = at(b.tick);
    const beat = (ppq * 4) / denominator;
    const end = starts[i + 1]?.tick ?? b.tick + numerator * beat;
    const beats = [];
    for (let t = b.tick + beat; t < end - 1e-6; t += beat) beats.push(t);
    return { tick: b.tick, end, label: String(b.bar), beats };
  });
}

/**
 * Pages of shapes: { width, height, pages: [{ shapes, bars: [first, last] }] }. A shape is a filled rectangle
 * { x, y, w, h, fill } or text { x, y, text, size, fill, anchor }.
 */
export function layoutSheet(song, { barsPerRow = 4, rowsPerPage = 3, orientation = 'landscape', names = true, colour = true, drums = false, title = '' } = {}) {
  const [width, height] = PAGE_SIZES[orientation];
  const bars = sheetBars(song);
  const notes = song.notes.filter((n) => drums || n.channel !== DRUM_CHANNEL);
  const rows = [];
  for (let i = 0; i < bars.length; i += barsPerRow) rows.push(bars.slice(i, i + barsPerRow));
  const x0 = MARGIN + KEYS;
  const usable = width - MARGIN - x0;
  const rowHeight = (height - MARGIN * 2 - HEADER - ROW_GAP * rowsPerPage) / rowsPerPage;
  const pages = [];
  for (let p = 0; p < rows.length; p += rowsPerPage) {
    const group = rows.slice(p, p + rowsPerPage);
    const shapes = [{ x: 0, y: 0, w: width, h: height, fill: '#ffffff' }];
    const text = (x, y, value, size, fill = '#222222', anchor = 'start') => shapes.push({ x, y, text: value, size, fill, anchor });
    text(MARGIN, MARGIN + 14, title, 16);
    text(width - MARGIN, MARGIN + 14, `Page ${pages.length + 1} of ${Math.ceil(rows.length / rowsPerPage)}`, 12, '#555555', 'end');
    group.forEach((row, r) => {
      const top = MARGIN + HEADER + ROW_GAP + r * (rowHeight + ROW_GAP);
      const from = row[0].tick;
      const to = row.at(-1).end;
      // A short last row keeps the scale of a full one instead of stretching its bars.
      const span = (to - from) + (barsPerRow - row.length) * (row.at(-1).end - row.at(-1).tick);
      const x = (tick) => x0 + ((tick - from) / span) * usable;
      const right = x(to);
      const inside = notes.filter((n) => n.startTick < to && (n.endTick > from || n.startTick >= from));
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
    pages.push({ shapes, bars: [group[0][0].label, group.at(-1).at(-1).label] });
  }
  return { width, height, pages, notes: notes.length };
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
