// Pitch bend calculator: live conversions between semitones/cents, the 14-bit value and the message bytes.
import { semitonesToValue, valueToSemitones, toBytes, fromBytes, bendMessage, sensitivityMessages, resolutionCents, hex, MAX } from './pitch-bend-core.mjs';

const root = document.querySelector('#bend-tool');
if (root) {
  const $ = (id) => root.querySelector('#' + id);
  const range = $('pb-range'), channel = $('pb-channel'), semis = $('pb-semis'), value = $('pb-value'), lsb = $('pb-lsb'), msb = $('pb-msb');
  const out = $('pb-out'), msg = $('pb-msg'), rpn = $('pb-rpn'), res = $('pb-res');
  const r = () => Number(range.value);
  const ch = () => Number(channel.value);
  const fmt = (x) => (Math.round(x * 10000) / 10000).toString();

  function show(v, note = '') {
    const [l, m] = toBytes(v);
    value.value = v; lsb.value = l.toString(16).toUpperCase().padStart(2, '0'); msb.value = m.toString(16).toUpperCase().padStart(2, '0');
    const s = valueToSemitones(v, r());
    out.textContent = `${v} = ${s >= 0 ? '+' : ''}${fmt(s)} semitones (${s >= 0 ? '+' : ''}${fmt(s * 100)} cents) on a ±${r()} semitone receiver${note}`;
    msg.textContent = hex(bendMessage(v, ch()));
  }
  function fromSemis() {
    const x = Number(semis.value);
    const ok = semis.value.trim() !== '' && Number.isFinite(x);
    semis.setAttribute('aria-invalid', String(!ok));
    if (!ok) return;
    const { value: v, clamped } = semitonesToValue(x, r());
    show(v, clamped ? '. The request is outside the range, so it was clamped.' : '.');
  }
  function fromValue() {
    const v = Number(value.value);
    const ok = Number.isInteger(v) && v >= 0 && v <= MAX;
    value.setAttribute('aria-invalid', String(!ok));
    if (!ok) return;
    semis.value = fmt(valueToSemitones(v, r()));
    show(v, '.');
  }
  function fromHexBytes() {
    const l = parseInt(lsb.value, 16), m = parseInt(msb.value, 16);
    const ok = /^[0-7]?[0-9a-f]$/i.test(lsb.value.trim()) && /^[0-7]?[0-9a-f]$/i.test(msb.value.trim());
    lsb.setAttribute('aria-invalid', String(!ok)); msb.setAttribute('aria-invalid', String(!ok));
    if (!ok) return;
    const v = fromBytes(l, m);
    semis.value = fmt(valueToSemitones(v, r()));
    show(v, '.');
  }
  function updateRange() {
    const ok = r() > 0 && r() <= 96;
    range.setAttribute('aria-invalid', String(!ok));
    if (!ok) return;
    const whole = Math.floor(r()), cents = Math.round((r() - whole) * 100);
    rpn.textContent = sensitivityMessages(whole, Math.min(cents, 99), ch()).map(hex).join('\n');
    res.textContent = `Resolution: about ${fmt(resolutionCents(r()))} cents per step.`;
    fromSemis();
  }
  semis.addEventListener('input', fromSemis);
  value.addEventListener('input', fromValue);
  lsb.addEventListener('input', fromHexBytes);
  msb.addEventListener('input', fromHexBytes);
  range.addEventListener('input', updateRange);
  channel.addEventListener('change', updateRange);
  root.querySelector('#pb-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(msg.textContent); root.querySelector('#pb-copy').textContent = 'Copied'; }
    catch { root.querySelector('#pb-copy').textContent = 'Copy failed: select the bytes instead'; }
  });
  updateRange();
}
