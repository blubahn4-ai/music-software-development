// BPM delay calculator: recalculates the build-time tables as the user types, using the same formulas.
import { NOTE_VALUES, VARIANTS, MIN_BPM, MAX_BPM, parseBpm, displayValues, barMs, bpmFromMs, fmt2 } from './bpm-core.mjs';

const root = document.querySelector('#bpm-tool');
if (root) {
  const bpmInput = root.querySelector('#bpm-input');
  const status = root.querySelector('#bpm-status');
  const cells = [...root.querySelectorAll('[data-v]')];
  const tsNum = root.querySelector('#ts-num');
  const tsDen = root.querySelector('#ts-den');
  const barOut = root.querySelector('#bar-out');
  const revMs = root.querySelector('#rev-ms');
  const revNote = root.querySelector('#rev-note');
  const revOut = root.querySelector('#rev-out');
  const lengths = new Map(NOTE_VALUES.flatMap((n) => VARIANTS.map((v) => [n.id + '-' + v.id, { quarters: n.quarters, factor: v.factor, label: v.id === 'dotted' ? 'dotted ' + n.label.toLowerCase() : n.label.toLowerCase() + (v.id === 'triplet' ? ' triplet' : '') }])));
  let bpm = parseBpm(bpmInput.value) ?? 120;
  const label = (x) => (Number.isInteger(x) ? String(x) : fmt2(x).replace(/0+$/, '').replace(/\.$/, ''));

  function updateTables() {
    const values = displayValues(bpm);
    for (const cell of cells) cell.textContent = values[cell.dataset.v];
    status.textContent = label(bpm) + ' BPM: a quarter note lasts ' + values['quarter-straight.ms'] + ' ms.';
  }

  function updateBar() {
    const num = Number(tsNum.value);
    const ok = Number.isInteger(num) && num >= 1 && num <= 32;
    tsNum.setAttribute('aria-invalid', String(!ok));
    if (!ok) { barOut.textContent = 'Enter 1 to 32 beats per bar.'; return; }
    const ms = barMs(bpm, num, Number(tsDen.value));
    barOut.textContent = 'One bar of ' + num + '/' + tsDen.value + ' at ' + label(bpm) + ' BPM = ' + fmt2(ms) + ' ms (' + fmt2(ms / 1000) + ' s).';
  }

  function updateReverse() {
    const ms = Number(revMs.value);
    const ok = revMs.value.trim() !== '' && ms > 0 && ms <= 60000;
    revMs.setAttribute('aria-invalid', String(!ok));
    if (!ok) { revOut.textContent = 'Enter a time between 0 and 60,000 ms.'; return; }
    const note = lengths.get(revNote.value);
    const result = bpmFromMs(ms, note.quarters, note.factor);
    revOut.textContent = label(ms) + ' ms is one ' + note.label + ' at ' + fmt2(result) + ' BPM' +
      (result < MIN_BPM || result > MAX_BPM ? ' (outside the usual 20–999 range; try another note value).' : '.');
  }

  bpmInput.addEventListener('input', () => {
    const next = parseBpm(bpmInput.value);
    bpmInput.setAttribute('aria-invalid', String(next === null));
    if (next === null) {
      status.textContent = 'Enter a tempo from ' + MIN_BPM + ' to ' + MAX_BPM + ' BPM. The tables still show ' + label(bpm) + ' BPM.';
      return;
    }
    bpm = next;
    updateTables();
    updateBar();
  });
  tsNum.addEventListener('input', updateBar);
  tsDen.addEventListener('change', updateBar);
  revMs.addEventListener('input', updateReverse);
  revNote.addEventListener('change', updateReverse);

  // The field may keep a typed value across reloads; render whatever it holds.
  updateTables();
  updateBar();
  updateReverse();
}
