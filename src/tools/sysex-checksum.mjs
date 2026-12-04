// SysEx checksum calculator: Roland checksum of address + data, a DT1 message builder and a full-message checker.
import { parseHex, hex, rolandChecksum, buildRolandDt1, checkRoland, manufacturer, sysexProblems } from './sysex-core.mjs';

const root = document.querySelector('#sysex-tool');
if (root) {
  const $ = (id) => root.querySelector('#' + id);
  const set = (el, text, ok) => { el.textContent = text; el.classList.toggle('calc-ok', ok === true); el.classList.toggle('calc-bad', ok === false); };
  const read = (input) => {
    try { const bytes = parseHex(input.value); input.setAttribute('aria-invalid', 'false'); return bytes; }
    catch (e) { input.setAttribute('aria-invalid', 'true'); throw e; }
  };

  function sum() {
    try {
      const bytes = read($('cs-bytes'));
      if (!bytes.length) return set($('cs-out'), 'Enter the address and data bytes.', null);
      const total = bytes.reduce((a, b) => a + b, 0);
      const cs = rolandChecksum(bytes);
      set($('cs-out'), `Checksum ${hex([cs])} (decimal ${cs}). Sum ${total} → ${total} mod 128 = ${total % 128} → 128 − ${total % 128} = ${cs}${total % 128 === 0 ? ' (a remainder of 0 gives 0)' : ''}.`, true);
    } catch (e) { set($('cs-out'), e.message, false); }
  }
  function build() {
    try {
      const msg = buildRolandDt1({ device: read($('b-device'))[0] ?? 0x10, model: read($('b-model')), address: read($('b-address')), data: read($('b-data')) });
      set($('b-out'), hex(msg), true);
    } catch (e) { set($('b-out'), e.message, false); }
  }
  function check() {
    try {
      const bytes = read($('c-message'));
      if (!bytes.length) return set($('c-out'), 'Paste a complete message, F0 … F7.', null);
      const problems = sysexProblems(bytes);
      const maker = manufacturer(bytes);
      if (problems.length) return set($('c-out'), problems.join('. ') + '.', false);
      if (maker?.id !== '41') return set($('c-out'), `Manufacturer ${maker?.id} (${maker?.name}). Structure is valid; the Roland checksum check only applies to Roland (41) messages.`, true);
      const r = checkRoland(bytes, { modelLength: Number($('c-model-len').value), addressLength: Number($('c-addr-len').value) });
      set($('c-out'), `Roland ${r.commandName}, device ${hex([r.device])}, model ${hex(r.model)}, address ${hex(r.address)}, ${r.command === 0x11 ? 'size' : 'data'} ${hex(r.payload)}. ` +
        (r.ok ? `Checksum ${hex([r.given])} is correct.` : `Checksum is ${hex([r.given])} but should be ${hex([r.expected])}.`), r.ok);
    } catch (e) { set($('c-out'), e.message, false); }
  }
  $('cs-bytes').addEventListener('input', sum);
  for (const id of ['b-device', 'b-model', 'b-address', 'b-data']) $(id).addEventListener('input', build);
  for (const id of ['c-message', 'c-model-len', 'c-addr-len']) $(id).addEventListener('input', check);
  sum(); build(); check();
}
