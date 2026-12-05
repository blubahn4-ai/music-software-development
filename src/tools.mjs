import { noteInfo, makeMidi } from './midi.mjs';
import { track } from './usage.mjs';

let audio;
async function getAudio() {
  audio ??= new AudioContext();
  await audio.resume();
  return audio;
}
function tone(context, hz, start, duration, output = context.destination) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.frequency.value = hz;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.16, start + 0.009);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain).connect(output);
  oscillator.start(start);
  oscillator.stop(start + duration);
}
const note = document.querySelector('#note');
const status = document.querySelector('#status');
if (note) {
  function update() {
    const info = noteInfo(Number(note.value));
    status.textContent = info.name + ' · ' + info.hz.toFixed(2) + ' Hz';
    return info;
  }
  note.addEventListener('input', update);
  document.querySelector('#listen').addEventListener('click', async () => {
    try {
      const context = await getAudio();
      tone(context, update().hz, context.currentTime + 0.01, 0.45);
    } catch {
      status.textContent = 'Audio is unavailable in this browser.';
    }
  });
  update();
}
const sequence = document.querySelector('#sequence');
if (sequence) {
  const form = document.querySelector('#pattern');
  const pitches = [60, 62, 64, 67, 69, 72];
  const defaults = [60, null, 64, null, 67, null, 69, null, 60, null, 67, null, 64, null, 62, null];
  const inputs = defaults.map((selected, index) => {
    const label = document.createElement('label');
    label.textContent = 'Step ' + (index + 1);
    const field = document.createElement('select');
    field.append(new Option('Rest', ''));
    for (const pitch of pitches) field.append(new Option(noteInfo(pitch).name, pitch));
    field.value = selected ?? '';
    label.append(field);
    sequence.append(label);
    return field;
  });
  const getSteps = () => inputs.map(field => field.value === '' ? null : Number(field.value));
  const bpm = document.querySelector('#bpm');
  const play = document.querySelector('#play');
  const stop = document.querySelector('#stop');
  let active, timer;
  function silence() {
    active?.disconnect();
    active = undefined;
    clearTimeout(timer);
    play.disabled = false;
    stop.disabled = true;
  }
  stop.addEventListener('click', () => { silence(); status.textContent = 'Stopped.'; });
  play.addEventListener('click', async () => {
    if (!form.reportValidity()) return;
    play.disabled = true;
    try {
      const context = await getAudio();
      const interval = 60 / Number(bpm.value) / 4;
      active = context.createGain();
      active.connect(context.destination);
      const start = context.currentTime + 0.03;
      getSteps().forEach((pitch, i) => {
        if (pitch !== null) tone(context, noteInfo(pitch).hz, start + interval * i, interval * 0.75, active);
      });
      stop.disabled = false;
      status.textContent = 'Playing one bar.';
      track('step-sequencer', 'play');
      timer = setTimeout(() => { silence(); status.textContent = 'Finished.'; }, (interval * 16 + 0.04) * 1000);
    } catch {
      silence();
      status.textContent = 'Audio is unavailable in this browser.';
    }
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const blob = new Blob([makeMidi(getSteps(), Number(bpm.value))], { type: 'audio/midi' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'midi-pattern.mid';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = 'MIDI export created.';
    track('step-sequencer', 'download');
  });
}
