import { diagnoseStuckNotes, repairStuckNotes } from './stuck-notes-core.mjs';
import { errorMessage } from './midi-error.mjs';
import { keyName } from '../lib/smf.mjs';
import { damageNotice, fileSource, fetchSample, download, facts, rename } from './file-tool.mjs';
import { track } from '../usage.mjs';
import { addPlayResultLink } from './handoff.mjs';

const $ = (id) => document.getElementById(id);
const root = $('snf');
if (root) {
  let loaded = null, result = null;
  const error = $('snf-error'), status = $('snf-status');
  const MAX_ROWS = 80;
  const PROBLEM = { missing: 'Note Off missing', repeated: 'Key struck again while still sounding', pedal: 'Sustain pedal never released', zero: 'Zero-length note' };
  const FIX = { missing: 'Missing Note Off', repeated: 'Repeated Note On', pedal: 'Sustain pedal', zero: 'Zero-length note', reset: 'Reset at end' };
  const time = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`;
  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const row = (cells) => {
    const tr = document.createElement('tr');
    for (const v of cells) tr.append(Object.assign(document.createElement('td'), { textContent: String(v) }));
    return tr;
  };
  const countText = ({ counts: c, damage }) => [
    c.missing && plural(c.missing, 'missing Note Off'),
    c.repeated && plural(c.repeated, 'repeated Note On'),
    c.pedal && `sustain held on ${plural(c.pedal, 'channel')}`,
    c.zero && plural(c.zero, 'zero-length note'),
    damage.length && plural(damage.length, 'structural fault'),
  ].filter(Boolean).join(', ') || 'no problems';

  function show(file) {
    loaded = file;
    result = null;
    error.textContent = '';
    $('snf-report').hidden = true;
    let d;
    try { d = diagnoseStuckNotes(file.bytes); } catch (e) {
      $('snf-found').hidden = true; $('snf-notice').hidden = true; status.textContent = ''; error.textContent = `${file.name}: ${errorMessage(e)}`; track('midi-stuck-note-fixer', 'error', file.source); return;
    }
    damageNotice($('snf-notice'), d.damage);
    $('snf-damaged').textContent = d.damage.length ? 'Repair rebuilds the file from every event that could be read, with correct track lengths and endings. Data that is missing from the file cannot be brought back.' : '';
    $('snf-summary').textContent = d.ok
      ? `No stuck-note problems in ${plural(d.notes, 'note')}. If notes still hang when you play this file, the cause is outside the file: see the live-playback steps below.`
      : `Found ${countText(d)} in ${plural(d.notes, 'note')}.`;
    $('snf-orphans').textContent = d.orphans ? `${plural(d.orphans, 'Note Off')} end nothing. That is harmless (a synth ignores a release for a key that is not sounding), so they are left as they are.` : '';
    $('snf-problems').replaceChildren(...d.problems.slice(0, MAX_ROWS).map((p) => row([PROBLEM[p.kind], p.track, p.channel, p.note === null ? '—' : keyName(p.note, p.channel - 1), `${time(p.seconds)} (tick ${p.tick})`])));
    $('snf-problems-wrap').hidden = !d.problems.length;
    $('snf-problems-more').textContent = d.problems.length > MAX_ROWS ? `Showing the first ${MAX_ROWS} of ${d.problems.length}.` : '';
    $('snf-options').hidden = d.ok;
    $('snf-found').hidden = false;
    status.textContent = d.ok ? `${file.name}: checked, nothing to repair.` : `${file.name}: ${countText(d)}. Choose how to repair them.`;
    track('midi-stuck-note-fixer', 'load', file.source);
  }

  function run() {
    if (!loaded) return;
    error.textContent = '';
    try {
      result = repairStuckNotes(loaded.bytes, {
        missingLength: $('snf-length').value,
        fixRepeated: $('snf-repeated').checked,
        releasePedal: $('snf-pedal').checked,
        fixZeroLength: $('snf-zero').checked,
        resetAtEnd: $('snf-reset').checked,
      });
    } catch (e) {
      result = null; $('snf-report').hidden = true; error.textContent = `Could not repair: ${errorMessage(e)}`; track('midi-stuck-note-fixer', 'error', loaded.source); return;
    }
    const { before, after, changes } = result;
    const wide = after.fileWide;
    const wideLeft = wide.missing.length + wide.repeated.length + wide.pedal.length;
    facts($('snf-facts'), [
      ['Before', countText(before)],
      ['Repairs', [before.damage.length && 'file structure rebuilt', changes.length && plural(changes.length, 'change')].filter(Boolean).join(', ') || 'none (all options off)'],
      ['After', countText(after)],
      ['Analyzer check', wideLeft ? `${plural(wideLeft, 'issue')} still flagged (see below)` : 'passes: every note ends and no pedal is left down'],
    ]);
    $('snf-changes').replaceChildren(...changes.slice(0, MAX_ROWS).map((c) => row([
      FIX[c.kind], c.track, c.channel ?? 'all', c.note === null ? '—' : keyName(c.note, c.channel - 1), time(c.start.seconds), c.kind === 'pedal' || c.kind === 'reset' ? `${time(c.end.seconds)}` : time(c.end.seconds), c.action,
    ])));
    $('snf-changes-wrap').hidden = !changes.length;
    $('snf-changes-more').textContent = changes.length > MAX_ROWS ? `Showing the first ${MAX_ROWS} of ${changes.length} changes. Compare the two files in MIDI compare for the full list.` : '';
    $('snf-left').textContent = wideLeft
      ? `Still flagged by the analyzer's file-wide check: ${[wide.missing.length && plural(wide.missing.length, 'missing Note Off'), wide.repeated.length && plural(wide.repeated.length, 'repeated Note On'), wide.pedal.length && plural(wide.pedal.length, 'held sustain pedal')].filter(Boolean).join(', ')}. If an option above is switched off, that is expected. Otherwise two tracks play the same key on the same channel at once: the fixer only pairs notes inside one track, because moving notes between tracks would change the arrangement, so give one of the parts its own channel.`
      : '';
    $('snf-report').hidden = false;
    status.textContent = `Repaired ${loaded.name}. Check the changes below, then download.`;
    track('midi-stuck-note-fixer', 'run', loaded.source);
  }

  fileSource({ input: $('snf-file'), drop: $('snf-drop'), onFile: show });
  $('snf-sample').addEventListener('click', async () => { try { show(await fetchSample('/downloads/stuck-notes-sample.mid')); } catch (e) { error.textContent = e.message; } });
  $('snf-run').addEventListener('click', run);
  $('snf-download').addEventListener('click', () => {
    if (!result) return;
    download(result.bytes, rename(loaded.name, '-fixed.mid'), 'audio/midi');
    track('midi-stuck-note-fixer', 'download', loaded.source);
  });
  addPlayResultLink($('snf-download'), () => (result ? { bytes: result.bytes, name: rename(loaded.name, '-fixed.mid') } : null));
}
