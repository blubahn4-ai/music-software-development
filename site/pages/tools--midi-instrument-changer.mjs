import { GM_FAMILIES } from '../../src/tools/instrument-core.mjs';
import { GM_PROGRAMS } from '../../src/lib/smf.mjs';

const hex = (n) => n.toString(16).toUpperCase().padStart(2, '0');
const rows = GM_FAMILIES.map((family, f) => `<dt>${family}</dt><dd>${GM_PROGRAMS.slice(f * 8, f * 8 + 8).map((name, i) => `${f * 8 + i + 1}. ${name}`).join('; ')}</dd>`).join('\n');

export default {
  path: '/tools/midi-instrument-changer/',
  kind: 'tool',
  order: 64,
  title: 'Change instruments in a MIDI file online',
  description: 'Open a MIDI file, pick a new instrument for each part, and save it. You can move parts to another MIDI channel too. Free, in your browser, no upload.',
  updated: '2026-12-27',
  card: { rank: 24.3, name: 'MIDI instrument changer', summary: 'Pick new instruments or channels for the parts of a .mid file and save the change in the file.' },
  features: ['Change the instrument of each part', 'Set every part to one instrument', 'Move a part to another MIDI channel', 'Choose a drum kit', 'Files never leave the device'],
  related: ['/tools/midi-player/', '/tools/midi-file-analyzer/', '/tools/midi-merger/', '/tools/midi-track-splitter/', '/midi-messages/', '/midi-troubleshooting/'],
  scripts: ['/assets/tools/midi-instrument-changer.mjs'],
  styles: ['/assets/tools/converters.css'],
  content: `<h1>Change MIDI instruments</h1>
<p>Swap the instruments in a MIDI file and save the change for good. Turn a flute into a violin, make every part a piano, or move a part to the channel your keyboard listens to. Your file stays on your device.</p>
<section class="tool cv" id="ins" aria-labelledby="ins-heading">
<h2 id="ins-heading" class="visually-hidden">Instrument changer</h2>
<div class="cv-drop" id="ins-drop">
<label for="ins-file">Choose a MIDI file (.mid or .midi)</label>
<input id="ins-file" type="file" accept=".mid,.midi,.kar,.rmi,audio/midi,audio/x-midi">
<p>Or drag a file onto this box.</p>
<div class="cv-buttons"><button type="button" id="ins-sample">Load a sample band</button></div>
</div>
<p id="ins-status" role="status" aria-live="polite"></p>
<p id="ins-error" class="cv-error" role="alert"></p>
<div id="ins-options" class="cv-report" hidden>
<h3>Parts</h3>
<div class="cv-row"><div><label for="ins-all">Set every part except drums to</label><select id="ins-all"></select></div></div>
<div id="ins-parts" class="ins-parts"></div>
<div class="cv-buttons"><button type="button" id="ins-run">Make the new file</button></div>
</div>
<div id="ins-report" class="cv-report" hidden>
<h3>New file</h3>
<ul id="ins-lines" class="cv-list"></ul>
<ul id="ins-warnings" class="cv-warnings"></ul>
<div class="cv-buttons"><button type="button" id="ins-download">Download the new file</button></div>
</div>
<noscript><p>The instrument changer needs JavaScript, which runs only in your browser.</p></noscript>
</section>
<h2 id="how-to">How to change an instrument</h2>
<ol>
<li>Choose your .mid file. Each part is listed with its channel, its track name and the instrument it uses now.</li>
<li>Pick a new instrument next to the part you want to change. Leave the others on <strong>Keep</strong>.</li>
<li>Press <strong>Make the new file</strong>, then play it or download it. Notes, timing and volume stay the same.</li>
</ol>
<p>The <a href="/tools/midi-player/">MIDI player</a> on this site uses simple built-in sounds, so a violin and a cello sound alike there. Your keyboard, phone or music program uses its own sounds for the same numbers.</p>
<h2 id="why">Why the old sound keeps coming back</h2>
<p>You change the sound on your keyboard or in your player, press play again, and the old one returns. That’s because the choice is stored in the file. A MIDI file has no sound in it. It has a short message, called a <strong>Program Change</strong>, that tells the device “use instrument 74 on channel 1”. Each time the song starts, the message is sent again. Some songs send it in the middle too.</p>
<p>This tool changes the messages themselves, every one of them, so the new instrument stays. If a part uses two instruments during the song, they’re listed separately and you can change either.</p>
<h2 id="example">A worked example</h2>
<p>In the sample band, the flute melody is on channel 1. The message for it is two bytes: <code>C0 ${hex(73)}</code>. <code>C0</code> means “Program Change on channel 1”, and <code>${hex(73)}</code> is ${73} in decimal. General MIDI lists count from 1, so that’s instrument 74, ${GM_PROGRAMS[73]}. Pick 41, ${GM_PROGRAMS[40]}, and the bytes become <code>C0 ${hex(40)}</code>. The other bytes of the melody don’t change.</p>
<p>If you write these bytes by hand, remember that every event in a file starts with a delta time. At the start of a track that’s <code>00</code>, so you’d write <code>00 C0 ${hex(40)}</code> and make the track length 3 bytes longer. The <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a> shows where each byte is.</p>
<h2 id="no-instrument">Parts with “No instrument set”</h2>
<p>Some files never choose an instrument. Most devices then play a piano, or whatever was used last on that channel. Pick one here and the tool adds the missing message before the first note.</p>
<h2 id="channels">When to change the channel</h2>
<ul>
<li>Your keyboard or synth only listens to one channel, often channel 1.</li>
<li>Two parts share a channel but should have different sounds. Split them into files by track with the <a href="/tools/midi-track-splitter/">MIDI track splitter</a>, move one to a free channel here, then put them back together with the <a href="/tools/midi-merger/">MIDI merger</a>.</li>
<li>Drums were saved on the wrong channel. In General MIDI, channel 10 is the drum channel, and any note on it plays a drum sound.</li>
</ul>
<h2 id="list">General MIDI instrument numbers</h2>
<p>These are the numbers as most lists and keyboards show them, from 1 to 128. In the file each is stored one lower, from 0 to 127.</p>
<dl class="ins-gm">
${rows}
</dl>
<h2 id="limits">Limits</h2>
<ul>
<li>The file stores a number, not a sound. A device that doesn’t follow General MIDI may play something else for the same number.</li>
<li>If the part used a sound from another bank, the bank is set back to 0, where General MIDI devices keep the standard sounds. Other instruments on that channel keep their own bank.</li>
<li>Drum kits other than the standard one work on GS and General MIDI 2 devices. Others ignore the number and keep their only kit.</li>
<li>Some files pick sounds with System Exclusive messages made for one synth model. Those are kept as they are, and may still override the instrument on that model.</li>
<li>Format 2 files hold separate patterns. Save them as files with the track splitter first.</li>
</ul>
<p>Sources: the <a href="https://midi.org/general-midi-level-1">General MIDI page</a> and <a href="https://midi.org/specifications">specifications</a> of the MIDI Association. More on Program Change is in the <a href="/midi-messages/">MIDI messages guide</a>. The code is the tested module <a href="/assets/tools/instrument-core.mjs">instrument-core.mjs</a>.</p>`,
};
