// MIDI cleanup: remove drums or other channels, adjust velocities and quantize timing. No DOM: runs in browsers
// and in Node tests. Every other event (tempo, controllers, program changes, lyrics, SysEx) is kept, and notes keep
// their pairing: when a note's start moves, its Note Off moves with it, so no note is left hanging.
import { parseSmf, eventBytes, writeSmf, writableFormat } from '../lib/smf.mjs';

export const GRIDS = { '1/4': 1, '1/8': 0.5, '1/8T': 1 / 3, '1/16': 0.25, '1/16T': 1 / 6, '1/32': 0.125 };

// #region velocity
/**
 * New velocity for one note (1–127; never 0, which would turn a Note On into a Note Off).
 * mode: 'keep' | 'scale' (percent) | 'set' (value) | 'compress' (toward `target` by `amount` percent) | 'range' (map 1–127 into min–max).
 */
export function newVelocity(v, { mode = 'keep', percent = 100, value = 100, target = 90, amount = 50, min = 40, max = 110 } = {}) {
  let out = v;
  if (mode === 'scale') out = v * (percent / 100);
  else if (mode === 'set') out = value;
  else if (mode === 'compress') out = v + (target - v) * (amount / 100);
  else if (mode === 'range') out = min + ((v - 1) / 126) * (max - min);
  return Math.max(1, Math.min(127, Math.round(out)));
}
// #endregion velocity

// #region quantize
/** Moves `tick` toward the nearest grid line (grid in ticks) by `strength` (0–1), plus swing on off-beat lines. */
export function quantizeTick(tick, grid, strength = 1, swing = 0) {
  const index = Math.round(tick / grid);
  let line = index * grid;
  if (swing && index % 2 === 1) line += grid * swing; // swing delays every second grid line
  return Math.max(0, Math.round(tick + (line - tick) * strength));
}
// #endregion quantize

/**
 * Cleans a MIDI file. options:
 *   remove: channel numbers (0–15) to delete entirely (9 = General MIDI drums)
 *   velocity: options for newVelocity(); applies to `channels` (default: all kept channels)
 *   quantize: { grid: key of GRIDS, strength 0–100, swing 0–100, ends: 'keep-length' | 'quantize' | 'keep', skipDrums: true }
 * Returns { bytes, report }.
 */
export function cleanMidi(input, { remove = [], velocity = { mode: 'keep' }, quantize = null } = {}) {
  const smf = parseSmf(input);
  if (quantize && smf.division.type !== 'ppq') throw new RangeError('This file uses SMPTE time, which has no beat grid to quantize to.');
  const removeSet = new Set(remove);
  const ppq = smf.division.type === 'ppq' ? smf.division.ticksPerQuarter : null;
  const grid = quantize ? Math.max(1, Math.round(ppq * (GRIDS[quantize.grid] ?? 0.25))) : 0;
  const strength = quantize ? Math.max(0, Math.min(100, quantize.strength ?? 100)) / 100 : 0;
  // 100% swing delays every second grid line by a third of a step: the off-beat lands two thirds of the way
  // through the pair, the triplet shuffle feel.
  const swing = quantize ? (Math.max(0, Math.min(100, quantize.swing ?? 0)) / 100) / 3 : 0;
  const report = { removedEvents: 0, removedNotes: 0, velocityChanged: 0, notesMoved: 0, lengthsChanged: 0, notes: 0 };

  const tracks = smf.tracks.map((track) => {
    // Pair Note On/Off per channel and key (first in, first out), so a note's end can follow its start.
    const open = new Map();
    const out = track.events.map((e, i) => ({ e, i, tick: e.tick, bytes: null, drop: false }));
    for (const item of out) {
      const { e } = item;
      if (e.kind === 'channel' && removeSet.has(e.channel)) {
        item.drop = true;
        report.removedEvents++;
        if (e.type === 'noteOn' && e.velocity > 0) report.removedNotes++;
        continue;
      }
      if (e.kind !== 'channel' || (e.type !== 'noteOn' && e.type !== 'noteOff')) continue;
      const key = e.channel * 128 + e.note;
      if (e.type === 'noteOn' && e.velocity > 0) {
        report.notes++;
        const v = newVelocity(e.velocity, velocity);
        if (v !== e.velocity) { report.velocityChanged++; item.bytes = [e.status, e.note, v]; }
        if (!open.has(key)) open.set(key, []);
        open.get(key).push(item);
      } else {
        const on = open.get(key)?.shift();
        if (on) on.off = item;
      }
    }
    if (quantize) {
      for (const item of out) {
        if (!item.off || item.drop) continue;
        if (quantize.skipDrums !== false && item.e.channel === 9) continue;
        const start = item.e.tick, end = item.off.e.tick;
        const newStart = quantizeTick(start, grid, strength, swing);
        let newEnd = end;
        if ((quantize.ends ?? 'keep-length') === 'keep-length') newEnd = newStart + (end - start);
        else if (quantize.ends === 'quantize') newEnd = Math.max(newStart + Math.max(1, Math.round(grid * strength) || 1), quantizeTick(end, grid, strength, swing));
        newEnd = Math.max(newStart + 1, newEnd);
        if (newStart !== start) report.notesMoved++;
        if (newEnd - newStart !== end - start) report.lengthsChanged++;
        item.tick = newStart;
        item.off.tick = newEnd;
      }
    }
    // Same tick: releases first, so a repeated note is not cut by its own earlier Note Off.
    const isRelease = (e) => e.kind === 'channel' && (e.type === 'noteOff' || (e.type === 'noteOn' && e.velocity === 0));
    return out
      .filter((x) => !x.drop)
      .sort((a, b) => a.tick - b.tick || (isRelease(b.e) - isRelease(a.e)) || a.i - b.i)
      .map((x) => ({ tick: x.tick, bytes: x.bytes ?? eventBytes(x.e) }));
  });
  return { bytes: writeSmf({ format: writableFormat(smf), division: smf.division, tracks }), report };
}

/** Channels present in a file, with note counts, for the options form. */
export function channelSummary(input) {
  const smf = parseSmf(input);
  const map = new Map();
  for (const t of smf.tracks) for (const e of t.events) {
    if (e.kind !== 'channel') continue;
    const c = map.get(e.channel) ?? { channel: e.channel, notes: 0, program: undefined, minVelocity: 127, maxVelocity: 1 };
    if (e.type === 'noteOn' && e.velocity > 0) { c.notes++; c.minVelocity = Math.min(c.minVelocity, e.velocity); c.maxVelocity = Math.max(c.maxVelocity, e.velocity); }
    if (e.type === 'programChange' && c.program === undefined) c.program = e.program;
    map.set(e.channel, c);
  }
  return { format: smf.format, ppq: smf.division.type === 'ppq' ? smf.division.ticksPerQuarter : null, channels: [...map.values()].sort((a, b) => a.channel - b.channel) };
}
