// The printable piano roll page: lays out a MIDI file as pages and saves them as PNG or SVG, or prints them.
import { writeStoredZip } from '../lib/zip.mjs';
import { track } from '../usage.mjs';
import { damageNotice, download, fetchSample, fileSource, rename, reveal } from './file-tool.mjs';
import { addPlayResultLink } from './handoff.mjs';
import { errorMessage } from './midi-error.mjs';
import { drawPage, layoutSheet, pageToSvg } from './roll-sheet.mjs';
import { prepareSong } from './song-core.mjs';

/** Pixels per layout unit in a PNG: a landscape page is 2240 × 1584. */
const PNG_SCALE = 2;
/** Most pages printed at once, so a very long file does not lock up the browser. */
const MAX_PRINT = 100;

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
  let sheet = null;
  let page = 0;

  const svgNode = (index) => {
    const svg = document.importNode(new DOMParser().parseFromString(pageToSvg(sheet, index), 'image/svg+xml').documentElement, true);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `Piano roll, page ${index + 1} of ${sheet.pages.length}, from ${sheet.pages[index].bars.join(' to ')}`);
    return svg;
  };
  const pageName = (index, ext) => rename(file.name, `-page-${String(index + 1).padStart(2, '0')}${ext}`);

  function show(index) {
    page = Math.max(0, Math.min(sheet.pages.length - 1, index));
    preview.replaceChildren(svgNode(page));
    $('ppr-page').textContent = `Page ${page + 1} of ${sheet.pages.length}`;
    $('ppr-prev').disabled = page === 0;
    $('ppr-next').disabled = page === sheet.pages.length - 1;
  }

  function layout() {
    sheet = layoutSheet(song, {
      barsPerRow: Number($('ppr-bars').value), rowsPerPage: Number($('ppr-rows').value), orientation: $('ppr-orientation').value,
      names: $('ppr-names').checked, colour: $('ppr-colour').checked, drums: $('ppr-drums').checked, title: file.name.replace(/\.[^.]+$/, ''),
    });
    show(page);
    const { length } = sheet.pages;
    status.textContent = `${file.name}: ${sheet.notes.toLocaleString('en')} notes on ${length} page${length === 1 ? '' : 's'}.`;
    $('ppr-print').textContent = length > MAX_PRINT ? `Print or save as PDF (first ${MAX_PRINT} pages)` : 'Print or save as PDF';
  }

  function open(next, index = 0) {
    file = next;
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
    layout();
    options.hidden = false;
    track('printable-piano-roll', 'run', file.source);
    if (file.source === 'file' || file.source === 'sample') reveal(status);
  }

  fileSource({ input: $('ppr-file'), drop: $('ppr-drop'), onFile: (f) => open(f) });
  $('ppr-sample').addEventListener('click', async () => {
    try { open(await fetchSample('/downloads/demo-bach-prelude-in-c.mid')); } catch (e) { error.textContent = e.message; }
  });
  for (const id of ['ppr-bars', 'ppr-rows', 'ppr-orientation', 'ppr-names', 'ppr-colour', 'ppr-drums']) $(id).addEventListener('change', layout);
  pattern.addEventListener('change', () => open(file, Number(pattern.value)));
  $('ppr-prev').addEventListener('click', () => show(page - 1));
  $('ppr-next').addEventListener('click', () => show(page + 1));

  $('ppr-png').addEventListener('click', () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: sheet.width * PNG_SCALE, height: sheet.height * PNG_SCALE });
    drawPage(canvas.getContext('2d'), sheet, page, PNG_SCALE);
    const name = pageName(page, '.png');
    canvas.toBlob((blob) => {
      if (!blob) { error.textContent = 'This browser could not make the PNG. Try the SVG instead.'; return; }
      download(blob, name, 'image/png');
      track('printable-piano-roll', 'download', file.source);
    }, 'image/png');
  });
  $('ppr-svg').addEventListener('click', () => {
    download(pageToSvg(sheet, page), pageName(page, '.svg'), 'image/svg+xml');
    track('printable-piano-roll', 'download', file.source);
  });
  $('ppr-zip').addEventListener('click', () => {
    download(writeStoredZip(sheet.pages.map((_, i) => [pageName(i, '.svg'), pageToSvg(sheet, i)])), rename(file.name, '-piano-roll.zip'), 'application/zip');
    track('printable-piano-roll', 'download', file.source);
  });

  // Printing: the pages go into a container of their own, and the print styles hide everything else.
  $('ppr-print').addEventListener('click', () => {
    document.getElementById('ppr-paper')?.remove();
    const paper = Object.assign(document.createElement('div'), { id: 'ppr-paper', className: `ppr-${$('ppr-orientation').value}` });
    for (let i = 0; i < Math.min(MAX_PRINT, sheet.pages.length); i++) {
      const box = document.createElement('div');
      box.append(svgNode(i));
      paper.append(box);
    }
    document.body.append(paper);
    window.addEventListener('afterprint', () => paper.remove(), { once: true });
    window.print();
  });
  addPlayResultLink($('ppr-print'), () => file).textContent = 'Play this file in the MIDI player';
}
