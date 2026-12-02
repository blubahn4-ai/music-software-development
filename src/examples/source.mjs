// Build-time helper for guide pages (Node only): embeds the tested example code in the HTML,
// so the code a reader sees is exactly the code test/guides.test.mjs runs.
import { readFileSync } from 'node:fs';

export const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Returns the text between "// #region name" and "// #endregion name" in src/examples/<file>. */
export function region(file, name) {
  const text = readFileSync(new URL('./' + file, import.meta.url), 'utf8');
  const match = text.match(new RegExp(`// #region ${name}\\n([\\s\\S]*?)// #endregion ${name}\\n`));
  if (!match) throw new Error(`No region "${name}" in src/examples/${file}`);
  return match[1].trimEnd();
}

/** A <pre><code> block for a region or a literal string. */
export const code = (text) => '<pre><code>' + escapeHtml(text) + '</code></pre>';
export const snippet = (file, name) => code(region(file, name));
