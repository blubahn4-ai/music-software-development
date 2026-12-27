// Compare two MIDI files. No DOM: runs in browsers and in Node tests.
// Notes are matched by channel and key: each note in file A is paired with the nearest unpaired note of the same
// channel and key in file B within a search window. Paired notes are compared for timing, length and velocity;
// unpaired notes are reported as removed (only in A) or added (only in B). Positions are compared in beats when
// both files count ticks per quarter note (so a different PPQ or tempo does not make every note "different"),
// otherwise in seconds. Tempo, time and key signatures, programs, controllers and the header are compared as well.
import { parseSmf, tempoMap, extractNotes, noteName, GM_PROGRAMS } from '../lib/smf.mjs';
import { timeSignatures, makeBarCounter, formatPosition } from './midi-file-common.mjs';

export const DEFAULTS = { beats: { tolerance: 1 / 32, window: 1 }, seconds: { tolerance: 0.015, window: 0.5 } };
const EPS = 1e-9;
const r = (n, d = 3) => Math.round(n * 10 ** d) / 10 ** d;
/** "1 beat", "0.5 beats", "0.25 s". */
const amount = (n, unit) => (unit === 's' ? `${r(n)} s` : `${r(n)} beat${r(n) === 1 ? '' : 's'}`);

/** Everything the comparison needs from one file. */
function describe(bytes, basis) {
  const smf = parseSmf(bytes);
  const map = tempoMap(smf);
  const ppq = smf.division.type === 'ppq' ? smf.division.ticksPerQuarter : null;
  const pos = (tick) => (basis === 'beats' ? tick / ppq : map.ticksToSeconds(tick));
  const bar = ppq ? makeBarCounter(timeSignatures(smf), ppq) : null;
  const notes = extractNotes(smf, map).map((n) => ({
    channel: n.channel, pitch: n.pitch, velocity: n.velocity, startTick: n.startTick,
    start: pos(n.startTick), length: pos(n.endTick) - pos(n.startTick),
    where: bar ? formatPosition(bar(n.startTick)) : `${r(map.ticksToSeconds(n.startTick))} s`,
  }));
  const metas = smf.tracks.flatMap((t) => t.events.filter((e) => e.kind === 'meta'));
  const channel = smf.tracks.flatMap((t) => t.events.filter((e) => e.kind === 'channel'));
  const controllers = new Map();
  const programs = new Map();
  let bends = 0;
  for (const e of channel) {
    if (e.type === 'controlChange') controllers.set(`${e.channel}:${e.controller}`, (controllers.get(`${e.channel}:${e.controller}`) ?? 0) + 1);
    if (e.type === 'programChange') { if (!programs.has(e.channel)) programs.set(e.channel, []); programs.get(e.channel).push(e.program); }
    if (e.type === 'pitchBend') bends++;
  }
  const lastTick = Math.max(0, ...smf.tracks.map((t) => t.events.at(-1)?.tick ?? 0));
  return {
    smf, notes, controllers, programs, bends,
    header: { format: smf.format, tracks: smf.tracks.length, division: ppq ? `${ppq} PPQ` : `SMPTE ${smf.division.framesPerSecond} fps × ${smf.division.ticksPerFrame}` },
    tempos: metas.filter((e) => e.metaType === 0x51 && e.bpm).sort((a, b) => a.tick - b.tick).map((e) => ({ at: r(pos(e.tick)), bpm: r(e.bpm, 2) })),
    timeSigs: metas.filter((e) => e.metaType === 0x58 && e.numerator).sort((a, b) => a.tick - b.tick).map((e) => ({ at: r(pos(e.tick)), text: `${e.numerator}/${e.denominator}` })),
    keySigs: metas.filter((e) => e.metaType === 0x59 && e.key).sort((a, b) => a.tick - b.tick).map((e) => ({ at: r(pos(e.tick)), text: e.key })),
    trackNames: smf.tracks.map((t) => t.events.find((e) => e.metaType === 0x03)?.text?.trim() ?? ''),
    durationSeconds: map.ticksToSeconds(lastTick),
    sysex: smf.tracks.reduce((n, t) => n + t.events.filter((e) => e.kind === 'sysex').length, 0),
  };
}

// #region match
/** Pairs notes of the same channel and key, nearest start first, within `window`. */
export function matchNotes(aNotes, bNotes, window) {
  const byKey = new Map();
  bNotes.forEach((n, i) => {
    const key = n.channel * 128 + n.pitch;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(i);
  });
  const used = new Set();
  for (const list of byKey.values()) list.sort((x, y) => bNotes[x].start - bNotes[y].start);
  const pairs = [];
  const removed = [];
  aNotes.forEach((a) => {
    let best = -1, bestGap = Infinity;
    const list = byKey.get(a.channel * 128 + a.pitch) ?? [];
    // Only candidates inside the window are looked at: long files repeat the same key thousands of times.
    let first = 0;
    for (let hi = list.length; first < hi; ) {
      const mid = (first + hi) >> 1;
      if (bNotes[list[mid]].start < a.start - window - EPS) first = mid + 1; else hi = mid;
    }
    for (let c = first; c < list.length; c++) {
      const i = list[c];
      if (bNotes[i].start > a.start + window + EPS) break;
      if (used.has(i)) continue;
      const gap = Math.abs(bNotes[i].start - a.start);
      if (gap <= window + EPS && gap < bestGap) { best = i; bestGap = gap; }
    }
    if (best === -1) removed.push(a);
    else { used.add(best); pairs.push([a, bNotes[best]]); }
  });
  const added = bNotes.filter((_, i) => !used.has(i));
  return { pairs, removed, added };
}
// #endregion match

const sameList = (x, y) => JSON.stringify(x) === JSON.stringify(y);
const listText = (list, unit) => (list.length ? list.map((t) => `${t.bpm ?? t.text} at ${t.at} ${unit}`).join(', ') : 'none');

/**
 * Compares two files. options: { basis: 'auto' | 'beats' | 'seconds', tolerance, window }.
 * Returns { basis, unit, identical, a, b, notes: { a, b, matched, identical, changed, added, removed },
 *           differences: [...], metadata: [...], controllers: [...] }.
 */
export function compareMidi(aBytes, bBytes, options = {}) {
  const probeA = parseSmf(aBytes), probeB = parseSmf(bBytes);
  const bothPpq = probeA.division.type === 'ppq' && probeB.division.type === 'ppq';
  let basis = options.basis ?? 'auto';
  if (basis === 'auto') basis = bothPpq ? 'beats' : 'seconds';
  if (basis === 'beats' && !bothPpq) throw new RangeError('One file uses SMPTE time, which has no beats; compare in seconds instead.');
  const unit = basis === 'beats' ? 'beats' : 's';
  const tolerance = options.tolerance ?? DEFAULTS[basis].tolerance;
  const window = Math.max(options.window ?? DEFAULTS[basis].window, tolerance);
  const A = describe(aBytes, basis), B = describe(bBytes, basis);

  const { pairs, removed, added } = matchNotes(A.notes, B.notes, window);
  const differences = [];
  let identical = 0;
  const label = (n) => `${noteName(n.pitch)} (${n.pitch})`;
  for (const [a, b] of pairs) {
    const shift = b.start - a.start, stretch = b.length - a.length, vel = b.velocity - a.velocity;
    const changes = [];
    if (Math.abs(shift) > tolerance + EPS) changes.push({ kind: 'moved', detail: `${shift > 0 ? 'later' : 'earlier'} by ${amount(Math.abs(shift), unit)}` });
    if (Math.abs(stretch) > tolerance + EPS) changes.push({ kind: 'length', detail: `${stretch > 0 ? 'longer' : 'shorter'} by ${amount(Math.abs(stretch), unit)} (${r(a.length)} → ${r(b.length)})` });
    if (vel !== 0) changes.push({ kind: 'velocity', detail: `velocity ${a.velocity} → ${b.velocity}` });
    if (!changes.length) { identical++; continue; }
    for (const c of changes) differences.push({ ...c, channel: a.channel + 1, note: label(a), pitch: a.pitch, start: a.start, a: a.where, b: b.where });
  }
  for (const n of removed) differences.push({ kind: 'removed', detail: `only in file A (velocity ${n.velocity}, length ${amount(n.length, unit)})`, channel: n.channel + 1, note: label(n), pitch: n.pitch, start: n.start, a: n.where, b: '' });
  for (const n of added) differences.push({ kind: 'added', detail: `only in file B (velocity ${n.velocity}, length ${amount(n.length, unit)})`, channel: n.channel + 1, note: label(n), pitch: n.pitch, start: n.start, a: '', b: n.where });
  differences.sort((x, y) => x.start - y.start || x.channel - y.channel || x.pitch - y.pitch);

  const metadata = [];
  const meta = (what, a, b) => { if (a !== b) metadata.push({ what, a, b }); };
  meta('Format', String(A.header.format), String(B.header.format));
  meta('Tracks', String(A.header.tracks), String(B.header.tracks));
  meta('Time division', A.header.division, B.header.division);
  if (!sameList(A.tempos, B.tempos)) metadata.push({ what: 'Tempo', a: listText(A.tempos, unit), b: listText(B.tempos, unit) });
  if (!sameList(A.timeSigs, B.timeSigs)) metadata.push({ what: 'Time signatures', a: listText(A.timeSigs, unit), b: listText(B.timeSigs, unit) });
  if (!sameList(A.keySigs, B.keySigs)) metadata.push({ what: 'Key signatures', a: listText(A.keySigs, unit), b: listText(B.keySigs, unit) });
  meta('Track names', A.trackNames.join(' | '), B.trackNames.join(' | '));
  meta('Length', `${r(A.durationSeconds, 2)} s`, `${r(B.durationSeconds, 2)} s`);
  meta('System exclusive messages', String(A.sysex), String(B.sysex));
  meta('Pitch bend messages', String(A.bends), String(B.bends));
  for (const ch of [...new Set([...A.programs.keys(), ...B.programs.keys()])].sort((x, y) => x - y)) {
    const p = (list) => (list ? list.map((n) => `${n} ${GM_PROGRAMS[n]}`).join(', ') : 'none');
    meta(`Program changes, channel ${ch + 1}`, p(A.programs.get(ch)), p(B.programs.get(ch)));
  }
  const controllers = [...new Set([...A.controllers.keys(), ...B.controllers.keys()])]
    .map((k) => { const [ch, cc] = k.split(':').map(Number); return { channel: ch + 1, controller: cc, a: A.controllers.get(k) ?? 0, b: B.controllers.get(k) ?? 0 }; })
    .filter((c) => c.a !== c.b)
    .sort((x, y) => x.channel - y.channel || x.controller - y.controller);

  const changed = pairs.length - identical;
  return {
    basis, unit, tolerance, window,
    identical: !differences.length && !metadata.length && !controllers.length,
    a: A.header, b: B.header,
    notes: { a: A.notes.length, b: B.notes.length, matched: pairs.length, identical, changed, added: added.length, removed: removed.length },
    differences, metadata, controllers,
  };
}

/** Differences as CSV (one row per difference). */
export function differencesCsv(result) {
  const q = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const rows = [['change', 'channel', 'note', 'position in A', 'position in B', 'details']];
  for (const d of result.differences) rows.push([d.kind, d.channel, d.note, d.a, d.b, d.detail]);
  for (const m of result.metadata) rows.push(['metadata', '', m.what, m.a, m.b, '']);
  for (const c of result.controllers) rows.push(['controller count', c.channel, `CC ${c.controller}`, c.a, c.b, '']);
  return rows.map((row) => row.map(q).join(',')).join('\n') + '\n';
}
