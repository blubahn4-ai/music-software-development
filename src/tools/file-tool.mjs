// Shared browser helpers for the file converters: choosing or dropping a file, loading samples, downloading results.
import { takeFile } from './handoff.mjs';

/** Wires a file input and a drop zone. onFile receives { name, bytes }. */
export function fileSource({ input, drop, onFile }) {
  const read = async (file) => onFile({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()), source: 'file' });
  input.addEventListener('change', () => { if (input.files[0]) read(input.files[0]); });
  for (const type of ['dragenter', 'dragover']) drop.addEventListener(type, (e) => { e.preventDefault(); drop.classList.add('cv-over'); });
  for (const type of ['dragleave', 'drop']) drop.addEventListener(type, () => drop.classList.remove('cv-over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); const file = e.dataTransfer?.files?.[0]; if (file) read(file); });
  // A file passed from another tool on this site (see handoff.mjs) opens straight away.
  const handed = takeFile();
  if (handed) setTimeout(() => onFile({ name: handed.name, bytes: handed.bytes, source: 'handoff' }), 0);
}

/** Fetches a file from this site (the generated samples under /downloads/). */
export async function fetchSample(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Could not load the sample (HTTP ${res.status}).`);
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
