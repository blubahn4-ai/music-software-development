// MusicXML validator. No DOM: runs in browsers and in Node tests.
// 1. Reads the bytes: plain .musicxml/.xml (UTF-8, UTF-16 or a declared 8-bit encoding) or a compressed .mxl archive,
//    checking the archive's container file.
// 2. Checks that the text is well-formed XML (strict mode of src/lib/xml.mjs), with line and column.
// 3. Validates the document against the official MusicXML 4.0 schema, compiled into musicxml-schema-data.mjs:
//    element order and nesting, required elements and attributes, allowed values, number formats, IDs and ID references.
// 4. Adds checks the schema cannot express (parts declared but missing, measure counts, measure lengths) and a summary.
// Read-only: it reports, it never changes the file.
import { parseXml, child, children, childText, XmlError } from '../lib/xml.mjs';
import { listZip, readZipEntry } from '../lib/zip.mjs';
import { checkMeasures } from './measure-check-core.mjs';
import SCHEMA from './musicxml-schema-data.mjs';

export const MAX_BYTES = 20 * 1024 * 1024;
export const MAX_ERRORS = 300;
export const SCHEMA_VERSION = SCHEMA.version;
const MXL_MIME = 'application/vnd.recordare.musicxml';
const XLINK = 'http://www.w3.org/1999/xlink';

export class ValidatorError extends Error {
  constructor(message) { super(message); this.name = 'ValidatorError'; }
}

// #region positions
/** Maps character offsets to 1-based line and column numbers. */
export function lineIndex(text) {
  const starts = [0];
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
  return (offset) => {
    let lo = 0, hi = starts.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= offset) lo = mid; else hi = mid - 1; }
    return { line: lo + 1, column: offset - starts[lo] + 1 };
  };
}
// #endregion

// #region values
const NAME_START = 'A-Z_a-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD';
const NAME_CHAR = `${NAME_START}\\-.0-9\\u00B7\\u0300-\\u036F\\u203F\\u2040`;
const NCNAME = new RegExp(`^[${NAME_START}][${NAME_CHAR}]*$`);
const NMTOKEN = new RegExp(`^[${NAME_CHAR}:]+$`);
const BUILTIN = {
  'xs:string': () => true,
  'xs:token': () => true,
  'xs:anyURI': () => true,
  'xs:anyType': () => true,
  'xs:NMTOKEN': (v) => NMTOKEN.test(v),
  'xs:ID': (v) => NCNAME.test(v),
  'xs:IDREF': (v) => NCNAME.test(v),
  'xs:decimal': (v) => /^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(v),
  'xs:integer': (v) => /^[+-]?\d+$/.test(v),
  'xs:positiveInteger': (v) => /^\+?\d+$/.test(v) && /[1-9]/.test(v),
  'xs:nonNegativeInteger': (v) => /^(\+?\d+|-0+)$/.test(v),
  'xs:language': (v) => /^[a-zA-Z]{1,8}(-[a-zA-Z0-9]{1,8})*$/.test(v),
  'xs:date': (v) => {
    const m = /^-?(\d{4,})-(\d\d)-(\d\d)(Z|[+-]\d\d:\d\d)?$/.exec(v);
    return Boolean(m) && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31;
  },
};
const NUMERIC = new Set(['xs:decimal', 'xs:integer', 'xs:positiveInteger', 'xs:nonNegativeInteger']);
const patternCache = new Map();
/** An XSD pattern as an anchored JavaScript regular expression (\c and \i are XML name characters). */
function pattern(p) {
  if (!patternCache.has(p)) patternCache.set(p, new RegExp(`^(?:${p.replace(/\\c/g, `[${NAME_CHAR}:]`).replace(/\\i/g, `[${NAME_START}:]`)})$`, 'u'));
  return patternCache.get(p);
}
/** The built-in type a simple type is ultimately derived from ('union' for unions). */
function builtinOf(type) {
  for (let t = type, guard = 0; guard < 50; guard++) {
    if (t.startsWith('xs:')) return t;
    const s = SCHEMA.S[t];
    if (!s) return 'xs:anyType';
    if (s.u) return 'union';
    t = s.b;
  }
  return 'xs:anyType';
}
const collapse = (v) => v.replace(/[\t\n\r ]+/g, ' ').trim();
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const quote = (v) => (v.length > 40 ? `"${v.slice(0, 40)}…"` : `"${v}"`);
const listOf = (items, max = 12) => (items.length > max ? `${items.slice(0, max).join(', ')} and ${items.length - max} more` : items.join(', '));

/** Why `raw` is not a valid value of simple type `type`, or null if it is valid. */
export function checkValue(type, raw) {
  const base = builtinOf(type);
  const v = base === 'xs:string' ? raw : collapse(raw);
  if (type.startsWith('xs:')) return BUILTIN[type]?.(v) === false ? builtinMessage(type, v) : null;
  const s = SCHEMA.S[type];
  if (!s) return null;
  if (s.u) return s.u.some((m) => checkValue(m, raw) === null) ? null : `${quote(v)} is not a valid ${describeType(type)}`;
  const inherited = checkValue(s.b, raw);
  if (inherited) return inherited;
  if (s.e && !s.e.includes(v)) {
    const near = s.e.find((e) => e.toLowerCase() === v.toLowerCase());
    const german = type === 'step' && /^h$/i.test(v) ? ' (MusicXML uses English note names: the German H is B)' : '';
    return `${quote(v)} is not an allowed value${near ? ` (values are case-sensitive: use "${near}")` : german}; use one of: ${listOf(s.e.map((e) => (e === '' ? '(empty)' : e)))}`;
  }
  if (s.p && !s.p.some((p) => pattern(p).test(v))) return `${quote(v)} does not have the required format for ${describeType(type)}`;
  if (NUMERIC.has(base) || base === 'xs:decimal') {
    const n = Number(v);
    if (s.min !== undefined && n < s.min) return `${quote(v)} is too small: the lowest allowed value is ${s.min}`;
    if (s.max !== undefined && n > s.max) return `${quote(v)} is too large: the highest allowed value is ${s.max}`;
    if (s.minEx !== undefined && n <= s.minEx) return `${quote(v)} must be greater than ${s.minEx}`;
  }
  if (s.minLen !== undefined && [...v].length < s.minLen) return 'The value must not be empty';
  return null;
}
function builtinMessage(type, v) {
  if (v === '') return `An empty value is not allowed here; a ${describeType(type)} is required`;
  if (NUMERIC.has(type)) {
    if (/^\s*[+-]?\d+,\d+\s*$/.test(v)) return `${quote(v)} uses a comma; MusicXML numbers need a decimal point (${v.replace(',', '.')})`;
    if (/^\d+\/\d+$/.test(v)) return `${quote(v)} is a fraction; MusicXML needs a decimal number (${+(v.split('/')[0] / v.split('/')[1]).toFixed(4)})`;
    if (type !== 'xs:decimal' && !BUILTIN['xs:integer'](v) && BUILTIN['xs:decimal'](v)) return `${quote(v)} is not a whole number; a ${describeType(type)} is required`;
  }
  return `${quote(v)} is not a valid ${describeType(type)}`;
}
const TYPE_WORDS = { 'xs:decimal': 'decimal number', 'xs:integer': 'whole number', 'xs:positiveInteger': 'whole number of 1 or more', 'xs:nonNegativeInteger': 'whole number of 0 or more', 'xs:ID': 'ID (a name that starts with a letter or _)', 'xs:IDREF': 'ID reference', 'xs:NMTOKEN': 'name token (no spaces)', 'xs:date': 'date (YYYY-MM-DD)', 'xs:language': 'language code' };
function describeType(type) {
  if (TYPE_WORDS[type]) return TYPE_WORDS[type];
  if (type.startsWith('~')) return TYPE_WORDS[builtinOf(type)] ?? 'value';
  const b = builtinOf(type);
  return `${type} value${TYPE_WORDS[b] ? ` (a ${TYPE_WORDS[b]})` : ''}`;
}
// #endregion

// #region content models
// Each complex type's content model becomes a small NFA over child element names, built on first use.
const machines = new Map();
function machine(typeName) {
  if (machines.has(typeName)) return machines.get(typeName);
  const eps = [], on = [];
  const state = () => { eps.push([]); on.push([]); return eps.length - 1; };
  const once = (p) => {
    const [kind, , , body] = p;
    const s = state(), e = state();
    if (kind === 'e') on[s].push([body, e]);
    else if (kind === 's') {
      let cur = s;
      for (const item of body) { const [a, b] = build(item); eps[cur].push(a); cur = b; }
      eps[cur].push(e);
    } else for (const item of body) { const [a, b] = build(item); eps[s].push(a); eps[b].push(e); }
    return [s, e];
  };
  function build(p) {
    const [, min, max] = p;
    const s = state(), e = state();
    let cur = s;
    for (let i = 0; i < min; i++) { const [a, b] = once(p); eps[cur].push(a); cur = b; }
    if (max === -1) {
      const [a, b] = once(p);
      eps[cur].push(a, e); eps[b].push(a, e);
    } else {
      for (let i = min; i < max; i++) { const [a, b] = once(p); eps[cur].push(a, e); cur = b; }
      eps[cur].push(e);
    }
    return [s, e];
  }
  const model = SCHEMA.C[typeName]?.m;
  const [start, end] = model ? build(model) : [state(), null];
  const m = { eps, on, start, end: end ?? start };
  machines.set(typeName, m);
  return m;
}
function closure(m, states) {
  const out = new Set(states), stack = [...states];
  while (stack.length) for (const n of m.eps[stack.pop()]) if (!out.has(n)) { out.add(n); stack.push(n); }
  return out;
}
const step = (m, states, name) => {
  const next = [];
  for (const s of states) for (const [label, to] of m.on[s]) if (label === name) next.push(to);
  return closure(m, next);
};
const expectedNames = (m, states) => [...new Set([...states].flatMap((s) => m.on[s].map(([label]) => label)))];
const accepts = (m, names) => {
  let states = closure(m, [m.start]);
  for (const n of names) { states = step(m, states, n); if (!states.size) return false; }
  return states.has(m.end);
};
/**
 * Where a misplaced child at `index` fits, if moving it alone fixes the order: { before: sibling } or { after: sibling }.
 * Earlier positions are tried first.
 */
function placeFor(m, siblings, index) {
  if (siblings.length > 200) return null;
  const names = siblings.map((c) => c.name);
  const rest = [...siblings.slice(0, index), ...siblings.slice(index + 1)];
  const restNames = rest.map((c) => c.name);
  for (let j = 0; j <= rest.length; j++) {
    if (j === index) continue;
    if (accepts(m, [...restNames.slice(0, j), names[index], ...restNames.slice(j)])) return j < index ? { before: rest[j], at: rest.slice(0, j) } : { after: rest[j - 1], at: rest.slice(0, j - 1) };
  }
  return null;
}
const ordinal = (n) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
/** The shortest list of elements that would complete the content (up to 4), or null. */
function completion(m, states) {
  let frontier = [[states, []]];
  for (let depth = 0; depth < 4; depth++) {
    const next = [];
    for (const [set, path] of frontier) for (const name of expectedNames(m, set)) {
      const after = step(m, set, name);
      if (after.has(m.end)) return [...path, name];
      next.push([after, [...path, name]]);
    }
    frontier = next.slice(0, 200);
  }
  return null;
}
/** Names in the order the schema declares them. */
const orderCache = new Map();
function ordered(type, names) {
  if (!orderCache.has(type)) {
    const order = new Map();
    const visit = (p) => { if (p[0] === 'e') { if (!order.has(p[3])) order.set(p[3], order.size); } else p[3].forEach(visit); };
    if (SCHEMA.C[type]?.m) visit(SCHEMA.C[type].m);
    orderCache.set(type, order);
  }
  const order = orderCache.get(type);
  return [...names].sort((a, b) => (order.get(a) ?? 1e9) - (order.get(b) ?? 1e9));
}
/** The allowed name closest to a misspelled one (edit distance 1–2), if any. */
function closest(name, options) {
  const d = (a, b) => {
    const row = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      let prev = row[0]; row[0] = i;
      for (let j = 1; j <= b.length; j++) { const tmp = row[j]; row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = tmp; }
    }
    return row[b.length];
  };
  let best = null, bestD = 3;
  for (const o of options) { const x = d(name.toLowerCase(), o.toLowerCase()); if (x < bestD) { best = o; bestD = x; } }
  return best;
}
// #endregion

// #region reading
/** Decodes file bytes into text, honouring BOMs and declared 8-bit encodings; reports invalid UTF-8. */
export function decodeXmlBytes(bytes, problems = []) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 200));
  const declared = /^(?:\uFEFF|ï»¿)?<\?xml[^>]*encoding\s*=\s*["']([^"']+)["']/i.exec(head)?.[1]?.toLowerCase();
  if (declared && !/^utf-?8$/.test(declared)) {
    try {
      return new TextDecoder(declared).decode(bytes);
    } catch {
      problems.push({ severity: 'warning', message: `The file declares encoding="${declared}", which this checker cannot decode; it was read as UTF-8. Most programs expect UTF-8.` });
    }
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    const bad = firstBadUtf8(bytes);
    let line = 1, lineStart = 0;
    for (let i = 0; i < bad; i++) if (bytes[i] === 0x0a) { line++; lineStart = i + 1; }
    const column = new TextDecoder().decode(bytes.subarray(lineStart, bad)).length + 1;
    problems.push({ severity: 'error', line, column, message: `The file is not valid UTF-8: byte ${bad} (0x${bytes[bad].toString(16).toUpperCase()}) cannot start or continue a UTF-8 character. The file was probably saved in another encoding (such as Windows-1252) without saying so in its <?xml … encoding="…"?> line. Re-save it as UTF-8, or declare the real encoding.` });
    return new TextDecoder('utf-8').decode(bytes);
  }
}
function firstBadUtf8(b) {
  for (let i = 0; i < b.length;) {
    const c = b[i];
    const len = c < 0x80 ? 1 : c >= 0xc2 && c < 0xe0 ? 2 : c >= 0xe0 && c < 0xf0 ? 3 : c >= 0xf0 && c < 0xf5 ? 4 : 0;
    if (!len) return i;
    for (let k = 1; k < len; k++) if ((b[i + k] & 0xc0) !== 0x80) return i;
    i += len;
  }
  return 0;
}

/**
 * Reads a file: returns { text, kind: 'musicxml' | 'mxl', path, problems } where problems are container findings.
 * Throws ValidatorError when no MusicXML text can be found at all.
 */
export async function readScoreFile(input, inflate) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.length > MAX_BYTES) throw new ValidatorError(`The file is larger than ${MAX_BYTES / 1024 / 1024} MB, so it was not checked.`);
  const problems = [];
  if (!(bytes[0] === 0x50 && bytes[1] === 0x4b)) return { text: decodeXmlBytes(bytes, problems), kind: 'musicxml', path: null, problems };

  let entries;
  try { entries = listZip(bytes); } catch (e) { throw new ValidatorError(`This looks like a compressed .mxl file, but the ZIP archive cannot be read (${e.message}).`); }
  const add = (severity, message) => problems.push({ severity, area: 'container', message });
  const mime = entries.find((e) => e.name === 'mimetype');
  if (!mime) add('info', 'The archive has no "mimetype" file. MusicXML recommends one, but programs open .mxl files without it.');
  else {
    if (entries[0] !== mime) add('warning', 'The "mimetype" file should be the first file in the archive.');
    const text = new TextDecoder().decode(await readZipEntry(bytes, mime, inflate)).trim();
    if (text !== MXL_MIME && text !== 'application/vnd.recordare.musicxml+xml') add('warning', `The "mimetype" file says "${text.slice(0, 60)}"; for a compressed score it should be ${MXL_MIME}.`);
  }
  let target;
  const container = entries.find((e) => e.name === 'META-INF/container.xml');
  if (!container) add('error', 'The archive has no META-INF/container.xml, which tells programs which file holds the score. Some programs guess; others refuse the file.');
  else {
    let xml;
    try { xml = parseXml(new TextDecoder().decode(await readZipEntry(bytes, container, inflate))); } catch (e) { add('error', `META-INF/container.xml is not well-formed XML: ${e.message}.`); }
    if (xml) {
      if (xml.name !== 'container') add('error', `META-INF/container.xml has root <${xml.name}>; it should be <container>.`);
      const rootfiles = children(child(xml, 'rootfiles'), 'rootfile');
      if (!rootfiles.length) add('error', 'META-INF/container.xml lists no <rootfile>, so programs cannot tell which file is the score.');
      const first = rootfiles[0];
      if (first) {
        const path = first.attrs['full-path'];
        target = entries.find((e) => e.name === path);
        if (!path) add('error', 'The first <rootfile> in META-INF/container.xml has no full-path attribute.');
        else if (!target) add('error', `META-INF/container.xml points to "${path}", but the archive has no such file.`);
        const media = first.attrs['media-type'];
        if (media && media !== 'application/vnd.recordare.musicxml+xml') add('info', `The score's media-type is "${media}"; MusicXML uses application/vnd.recordare.musicxml+xml.`);
      }
    }
  }
  if (!target) {
    target = entries.find((e) => !e.name.startsWith('META-INF/') && /\.(musicxml|xml)$/i.test(e.name));
    if (target) add('info', `Checked "${target.name}", the first score-like file in the archive.`);
  }
  if (!target) throw new ValidatorError('This ZIP archive contains no MusicXML score (.musicxml or .xml file).');
  return { text: decodeXmlBytes(await readZipEntry(bytes, target, inflate), problems), kind: 'mxl', path: target.name, problems };
}
// #endregion

// #region validate
/**
 * Validates MusicXML text. Returns {
 *   wellFormed, valid (schema-valid and well-formed), root, version,
 *   errors: [{ line, column, path, message }]   (schema and XML errors, at most MAX_ERRORS),
 *   truncated: number of further errors not listed,
 *   checks: [{ severity: 'error'|'warning'|'info', message, line?, column? }]   (beyond the schema),
 *   summary: see summarize(), or null when the file is not well-formed
 * }.
 */
export function validateMusicXml(text, { containerProblems = [] } = {}) {
  if (typeof text !== 'string') throw new ValidatorError('Expected the text of a MusicXML file.');
  const at = lineIndex(text);
  const errors = [];
  let truncated = 0;
  const checks = containerProblems.map((p) => ({ ...p }));
  const report = (offset, path, message) => {
    if (errors.length >= MAX_ERRORS) { truncated++; return; }
    errors.push({ ...(offset === undefined ? { line: null, column: null } : at(offset)), path, message });
  };

  let root;
  try {
    root = parseXml(text, { strict: true });
  } catch (e) {
    if (!(e instanceof XmlError)) throw e;
    const unclosed = e.message.match(/^End tag <\/([^>]+)> does not match <([^>]*)>/);
    const message = unclosed ? `</${unclosed[1]}> was found while <${unclosed[2]}> was still open; a </${unclosed[2]}> is probably missing above this point.` : `${e.message.replace(/ \(at character \d+\)$/, '')}.`;
    report(e.offset, '', `Not well-formed XML: ${message}`);
    return { wellFormed: false, valid: false, root: null, version: null, errors, truncated, checks, summary: null };
  }

  const version = root.attrs.version ?? null;
  const ids = new Map(), refs = [];
  const rootType = SCHEMA.R[root.name];
  if (!rootType) {
    report(root.offset, root.name, `The root element is <${root.name}>; a MusicXML score must start with <score-partwise> or <score-timewise>.${root.name === 'opus' ? ' This is a MusicXML opus (a list of scores), which this checker does not validate.' : ''}`);
  } else {
    walk(root, rootType, root.name, new Map([['xml', 'http://www.w3.org/XML/1998/namespace']]));
  }

  function walk(el, type, path, ns) {
    // Namespace declarations in scope (MusicXML elements have no namespace; xlink attributes do).
    let scope = ns;
    for (const [k, v] of Object.entries(el.attrs)) if (k === 'xmlns' || k.startsWith('xmlns:')) { if (scope === ns) scope = new Map(ns); scope.set(k === 'xmlns' ? '' : k.slice(6), v); }
    if (scope.get('')) report(el.offset, path, `<${el.name}> is in the namespace "${scope.get('')}". MusicXML elements have no namespace; remove the xmlns="…" attribute.`);
    if (el.name.includes(':')) report(el.offset, path, `<${el.name}> has a namespace prefix; MusicXML elements are written without one.`);

    const complex = SCHEMA.C[type];
    // Attributes
    const declared = complex?.a ?? {};
    for (const [name, value] of Object.entries(el.attrs)) {
      if (name === 'xmlns' || name.startsWith('xmlns:') || name.startsWith('xsi:')) continue;
      let key = name;
      const colon = name.indexOf(':');
      if (colon > 0 && name.slice(0, colon) !== 'xml') {
        const uri = scope.get(name.slice(0, colon));
        key = uri === XLINK ? `xlink:${name.slice(colon + 1)}` : name;
        if (uri === undefined) { report(el.offset, path, `Attribute ${name} uses the prefix "${name.slice(0, colon)}", which is not declared with xmlns:${name.slice(0, colon)}="…".`); continue; }
      }
      const decl = declared[key];
      if (!decl) {
        const near = closest(key, Object.keys(declared));
        report(el.offset, path, `<${el.name}> does not allow the attribute ${name}${near ? ` (did you mean ${near}?)` : ''}.${Object.keys(declared).length ? '' : ` <${el.name}> takes no attributes.`}`);
        continue;
      }
      const problem = checkValue(decl[0], value);
      if (problem) report(el.offset, path, `Attribute ${name} on <${el.name}>: ${problem}.`);
      else if (decl[2] !== undefined && collapse(value) !== decl[2]) report(el.offset, path, `Attribute ${name} on <${el.name}> must be "${decl[2]}".`);
      const b = builtinOf(decl[0]);
      if (!problem && b === 'xs:ID') {
        const id = collapse(value);
        if (ids.has(id)) report(el.offset, path, `The ID "${id}" is used twice (also on <${ids.get(id).name}> at line ${at(ids.get(id).offset).line}). IDs must be unique in the file.`);
        else ids.set(id, el);
      }
      if (!problem && b === 'xs:IDREF') refs.push({ el, path, name, id: collapse(value) });
    }
    for (const [name, decl] of Object.entries(declared)) if (decl[1] && !(name in el.attrs) && !(name.startsWith('xlink:') && Object.keys(el.attrs).some((a) => a.endsWith(`:${name.slice(6)}`)))) {
      report(el.offset, path, `<${el.name}> is missing the required attribute ${name}.`);
    }

    // Simple-typed element: text only.
    if (!complex) {
      if (el.children.length) { report(el.offset, path, `<${el.name}> may only contain text, but it contains <${el.children[0].name}>.`); return; }
      const problem = checkValue(type, el.text);
      if (problem) report(el.offset, path, `<${el.name}>: ${problem}.`);
      return;
    }
    if (complex.t) {
      if (el.children.length) { report(el.offset, path, `<${el.name}> may only contain text, but it contains <${el.children[0].name}>.`); return; }
      const problem = checkValue(complex.t, el.text);
      if (problem) report(el.offset, path, `<${el.name}>: ${problem}.`);
      return;
    }
    if (el.text.trim()) report(el.offset, path, `<${el.name}> contains the text ${quote(el.text.trim())}, but it may only contain other elements${complex.m ? '' : ' (it should be empty, like <' + el.name + '/>)'}.`);

    // Child elements against the content model. Like other validators, only the first content error in an element is
    // reported, because everything after a misplaced element tends to fail too; its children are still checked.
    const m = machine(type);
    let states = closure(m, [m.start]);
    let failed = false;
    el.children.forEach((c, i) => {
      const childPath = `${path}/${c.name}`;
      if (!failed) {
        const next = step(m, states, c.name);
        if (next.size) states = next;
        else {
          failed = true;
          const expected = ordered(type, expectedNames(m, states));
          const allowed = complex.e && c.name in complex.e;
          let message;
          if (!allowed) {
            const guess = closest(c.name, Object.keys(complex.e ?? {}));
            message = `<${c.name}> is not allowed inside <${el.name}>.${guess ? ` Did you mean <${guess}>?` : ''}`;
          } else {
            const before = el.children.slice(0, i).filter((x) => x.name === c.name).length;
            const fits = placeFor(m, el.children, i);
            const which = (x) => { const n = fits.at.filter((y) => y.name === x.name).length; return n ? ` (the ${ordinal(n + 1)} <${x.name}>)` : ''; };
            const where = fits ? (fits.before ? ` It belongs before <${fits.before.name}>${which(fits.before)}.` : ` It belongs after <${fits.after.name}>${which(fits.after)}.`) : '';
            message = before && !fits ? `<${el.name}> allows fewer <${c.name}> elements than this.` : `<${c.name}> is in the wrong place inside <${el.name}>: MusicXML requires child elements in a fixed order.${where}`;
          }
          report(c.offset, childPath, `${message}${/It belongs (before|after)/.test(message) ? "" : ` ${expected.length ? `Expected here: ${listOf(expected.map((n) => `<${n}>`), 8)}.` : `Nothing more is allowed inside <${el.name}> at this point.`}`}`);
        }
      }
      const childType = complex.e?.[c.name];
      if (childType) walk(c, childType, childPath, scope);
    });
    if (!failed && !states.has(m.end)) {
      const needed = completion(m, states);
      const what = needed?.length === 1 ? `<${needed[0]}> is required` : needed ? `${needed.map((n) => `<${n}>`).join(', ')} are required` : `one of ${listOf(ordered(type, expectedNames(m, states)).map((n) => `<${n}>`), 8)} is required`;
      report(el.offset, path, `<${el.name}> is incomplete: ${what}${el.children.length ? ` after <${el.children.at(-1).name}>` : ''}.`);
    }
  }

  for (const r of refs) if (!ids.has(r.id)) {
    const hint = r.name === 'id' && r.el.name === 'part' ? ` Every <part id="…"> needs a <score-part id="${r.id}"> in <part-list>.` : '';
    report(r.el.offset, r.path, `Attribute ${r.name}="${r.id}" on <${r.el.name}> refers to an ID that does not exist.${hint}`);
  }

  for (const u of root.undefinedEntities ?? []) checks.push({ severity: 'warning', ...at(u.offset), message: `The entity &${u.name}; is not defined in the file. It relies on the DTD named in the DOCTYPE, which most programs never load (MusicXML 4.0 dropped these named characters). Replace it with the character itself, or a numeric reference such as &#233;.` });
  const summary = summarize(root, text);
  if (rootType) extraChecks(root, text, at, checks, summary);
  return { wellFormed: true, valid: errors.length === 0 && !checks.some((c) => c.severity === 'error' && c.area === 'container'), root: root.name, version, errors, truncated, checks, summary };
}
// #endregion

// #region beyond the schema
function extraChecks(root, text, at, checks, summary) {
  const add = (severity, message, el) => checks.push({ severity, message, ...(el ? at(el.offset) : {}) });
  if (!root.attrs.version) add('info', `<${root.name}> has no version attribute, so programs treat the file as MusicXML 1.0. Add version="4.0" (or the version your program writes).`, root);
  const doctype = /<!DOCTYPE\s+[\w-]+\s+PUBLIC\s+"-\/\/Recordare\/\/DTD MusicXML ([\d.]+)/.exec(text)?.[1];
  if (doctype && root.attrs.version && doctype !== root.attrs.version) add('info', `The DOCTYPE says MusicXML ${doctype} but the version attribute says ${root.attrs.version}.`, root);
  if (root.name === 'score-timewise') add('warning', 'This is a timewise score. Most notation programs only import partwise scores (<score-partwise>); convert it before importing.', root);

  const partList = child(root, 'part-list');
  const declared = children(partList, 'score-part');
  const partIds = new Set(children(root, root.name === 'score-partwise' ? 'part' : 'measure').flatMap((n) => (root.name === 'score-partwise' ? [n.attrs.id] : children(n, 'part').map((p) => p.attrs.id))));
  for (const sp of declared) if (!partIds.has(sp.attrs.id)) add('warning', `<score-part id="${sp.attrs.id}"> (${childText(sp, 'part-name') || 'no name'}) is listed in <part-list> but has no music: no <part id="${sp.attrs.id}">.`, sp);

  if (root.name === 'score-partwise') {
    const counts = summary.parts.map((p) => p.measures);
    if (new Set(counts).size > 1) add('warning', `The parts have different numbers of measures (${summary.parts.map((p) => `${p.name || p.id}: ${p.measures}`).join(', ')}). Programs pad the shorter parts with empty measures.`);
    try {
      const result = checkMeasures(text);
      const problems = result.findings.filter((f) => f.severity !== 'info');
      const errs = problems.filter((f) => f.severity === 'error').length;
      if (problems.length) add(errs ? 'error' : 'warning', `${plural(problems.length, 'measure')} ${problems.length === 1 ? 'does' : 'do'} not match the time signature (${plural(errs, 'too long')}, ${plural(problems.length - errs, 'other finding')}). The schema allows this, but programs add rests or move notes. Open the file in the MusicXML measure checker for each measure, voice and difference.`);
      else add('ok', `Every measure in every voice matches its time signature (${plural(result.measuresChecked, 'measure')} checked).`);
    } catch { /* the measure check needs a readable score; schema errors above already explain why not */ }
  }
}
// #endregion

// #region summary
const STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const NOTE_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const pitchName = (midi) => `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
const FIFTHS_MAJOR = ['C♭', 'G♭', 'D♭', 'A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯'];
const FIFTHS_MINOR = ['A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯', 'G♯', 'D♯', 'A♯'];
function keyName(key) {
  const fifths = Number(childText(key, 'fifths'));
  if (!Number.isInteger(fifths) || fifths < -7 || fifths > 7) return null;
  const mode = childText(key, 'mode') ?? 'major';
  return mode === 'minor' ? `${FIFTHS_MINOR[fifths + 7]} minor` : `${FIFTHS_MAJOR[fifths + 7]} ${mode === 'major' ? 'major' : `(${fifths} fifths, ${mode})`}`;
}
function timeName(time) {
  if (child(time, 'senza-misura')) return 'senza misura';
  const beats = children(time, 'beats').map((b) => b.text.trim()), types = children(time, 'beat-type').map((b) => b.text.trim());
  if (time.attrs.symbol === 'common' && beats[0] === '4' && types[0] === '4') return '4/4 (C)';
  if (time.attrs.symbol === 'cut' && beats[0] === '2' && types[0] === '2') return '2/2 (¢)';
  return beats.map((b, i) => `${b}/${types[i] ?? '?'}`).join(' + ');
}

/** What the file contains: title, creator, software, parts with instruments, measures, notes and range, keys, times, tempos. */
export function summarize(root, text = '') {
  const work = child(root, 'work'), id = child(root, 'identification'), enc = child(id, 'encoding');
  const creators = children(id, 'creator').map((c) => ({ type: c.attrs.type ?? '', name: c.text.trim() })).filter((c) => c.name);
  const partwise = root.name === 'score-partwise';
  const partEls = partwise ? children(root, 'part') : [];
  const scoreParts = new Map(children(child(root, 'part-list'), 'score-part').map((sp) => [sp.attrs.id, sp]));
  // For timewise scores, gather each part's measures across <measure> elements.
  const measuresOf = (pid) => (partwise ? children(partEls.find((p) => p.attrs.id === pid), 'measure') : children(root, 'measure').map((m) => children(m, 'part').find((p) => p.attrs.id === pid)).filter(Boolean));
  const ids = partwise ? partEls.map((p) => p.attrs.id) : [...new Set(children(root, 'measure').flatMap((m) => children(m, 'part').map((p) => p.attrs.id)))];
  const keys = [], times = [], tempos = [];
  const seen = (list, value, measure) => { if (value && list.at(-1)?.value !== value) list.push({ value, measure }); };
  let notes = 0, rests = 0, divisions = new Set();
  const parts = ids.map((pid) => {
    const sp = scoreParts.get(pid);
    const instruments = children(sp, 'score-instrument').map((si) => childText(si, 'instrument-name')).filter(Boolean);
    const midi = children(sp, 'midi-instrument').map((mi) => ({ channel: childText(mi, 'midi-channel'), program: childText(mi, 'midi-program'), unpitched: childText(mi, 'midi-unpitched') }));
    let lo = Infinity, hi = -Infinity, count = 0, staves = 1, transpose = null, partKeys = [], partTimes = [];
    const measures = measuresOf(pid);
    for (const m of measures) {
      const number = m.attrs.number ?? '';
      for (const n of m.children) {
        if (n.name === 'attributes') {
          const d = childText(n, 'divisions'); if (d) divisions.add(d);
          const st = Number(childText(n, 'staves')); if (st > staves) staves = st;
          const tr = child(n, 'transpose'); if (tr && transpose === null) transpose = Number(childText(tr, 'chromatic') ?? 0) + 12 * Number(childText(tr, 'octave-change') ?? 0);
          for (const k of children(n, 'key')) seen(partKeys, keyName(k), number);
          for (const t of children(n, 'time')) seen(partTimes, timeName(t), number);
        } else if (n.name === 'note') {
          if (child(n, 'rest')) { rests++; continue; }
          count++;
          const p = child(n, 'pitch');
          if (p) {
            const midi = (Number(childText(p, 'octave')) + 1) * 12 + (STEPS[childText(p, 'step')] ?? NaN) + Number(childText(p, 'alter') ?? 0);
            if (Number.isFinite(midi)) { lo = Math.min(lo, midi); hi = Math.max(hi, midi); }
          }
        } else if (n.name === 'direction' || n.name === 'sound') {
          const sound = n.name === 'sound' ? n : child(n, 'sound');
          const tempo = sound?.attrs.tempo; if (tempo) seen(tempos, Number.isFinite(Number(tempo)) ? `${Math.round(Number(tempo) * 100) / 100} BPM` : `"${tempo}" (not a number)`, number);
        }
      }
    }
    notes += count;
    if (!keys.length) for (const k of partKeys) keys.push(k);
    if (!times.length) for (const t of partTimes) times.push(t);
    return {
      id: pid, name: childText(sp, 'part-name') ?? '', abbreviation: childText(sp, 'part-abbreviation') ?? '', instruments, midi,
      measures: measures.length, notes: count, staves, transpose, range: count && lo <= hi ? `${pitchName(lo)}–${pitchName(hi)}` : null,
    };
  });
  return {
    root: root.name, version: root.attrs.version ?? null,
    doctype: /<!DOCTYPE\s+([\w-]+)\s+PUBLIC\s+"([^"]+)"/.exec(text)?.[2] ?? null,
    title: childText(work, 'work-title') || childText(root, 'movement-title') || '',
    movement: childText(root, 'movement-title') && childText(work, 'work-title') ? childText(root, 'movement-title') : '',
    creators, rights: children(id, 'rights').map((r) => r.text.trim()).filter(Boolean),
    software: children(enc, 'software').map((s) => s.text.trim()).filter(Boolean), encodingDate: childText(enc, 'encoding-date') ?? '',
    parts, measures: Math.max(0, ...parts.map((p) => p.measures)), notes, rests,
    divisions: [...divisions], keys, times, tempos,
  };
}
// #endregion

/** Reads and validates a file in one step. */
export async function validateFile(input, inflate) {
  const read = await readScoreFile(input, inflate);
  const encoding = read.problems.filter((p) => p.area !== 'container');
  const fatal = encoding.find((p) => p.severity === 'error');
  // Like XML parsers, stop at bytes that are not text in the file's encoding: everything after them is guesswork.
  if (fatal) return { wellFormed: false, valid: false, root: null, version: null, errors: [{ line: fatal.line ?? null, column: fatal.column ?? null, path: '', message: fatal.message }], truncated: 0, checks: read.problems.filter((p) => p.area === 'container'), summary: null, kind: read.kind, path: read.path };
  const result = validateMusicXml(read.text, { containerProblems: read.problems.filter((p) => p.area === 'container') });
  result.checks.unshift(...encoding);
  return { ...result, kind: read.kind, path: read.path };
}
