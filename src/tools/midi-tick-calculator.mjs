// MIDI tick calculator: ticks ↔ milliseconds, bar:beat:tick, tempo ↔ BPM and a note-length table for the PPQ.
import { bpmToTempo, tempoToBpm, ticksToMs, msToTicks, ticksToBbt, bbtToTicks, noteTicks, tempoMetaBytes, decodeDivision, fmt } from './ticks-core.mjs';

const root = document.querySelector('#ticks-tool');
if (root) {
  const $ = (id) => root.querySelector('#' + id);
  const num = (el, ok) => { const v = Number(el.value); const valid = el.value.trim() !== '' && Number.isFinite(v) && ok(v); el.setAttribute('aria-invalid', String(!valid)); return valid ? v : null; };
  const hexb = (bytes) => bytes.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');

  function settings() {
    const ppq = num($('t-ppq'), (v) => Number.isInteger(v) && v > 0 && v <= 32767);
    const bpm = num($('t-bpm'), (v) => v > 0 && v <= 1000);
    return { ppq, bpm, tempo: bpm ? bpmToTempo(bpm) : null, n: Number($('t-num').value), d: Number($('t-den').value) };
  }
  function update() {
    const s = settings();
    if (!s.ppq || !s.bpm) return;
    $('t-tempo').textContent = `${s.tempo} µs per quarter note · Set Tempo bytes ${hexb(tempoMetaBytes(s.bpm))} · 1 tick = ${fmt(ticksToMs(1, s.ppq, s.tempo), 4)} ms`;
    const ticks = num($('t-ticks'), (v) => Number.isInteger(v) && v >= 0);
    if (ticks !== null) {
      const bbt = ticksToBbt(ticks, s.ppq, s.n, s.d);
      $('t-ticks-out').textContent = `${ticks} ticks = ${fmt(ticksToMs(ticks, s.ppq, s.tempo))} ms = ${fmt(ticksToMs(ticks, s.ppq, s.tempo) / 1000)} s · bar ${bbt.bar}, beat ${bbt.beat}, tick ${bbt.tick}`;
    }
    const ms = num($('t-ms'), (v) => v >= 0);
    if (ms !== null) {
      const t = msToTicks(ms, s.ppq, s.tempo);
      $('t-ms-out').textContent = `${fmt(ms)} ms = ${fmt(t)} ticks${Number.isInteger(t) ? '' : ` (store ${Math.round(t)})`}`;
    }
    const bar = num($('t-bar'), (v) => Number.isInteger(v) && v >= 1), beat = num($('t-beat'), (v) => Number.isInteger(v) && v >= 1), tick = num($('t-tick'), (v) => Number.isInteger(v) && v >= 0);
    if (bar && beat && tick !== null) {
      const abs = bbtToTicks(bar, beat, tick, s.ppq, s.n, s.d);
      $('t-bbt-out').textContent = `${bar}:${beat}:${tick} = tick ${abs} = ${fmt(ticksToMs(abs, s.ppq, s.tempo))} ms`;
    }
    $('t-notes').replaceChildren(...noteTicks(s.ppq).map((n) => {
      const tr = document.createElement('tr');
      const cells = [n.label, ...['straight', 'dotted', 'triplet'].map((k) => fmt(n[k]) + (Number.isInteger(n[k]) ? '' : ' *')), fmt(ticksToMs(n.straight, s.ppq, s.tempo)) + ' ms'];
      cells.forEach((text, i) => { const cell = document.createElement(i ? 'td' : 'th'); if (!i) cell.scope = 'row'; cell.textContent = text; tr.append(cell); });
      return tr;
    }));
    $('t-notes-caption').textContent = `At ${s.ppq} PPQ and ${fmt(s.bpm)} BPM. * means the PPQ cannot represent the value as a whole number of ticks.`;
  }
  function tempoFromUs() {
    const us = num($('t-us'), (v) => Number.isInteger(v) && v > 0 && v <= 0xffffff);
    if (us) $('t-us-out').textContent = `${us} µs per quarter = ${fmt(tempoToBpm(us))} BPM`;
  }
  function division() {
    const text = $('t-div').value.trim();
    try {
      const word = /^(0x)?[0-9a-f]{1,4}$/i.test(text) && /[a-f]|0x/i.test(text) ? parseInt(text.replace(/^0x/i, ''), 16) : Number(text);
      const d = decodeDivision(word);
      $('t-div').setAttribute('aria-invalid', 'false');
      $('t-div-out').textContent = d.type === 'ppq' ? `${d.ppq} ticks per quarter note (PPQ)` : `SMPTE: ${d.fps === 29 ? '29.97 drop-frame' : d.fps} fps × ${d.ticksPerFrame} ticks per frame = ${fmt(d.ticksPerSecond)} ticks per second, independent of tempo`;
    } catch (e) { $('t-div').setAttribute('aria-invalid', 'true'); $('t-div-out').textContent = 'Enter a decimal division such as 480, or hex such as 0x01E0 or E728.'; }
  }
  for (const id of ['t-ppq', 't-bpm', 't-num', 't-den', 't-ticks', 't-ms', 't-bar', 't-beat', 't-tick']) $(id).addEventListener('input', update);
  $('t-us').addEventListener('input', tempoFromUs);
  $('t-div').addEventListener('input', division);
  update(); tempoFromUs(); division();
}
