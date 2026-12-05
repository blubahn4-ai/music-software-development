// A small, strict-enough XML reader for MusicXML. No DOM: runs in browsers and in Node tests.
// Handles the prolog, DOCTYPE (skipped, never fetched), comments, CDATA, processing instructions,
// attributes and the predefined and numeric entities. It does not validate and ignores namespaces.

export class XmlError extends Error {
  constructor(message, offset) {
    super(offset === undefined ? message : `${message} (at character ${offset})`);
    this.name = 'XmlError';
    this.offset = offset;
  }
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code <= 0x10ffff ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e] ?? m; // unknown named entities (declared in a DTD) are kept as written
  });
}

// Characters XML 1.0 never allows, even as &#...; references.
const BAD_CHAR = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/;
const xmlChar = (code) => code === 0x9 || code === 0xa || code === 0xd || (code >= 0x20 && code <= 0xd7ff) || (code >= 0xe000 && code <= 0xfffd) || (code >= 0x10000 && code <= 0x10ffff);

/** Strict mode: the well-formedness rules that the lenient reader lets through. Throws XmlError at the first problem. */
function strictText(s, from, to, declared) {
  for (let i = s.indexOf('&', from); i !== -1 && i < to; i = s.indexOf('&', i + 1)) {
    const m = /^&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z_][\w.-]*);/.exec(s.slice(i, i + 40));
    if (!m) throw new XmlError('A bare & is not allowed in XML; write it as &amp;', i);
    if (m[1][0] === '#') {
      const code = m[1][1] === 'x' ? parseInt(m[1].slice(2), 16) : parseInt(m[1].slice(1), 10);
      if (!xmlChar(code)) throw new XmlError(`&${m[1]}; refers to a character that XML does not allow`, i);
    } else if (!(m[1] in ENTITIES) && !declared.has(m[1])) {
      // With an external DTD the entity may be defined there (old MusicXML DTDs defined named characters), which
      // makes it a validity problem rather than a well-formedness error; strict mode records it instead.
      if (!declared.external) throw new XmlError(`The entity &${m[1]}; is not defined`, i);
      declared.undefined.push({ name: m[1], offset: i });
    }
  }
  const bad = BAD_CHAR.exec(s.slice(from, to));
  if (bad) throw new XmlError(`Control character U+${bad[0].charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')} is not allowed in XML`, from + bad.index);
}

/**
 * Parses XML text into { name, attrs, children: [element], text, offset } elements (offset: where the start tag
 * begins); returns the root element. With { strict: true } it also rejects bare ampersands, undefined entities,
 * forbidden control characters, duplicate attributes, "<" inside attribute values and text outside the root element.
 */
export function parseXml(source, { strict = false } = {}) {
  const s = String(source).replace(/^﻿/, '');
  const declared = Object.assign(new Set(), { external: false, undefined: [] });
  const root = { name: '#document', attrs: {}, children: [], text: '' };
  const stack = [root];
  let i = 0;
  const top = () => stack[stack.length - 1];
  while (i < s.length) {
    const lt = s.indexOf('<', i);
    const textEnd = lt === -1 ? s.length : lt;
    if (textEnd > i) {
      if (strict) {
        strictText(s, i, textEnd, declared);
        if (top() === root && s.slice(i, textEnd).trim()) throw new XmlError('Text is not allowed outside the root element', i + s.slice(i, textEnd).search(/\S/));
      }
      top().text += decodeEntities(s.slice(i, textEnd));
    }
    if (lt === -1) break;
    if (s.startsWith('<!--', lt)) {
      const end = s.indexOf('-->', lt + 4);
      if (end === -1) throw new XmlError('Unclosed comment', lt);
      i = end + 3;
    } else if (s.startsWith('<![CDATA[', lt)) {
      const end = s.indexOf(']]>', lt + 9);
      if (end === -1) throw new XmlError('Unclosed CDATA section', lt);
      top().text += s.slice(lt + 9, end);
      i = end + 3;
    } else if (s.startsWith('<?', lt)) {
      const end = s.indexOf('?>', lt + 2);
      if (end === -1) throw new XmlError('Unclosed processing instruction', lt);
      i = end + 2;
    } else if (s.startsWith('<!', lt)) {
      // DOCTYPE, possibly with an internal subset in [ ... ]. Skipped; external DTDs are never loaded.
      let j = lt + 2, depth = 0;
      for (; j < s.length; j++) {
        if (s[j] === '[') depth++;
        else if (s[j] === ']') depth--;
        else if (s[j] === '>' && depth <= 0) break;
      }
      if (j >= s.length) throw new XmlError('Unclosed declaration', lt);
      for (const m of s.slice(lt, j).matchAll(/<!ENTITY\s+([A-Za-z_][\w.-]*)/g)) declared.add(m[1]);
      if (/^<!DOCTYPE\s+[^\s[>]+\s+(PUBLIC|SYSTEM)\b/.test(s.slice(lt, j))) declared.external = true;
      i = j + 1;
    } else if (s[lt + 1] === '/') {
      const end = s.indexOf('>', lt);
      if (end === -1) throw new XmlError('Unclosed end tag', lt);
      const name = s.slice(lt + 2, end).trim();
      const open = stack.pop();
      if (!open || open === root || open.name !== name) throw new XmlError(`End tag </${name}> does not match <${open?.name ?? ''}>`, lt);
      i = end + 1;
    } else {
      const re = /<([A-Za-z_:][\w.:-]*)((?:\s+[A-Za-z_:][\w.:-]*\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/y;
      re.lastIndex = lt;
      const m = re.exec(s);
      if (!m) throw new XmlError('Malformed start tag', lt);
      const attrs = {};
      for (const a of m[2].matchAll(/([A-Za-z_:][\w.:-]*)\s*=\s*("([^"]*)"|'([^']*)')/g)) {
        if (strict) {
          const at = lt + m[1].length + 1 + a.index;
          if (a[1] in attrs) throw new XmlError(`Attribute ${a[1]} appears twice on <${m[1]}>`, at);
          const value = a[3] ?? a[4];
          if (value.includes('<')) throw new XmlError(`A < is not allowed inside the value of attribute ${a[1]}; write it as &lt;`, at);
          const vStart = at + a[0].indexOf(a[2]) + 1;
          strictText(s, vStart, vStart + value.length, declared);
        }
        attrs[a[1]] = decodeEntities(a[3] ?? a[4]);
      }
      if (strict && top() === root && root.children.length) throw new XmlError(`A second root element <${m[1]}> was found; an XML file has exactly one`, lt);
      const el = { name: m[1], attrs, children: [], text: '', offset: lt };
      top().children.push(el);
      if (!m[3]) stack.push(el);
      i = re.lastIndex;
    }
  }
  if (stack.length > 1) throw new XmlError(`Element <${top().name}> is never closed`);
  const elements = root.children;
  if (strict && elements.length === 1) Object.defineProperty(elements[0], 'undefinedEntities', { value: declared.undefined });
  if (elements.length !== 1) throw new XmlError(elements.length ? 'More than one root element' : 'No root element found');
  return elements[0];
}

/** First child element with this name, or undefined. */
export const child = (el, name) => el?.children.find((c) => c.name === name);
/** All child elements with this name. */
export const children = (el, name) => (el ? el.children.filter((c) => c.name === name) : []);
/** Trimmed text of a child element, or undefined. */
export const childText = (el, name) => child(el, name)?.text.trim();
