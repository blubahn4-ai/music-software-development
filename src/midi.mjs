export function noteInfo(note) {
  if (!Number.isInteger(note) || note < 0 || note > 127) throw new RangeError('Use a MIDI note from 0 to 127.');
  const names = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  return { name: names[note % 12] + (Math.floor(note / 12) - 1), hz: 440 * 2 ** ((note - 69) / 12) };
}

export function makeMidi(steps, bpm) {
  if (steps.length !== 16 || !Number.isInteger(bpm) || bpm < 40 || bpm > 240) throw new RangeError('Use 16 steps and 40–240 BPM.');
  const tempo = Math.round(60_000_000 / bpm);
  const track = [0, 255, 81, 3, tempo >> 16, (tempo >> 8) & 255, tempo & 255];
  function event(delta, ...bytes) {
    if (delta >= 128) track.push((delta >> 7) | 128);
    track.push(delta & 127, ...bytes);
  }
  let delay = 0;
  for (const note of steps) {
    if (note === null) {
      delay += 120;
      continue;
    }
    noteInfo(note);
    event(delay, 144, note, 90);
    event(90, 128, note, 0);
    delay = 30;
  }
  event(delay, 255, 47, 0);
  const length = track.length;
  return Uint8Array.from([
    77, 84, 104, 100, 0, 0, 0, 6, 0, 0, 0, 1, 1, 224,
    77, 84, 114, 107, 0, 0, length >> 8, length & 255, ...track,
  ]);
}
