import { DRUMS, DRUM_KITS, GM_FAMILIES, changeInstruments, listInstruments, programName } from './instrument-core.mjs';
import { GM_PROGRAMS, parseSmf } from '../lib/smf.mjs';
import { errorMessage } from './midi-error.mjs';
import { download, fetchSample, fileSource, rename } from './file-tool.mjs';
import { addPlayResultLink } from './handoff.mjs';
import { track } from '../usage.mjs';

const $ = (id) => document.getElementById(id);
const root = $('ins');
if (root) {
  let loaded = null, result = null, channels = [];
  const error = $('ins-error'), status = $('ins-status'), parts = $('ins-parts');
  const count = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;
  const node = (tag, props = {}, ...children) => { const el = Object.assign(document.createElement(tag), props); el.append(...children); return el; };

  /** Fills a select with the 128 General MIDI programs by family, or the drum kits. Numbers are shown from 1. */
  function fillPrograms(select, drums, first) {
    select.replaceChildren(new Option(first, ''));
    if (drums) { select.append(...DRUM_KITS.map(([p, name]) => new Option(`${p + 1}. ${name}`, String(p)))); return; }
    GM_FAMILIES.forEach((label, f) => {
      const group = node('optgroup', { label });
      group.append(...GM_PROGRAMS.slice(f * 8, f * 8 + 8).map((name, i) => new Option(`${f * 8 + i + 1}. ${name}`, String(f * 8 + i))));
      select.append(group);
    });
  }
  fillPrograms($('ins-all'), false, 'Choose an instrument');

  function clear() { result = null; $('ins-report').hidden = true; }
  function show(file) {
    loaded = file;
    clear();
    error.textContent = '';
    try {
      const smf = parseSmf(file.bytes);
      if (smf.format === 2) throw new RangeError('This is a format 2 file, which holds separate patterns. Save its patterns as files with the MIDI track splitter first.');
      channels = listInstruments(smf);
      if (!channels.length) throw new RangeError('This file has no notes, so it has no instruments to change.');
    } catch (e) {
      channels = [];
      $('ins-options').hidden = true;
      status.textContent = '';
      error.textContent = `${file.name}: ${errorMessage(e)}`;
      track('midi-instrument-changer', 'error', file.source);
      return;
    }
    parts.replaceChildren(...channels.map((c) => {
      const drums = c.channel === DRUMS;
      const title = `Channel ${c.channel + 1}${drums ? ' (drums)' : ''}${c.tracks.length ? `: ${c.tracks.slice(0, 3).join(', ')}${c.tracks.length > 3 ? ` and ${c.tracks.length - 3} more` : ''}` : ''}`;
      const box = node('fieldset', { className: 'ins-part' }, node('legend', { textContent: title }));
      for (const s of c.sounds) {
        if (!s.notes && c.sounds.length > 1) continue;
        const id = `ins-${c.channel}-${s.program ?? 'none'}`;
        const now = s.program === null ? 'No instrument set' : programName(c.channel, s.program);
        const select = node('select', { id });
        fillPrograms(select, drums, `Keep: ${now}`);
        select.dataset.channel = String(c.channel);
        select.dataset.from = s.program === null ? 'none' : String(s.program);
        select.addEventListener('change', clear);
        box.append(node('div', {}, node('label', { htmlFor: id, textContent: `${now}, ${count(s.notes, 'note')}` }), select));
      }
      const to = node('select', { id: `ins-to-${c.channel}` });
      to.append(...Array.from({ length: 16 }, (_, i) => new Option(`${i + 1}${i === DRUMS ? ' (drums)' : ''}`, String(i), i === c.channel, i === c.channel)));
      to.dataset.move = String(c.channel);
      to.addEventListener('change', clear);
      box.append(node('div', { className: 'ins-to' }, node('label', { htmlFor: to.id, textContent: 'MIDI channel' }), to));
      return box;
    }));
    $('ins-all').value = '';
    $('ins-options').hidden = false;
    status.textContent = `${file.name}: ${count(channels.length, 'part')}. Pick new instruments, then press Make the new file.`;
    track('midi-instrument-changer', 'load', file.source);
  }

  function run() {
    if (!loaded || !channels.length) return;
    clear();
    error.textContent = '';
    const programs = [...parts.querySelectorAll('select[data-from]')].filter((s) => s.value !== '').map((s) => ({ channel: Number(s.dataset.channel), from: s.dataset.from === 'none' ? null : Number(s.dataset.from), to: Number(s.value) }));
    const moves = [...parts.querySelectorAll('select[data-move]')].map((s) => ({ channel: Number(s.dataset.move), to: Number(s.value) })).filter((m) => m.channel !== m.to);
    if (!programs.length && !moves.length) { error.textContent = 'Nothing is changed yet. Pick a new instrument or channel for at least one part.'; return; }
    try { result = changeInstruments(loaded.bytes, { programs, moves }); } catch (e) {
      error.textContent = errorMessage(e);
      track('midi-instrument-changer', 'error', loaded.source);
      return;
    }
    const old = (p) => (p.from === null ? 'no instrument' : programName(p.channel, p.from));
    $('ins-lines').replaceChildren(
      ...programs.map((p) => node('li', { textContent: `Channel ${p.channel + 1}: ${old(p)} → ${programName(p.channel, p.to)}` })),
      ...moves.map((m) => node('li', { textContent: `Channel ${m.channel + 1} → channel ${m.to + 1}` })),
    );
    $('ins-warnings').replaceChildren(
      ...result.shared.map((s) => node('li', { textContent: `Channels ${s.from.map((c) => c + 1).join(' and ')} now share channel ${s.to + 1}. A channel plays one instrument at a time, so these parts will sound alike and share volume and pedal.` })),
      ...moves.filter((m) => (m.to === DRUMS) !== (m.channel === DRUMS)).map((m) => node('li', { textContent: m.to === DRUMS ? `Channel 10 is for drums: notes moved there from channel ${m.channel + 1} play drum sounds.` : `Drum notes moved off channel 10 play as pitches on channel ${m.to + 1}.` })),
    );
    $('ins-report').hidden = false;
    status.textContent = `Changed ${loaded.name}. Download the new file below, or play it first.`;
    track('midi-instrument-changer', 'run', loaded.source);
  }

  fileSource({ input: $('ins-file'), drop: $('ins-drop'), onFile: show });
  $('ins-sample').addEventListener('click', async () => { try { show(await fetchSample('/downloads/demo-ode-to-joy-band.mid')); } catch (e) { error.textContent = e.message; } });
  $('ins-all').addEventListener('change', () => {
    clear();
    for (const s of parts.querySelectorAll('select[data-from]')) if (Number(s.dataset.channel) !== DRUMS) s.value = $('ins-all').value;
  });
  $('ins-run').addEventListener('click', run);
  const name = () => rename(loaded.name, '-instruments.mid');
  $('ins-download').addEventListener('click', () => { if (result) { download(result.bytes, name(), 'audio/midi'); track('midi-instrument-changer', 'download', loaded.source); } });
  addPlayResultLink($('ins-download'), () => (result ? { bytes: result.bytes, name: name() } : null));
}
