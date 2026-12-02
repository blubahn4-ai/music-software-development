// MIDI CC chart: search, group filters and per-row copy buttons on top of the static table.
// The pure helpers are exported so Node tests can import this module (the DOM part only runs in a browser).

const hex2 = (n) => n.toString(16).toUpperCase().padStart(2, '0');

/** Channel mode messages whose value byte is defined as 0. */
export const FIXED_VALUE = { 120: 0, 121: 0, 123: 0, 124: 0, 125: 0, 127: 0 };

/**
 * Parses a search string. Returns { number } for a controller number (decimal "74", "cc74",
 * hex "0x4A" or "4Ah"), { number: -1 } for a number outside 0–127, { tokens } for text, or {} for empty.
 */
export function parseQuery(input) {
  const q = String(input ?? '').trim().toLowerCase();
  if (!q) return {};
  let m = q.match(/^0x([0-9a-f]{1,2})$/) ?? q.match(/^([0-9a-f]{1,2})h$/);
  if (m) return { number: parseInt(m[1], 16) };
  m = q.match(/^(?:cc\s*#?\s*)?(\d{1,3})$/);
  if (m) {
    const n = Number(m[1]);
    return { number: n <= 127 ? n : -1 };
  }
  return { tokens: q.split(/\s+/) };
}

/** True when a row ({ number, text }) matches a parsed query. */
export function rowMatches(row, query) {
  if (query.number !== undefined) return row.number === query.number;
  if (query.tokens) {
    const text = row.text.toLowerCase();
    return query.tokens.every((t) => text.includes(t));
  }
  return true;
}

/** Hex bytes of a Control Change message, e.g. messageFor(74, 1, 64) === 'B0 4A 40'. */
export function messageFor(cc, channel, value) {
  const ch = Math.min(16, Math.max(1, Math.round(Number(channel)) || 1));
  const v = cc in FIXED_VALUE ? FIXED_VALUE[cc] : Math.min(127, Math.max(0, Math.round(Number(value)) || 0));
  return hex2(0xb0 + ch - 1) + ' ' + hex2(cc) + ' ' + hex2(v);
}

function enhance(root) {
  const table = root.querySelector('#cc-table');
  const search = root.querySelector('#cc-search');
  const channel = root.querySelector('#cc-channel');
  const value = root.querySelector('#cc-value');
  const status = root.querySelector('#cc-status');
  const copyStatus = root.querySelector('#cc-copy-status');
  const chips = [...root.querySelectorAll('[data-filter]')];
  root.querySelector('#cc-controls').hidden = false;

  const headRow = table.tHead.rows[0];
  const th = document.createElement('th');
  th.scope = 'col';
  th.textContent = 'Copy message';
  headRow.append(th);

  const rows = [...table.tBodies[0].rows].map((tr) => {
    const number = Number(tr.dataset.cc);
    const text = tr.textContent;
    const cell = document.createElement('td');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cc-copy';
    const hidden = document.createElement('span');
    hidden.className = 'visually-hidden';
    hidden.textContent = 'Copy CC ' + number + ' message ';
    const code = document.createElement('span');
    button.append(hidden, code);
    button.addEventListener('click', () => copy(number, code.textContent));
    cell.append(button);
    tr.append(cell);
    return { tr, number, group: tr.dataset.group, text, code };
  });

  let group = 'all';

  function updateMessages() {
    for (const row of rows) row.code.textContent = messageFor(row.number, channel.value, value.value);
  }

  function apply() {
    const query = parseQuery(search.value);
    let shown = 0;
    for (const row of rows) {
      const visible = (group === 'all' || row.group === group) && rowMatches(row, query);
      row.tr.hidden = !visible;
      if (visible) shown++;
    }
    search.setAttribute('aria-invalid', String(query.number === -1));
    status.textContent = query.number === -1
      ? 'Controller numbers run from 0 to 127 (0x00 to 0x7F).'
      : shown === rows.length ? 'Showing all 128 controllers.' : 'Showing ' + shown + ' of 128 controllers.';
  }

  async function copy(number, text) {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('no clipboard');
      await navigator.clipboard.writeText(text);
      copyStatus.textContent = 'Copied CC ' + number + ': ' + text;
    } catch {
      copyStatus.textContent = 'Copying is blocked in this browser. Select and copy the message instead: ' + text;
    }
  }

  function setGroup(next) {
    group = next;
    for (const chip of chips) chip.setAttribute('aria-pressed', String(chip.dataset.filter === group));
    apply();
  }

  for (const chip of chips) chip.addEventListener('click', () => setGroup(chip.dataset.filter));
  search.addEventListener('input', apply);
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && search.value) { search.value = ''; apply(); }
  });
  for (const field of [channel, value]) field.addEventListener('input', updateMessages);
  value.addEventListener('change', () => {
    const v = Math.min(127, Math.max(0, Math.round(Number(value.value)) || 0));
    value.value = v;
    updateMessages();
  });

  // Deep links such as #cc-74 must reach their row even when a filter hides it.
  function revealHash() {
    const target = location.hash.startsWith('#cc-') ? document.getElementById(location.hash.slice(1)) : null;
    if (target && target.hidden) {
      search.value = '';
      setGroup('all');
      target.scrollIntoView({ block: 'center' });
    }
  }
  window.addEventListener('hashchange', revealHash);

  updateMessages();
  apply();
  revealHash();
}

if (typeof document !== 'undefined') {
  const root = document.querySelector('#cc-tool');
  if (root) enhance(root);
}
