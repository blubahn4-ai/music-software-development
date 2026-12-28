// The MIDI file analyzer page: reads a file, a sample or pasted bytes on the device and shows what is inside.
import { noteName, parseSmf } from '../lib/smf.mjs';
import { track } from '../usage.mjs';
import { damageNotice, download, reveal } from './file-tool.mjs';
import { addPlayResultLink, sendFile, toolLinks } from './handoff.mjs';
import {
  PAGE_SIZE, analyze, bindFilePicker, channelLabel, chunkLayout, errorMessage, eventRows, exampleName, filterEvents, formatBytes, formatTime, hex, makeSampleMidi, nextFrame, noteLabel, notesToCsv, parsePastedBytes, programLabel, readMidiFile, rowCells, stuckNoteReport, toCsv, toJson,
} from './midi-file-analyzer.mjs';

// ---------------------------------------------------------------- browser UI

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function fillTable(tbody, rows) {
  tbody.replaceChildren(
    ...rows.map((cells) => {
      const tr = el('tr');
      cells.forEach((c, i) => tr.append(el(i === 0 ? 'th' : 'td', c)));
      tr.firstChild.scope = 'row';
      return tr;
    }),
  );
}

function initAnalyzer(root) {
  const $ = (id) => root.querySelector('#' + id);
  const status = $('mfa-status');
  const alert = $('mfa-error');
  const results = $('mfa-results');
  const notice = $('mfa-notice');
  const trackSelect = $('mfa-track');
  const typeSelect = $('mfa-type');
  const channelSelect = $('mfa-channel');
  const tbody = $('mfa-events').tBodies[0];
  const more = $('mfa-more');
  const count = $('mfa-count');
  let current = null;
  let filtered = [];
  let shown = 0;
  const playFile = addPlayResultLink($('mfa-summary-heading'), () => current && {
    bytes: current.bytes,
    name: current.fileName,
  });

  $('mfa-hub').append(toolLinks('/tools/midi-file-analyzer/', () => current && { bytes: current.bytes, name: current.fileName }));

  function renderSummary(fileName, size, a) {
    const dl = $('mfa-summary');
    dl.replaceChildren();
    const item = (term, value) => {
      dl.append(el('dt', term));
      const dd = el('dd');
      if (Array.isArray(value)) {
        const ul = el('ul');
        value.forEach((v) => ul.append(el('li', v)));
        dd.append(ul);
      } else dd.textContent = value;
      dl.append(dd);
    };
    item('File', `${fileName} · ${formatBytes(size)}`);
    item('Format', a.formatText);
    item(
      'Tracks',
      a.declaredTracks === a.foundTracks
        ? `${a.foundTracks} (as declared in the header)`
        : `${a.foundTracks} found; the header declares ${a.declaredTracks}`,
    );
    item('Time division', a.divisionText);
    if (a.patterns.length > 1) item('Patterns', a.patterns.map((p) => `Pattern ${p.index + 1}: ${p.notes.toLocaleString('en-US')} notes, ${formatTime(p.seconds)}`));
    item(a.patterns.length > 1 ? 'Longest pattern' : 'Duration', `${formatTime(a.durationSeconds)} (m:ss.mmm), last event at tick ${a.lastTick}`);
    item('Notes', `${a.noteCount.toLocaleString('en-US')} notes in ${a.eventCount.toLocaleString('en-US')} events`);
    const tempoNote = a.ppq ? '' : ' (ignored for timing: this file uses SMPTE time)';
    item(
      'Tempo',
      a.tempos.length
        ? a.tempos.map((t) => `${t.bpm.toFixed(2)} BPM at ${t.where}, ${formatTime(t.seconds)}${tempoNote}`)
        : a.ppq
          ? 'No tempo events: players assume 120.00 BPM.'
          : 'No tempo events (not needed for SMPTE time).',
    );
    item('Time signatures', a.timeSigs.length ? a.timeSigs.map((t) => `${t.text} at ${t.where}`) : 'None: players assume 4/4.');
    item('Key signatures', a.keySigs.length ? a.keySigs.map((k) => `${k.text} at ${k.where}`) : 'None.');
    item('Warnings', a.warnings.length ? a.warnings : 'None: the file follows the structure rules checked here.');
    if (a.unknownChunks.length)
      item('Unknown chunks', a.unknownChunks.map((c) => `"${c.id}" at byte ${c.offset} (${hex(c.offset)}), ${c.length} bytes (skipped)`));
  }

  function renderStuck(smf, bytes, fileName) {
    const r = stuckNoteReport(smf);
    const list = $('mfa-stuck');
    const where = (f) => `track ${f.track}, channel ${f.channel}, tick ${f.tick}`;
    const items = [
      ...r.missing.slice(0, 20).map((f) => `Missing Note Off: ${noteName(f.note)} (${f.note}) started at ${where(f)} never ends.`),
      ...r.repeated.slice(0, 20).map((f) => `Repeated Note On: ${noteName(f.note)} (${f.note}) starts again at ${where(f)} while it is still sounding.`),
      ...r.pedal.map((f) => `Sustain pedal left down: CC 64 on channel ${f.channel} is pressed at tick ${f.tick} (track ${f.track}) and never released.`),
    ];
    const hidden = r.missing.length + r.repeated.length - Math.min(20, r.missing.length) - Math.min(20, r.repeated.length);
    if (hidden > 0) items.push(`…and ${hidden} more; use the event inspector to see them all.`);
    list.replaceChildren(...(items.length ? items : ['No stuck notes: every Note On has a release, no key is started twice, and no sustain pedal is left down.']).map((t) => el('li', t)));
    if (items.length) {
      // Offer the repair, passing this file along (same tab only; see handoff.mjs).
      const a = Object.assign(document.createElement('a'), { href: '/tools/midi-stuck-note-fixer/', textContent: 'Repair these in the MIDI stuck note fixer' });
      a.addEventListener('click', () => sendFile(bytes, fileName, '/tools/midi-stuck-note-fixer/'));
      const li = document.createElement('li');
      li.append(a);
      list.append(li);
    }
  }

  function renderChunks(bytes, smf) {
    const layout = chunkLayout(bytes, smf);
    fillTable($('mfa-chunks').tBodies[0], layout.rows.map((r) => [r.id, `${r.offset} (${hex(r.offset)})`, `${formatBytes(8 + r.length)} (8 + ${r.length.toLocaleString('en-US')})`, r.contents]));
    $('mfa-header-hex').textContent = layout.headerHex + (layout.riff ? '   (inside a RIFF .rmi wrapper)' : '');
  }

  function renderTracks(a) {
    fillTable(
      $('mfa-tracks').tBodies[0],
      a.tracks.map((t) => [
        String(t.index + 1),
        t.name || '(no name)',
        t.events.toLocaleString('en-US'),
        t.notes.toLocaleString('en-US'),
        t.channels.length ? t.channels.map(channelLabel).join(', ') : '—',
        t.programs.length ? t.programs.map((p) => `Ch ${p.channel + 1}: ${programLabel(p.program, p.channel)}`).join('; ') : '—',
        t.bytes.toLocaleString('en-US'),
      ]),
    );
    fillTable(
      $('mfa-channels').tBodies[0],
      a.channels.map((c) => [
        channelLabel(c.channel) + (c.channel === 9 ? ' (GM percussion)' : ''),
        c.events.toLocaleString('en-US'),
        c.notes.toLocaleString('en-US'),
        c.notes ? `${noteLabel(c.lowest)} – ${noteLabel(c.highest)}` : '—',
        c.channel === 9
          ? 'GM percussion: note numbers pick drum sounds' + (c.programs.length ? `; kit program ${c.programs.join(', ')}` : '')
          : c.programs.length
            ? c.programs.map((p) => programLabel(p, c.channel)).join('; ')
            : 'No program change (GM default: 0 · Acoustic Grand Piano)',
      ]),
    );
    if (!a.channels.length) fillTable($('mfa-channels').tBodies[0], [['—', '0', '0', '—', 'This file has no channel messages.']]);
    trackSelect.replaceChildren(new Option('All tracks (merged by tick)', '-1'));
    a.tracks.forEach((t) => trackSelect.append(new Option(`Track ${t.index + 1}${t.name ? ': ' + t.name : ''} (${t.events} events)`, String(t.index))));
    trackSelect.value = a.tracks.length > 1 ? '1' : '0';
    if (a.tracks.length > 1 && a.tracks[1].events === 0) trackSelect.value = '-1';
  }

  function appendRows() {
    const end = Math.min(filtered.length, shown + PAGE_SIZE);
    const fragment = document.createDocumentFragment();
    for (let i = shown; i < end; i++) {
      const c = rowCells(filtered[i], current.analysis.seconds);
      const tr = el('tr');
      for (const value of [c.tick, c.delta, c.time, c.offset, c.type, c.channel || '—', c.details]) tr.append(el('td', value));
      if (trackSelect.value === '-1') tr.prepend(el('td', c.track));
      fragment.append(tr);
    }
    tbody.append(fragment);
    shown = end;
    const remaining = filtered.length - shown;
    more.hidden = remaining <= 0;
    more.textContent = `Show ${Math.min(PAGE_SIZE, remaining).toLocaleString('en-US')} more (${remaining.toLocaleString('en-US')} not shown)`;
    count.textContent = filtered.length
      ? `Showing ${shown.toLocaleString('en-US')} of ${filtered.length.toLocaleString('en-US')} matching events.`
      : 'No events match these filters.';
  }

  function applyFilters() {
    if (!current) return;
    const track = Number(trackSelect.value);
    filtered = filterEvents(eventRows(current.smf, track), { type: typeSelect.value, channel: Number(channelSelect.value) });
    $('mfa-track-col').hidden = track !== -1;
    tbody.replaceChildren();
    shown = 0;
    appendRows();
  }

  async function load(bytes, fileName, from = 'file') {
    alert.replaceChildren();
    status.textContent = `Reading ${fileName}…`;
    await nextFrame();
    try {
      const smf = parseSmf(bytes, { recover: true });
      const analysis = analyze(smf);
      current = { smf, analysis, fileName, bytes };
      playFile.textContent = 'Play this file in the MIDI player';
      damageNotice(notice, analysis.damage, () => current && { bytes: current.bytes, name: current.fileName });
      renderSummary(fileName, bytes.length, analysis);
      $('mfa-copied').textContent = '';
      renderChunks(bytes, smf);
      renderStuck(smf, bytes, fileName);
      renderTracks(analysis);
      results.hidden = false;
      applyFilters();
      track('midi-file-analyzer', 'run', from);
      current.source = from;
      status.textContent = `Analyzed ${fileName}: ${analysis.foundTracks} track(s), ${analysis.noteCount} notes, ${formatTime(analysis.durationSeconds)}.`;
      if (from === 'file' || from === 'sample') reveal(status);
    } catch (error) {
      current = null;
      results.hidden = true;
      status.textContent = '';
      notice.hidden = true;
      alert.append(el('p', `${fileName}: ${errorMessage(error)}`));
      if (from === 'file') reveal(alert);
      track('midi-file-analyzer', 'error', from);
    }
  }

  bindFilePicker({
    input: $('mfa-file'),
    zone: $('mfa-drop'),
    onFile: async (file, meta) => {
      try {
        await load(await readMidiFile(file), file.name, meta?.source ?? 'file');
      } catch (error) {
        status.textContent = '';
        alert.replaceChildren(el('p', `${file.name}: ${errorMessage(error)}`));
        reveal(alert);
      }
    },
  });
  $('mfa-sample').addEventListener('click', () => load(makeSampleMidi(), 'sample-song.mid', 'sample'));
  $('mfa-paste-parse').addEventListener('click', () => {
    let bytes;
    try { bytes = parsePastedBytes($('mfa-paste').value); } catch (error) { alert.replaceChildren(el('p', error.message)); return; }
    load(bytes, 'pasted bytes', 'file');
  });

  // Deep links from guides: ?example=<one of this site's /downloads/ test files>&events=<event filter>.
  const params = new URLSearchParams(location.search);
  const events = params.get('events');
  if (events && [...typeSelect.options].some((o) => o.value === events)) typeSelect.value = events;
  const example = exampleName(params.get('example'));
  if (example) {
    status.textContent = `Loading the test file ${example}…`;
    fetch(`/downloads/${example}`)
      .then((res) => {
        if (!res.ok) throw new Error(`The test file ${example} could not be loaded (HTTP ${res.status}).`);
        return res.arrayBuffer();
      })
      .then(async (buffer) => {
        await load(new Uint8Array(buffer), example, 'example');
        if (!current) return;
        // Tempo and other meta events can sit in any track, so a filtered deep link shows all tracks.
        if (events) {
          trackSelect.value = '-1';
          applyFilters();
        }
        results.scrollIntoView({ block: 'start' });
      })
      .catch((error) => {
        status.textContent = '';
        alert.replaceChildren(el('p', error.message));
      });
  }
  for (const select of [trackSelect, typeSelect, channelSelect]) select.addEventListener('change', applyFilters);
  more.addEventListener('click', () => {
    appendRows();
    if (more.hidden) $('mfa-events-wrap').focus();
  });
  const baseName = () => current.fileName.replace(/\.(mid|midi|rmi|kar)$/i, '');
  $('mfa-notes-csv').addEventListener('click', () => {
    if (!current) return;
    download(notesToCsv(current.smf), `${baseName()}-notes.csv`, 'text/csv;charset=utf-8');
    status.textContent = `CSV with ${current.analysis.noteCount.toLocaleString('en-US')} notes created on your device.`;
    track('midi-file-analyzer', 'download', current.source);
  });
  $('mfa-copy').addEventListener('click', async () => {
    if (!current) return;
    const said = $('mfa-copied');
    const items = [...$('mfa-summary').children];
    const text = items.filter((n) => n.tagName === 'DT').map((dt) => {
      const list = [...dt.nextElementSibling.querySelectorAll('li')].map((li) => `\n  - ${li.textContent}`).join('');
      return `${dt.textContent}: ${list || dt.nextElementSibling.textContent}`;
    }).join('\n');
    try {
      await navigator.clipboard.writeText(text + '\n');
      said.textContent = 'Summary copied.';
    } catch {
      getSelection().selectAllChildren($('mfa-summary'));
      said.textContent = 'Copying was blocked, so the summary is selected instead.';
    }
  });
  $('mfa-json').addEventListener('click', () => {
    if (!current) return;
    const url = URL.createObjectURL(new Blob([toJson(current.smf, { fileName: current.fileName })], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = current.fileName.replace(/\.(mid|midi|rmi|kar)$/i, '') + '.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    status.textContent = 'JSON of the whole parse created on your device.';
    track('midi-file-analyzer', 'download', current.source);
  });
  $('mfa-csv').addEventListener('click', () => {
    if (!current) return;
    const blob = new Blob([toCsv(filtered, current.analysis.seconds)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = current.fileName.replace(/\.(mid|midi|rmi|kar)$/i, '') + '-events.csv';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    status.textContent = `CSV with ${filtered.length.toLocaleString('en-US')} events created on your device.`;
    track('midi-file-analyzer', 'download', current.source);
  });
}

if (typeof document !== 'undefined') {
  const root = document.querySelector('#mfa');
  if (root) initAnalyzer(root);
}
