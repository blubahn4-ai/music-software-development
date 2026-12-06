// Allowlist for aggregate tool-usage counting, shared by the browser beacon (src/usage.mjs) and the
// Cloudflare Pages Function that stores daily totals (functions/api/usage.js).
// A count is only ever { tool, action, source }: no file names, file contents, page paths, query strings,
// timestamps finer than a UTC day, IP addresses, user agents, cookies or identifiers.

export const TOOLS = new Set([
  'midi-player', 'midi-file-analyzer', 'midi-compare', 'midi-to-wav', 'midi-tempo-changer', 'midi-track-splitter',
  'midi-format-converter', 'midi-to-musicxml', 'musicxml-to-midi', 'musicxml-measure-checker', 'midi-transposer',
  'midi-chord-generator', 'step-sequencer', 'metronome', 'midi-cleanup', 'musicxml-validator', 'midi-stuck-note-fixer',
]);
/** load: a file was opened; run: the tool produced a result; play: audio started; download: a file was saved; error: the tool could not finish. */
export const ACTIONS = new Set(['load', 'run', 'play', 'download', 'error']);
/** Where the input came from, without saying what it was: a built-in sample, a linked test file, or the visitor's own file. */
export const SOURCES = new Set(['sample', 'example', 'file', 'handoff', 'none']);

/** Validates a beacon body. Returns { tool, action, source } or null. */
export function parseUsage(text) {
  if (typeof text !== 'string' || text.length > 200) return null;
  let data;
  try { data = JSON.parse(text); } catch { return null; }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const keys = Object.keys(data);
  if (keys.some((k) => !['tool', 'action', 'source'].includes(k))) return null;
  const { tool, action } = data;
  const source = data.source ?? 'none';
  if (!TOOLS.has(tool) || !ACTIONS.has(action) || !SOURCES.has(source)) return null;
  return { tool, action, source };
}
