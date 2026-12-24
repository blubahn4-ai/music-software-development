// Browser UI for /tools/midi-transposer/. All work happens locally; files are never uploaded.
import { rangeText, transposeSmf, transposedFileName } from './transpose-core.mjs';
import { track } from '../usage.mjs';
import { addPlayResultLink, takeFile } from './handoff.mjs';
import { errorMessage } from './midi-error.mjs';
import { allowSameFile, guardStrayDrops, revealProblem, warnIfDamaged } from './file-tool.mjs';

const $ = (id) => document.getElementById(id);
const fileInput = $('xp-file');
const drop = $('xp-drop');
const semitonesInput = $('xp-semitones');
const drums = $('xp-drums');
const keys = $('xp-keys');
const downloadButton = $('xp-download');
const status = $('xp-status');
const intervalText = $('xp-interval');
const reportBox = $('xp-report');
const reportList = $('xp-report-list');
const warningList = $('xp-warnings');

const INTERVALS = ['unison', 'minor second', 'major second', 'minor third', 'major third', 'perfect fourth', 'tritone', 'perfect fifth', 'minor sixth', 'major sixth', 'minor seventh', 'major seventh'];
let loaded = null; // { name, bytes }
let result = null;

function semitones() {
  const n = Math.round(Number(semitonesInput.value));
  return Number.isFinite(n) ? Math.max(-24, Math.min(24, n)) : 0;
}

function describeInterval(n) {
  if (n === 0) return 'No change: notes keep their pitch.';
  const size = Math.abs(n);
  const octaves = Math.floor(size / 12);
  const rest = size % 12;
  const parts = [];
  if (octaves) parts.push(octaves === 1 ? 'an octave' : 'two octaves');
  if (rest) parts.push((octaves ? 'and a ' : 'a ') + INTERVALS[rest]);
  return `${n > 0 ? 'Up' : 'Down'} ${size} semitone${size === 1 ? '' : 's'}: ${parts.join(' ')}.`;
}

const rangePolicy = () => document.querySelector('input[name="xp-range"]:checked').value;

function addItem(term, value) {
  const dt = document.createElement('dt');
  dt.textContent = term;
  const dd = document.createElement('dd');
  dd.textContent = value;
  reportList.append(dt, dd);
}

function update() {
  const n = semitones();
  intervalText.textContent = describeInterval(n);
  if (!loaded) return;
  try {
    result = transposeSmf(loaded.bytes, { semitones: n, skipDrums: drums.checked, outOfRange: rangePolicy(), keySignatures: keys.checked });
  } catch (error) {
    result = null;
    downloadButton.disabled = true;
    reportBox.hidden = true;
    status.textContent = `${loaded.name}: ${errorMessage(error)}`;
    return;
  }
  const r = result.report;
  reportList.replaceChildren();
  warningList.replaceChildren();
  const division = r.division.type === 'ppq' ? `${r.division.ticksPerQuarter} ticks per quarter note` : `SMPTE ${r.division.framesPerSecond} fps, ${r.division.ticksPerFrame} ticks per frame`;
  addItem('File', `${loaded.name}: format ${r.format}, ${r.trackCount} track${r.trackCount === 1 ? '' : 's'}, ${division}`);
  addItem('Notes transposed', String(r.notesTransposed));
  addItem(rangePolicy() === 'drop' ? 'Notes dropped (outside 0–127)' : 'Notes moved by octaves (outside 0–127)', String(rangePolicy() === 'drop' ? r.notesDropped : r.notesMovedByOctave));
  addItem('Drum notes skipped (channel 10)', drums.checked ? String(r.drumNotesSkipped) : 'not skipped');
  addItem('Key signatures', !keys.checked ? 'left unchanged' : r.keyChanges.length ? r.keyChanges.map((k) => (k.from === k.to ? k.from + ' (unchanged)' : `${k.from} → ${k.to}`)).join('; ') : 'none in file');
  addItem('Range before', rangeText(r.before));
  addItem('Range after', rangeText(r.after));
  const warnings = [...r.warnings];
  if (r.overlaps) warnings.push(`${r.overlaps} note${r.overlaps === 1 ? '' : 's'} now start while the same pitch is already sounding on that channel, because of octave moves.`);
  for (const w of warnings) {
    const li = document.createElement('li');
    li.textContent = w;
    warningList.append(li);
  }
  reportBox.hidden = false;
  downloadButton.disabled = false;
  status.textContent = `Ready: ${r.notesTransposed} note${r.notesTransposed === 1 ? '' : 's'} ${n === 0 ? 'unchanged' : 'transposed'}. Download saves ${transposedFileName(loaded.name, n)}.`;
}

async function load(file) {
  if (!file) return;
  if (file.size > 32 * 1024 * 1024) {
    status.textContent = `${file.name} is larger than 32 MB, which is too large for a MIDI file.`;
    return;
  }
  status.textContent = `Reading ${file.name}…`;
  loaded = { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()), source: file.handoff ? 'handoff' : 'file' };
  update();
  await warnIfDamaged(loaded, status);
  track('midi-transposer', result ? 'load' : 'error', loaded.source);
}

allowSameFile(fileInput);
guardStrayDrops();
fileInput.addEventListener('change', () => load(fileInput.files[0]));
for (const type of ['dragenter', 'dragover']) {
  drop.addEventListener(type, (event) => {
    event.preventDefault();
    drop.classList.add('xp-over');
  });
}
for (const type of ['dragleave', 'drop']) drop.addEventListener(type, () => drop.classList.remove('xp-over'));
drop.addEventListener('drop', (event) => {
  event.preventDefault();
  load(event.dataTransfer.files[0]);
});
semitonesInput.addEventListener('input', update);
semitonesInput.addEventListener('change', () => {
  semitonesInput.value = semitones();
  update();
});
for (const button of document.querySelectorAll('.xp [data-step]')) {
  button.addEventListener('click', () => {
    semitonesInput.value = Math.max(-24, Math.min(24, semitones() + Number(button.dataset.step)));
    update();
  });
}
for (const input of [drums, keys, ...document.querySelectorAll('input[name="xp-range"]')]) input.addEventListener('change', update);

downloadButton.addEventListener('click', () => {
  if (!result || !loaded) return;
  const name = transposedFileName(loaded.name, semitones());
  const url = URL.createObjectURL(new Blob([result.bytes], { type: 'audio/midi' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  status.textContent = `Saved ${name} (${result.bytes.length.toLocaleString('en')} bytes).`;
  track('midi-transposer', 'download', loaded.source);
});
addPlayResultLink(downloadButton, () => (result && loaded ? { bytes: result.bytes, name: transposedFileName(loaded.name, semitones()) } : null));
// A file passed from another tool on this site (see handoff.mjs) opens straight away.
const handed = takeFile();
if (handed) load(Object.assign(new File([handed.bytes], handed.name), { handoff: true })).then(() => revealProblem(status.closest('section')));

update();
