import { validateFile, validateMusicXml, SCHEMA_VERSION, MAX_BYTES, ValidatorError } from './musicxml-validator-core.mjs';
import { GM_PROGRAMS } from '../lib/smf.mjs';
import { fileSource, fetchSample, facts, download, rename } from './file-tool.mjs';
import { track } from '../usage.mjs';

const $ = (id) => document.getElementById(id);
const root = $('mxv');
if (root) {
  const error = $('mxv-error'), report = $('mxv-report'), status = $('mxv-status');
  const el = (tag, text, className) => Object.assign(document.createElement(tag), { textContent: text ?? '', ...(className ? { className } : {}) });
  const SEVERITY = { error: 'Error', warning: 'Check', info: 'Note', ok: 'OK' };
  let last = null;

  /** The source line an error points to, trimmed around the column, with a marker under the column. */
  function excerpt(lines, line, column) {
    const text = lines[line - 1];
    if (text === undefined) return null;
    // A window around the column, narrow enough that the marker shows on a phone without scrolling.
    const start = Math.max(0, (column ?? 1) - 20);
    const shown = text.slice(start, start + 80).replace(/\t/g, ' ');
    const pre = el('pre');
    pre.className = 'mxv-line';
    pre.append(el('code', `${start ? '…' : ''}${shown}${text.length > start + 80 ? '…' : ''}`));
    if (column) pre.append(el('span', `\n${' '.repeat(column - start - 1 + (start ? 1 : 0))}^`, 'mxv-caret'));
    return pre;
  }

  function render(name, result, text, source) {
    last = { name, result };
    const s = result.summary;
    const verdict = !result.wellFormed ? 'Not well-formed XML: programs cannot open it' : result.valid ? `Valid MusicXML ${SCHEMA_VERSION}` : `Not valid: ${result.errors.length + result.truncated} schema error${result.errors.length + result.truncated === 1 ? '' : 's'}`;
    $('mxv-verdict').textContent = verdict;
    $('mxv-verdict').className = `mxv-verdict ${result.valid ? 'mxv-pass' : 'mxv-fail'}`;
    facts($('mxv-facts'), [
      ['File', `${name}${result.kind === 'mxl' ? ` (compressed; score: ${result.path})` : ''}`],
      ...(s ? [
        ['Title', s.title || '(none)'],
        ['Format', `${s.root}${s.version ? `, version ${s.version}` : ', no version attribute'}`],
        ...(s.creators.length ? [['Credits', s.creators.map((c) => (c.type ? `${c.name} (${c.type})` : c.name)).join(', ')]] : []),
        ...(s.software.length ? [['Written by', `${s.software.join(', ')}${s.encodingDate ? `, ${s.encodingDate}` : ''}`]] : []),
        ['Contents', `${s.parts.length} part${s.parts.length === 1 ? '' : 's'}, ${s.measures} measure${s.measures === 1 ? '' : 's'}, ${s.notes} note${s.notes === 1 ? '' : 's'}, ${s.rests} rest${s.rests === 1 ? '' : 's'}`],
        ...(s.keys.length ? [['Key', s.keys.map((k) => (k.measure && k.measure !== '1' ? `${k.value} (from m. ${k.measure})` : k.value)).join(', ')]] : []),
        ...(s.times.length ? [['Time', s.times.map((t) => (t.measure && t.measure !== '1' ? `${t.value} (from m. ${t.measure})` : t.value)).join(', ')]] : []),
        ...(s.tempos.length ? [['Tempo', s.tempos.slice(0, 6).map((t) => (t.measure && t.measure !== '1' ? `${t.value} (m. ${t.measure})` : t.value)).join(', ') + (s.tempos.length > 6 ? '…' : '')]] : []),
      ] : []),
    ]);

    // Errors with their source lines.
    const lines = text ? text.split(/\r?\n/) : [];
    const list = $('mxv-errors');
    list.replaceChildren(...result.errors.map((e) => {
      const li = document.createElement('li');
      li.append(el('strong', e.line ? `Line ${e.line}${e.column ? `, column ${e.column}` : ''}` : 'File'), el('span', ` ${e.message}`));
      if (e.path) li.append(el('small', ` ${e.path.split('/').slice(-3).join(' › ')}`, 'mxv-path'));
      const pre = e.line && excerpt(lines, e.line, e.column);
      if (pre) li.append(pre);
      return li;
    }));
    $('mxv-errors-wrap').hidden = result.errors.length === 0;
    $('mxv-errors-cap').textContent = result.wellFormed ? `Schema errors (MusicXML ${SCHEMA_VERSION})${result.truncated ? `: first ${result.errors.length} of ${result.errors.length + result.truncated}` : ''}` : 'Why the file cannot be read';

    // Checks beyond the schema.
    $('mxv-checks').replaceChildren(...result.checks.map((c) => {
      const li = el('li', '', `mxv-${c.severity}`);
      li.append(el('strong', `${SEVERITY[c.severity] ?? c.severity}:`), el('span', ` ${c.message}${c.line ? ` (line ${c.line})` : ''}`));
      if (/measure checker/.test(c.message)) {
        const a = el('a', 'Open the measure checker');
        a.href = '/tools/musicxml-measure-checker/';
        li.append(el('span', ' '), a, el('span', '.'));
      }
      return li;
    }));
    $('mxv-checks-wrap').hidden = result.checks.length === 0;

    // Parts table.
    const rows = (s?.parts ?? []).map((p) => {
      const tr = document.createElement('tr');
      const midi = p.midi.filter((m) => m.program).map((m) => `${m.program} ${GM_PROGRAMS[Number(m.program) - 1] ?? ''}`.trim()).join(', ');
      const cells = [
        p.id, p.name || '(no name)', [...new Set(p.instruments)].join(', ') || '—', midi || '—', String(p.measures), String(p.notes), p.range ?? '—',
        `${p.staves}${p.transpose ? `; sounds ${Math.abs(p.transpose)} semitone${Math.abs(p.transpose) === 1 ? '' : 's'} ${p.transpose < 0 ? 'lower' : 'higher'}` : ''}`,
      ];
      const labels = ['ID', 'Part', 'Instrument', 'MIDI program', 'Measures', 'Notes', 'Written range', 'Staves'];
      tr.append(...cells.map((t, i) => { const td = el('td', t); td.dataset.label = labels[i]; return td; }));
      return tr;
    });
    $('mxv-parts').replaceChildren(...rows);
    $('mxv-parts-wrap').hidden = rows.length === 0;
    report.hidden = false;
    status.textContent = `Checked ${name}: ${verdict}.`;
    track('musicxml-validator', result.wellFormed ? 'run' : 'error', source);
  }

  async function run({ name, bytes, source }) {
    error.textContent = '';
    report.hidden = true;
    status.textContent = `Checking ${name}…`;
    try {
      const result = await validateFile(bytes);
      const text = result.kind === 'mxl' ? null : new TextDecoder(bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8').decode(bytes);
      render(name, result, text ?? '', source);
    } catch (e) {
      error.textContent = e instanceof ValidatorError ? `${name}: ${e.message}` : `${name} could not be checked: ${e.message}`;
      status.textContent = '';
      track('musicxml-validator', 'error', source);
    }
  }

  fileSource({ input: $('mxv-file'), drop: $('mxv-drop'), onFile: run });
  $('mxv-sample').addEventListener('click', async () => {
    try { run(await fetchSample($('mxv-sample-file').value)); } catch (e) { error.textContent = e.message; }
  });
  $('mxv-check-text').addEventListener('click', () => {
    const text = $('mxv-text').value;
    if (!text.trim()) { error.textContent = 'Paste the text of a MusicXML file first.'; return; }
    if (text.length > MAX_BYTES) { error.textContent = 'The pasted text is larger than 20 MB.'; return; }
    error.textContent = '';
    render('Pasted text', validateMusicXml(text), text, 'file');
  });
  $('mxv-download').addEventListener('click', () => {
    if (!last) return;
    const { name, result } = last;
    const out = [`MusicXML validator report for ${name}`, `Checked against the MusicXML ${SCHEMA_VERSION} schema at https://music-software-development.com/tools/musicxml-validator/`, '', $('mxv-verdict').textContent, ''];
    for (const e of result.errors) out.push(`${e.line ? `Line ${e.line}${e.column ? `:${e.column}` : ''}` : 'File'}: ${e.message}`);
    if (result.truncated) out.push(`…and ${result.truncated} more errors.`);
    if (result.checks.length) out.push('', 'Other checks:', ...result.checks.map((c) => `${SEVERITY[c.severity] ?? c.severity}: ${c.message}`));
    download(`${out.join('\n')}\n`, rename(name === 'Pasted text' ? 'pasted.musicxml' : name, '-validation.txt'), 'text/plain');
    track('musicxml-validator', 'download', 'none');
  });
}
