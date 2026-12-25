// The printable piano roll page: lays out a MIDI file as pages and saves them as PNG or SVG, or prints them.
import { writeStoredZip } from '../lib/zip.mjs';
import { track } from '../usage.mjs';
import { damageNotice, download, fetchSample, fileSource, rename, reveal } from './file-tool.mjs';
import { addPlayResultLink } from './handoff.mjs';
import { errorMessage } from './midi-error.mjs';
import { SheetLimitError, STEP_SECONDS, barGrid, drawPage, layoutSheet, pageToSvg } from './roll-sheet.mjs';
import { prepareSong } from './song-core.mjs';

/** Pixels per layout unit in a PNG: a landscape page is 2240 × 1584. */
const PNG_SCALE = 2;
/**
 * Most that is printed or put in one ZIP. More is refused with advice, never cut short: a print job is built in one go
 * while the page waits, and a ZIP is held in memory until it is saved.
 */
const MAX_PRINT_PAGES = 100;
const MAX_PRINT_SHAPES = 150_000;
const MAX_ZIP_PAGES = 500;
const MAX_ZIP_BYTES = 60_000_000;
const count = (n) => n.toLocaleString('en');
const plural = (n, word) => `${count(n)} ${word}${n === 1 ? '' : 's'}`;

const root = document.getElementById('ppr');
if (root) {
  const $ = (id) => document.getElementById(id);
  const status = $('ppr-status');
  const error = $('ppr-error');
  const options = $('ppr-options');
  const preview = $('ppr-preview');
  const pattern = $('ppr-pattern');
  let file = null;
  let song = null;
  let grid = null; // where the bars are
  let sheet = null; // null when the choices ask for more than can be laid out
  let page = 0;
  const from = $('ppr-from');
  const to = $('ppr-to');

  const svgNode = (index) => {
    const svg = document.importNode(new DOMParser().parseFromString(pageToSvg(sheet, index), 'image/svg+xml').documentElement, true);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `Piano roll, page ${index + 1} of ${sheet.pages.length}, from ${sheet.pages[index].bars.join(' to ')}`);
    return svg;
  };
  const isTime = () => grid.unit === 'time';
  /** Bars a to b (from 1) as text. A file on SMPTE time is chosen by seconds, two for each step. */
  const rangeText = ([a, b]) => (isTime() ? `seconds ${count((a - 1) * STEP_SECONDS)} to ${count(b * STEP_SECONDS)}` : `bars ${count(a)} to ${count(b)}`);
  const isPart = (bars) => bars[0] > 1 || bars[1] < grid.total;
  /** What a file name says about the pattern and the bars, so that saved parts are not mistaken for the whole. */
  const suffix = () => (song.patternCount > 1 ? `-pattern-${song.pattern + 1}` : '') + (isPart(sheet.bars) ? `-${rangeText(sheet.bars).replace(/ to /, '-').replace(/ /g, '-').replace(/,/g, '')}` : '');
  const pageName = (index, ext) => rename(file.name, `${suffix()}-page-${String(index + 1).padStart(Math.max(2, String(sheet.pages.length).length), '0')}${ext}`);
  const barsPerPage = () => Number($('ppr-bars').value) * Number($('ppr-rows').value);

  function limit(...sentences) {
    $('ppr-limit').textContent = sentences.join(' ');
    $('ppr-limit').hidden = !sentences.length;
  }

  function show(index) {
    const { length } = sheet.pages;
    page = Math.max(0, Math.min(length - 1, index));
    $('ppr-page').textContent = `Page ${count(page + 1)} of ${count(length)}`;
    $('ppr-prev').disabled = page === 0;
    $('ppr-next').disabled = page === length - 1;
    const problems = [];
    let drawn = true;
    try {
      preview.replaceChildren(svgNode(page));
    } catch (e) {
      if (!(e instanceof SheetLimitError)) throw e;
      drawn = false;
      preview.replaceChildren();
      problems.push(`${e.message} It is not drawn. Choose fewer bars per row or rows per page, or save each track as its own file first.`);
    }
    if (length > MAX_PRINT_PAGES) {
      const zip = length > MAX_ZIP_PAGES;
      const start = sheet.bars[0];
      problems.push(`This is ${count(length)} pages. At most ${MAX_PRINT_PAGES} can be printed at once${zip ? `, and at most ${MAX_ZIP_PAGES} saved in one ZIP` : ''}.`,
        `Choose more bars per row, or a range: ${rangeText([start, start + barsPerPage() * MAX_PRINT_PAGES - 1])} fill ${MAX_PRINT_PAGES} pages.`);
    }
    preview.hidden = !drawn;
    $('ppr-png').disabled = $('ppr-svg').disabled = !drawn;
    $('ppr-print').disabled = length > MAX_PRINT_PAGES;
    $('ppr-zip').disabled = length > MAX_ZIP_PAGES;
    limit(...problems);
  }

  /** Reads the two range boxes as bars from 1, puts them in order and inside the song, and writes them back. */
  function readRange() {
    const step = isTime() ? STEP_SECONDS : 1;
    const value = (input, otherwise) => (input.value.trim() && Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : otherwise);
    const inside = (v) => Math.max(1, Math.min(grid.total, v));
    const a = inside(isTime() ? Math.floor(value(from, 0) / step) + 1 : Math.floor(value(from, 1)));
    const b = Math.max(a, inside(Math.ceil(value(to, grid.total * step) / step)));
    from.value = String(isTime() ? (a - 1) * step : a);
    to.value = String(b * step);
    return [a, b];
  }

  function layout() {
    const [a, b] = readRange();
    const name = file.name.replace(/\.[^.]+$/, '') + (song.patternCount > 1 ? `, pattern ${song.pattern + 1}` : '');
    sheet = null; // stops a ZIP that is still being made from the old pages
    document.getElementById('ppr-paper')?.remove();
    error.textContent = '';
    $('ppr-saving').textContent = '';
    $('ppr-sheet').hidden = true;
    preview.replaceChildren();
    const settings = {
      grid, from: a, to: b,
      barsPerRow: Number($('ppr-bars').value), rowsPerPage: Number($('ppr-rows').value), orientation: $('ppr-orientation').value,
      names: $('ppr-names').checked, colour: $('ppr-colour').checked, drums: $('ppr-drums').checked,
      title: name + (isPart([a, b]) ? `, ${rangeText([a, b])}` : ''),
    };
    try {
      sheet = layoutSheet(song, settings);
    } catch (e) {
      if (!(e instanceof SheetLimitError)) throw e;
      status.textContent = `${file.name}: nothing is drawn yet, because the song is too long for these choices.`;
      limit(e.message, `Choose more bars per row, or a range: ${rangeText([a, a + barsPerPage() * MAX_PRINT_PAGES - 1])} fill ${MAX_PRINT_PAGES} pages.`);
      return;
    }
    $('ppr-sheet').hidden = false;
    show(page);
    const part = isPart(sheet.bars);
    status.textContent = `${file.name}: ${part ? `${count(sheet.notes)} of ${count(song.notes.length)}` : count(sheet.notes)} notes on ${plural(sheet.pages.length, 'page')}` +
      (part ? `, ${rangeText(sheet.bars)} of ${count(isTime() ? grid.total * STEP_SECONDS : grid.total)}.` : '.') +
      (sheet.drums ? ` ${plural(sheet.drums, 'drum note')} not drawn: tick Drums to add them.` : '');
  }

  function open(next, index = 0) {
    file = next;
    song = null;
    sheet = null;
    document.getElementById('ppr-paper')?.remove();
    error.textContent = '';
    status.textContent = '';
    options.hidden = true;
    $('ppr-notice').hidden = true;
    try {
      song = prepareSong(file.bytes, { pattern: index });
    } catch (e) {
      error.textContent = `${file.name}: ${errorMessage(e)}`;
      if (file.source === 'file') reveal(error);
      track('printable-piano-roll', 'error', file.source);
      return;
    }
    damageNotice($('ppr-notice'), song.damage, () => file);
    $('ppr-pattern-box').hidden = song.patternCount < 2;
    pattern.replaceChildren(...Array.from({ length: song.patternCount }, (_, i) => new Option(`Pattern ${i + 1}`, String(i), i === index, i === index)));
    const drums = song.notes.filter((n) => n.channel === 9).length;
    $('ppr-drums').checked = drums > 0 && drums === song.notes.length; // a drum-only file would otherwise be blank
    if (!song.notes.length) {
      status.textContent = `${file.name} has no notes to draw.`;
      if (file.source === 'file') reveal(status);
      return;
    }
    page = 0;
    grid = barGrid(song);
    $('ppr-from-label').textContent = isTime() ? 'From second' : 'From bar';
    $('ppr-to-label').textContent = isTime() ? 'To second' : 'To bar';
    from.value = '';
    to.value = '';
    layout();
    options.hidden = false;
    track('printable-piano-roll', 'run', file.source);
    if (file.source === 'file' || file.source === 'sample') reveal(status);
  }

  fileSource({ input: $('ppr-file'), drop: $('ppr-drop'), onFile: (f) => open(f) });
  $('ppr-sample').addEventListener('click', async () => {
    try { open(await fetchSample('/downloads/demo-bach-prelude-in-c.mid')); } catch (e) { error.textContent = e.message; }
  });
  for (const id of ['ppr-bars', 'ppr-rows', 'ppr-from', 'ppr-to', 'ppr-orientation', 'ppr-names', 'ppr-colour', 'ppr-drums']) $(id).addEventListener('change', layout);
  pattern.addEventListener('change', () => open(file, Number(pattern.value)));
  $('ppr-prev').addEventListener('click', () => show(page - 1));
  $('ppr-next').addEventListener('click', () => show(page + 1));

  const saving = $('ppr-saving');
  $('ppr-png').addEventListener('click', () => {
    saving.textContent = '';
    const canvas = Object.assign(document.createElement('canvas'), { width: sheet.width * PNG_SCALE, height: sheet.height * PNG_SCALE });
    const failed = 'This browser could not make the PNG, so nothing was saved. Try the SVG instead.';
    const ctx = canvas.getContext('2d');
    if (!ctx) { saving.textContent = failed; return; }
    drawPage(ctx, sheet, page, PNG_SCALE);
    const name = pageName(page, '.png');
    canvas.toBlob((blob) => {
      canvas.width = canvas.height = 0; // phones have little memory for canvases, and free it late
      if (!blob) { saving.textContent = failed; return; }
      download(blob, name, 'image/png');
      track('printable-piano-roll', 'download', file.source);
    }, 'image/png');
  });
  $('ppr-svg').addEventListener('click', () => {
    download(pageToSvg(sheet, page), pageName(page, '.svg'), 'image/svg+xml');
    track('printable-piano-roll', 'download', file.source);
  });
  $('ppr-zip').addEventListener('click', async () => {
    const job = sheet;
    const { length } = job.pages;
    const button = $('ppr-zip');
    const encoder = new TextEncoder();
    const files = [];
    let bytes = 0;
    let paused = performance.now();
    button.disabled = true;
    try {
      for (let i = 0; i < length; i++) {
        const data = encoder.encode(pageToSvg(job, i));
        bytes += data.length;
        if (bytes > MAX_ZIP_BYTES) throw new SheetLimitError(`These ${count(length)} pages are over ${MAX_ZIP_BYTES / 1e6} MB, the most that one ZIP can hold here.`);
        files.push([pageName(i, '.svg'), data]);
        if (performance.now() - paused < 50) continue;
        // Let the page answer taps. Another file or setting replaces the sheet, and this ZIP is dropped.
        saving.textContent = `Making the ZIP: page ${count(i + 1)} of ${count(length)}…`;
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (sheet !== job) return;
        paused = performance.now();
      }
      const name = rename(file.name, `${suffix()}-piano-roll.zip`);
      download(writeStoredZip(files), name, 'application/zip');
      saving.textContent = `Saved ${name} with ${plural(length, 'page')}.`;
      track('printable-piano-roll', 'download', file.source);
    } catch (e) {
      saving.textContent = `${e.message} Nothing was saved. Choose fewer bars${e instanceof RangeError ? ' with From and To' : ''}, or save single pages.`;
    } finally {
      if (sheet === job) button.disabled = false;
    }
  });

  // Printing: the pages go into a container of their own, and the print styles hide everything else.
  $('ppr-print').addEventListener('click', () => {
    document.getElementById('ppr-paper')?.remove();
    saving.textContent = '';
    const paper = Object.assign(document.createElement('div'), { id: 'ppr-paper', className: `ppr-${$('ppr-orientation').value}` });
    let shapes = 0;
    try {
      for (let i = 0; i < sheet.pages.length; i++) {
        const box = document.createElement('div');
        const svg = svgNode(i);
        shapes += svg.childElementCount;
        if (shapes > MAX_PRINT_SHAPES) throw new SheetLimitError(`These ${count(sheet.pages.length)} pages hold too many notes to print at once.`);
        box.append(svg);
        paper.append(box);
      }
    } catch (e) {
      saving.textContent = `${e.message} Nothing was sent to the printer. Choose fewer bars with From and To, and print the song in parts.`;
      return;
    }
    document.body.append(paper);
    window.addEventListener('afterprint', () => paper.remove(), { once: true });
    window.print();
  });
  addPlayResultLink($('ppr-print'), () => file).textContent = 'Play this file in the MIDI player';
}
