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

/** Parses XML text into { name, attrs, children: [element], text } elements; returns the root element. */
export function parseXml(source) {
  const s = String(source).replace(/^﻿/, '');
  const root = { name: '#document', attrs: {}, children: [], text: '' };
  const stack = [root];
  let i = 0;
  const top = () => stack[stack.length - 1];
  while (i < s.length) {
    const lt = s.indexOf('<', i);
    const textEnd = lt === -1 ? s.length : lt;
    if (textEnd > i) top().text += decodeEntities(s.slice(i, textEnd));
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
      for (const a of m[2].matchAll(/([A-Za-z_:][\w.:-]*)\s*=\s*("([^"]*)"|'([^']*)')/g)) attrs[a[1]] = decodeEntities(a[3] ?? a[4]);
      const el = { name: m[1], attrs, children: [], text: '' };
      top().children.push(el);
      if (!m[3]) stack.push(el);
      i = re.lastIndex;
    }
  }
  if (stack.length > 1) throw new XmlError(`Element <${top().name}> is never closed`);
  const elements = root.children;
  if (elements.length !== 1) throw new XmlError(elements.length ? 'More than one root element' : 'No root element found');
  return elements[0];
}

/** First child element with this name, or undefined. */
export const child = (el, name) => el?.children.find((c) => c.name === name);
/** All child elements with this name. */
export const children = (el, name) => (el ? el.children.filter((c) => c.name === name) : []);
/** Trimmed text of a child element, or undefined. */
export const childText = (el, name) => child(el, name)?.text.trim();
