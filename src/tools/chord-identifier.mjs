// Chord identifier: type notes or click the keyboard, get chord names with inversions; hear the notes.
import { identify, parseNotes } from './chord-id-core.mjs';
import { createSynth } from '../examples/poly-synth.mjs';

const root = document.querySelector('#chord-id-tool');
if (root) {
  const input = root.querySelector('#cid-input');
  const list = root.querySelector('#cid-results');
  const status = root.querySelector('#cid-status');
  const keys = [...root.querySelectorAll('.piano button')];
  const SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  let audio = null, synth = null, current = [];

  function render(fromKeys = false) {
    let notes;
    try { notes = parseNotes(input.value); input.setAttribute('aria-invalid', 'false'); }
    catch (e) { input.setAttribute('aria-invalid', 'true'); status.textContent = e.message; list.replaceChildren(); return; }
    current = notes;
    if (!fromKeys) {
      const midis = new Set(notes.map((n) => n.midi).filter((m) => m !== null));
      const pcs = new Set(notes.filter((n) => n.midi === null).map((n) => n.pc));
      for (const k of keys) { const m = Number(k.dataset.note); k.setAttribute('aria-pressed', String(midis.has(m) || (pcs.has(m % 12) && m >= 60 && m < 72))); }
    }
    const results = identify(notes);
    if (!notes.length) { status.textContent = 'Enter at least two notes, or click keys.'; list.replaceChildren(); return; }
    status.textContent = results.length ? `${results.length} possible name${results.length === 1 ? '' : 's'}, most likely first.` : 'No common chord matches these notes. Try removing a note, or check the spelling.';
    list.replaceChildren(...results.slice(0, 8).map((r) => {
      const li = document.createElement('li');
      const name = document.createElement('strong'); name.textContent = r.symbol;
      li.append(name, ` — ${r.name}, ${r.inversion}. Tones: ${r.tones.join(' ')}` + (r.exact ? '' : ` (the ${r.missing.join(', ')} is left out, which is common)`));
      return li;
    }));
  }
  function fromKeyboard() {
    const pressed = keys.filter((k) => k.getAttribute('aria-pressed') === 'true').map((k) => Number(k.dataset.note));
    input.value = pressed.map((m) => SHARP[m % 12].replace('♯', '#') + (Math.floor(m / 12) - 1)).join(' ');
    render(true);
  }
  for (const k of keys) k.addEventListener('click', () => { k.setAttribute('aria-pressed', String(k.getAttribute('aria-pressed') !== 'true')); fromKeyboard(); });
  input.addEventListener('input', () => render());
  root.querySelector('#cid-play').addEventListener('click', async () => {
    audio ??= new AudioContext();
    await audio.resume();
    synth ??= createSynth(audio, { wave: 'triangle', release: 0.6, volume: 0.2 });
    const midis = current.map((n, i) => n.midi ?? 60 + n.pc + (i && n.pc <= current[0].pc ? 12 : 0));
    const t = audio.currentTime + 0.02;
    midis.forEach((m) => synth.noteOn(m, 90, t));
    midis.forEach((m) => synth.noteOff(m, t + 1.2));
  });
  root.querySelector('#cid-clear').addEventListener('click', () => { input.value = ''; for (const k of keys) k.setAttribute('aria-pressed', 'false'); render(); input.focus(); });
  render();
}
