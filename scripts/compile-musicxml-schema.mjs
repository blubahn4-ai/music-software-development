// Compiles the official MusicXML 4.0 XSD (schema/musicxml-4.0/) into the compact model that the browser validator
// uses (src/tools/musicxml-schema-data.mjs). Run after changing the schema files:
//   node scripts/compile-musicxml-schema.mjs
// A test fails if the generated file is out of date.
//
// Model
//   S: simple types   name → { b: base type name, e?: [enumeration], p?: [pattern], min?, max?, minEx?, minLen?, u?: [member types] }
//   C: complex types  name → { a?: { attribute: [type, required ? 1 : 0, fixed?] }, t?: text type, m?: particle, e?: { child: type } }
//   R: root elements  name → type
// Particles: ['s' | 'c', min, max, [particle...]] (sequence or choice) or ['e', min, max, name]; max -1 = unbounded.
// Built-in XSD types are written as 'xs:decimal' and so on. Anonymous types are named '~1', '~2'...
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseXml } from '../src/lib/xml.mjs';

const dir = new URL('../schema/musicxml-4.0/', import.meta.url);
const OUT = new URL('../src/tools/musicxml-schema-data.mjs', import.meta.url);

const read = (name) => parseXml(readFileSync(new URL(name, dir), 'utf8'));
const els = (node, name) => node.children.filter((c) => c.name === name);
const el = (node, name) => node.children.find((c) => c.name === name);
const local = (qname) => qname.replace(/^xs:/, '');

export function compile() {
  const main = read('musicxml.xsd');
  const imports = { xml: read('xml.xsd'), xlink: read('xlink.xsd') };
  const S = {}, C = {}, R = {};
  let anon = 0;
  const named = (kind) => Object.fromEntries(els(main, `xs:${kind}`).map((n) => [n.attrs.name, n]));
  const simpleDefs = named('simpleType'), complexDefs = named('complexType');
  const groups = named('group'), attributeGroups = named('attributeGroup');
  const occurs = (n) => [Number(n.attrs.minOccurs ?? 1), n.attrs.maxOccurs === 'unbounded' ? -1 : Number(n.attrs.maxOccurs ?? 1)];
  const typeName = (t) => (t.startsWith('xs:') ? t : t);

  // #region simple types
  function simple(node, name) {
    name ??= `~${++anon}`;
    if (S[name]) return name;
    const r = el(node, 'xs:restriction'), u = el(node, 'xs:union'), l = el(node, 'xs:list');
    const out = {};
    S[name] = out;
    if (r) {
      out.b = r.attrs.base ? simpleRef(r.attrs.base) : simple(el(r, 'xs:simpleType'));
      for (const f of r.children) {
        const v = f.attrs.value;
        if (f.name === 'xs:enumeration') (out.e ??= []).push(v);
        else if (f.name === 'xs:pattern') (out.p ??= []).push(v);
        else if (f.name === 'xs:minInclusive') out.min = Number(v);
        else if (f.name === 'xs:maxInclusive') out.max = Number(v);
        else if (f.name === 'xs:minExclusive') out.minEx = Number(v);
        else if (f.name === 'xs:minLength') out.minLen = Number(v);
        else if (f.name === 'xs:simpleType' || f.name === 'xs:annotation') continue;
        else throw new Error(`Unsupported facet ${f.name} in simple type ${name}`);
      }
    } else if (u) {
      out.u = [...(u.attrs.memberTypes ?? '').split(/\s+/).filter(Boolean).map(simpleRef), ...els(u, 'xs:simpleType').map((s) => simple(s))];
    } else if (l) {
      throw new Error(`xs:list is not supported (simple type ${name})`);
    } else throw new Error(`Empty simple type ${name}`);
    return name;
  }
  function simpleRef(t) {
    if (t.startsWith('xs:')) return t;
    if (!simpleDefs[t]) throw new Error(`Unknown simple type ${t}`);
    return simple(simpleDefs[t], t);
  }
  // #endregion

  // #region attributes
  function importedAttribute(ref) {
    const [prefix, name] = ref.split(':');
    const def = els(imports[prefix], 'xs:attribute').find((a) => a.attrs.name === name);
    if (!def) throw new Error(`Unknown imported attribute ${ref}`);
    return def.attrs.type ? simpleRef(def.attrs.type) : simple(el(def, 'xs:simpleType'));
  }
  function attributes(node, into) {
    for (const a of node.children) {
      if (a.name === 'xs:attribute') {
        if (a.attrs.use === 'prohibited') continue;
        const key = a.attrs.ref ?? a.attrs.name;
        const type = a.attrs.ref ? importedAttribute(a.attrs.ref) : a.attrs.type ? simpleRef(a.attrs.type) : simple(el(a, 'xs:simpleType'));
        const entry = [type, a.attrs.use === 'required' ? 1 : 0];
        if (a.attrs.fixed !== undefined) entry.push(a.attrs.fixed);
        into[key] = entry;
      } else if (a.name === 'xs:attributeGroup') {
        const g = attributeGroups[a.attrs.ref];
        if (!g) throw new Error(`Unknown attribute group ${a.attrs.ref}`);
        attributes(g, into);
      } else if (a.name === 'xs:anyAttribute') throw new Error('xs:anyAttribute is not supported');
    }
    return into;
  }
  // #endregion

  // #region particles
  function particle(n, elements) {
    const [min, max] = occurs(n);
    if (n.name === 'xs:element') {
      if (n.attrs.ref) throw new Error(`Element references are not supported (${n.attrs.ref})`);
      const t = n.attrs.type ? typeRef(n.attrs.type) : el(n, 'xs:complexType') ? complex(el(n, 'xs:complexType')) : el(n, 'xs:simpleType') ? simple(el(n, 'xs:simpleType')) : 'xs:anyType';
      if (elements[n.attrs.name] && elements[n.attrs.name] !== t) throw new Error(`Element ${n.attrs.name} declared with two types`);
      elements[n.attrs.name] = t;
      return ['e', min, max, n.attrs.name];
    }
    if (n.name === 'xs:group') {
      const g = groups[n.attrs.ref];
      if (!g) throw new Error(`Unknown group ${n.attrs.ref}`);
      const inner = g.children.find((c) => c.name === 'xs:sequence' || c.name === 'xs:choice');
      const p = particle(inner, elements);
      // The group's own occurrence applies around its sequence or choice.
      return min === 1 && max === 1 ? p : ['s', min, max, [p]];
    }
    if (n.name === 'xs:sequence' || n.name === 'xs:choice') {
      const items = n.children.filter((c) => ['xs:element', 'xs:group', 'xs:sequence', 'xs:choice', 'xs:any'].includes(c.name)).map((c) => {
        if (c.name === 'xs:any') throw new Error('xs:any is not supported');
        return particle(c, elements);
      });
      return [n.name === 'xs:sequence' ? 's' : 'c', min, max, items];
    }
    throw new Error(`Unsupported particle ${n.name}`);
  }
  const contentNode = (n) => n.children.find((c) => ['xs:sequence', 'xs:choice', 'xs:group'].includes(c.name));
  // #endregion

  // #region complex types
  function complex(node, name) {
    name ??= `~${++anon}`;
    if (C[name]) return name;
    const out = {};
    C[name] = out;
    const attrs = {}, elements = {};
    const sc = el(node, 'xs:simpleContent'), cc = el(node, 'xs:complexContent');
    if (node.attrs.mixed === 'true') throw new Error(`Mixed content is not supported (${name})`);
    if (sc) {
      const ext = el(sc, 'xs:extension');
      if (!ext) throw new Error(`Only simpleContent extensions are supported (${name})`);
      const base = ext.attrs.base;
      if (complexDefs[base]) {
        const b = C[complex(complexDefs[base], base)];
        if (!b.t) throw new Error(`simpleContent base ${base} has no text type`);
        out.t = b.t;
        Object.assign(attrs, b.a);
      } else out.t = simpleRef(base);
      attributes(ext, attrs);
    } else if (cc) {
      const ext = el(cc, 'xs:extension');
      if (!ext) throw new Error(`Only complexContent extensions are supported (${name})`);
      const b = C[complex(complexDefs[ext.attrs.base], ext.attrs.base)];
      Object.assign(attrs, b.a);
      Object.assign(elements, b.e);
      const own = contentNode(ext);
      const mine = own ? particle(own, elements) : null;
      if (b.m && mine) out.m = ['s', 1, 1, [b.m, mine]];
      else if (b.m || mine) out.m = b.m ?? mine;
      if (b.t) out.t = b.t;
      attributes(ext, attrs);
    } else {
      const c = contentNode(node);
      if (c) out.m = particle(c, elements);
      attributes(node, attrs);
    }
    if (Object.keys(attrs).length) out.a = attrs;
    if (Object.keys(elements).length) out.e = elements;
    return name;
  }
  function typeRef(t) {
    if (t.startsWith('xs:')) return t;
    if (complexDefs[t]) return complex(complexDefs[t], t);
    if (simpleDefs[t]) return simple(simpleDefs[t], t);
    throw new Error(`Unknown type ${t}`);
  }
  // #endregion

  for (const e of els(main, 'xs:element')) R[e.attrs.name] = complex(el(e, 'xs:complexType'));
  // Compile every named type too, so the model is complete even for types only reached through extension.
  for (const n of Object.keys(complexDefs)) complex(complexDefs[n], n);
  for (const n of Object.keys(simpleDefs)) simple(simpleDefs[n], n);
  const version = (main.children.find((c) => c.name === 'xs:annotation')?.children[0]?.text.match(/Version ([\d.]+)/) ?? [])[1];
  return { version, R, C, S };
}

export function source(model = compile()) {
  return `// Generated by scripts/compile-musicxml-schema.mjs from the MusicXML ${model.version} XSD in schema/musicxml-4.0/. Do not edit.
// MusicXML schema copyright © 2004-2021 the Contributors to the MusicXML Specification, published by the W3C Music
// Notation Community Group under the W3C Community Final Specification Agreement (https://www.w3.org/community/about/agreements/final/).
export default ${JSON.stringify(model)};
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const text = source();
  writeFileSync(OUT, text);
  console.log(`Wrote ${fileURLToPath(OUT)} (${(text.length / 1024).toFixed(1)} KB)`);
}
