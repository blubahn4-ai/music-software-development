// Passes a MIDI file from one tool on this site to another in the same browser tab, so visitors do not have to
// choose the file again. The bytes go into sessionStorage for the next page only: nothing is uploaded, the entry is
// removed as soon as the receiving tool reads it, it expires after 10 minutes, and it never leaves the tab.

const KEY = 'msd-handoff';
export const MAX_HANDOFF_BYTES = 2_000_000; // about 2.7 MB as base64, well inside sessionStorage limits
export const HANDOFF_TTL_MS = 10 * 60 * 1000;

/** Tools that accept a MIDI file, in the order the player offers them. */
export const MIDI_TOOLS = [
  { path: '/tools/midi-player/', label: 'MIDI player', verb: 'Play it' },
  { path: '/tools/midi-file-analyzer/', label: 'MIDI analyzer', verb: 'Inspect every event' },
  { path: '/tools/midi-cleanup/', label: 'MIDI cleanup', verb: 'Remove drums, fix velocities, quantize' },
  { path: '/tools/midi-stuck-note-fixer/', label: 'MIDI stuck note fixer', verb: 'Repair damaged files and notes that never end' },
  { path: '/tools/midi-transposer/', label: 'MIDI transposer', verb: 'Change the key' },
  { path: '/tools/midi-tempo-changer/', label: 'MIDI tempo changer', verb: 'Change the BPM' },
  { path: '/tools/midi-instrument-changer/', label: 'MIDI instrument changer', verb: 'Pick other instruments' },
  { path: '/tools/midi-trimmer/', label: 'MIDI trimmer', verb: 'Keep some bars, or cut it into pieces' },
  { path: '/tools/midi-merger/', label: 'MIDI merger', verb: 'Join or layer it with other files' },
  { path: '/tools/midi-track-splitter/', label: 'MIDI track splitter', verb: 'Save each track or channel' },
  { path: '/tools/midi-to-musicxml/', label: 'MIDI to MusicXML', verb: 'Turn it into sheet music' },
  { path: '/tools/midi-to-wav/', label: 'MIDI to WAV', verb: 'Render audio' },
  { path: '/tools/printable-piano-roll/', label: 'Printable piano roll', verb: 'Print it or save PNG and SVG pages' },
  { path: '/tools/midi-lyrics/', label: 'MIDI lyrics', verb: 'Save the lyrics as LRC, SRT or text' },
  { path: '/tools/midi-format-converter/', label: 'MIDI format converter', verb: 'Convert format 0 ↔ 1' },
  { path: '/tools/midi-compare/', label: 'MIDI compare', verb: 'Compare with another version' },
];

function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const fromBase64 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const normalize = (path) => (path.endsWith('/') ? path : `${path}/`);

/** The stored form of a hand-off. Throws RangeError for files over MAX_HANDOFF_BYTES. */
export function encodeHandoff(bytes, name, to, now = Date.now()) {
  if (bytes.length > MAX_HANDOFF_BYTES) throw new RangeError('The file is too large to pass between tools; choose it again in the other tool.');
  return JSON.stringify({ v: 1, to: normalize(to), name: String(name).slice(0, 200), at: now, data: toBase64(bytes) });
}

/** The file waiting for `path`, or null (wrong page, expired, damaged). */
export function decodeHandoff(raw, path, now = Date.now()) {
  if (!raw) return null;
  try {
    const h = JSON.parse(raw);
    if (h.v !== 1 || h.to !== normalize(path) || !(now - h.at < HANDOFF_TTL_MS) || typeof h.data !== 'string') return null;
    return { name: h.name || 'song.mid', bytes: fromBase64(h.data) };
  } catch {
    return null;
  }
}

/** Stores the file for the tool at `to`. Returns false when it cannot (too large, storage blocked). */
export function sendFile(bytes, name, to, storage = globalThis.sessionStorage) {
  try {
    storage.setItem(KEY, encodeHandoff(bytes, name, to));
    return true;
  } catch {
    return false;
  }
}

/** Takes (and removes) the file waiting for this page, if any. */
export function takeFile(path = globalThis.location?.pathname ?? '/', storage = globalThis.sessionStorage) {
  let raw = null;
  try { raw = storage?.getItem(KEY) ?? null; } catch { return null; }
  const file = decodeHandoff(raw, path);
  if (raw) try { storage.removeItem(KEY); } catch { /* ignore */ }
  return file;
}

/**
 * Builds "open this file in…" links for the tools other than `currentPath`. getFile() returns { bytes, name } at
 * click time. Links keep their real href, so they still work (without the file) if storage is unavailable.
 */
export function toolLinks(currentPath, getFile, { exclude = [], doc = globalThis.document } = {}) {
  const list = doc.createElement('ul');
  list.className = 'handoff-links';
  for (const t of MIDI_TOOLS) {
    if (t.path === normalize(currentPath) || exclude.includes(t.path)) continue;
    const li = doc.createElement('li');
    const a = doc.createElement('a');
    a.href = t.path;
    a.textContent = t.label;
    a.addEventListener('click', (e) => {
      const file = getFile();
      if (!file) return;
      if (sendFile(file.bytes, file.name, t.path)) return; // the link then navigates normally
      e.preventDefault();
      a.parentElement.append(doc.createTextNode(' — this file is too large to pass along; open it there directly.'));
    });
    li.append(a, doc.createTextNode(` — ${t.verb.toLowerCase()}`));
    list.append(li);
  }
  return list;
}

/**
 * A "Play the result in the MIDI player" link placed after `anchor`. getFile() returns { bytes, name } or null
 * (nothing to play yet). Adds the link once; returns it.
 */
export function addPlayResultLink(anchor, getFile, { doc = globalThis.document } = {}) {
  const a = doc.createElement('a');
  a.href = '/tools/midi-player/';
  a.className = 'handoff-play';
  a.textContent = 'Play the result in the MIDI player';
  a.addEventListener('click', (e) => {
    const file = getFile();
    if (!file) { e.preventDefault(); return; }
    if (!sendFile(file.bytes, file.name, '/tools/midi-player/')) { e.preventDefault(); a.textContent = 'Too large to pass along: download it and open it in the player.'; }
  });
  anchor.after(a);
  return a;
}
