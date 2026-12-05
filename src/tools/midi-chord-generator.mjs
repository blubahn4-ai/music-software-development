// Browser UI for /tools/midi-chord-generator/. Everything runs locally.
import { PRESETS, QUALITIES, QUALITY_ORDER, TONICS, VOICINGS, buildChord, chordsToMidi, diatonicQuality, frequency, makeKey, romanNumeral } from './chords-core.mjs';
import { track } from '../usage.mjs';

const $ = (id) => document.getElementById(id);
const form = $('cg-form');
const tonicSelect = $('cg-tonic');
const modeSelect = $('cg-mode');
const presetSelect = $('cg-preset');
const list = $('cg-chords');
const addButton = $('cg-add');
const octaveSelect = $('cg-octave');
const voicingSelect = $('cg-voicing');
const beatsInput = $('cg-beats');
const bpmInput = $('cg-bpm');
const velocityInput = $('cg-velocity');
const playButton = $('cg-play');
const stopButton = $('cg-stop');
const status = $('cg-status');
const result = $('cg-result');
const MAX_CHORDS = 16;

let rows = []; // { degree, quality, inversion, elements }
let nextId = 1;

const option = (value, text) => new Option(text, value);
const currentKey = () => makeKey(Number(tonicSelect.value), modeSelect.value);
const intIn = (input, lo, hi, fallback) => {
  const n = Math.round(Number(input.value));
  return Number.isFinite(n) && n >= lo && n <= hi ? n : fallback;
};

function fillStatic() {
  for (let pc = 0; pc < 12; pc++) tonicSelect.append(option(pc, TONICS.major[pc]));
  tonicSelect.value = '0';
  presetSelect.append(option('', 'Choose a preset…'));
  for (const p of PRESETS) presetSelect.append(option(p.id, p.label));
  for (const [id, text] of Object.entries(VOICINGS)) voicingSelect.append(option(id, text));
}

function relabelTonics() {
  const names = TONICS[modeSelect.value];
  [...tonicSelect.options].forEach((o, pc) => (o.textContent = names[pc]));
}

function qualityLabel(id) {
  const q = QUALITIES[id];
  return q.symbol ? `${q.name} (${q.symbol})` : q.name;
}

function makeRow({ degree = 0, quality = 'diatonic', inversion = 0 } = {}) {
  const id = nextId++;
  const li = document.createElement('li');
  li.className = 'cg-chord';
  const heading = document.createElement('p');
  heading.className = 'cg-chord-title';
  const field = (labelText, control) => {
    const wrap = document.createElement('div');
    const label = document.createElement('label');
    label.textContent = labelText;
    label.htmlFor = control.id;
    wrap.append(label, control);
    return wrap;
  };
  const degreeSelect = document.createElement('select');
  degreeSelect.id = `cg-degree-${id}`;
  const qualitySelect = document.createElement('select');
  qualitySelect.id = `cg-quality-${id}`;
  qualitySelect.append(option('diatonic', 'Diatonic triad'), option('diatonic7', 'Diatonic seventh'));
  for (const q of QUALITY_ORDER) qualitySelect.append(option(q, qualityLabel(q)));
  const inversionSelect = document.createElement('select');
  inversionSelect.id = `cg-inversion-${id}`;
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'cg-remove';
  const row = { id, li, heading, degreeSelect, qualitySelect, inversionSelect, remove };
  const fields = document.createElement('div');
  fields.className = 'cg-fields';
  fields.append(field('Degree', degreeSelect), field('Quality', qualitySelect), field('Inversion', inversionSelect));
  li.append(heading, fields, remove);
  degreeSelect.addEventListener('change', render);
  qualitySelect.addEventListener('change', render);
  inversionSelect.addEventListener('change', render);
  remove.addEventListener('click', () => {
    const index = rows.indexOf(row);
    rows.splice(index, 1);
    li.remove();
    render();
    const focusTarget = rows[Math.min(index, rows.length - 1)]?.degreeSelect ?? addButton;
    focusTarget.focus();
    status.textContent = 'Chord removed.';
  });
  row.initial = { degree, quality, inversion };
  rows.push(row);
  list.append(li);
  return row;
}

function syncRowOptions(key) {
  rows.forEach((row, i) => {
    const degree = row.initial ? row.initial.degree : Number(row.degreeSelect.value);
    row.degreeSelect.replaceChildren(
      ...key.scale.map((note, d) => {
        const q = diatonicQuality(key, d);
        return option(d, `${romanNumeral(d, q)} (${note.name}${QUALITIES[q].symbol})`);
      }),
    );
    row.degreeSelect.value = String(degree);
    if (row.initial) row.qualitySelect.value = row.initial.quality;
    const quality = row.qualitySelect.value;
    const resolved = quality === 'diatonic' ? diatonicQuality(key, degree) : quality === 'diatonic7' ? diatonicQuality(key, degree, true) : quality;
    const count = QUALITIES[resolved].tones.length;
    const inversion = row.initial ? row.initial.inversion : Number(row.inversionSelect.value);
    const names = ['Root position', '1st inversion', '2nd inversion', '3rd inversion'];
    row.inversionSelect.replaceChildren(...names.slice(0, count).map((n, k) => option(k, n)));
    row.inversionSelect.value = String(Math.min(inversion, count - 1));
    row.initial = null;
    row.heading.textContent = `Chord ${i + 1}`;
    row.remove.textContent = 'Remove';
    row.remove.setAttribute('aria-label', `Remove chord ${i + 1}`);
    row.remove.disabled = rows.length === 1;
  });
  addButton.disabled = rows.length >= MAX_CHORDS;
}

function currentChords() {
  const key = currentKey();
  const octave = Number(octaveSelect.value);
  const voicing = voicingSelect.value;
  return {
    key,
    chords: rows.map((row) =>
      buildChord(key, {
        degree: Number(row.degreeSelect.value),
        quality: row.qualitySelect.value,
        inversion: Number(row.inversionSelect.value),
        octave,
        voicing,
      }),
    ),
  };
}

function render() {
  const key = currentKey();
  syncRowOptions(key);
  result.replaceChildren();
  let chords;
  try {
    chords = currentChords().chords;
  } catch (error) {
    status.textContent = error.message;
    return null;
  }
  chords.forEach((c, i) => {
    const li = document.createElement('li');
    li.className = 'cg-card';
    const title = document.createElement('h3');
    const roman = document.createElement('span');
    roman.className = 'cg-roman';
    roman.textContent = c.roman;
    title.append(roman, ' ', c.symbol);
    const desc = document.createElement('p');
    desc.textContent = `${c.name}, ${c.inversionName}. Chord tones: ${c.spelling.join('–')}.`;
    const dl = document.createElement('dl');
    const add = (term, value) => {
      const dt = document.createElement('dt');
      dt.textContent = term;
      const dd = document.createElement('dd');
      dd.textContent = value;
      dl.append(dt, dd);
    };
    add('Notes, low to high', c.notes.map((n) => n.octaveName).join(' '));
    add('MIDI notes', c.midi.join(' '));
    li.setAttribute('aria-label', `Chord ${i + 1}: ${c.roman}, ${c.name}`);
    li.append(title, desc, dl);
    result.append(li);
  });
  return chords;
}

// ---------------------------------------------------------------- audio preview

let audio;
let voices = [];
let master;
let timer;

function silence() {
  clearTimeout(timer);
  for (const v of voices) {
    try {
      v.stop();
    } catch {
      /* already stopped */
    }
  }
  voices = [];
  master?.disconnect();
  master = undefined;
  playButton.disabled = false;
  stopButton.disabled = true;
}

async function play() {
  if (!form.reportValidity()) return;
  const chords = render();
  if (!chords) return;
  silence();
  try {
    audio ??= new AudioContext();
    await audio.resume();
  } catch {
    status.textContent = 'Audio is unavailable in this browser.';
    return;
  }
  track('midi-chord-generator', 'play');
  const bpm = intIn(bpmInput, 20, 300, 96);
  const beats = intIn(beatsInput, 1, 16, 4);
  const level = (intIn(velocityInput, 1, 127, 90) / 127) * 0.5;
  const length = (60 / bpm) * beats;
  master = audio.createGain();
  master.gain.value = 1;
  master.connect(audio.destination);
  const start = audio.currentTime + 0.05;
  chords.forEach((chord, i) => {
    const t0 = start + i * length;
    const t1 = t0 + length;
    for (const midi of chord.midi) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'triangle';
      osc.frequency.value = frequency(midi);
      const peak = level / chord.midi.length;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.015);
      gain.gain.setValueAtTime(peak, Math.max(t0 + 0.02, t1 - 0.04));
      gain.gain.exponentialRampToValueAtTime(0.0001, t1);
      osc.connect(gain).connect(master);
      osc.start(t0);
      osc.stop(t1 + 0.01);
      voices.push(osc);
    }
  });
  playButton.disabled = true;
  stopButton.disabled = false;
  status.textContent = `Playing ${chords.length} chord${chords.length === 1 ? '' : 's'} at ${bpm} BPM.`;
  timer = setTimeout(() => {
    silence();
    status.textContent = 'Finished playing.';
  }, (chords.length * length + 0.15) * 1000);
}

// ---------------------------------------------------------------- events

function applyPreset(id) {
  const preset = PRESETS.find((p) => p.id === id);
  if (!preset) return;
  if (preset.mode && preset.mode !== modeSelect.value) {
    modeSelect.value = preset.mode;
    relabelTonics();
  }
  for (const row of rows) row.li.remove();
  rows = [];
  for (const degree of preset.degrees) makeRow({ degree, quality: preset.quality ?? 'diatonic' });
  render();
  status.textContent = `Loaded ${preset.label} in ${currentKey().name}.`;
}

fillStatic();
makeRow({ degree: 0 });
makeRow({ degree: 4 });
makeRow({ degree: 5 });
makeRow({ degree: 3 });
render();

tonicSelect.addEventListener('change', render);
modeSelect.addEventListener('change', () => {
  relabelTonics();
  render();
  status.textContent = `Key: ${currentKey().name}.`;
});
presetSelect.addEventListener('change', () => applyPreset(presetSelect.value));
octaveSelect.addEventListener('change', render);
voicingSelect.addEventListener('change', render);
addButton.addEventListener('click', () => {
  if (rows.length >= MAX_CHORDS) return;
  const row = makeRow({ degree: 0 });
  render();
  row.degreeSelect.focus();
  status.textContent = `Added chord ${rows.length}.`;
});
playButton.addEventListener('click', play);
stopButton.addEventListener('click', () => {
  silence();
  status.textContent = 'Stopped.';
});
form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  let bytes;
  let key;
  try {
    const current = currentChords();
    key = current.key;
    bytes = chordsToMidi(current.chords, {
      key,
      bpm: intIn(bpmInput, 20, 300, 96),
      beatsPerChord: intIn(beatsInput, 1, 16, 4),
      velocity: intIn(velocityInput, 1, 127, 90),
      title: `${key.name}: ${current.chords.map((c) => c.roman).join('-')}`,
    });
  } catch (error) {
    status.textContent = error.message;
    return;
  }
  const name = `chords-${key.tonic.replace('♯', '-sharp').replace('♭', '-flat').toLowerCase()}-${key.mode}.mid`;
  const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/midi' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  status.textContent = `Saved ${name} (${rows.length} chord${rows.length === 1 ? '' : 's'}, ${bytes.length} bytes).`;
  track('midi-chord-generator', 'download');
});
