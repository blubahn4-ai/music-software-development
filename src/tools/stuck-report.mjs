// The stuck-note check shared by the MIDI file analyzer, the stuck note fixer and their tests.

/**
 * Stuck-note check. Separates the three usual causes of notes that hang:
 *   missing  – a Note On whose Note Off never arrives (velocity 0 counts as Note Off);
 *   repeated – a Note On for a key that is already sounding on that channel, which many synths treat as one note;
 *   pedal    – sustain (CC 64) still down (value 64 or more) at the end of the file.
 * Each entry has track (1-based), channel (1-based), note, tick. Events are read in time order across all tracks.
 */
export function stuckNoteReport(smf) {
  const events = smf.tracks
    .flatMap((t, track) => t.events.filter((e) => e.kind === 'channel').map((e, i) => ({ e, track, i })))
    .sort((a, b) => a.e.tick - b.e.tick || a.track - b.track || a.i - b.i);
  const open = new Map();
  const pedal = new Map();
  const missing = [];
  const repeated = [];
  for (const { e, track } of events) {
    const key = e.channel * 128 + e.note;
    if (e.type === 'noteOn' && e.velocity > 0) {
      const list = open.get(key) ?? [];
      if (list.length) repeated.push({ track: track + 1, channel: e.channel + 1, note: e.note, tick: e.tick });
      list.push({ track, tick: e.tick });
      open.set(key, list);
    } else if (e.type === 'noteOn' || e.type === 'noteOff') {
      open.get(key)?.shift();
    } else if (e.type === 'controlChange' && e.controller === 64) {
      pedal.set(e.channel, { down: e.value >= 64, tick: e.tick, track });
    }
  }
  for (const [key, list] of open) for (const o of list) missing.push({ track: o.track + 1, channel: (key >> 7) + 1, note: key & 127, tick: o.tick });
  const pedalDown = [...pedal.entries()].filter(([, p]) => p.down).map(([channel, p]) => ({ track: p.track + 1, channel: channel + 1, tick: p.tick }));
  missing.sort((a, b) => a.tick - b.tick);
  return { missing, repeated, pedal: pedalDown, ok: !missing.length && !repeated.length && !pedalDown.length };
}
