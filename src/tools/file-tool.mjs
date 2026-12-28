// Shared browser helpers for the file converters: choosing or dropping a file, loading samples, downloading results.
import { sendFile, takeFile } from './handoff.mjs';

const MAX_BYTES = 32 * 1024 * 1024;
const REPAIR_TOOL = '/tools/midi-stuck-note-fixer/';

/** Scrolls to a result the visitor asked for when it is off screen: on a phone it opens below the file box. */
export function reveal(element) {
  const box = element.getBoundingClientRect();
  element.style.scrollMarginTop = '12px'; // a little air above, so the first line is not cut by the edge
  if (box.top < 0 || box.top > window.innerHeight * 0.6) element.scrollIntoView({ block: 'start' });
}

/** After a file was handed over by another tool: scrolls to the damage warning or error in `section`, if there is one. */
export function revealProblem(section) {
  const problem = [...(section?.querySelectorAll('.file-notice, [role="alert"]') ?? [])].find((el) => el.textContent.trim() && el.getClientRects().length);
  if (problem) reveal(problem);
}

/** Lets the same file be chosen again after it was changed on disk (browsers otherwise send no change event). */
export const allowSameFile = (input) => input.addEventListener('click', () => { input.value = ''; });

/** Keeps the browser from leaving the page when a file is dropped beside the drop zone(s). */
export function guardStrayDrops() {
  for (const type of ['dragover', 'drop']) window.addEventListener(type, (e) => {
    if (e.defaultPrevented || ![...(e.dataTransfer?.types ?? [])].includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'none';
  });
}

/**
 * Fills `box` with what parseSmf's recover mode had to work around, and hides it for an intact file.
 * getFile() returns { bytes, name } for the link to the repair tool; leave it out on the repair tool itself.
 */
export function damageNotice(box, damage, getFile, intro = 'This file is damaged. What could be read is shown below; something may be missing.') {
  box.hidden = damage.length === 0;
  if (!damage.length) { box.replaceChildren(); return; }
  const node = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
  const list = document.createElement('ul');
  list.append(...damage.slice(0, 8).map((d) => node('li', d)));
  if (damage.length > 8) list.append(node('li', `…and ${damage.length - 8} more.`));
  const out = [node('p', intro), list];
  if (getFile) {
    const link = Object.assign(node('a', 'Repair a copy in the MIDI stuck note fixer'), { href: REPAIR_TOOL });
    link.addEventListener('click', () => { const f = getFile(); if (f) sendFile(f.bytes, f.name, REPAIR_TOOL); });
    const p = document.createElement('p');
    p.append(link);
    out.push(p);
  }
  box.replaceChildren(...out);
}

/**
 * For tools that edit intact files: a wrong track length does not stop them, but it can hide notes. Says so above
 * `status`, with a link to the repair tool. Does nothing for other file types and on pages with their own notice.
 * On a page that takes two files, `slot` names the file box, so that each file keeps its own notice.
 */
export async function warnIfDamaged(file, status, slot = '') {
  const isMidi = file.bytes[0] === 0x4d && file.bytes[1] === 0x54 && file.bytes[2] === 0x68;
  const boxes = [...status.parentElement.querySelectorAll('.file-notice')];
  if (boxes.some((b) => b.dataset.auto === undefined)) return;
  let box = boxes.find((b) => b.dataset.auto === slot);
  let damage = [];
  if (isMidi) {
    const { parseSmf } = await import('../lib/smf.mjs'); // already loaded by every MIDI tool
    try {
      parseSmf(file.bytes);
      damage = parseSmf(file.bytes, { recover: true }).damage;
    } catch {
      // The tool shows its own error.
    }
  }
  if (!box && damage.length) {
    box = Object.assign(document.createElement('div'), { className: 'file-notice' });
    box.dataset.auto = slot;
    box.setAttribute('role', 'status');
    status.before(box);
  }
  if (box) damageNotice(box, damage, () => file, `${slot ? file.name : 'This file'} is damaged, and this tool may not see all of it. Repair a copy first, then open that here.`);
}

/** Wires a file input and a drop zone. onFile receives { name, bytes }, once for each file when the input takes several. */
export function fileSource({ input, drop, onFile }) {
  const section = input.closest('section');
  const status = section?.querySelector('[role="status"]:not(.file-notice)');
  const single = section?.querySelectorAll('input[type="file"]').length === 1;
  // Every file goes through here, chosen or handed over, so the damage warning is the same for both.
  const open = async (file) => {
    await onFile(file);
    if (status) await warnIfDamaged(file, status, single ? '' : input.id);
  };
  const read = async (file) => {
    const size = file.size;
    const problem = size === 0 ? 'is empty (0 bytes), so there is nothing to read' : size > MAX_BYTES ? 'is over 32 MB, far larger than a normal MIDI or MusicXML file, so it was not opened' : '';
    let bytes;
    try {
      if (problem) throw new Error(problem);
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch (e) {
      const alert = section?.querySelector('[role="alert"]');
      if (alert) alert.textContent = `${file.name} ${problem || `could not be read from your device (${e.message})`}.`;
      return;
    }
    await open({ name: file.name, bytes, source: 'file' });
    // Pages that need two files keep their place, so the second one can be chosen.
    if (status && single) reveal(status);
  };
  const readAll = async (list) => {
    const chosen = [...(list ?? [])].slice(0, input.multiple ? undefined : 1); // copied: the input is cleared for the next choice
    const alert = section?.querySelector('[role="alert"]');
    const problems = [];
    for (const file of chosen) {
      await read(file);
      if (chosen.length > 1 && alert?.textContent) problems.push(alert.textContent);
    }
    // With several files at once, a later good file must not wipe the message about an earlier bad one.
    if (problems.length) alert.textContent = [...new Set(problems)].join(' ');
  };
  allowSameFile(input);
  guardStrayDrops();
  input.addEventListener('change', () => readAll(input.files));
  for (const type of ['dragenter', 'dragover']) drop.addEventListener(type, (e) => { e.preventDefault(); drop.classList.add('cv-over'); });
  for (const type of ['dragleave', 'drop']) drop.addEventListener(type, () => drop.classList.remove('cv-over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); readAll(e.dataTransfer?.files); });
  // A file passed from another tool on this site (see handoff.mjs) opens straight away.
  const handed = takeFile();
  if (handed) setTimeout(async () => {
    await open({ name: handed.name, bytes: handed.bytes, source: 'handoff' });
    revealProblem(section);
  }, 0);
}

/** Fetches a file from this site (the generated samples under /downloads/). */
export async function fetchSample(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Could not load the sample (HTTP ${res.status}).`);
  // The samples are intact and replace the open file, so a warning about that file no longer applies.
  for (const box of document.querySelectorAll('.file-notice[data-auto]')) box.hidden = true;
  return { name: path.split('/').pop(), bytes: new Uint8Array(await res.arrayBuffer()), source: 'sample' };
}

/** Saves bytes or text as a file. */
export function download(data, name, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Replaces a <dl> with term/value pairs. */
export function facts(dl, pairs) {
  dl.replaceChildren(...pairs.flatMap(([term, value]) => {
    const dt = document.createElement('dt'); dt.textContent = term;
    const dd = document.createElement('dd'); dd.textContent = value;
    return [dt, dd];
  }));
}

/** File name with a new extension. */
export const rename = (name, ext) => (name.replace(/\.[^.]+$/, '') || 'converted') + ext;
