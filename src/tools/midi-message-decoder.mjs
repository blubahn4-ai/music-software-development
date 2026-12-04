// MIDI message decoder: paste hex bytes from a log, serial monitor or SysEx dump and read them as messages.
import { decodeHex } from './decoder-core.mjs';

const root = document.querySelector('#decoder-tool');
if (root) {
  const input = root.querySelector('#dec-input');
  const body = root.querySelector('#dec-rows');
  const status = root.querySelector('#dec-status');
  let names = {};
  try { names = JSON.parse(root.dataset.ccNames ?? '{}'); } catch { names = {}; }

  function render() {
    let result;
    try { result = decodeHex(input.value, names); input.setAttribute('aria-invalid', 'false'); }
    catch (e) { input.setAttribute('aria-invalid', 'true'); status.textContent = e.message; body.replaceChildren(); return; }
    body.replaceChildren(...result.messages.map((m) => {
      const tr = document.createElement('tr');
      const n = document.createElement('td'); n.textContent = m.index;
      const bytes = document.createElement('td'); bytes.textContent = m.hex;
      if (m.runningStatus) { const flag = document.createElement('span'); flag.className = 'rs-flag'; flag.title = 'Status byte reused from the previous message (running status)'; flag.textContent = 'running status'; bytes.append(flag); }
      const text = document.createElement('td'); text.textContent = m.text;
      tr.append(n, bytes, text);
      return tr;
    }));
    status.textContent = `${result.messages.length} message${result.messages.length === 1 ? '' : 's'}.` + (result.notes.length ? ' ' + result.notes.join(' ') : '');
  }
  input.addEventListener('input', render);
  for (const button of root.querySelectorAll('[data-example]')) button.addEventListener('click', () => { input.value = button.dataset.example; render(); input.focus(); });
  render();
}
