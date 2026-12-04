// Live demo for /web-audio-synthesizer/: the tutorial's synth, played from the on-screen keys, the computer keyboard or Web MIDI.
import { createSynth, handleMidi } from '../examples/poly-synth.mjs';
import { getMidiAccess, explainMidiError, watchInputs } from '../examples/web-midi-monitor.mjs';

const root = document.querySelector('#synth-demo');
if (root) {
  const $ = (id) => root.querySelector('#' + id);
  const status = $('synth-status');
  const keys = [...root.querySelectorAll('.piano button')];
  const KEYMAP = 'awsedftgyhujkolp;'; // A = C4 … ; = E5, the usual DAW "musical typing" layout
  let audio = null, synth = null, octave = 0;

  async function ready() {
    audio ??= new AudioContext();
    await audio.resume();
    synth ??= createSynth(audio, readSettings());
    return synth;
  }
  function readSettings() {
    return {
      wave: $('s-wave').value, cutoff: Number($('s-cutoff').value), attack: Number($('s-attack').value) / 1000,
      decay: Number($('s-decay').value) / 1000, sustain: Number($('s-sustain').value) / 100, release: Number($('s-release').value) / 1000,
    };
  }
  for (const id of ['s-wave', 's-cutoff', 's-attack', 's-decay', 's-sustain', 's-release']) {
    $(id).addEventListener('input', () => {
      if (synth) Object.assign(synth.settings, readSettings());
      const out = root.querySelector(`output[for="${id}"]`);
      if (out) out.textContent = $(id).value;
    });
  }
  const light = (note, on) => { const key = keys.find((k) => Number(k.dataset.note) === note); if (key) key.classList.toggle('on', on); };
  const held = new Set(); // keys down right now; a key released before audio starts must not sound
  async function press(note, velocity = 100) {
    held.add(note); light(note, true);
    const first = !synth;
    const s = await ready();
    if (first) status.textContent = 'Sound is on. Play the keys, or turn on computer-keyboard playing.';
    if (held.has(note)) s.noteOn(note, velocity);
  }
  function lift(note) { held.delete(note); synth?.noteOff(note); light(note, false); }

  for (const k of keys) {
    const note = Number(k.dataset.note);
    k.addEventListener('pointerdown', (e) => { e.preventDefault(); k.setPointerCapture?.(e.pointerId); press(note); });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) k.addEventListener(type, () => lift(note));
    k.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); press(note); } });
    k.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') lift(note); });
  }
  const typing = () => $('s-typing').checked;
  document.addEventListener('keydown', (e) => {
    if (!typing() || e.repeat || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (e.key === 'z') { octave = Math.max(-2, octave - 1); status.textContent = `Octave ${4 + octave}`; return; }
    if (e.key === 'x') { octave = Math.min(2, octave + 1); status.textContent = `Octave ${4 + octave}`; return; }
    const i = KEYMAP.indexOf(e.key.toLowerCase());
    if (i >= 0) { e.preventDefault(); press(60 + i + octave * 12); }
  });
  document.addEventListener('keyup', (e) => {
    const i = KEYMAP.indexOf(e.key.toLowerCase());
    if (i >= 0) lift(60 + i + octave * 12);
  });
  $('s-panic').addEventListener('click', () => { synth?.allNotesOff(); for (const k of keys) k.classList.remove('on'); });
  $('s-midi').addEventListener('click', async () => {
    try {
      const access = await getMidiAccess();
      await ready();
      watchInputs(access, (data) => {
        handleMidi(synth, data);
        const type = data[0] & 0xf0;
        if (type === 0x90 || type === 0x80) light(data[1], type === 0x90 && data[2] > 0);
      });
      const count = access.inputs.size;
      status.textContent = count ? `Listening to ${count} MIDI input${count === 1 ? '' : 's'} (and any you plug in). Play your keyboard.` : 'MIDI is on, but no input is connected yet. Plug in a keyboard; it is picked up automatically.';
    } catch (error) { status.textContent = explainMidiError(error); }
  });
}
