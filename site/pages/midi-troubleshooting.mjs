import { code } from '../../src/examples/source.mjs';

const PANIC_BYTES = `B0 40 00   sustain pedal off (CC 64 = 0)       } repeat for
B0 78 00   All Sound Off     (CC 120 = 0)      } channels B0
B0 7B 00   All Notes Off     (CC 123 = 0)      } through BF`;

const NOTE_TRACKER = `// Remember what is sounding so Stop can release exactly those notes.
const sounding = new Set(); // channel * 128 + note
function noteOn(out, ch, note, vel) { out.send([0x90 | ch, note, vel]); sounding.add(ch * 128 + note); }
function noteOff(out, ch, note) { out.send([0x80 | ch, note, 0]); sounding.delete(ch * 128 + note); }
function stopAll(out) {
  for (const key of sounding) out.send([0x80 | (key >> 7), key & 127, 0]);
  sounding.clear();
}`;

const issue = (id, title, { symptom, causes, check, fix }) => `<h2 id="${id}">${title}</h2>
<p><strong>Symptom:</strong> ${symptom}</p>
<h3>Likely causes</h3>${causes}
<h3>How to check</h3>${check}
<h3>Fix</h3>${fix}`;

export default {
  path: '/midi-troubleshooting/',
  kind: 'guide',
  order: 110,
  title: 'MIDI troubleshooting: stuck notes, no sound',
  description: 'Diagnose MIDI problems step by step: no sound, stuck notes, wrong octaves, latency and jitter, doubled notes, missing devices, Web MIDI errors and bad file imports.',
  updated: '2026-12-02',
  card: { rank: 5, name: 'MIDI troubleshooting', summary: 'Symptom, cause, check and fix for silence, stuck notes, wrong octaves, timing, loops and file imports.' },
  related: ['/midi-messages/', '/web-midi-api/', '/midi-files/', '/web-audio-timing/', '/tools/midi-note/', '/tools/midi-file-analyzer/', '/tools/midi-format-converter/'],
  content: `<h1>MIDI troubleshooting</h1>
<p>MIDI faults are easiest to find when you look at the bytes rather than at the sound. Each section below goes from the symptom to the likely causes, how to check each one, and the fix. The checks use free tools on this site:</p>
<ul>
<li>The <a href="/web-midi-api/#monitor">live MIDI monitor</a> for messages from devices.</li>
<li>The <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a> for files.</li>
<li>The <a href="/tools/midi-player/">MIDI player</a> to hear a file without your DAW’s settings in the way.</li>
<li>The <a href="/tools/midi-cc-chart/">CC chart</a> to decode controller numbers.</li>
</ul>
<figure><table>
<thead><tr><th>Symptom</th><th>Check first</th></tr></thead>
<tbody>
<tr><td><a href="#no-sound">No sound</a></td><td>Do messages arrive at all? Then check the channel, the instrument and the volume.</td></tr>
<tr><td><a href="#stuck-notes">Notes keep sounding</a></td><td>Note Off missing or on another channel; sustain CC 64 stuck on</td></tr>
<tr><td><a href="#octave">Wrong octave or note names</a></td><td>C3/C4 naming convention, transpose settings</td></tr>
<tr><td><a href="#timing">Late, uneven or drifting timing</a></td><td>Audio buffer size, timer-based scheduling, tempo map</td></tr>
<tr><td><a href="#doubled">Doubled notes or flams</a></td><td>Local control, MIDI thru/echo, loops</td></tr>
<tr><td><a href="#devices">Device not listed</a></td><td>Operating system’s MIDI device list, cable, drivers, another app holding the port</td></tr>
<tr><td><a href="#web-midi">Web MIDI errors in the browser</a></td><td>Browser support, HTTPS, permission</td></tr>
<tr><td><a href="#file-import">File imports wrong</a></td><td>Format 0 vs 1, tempo events, PPQ</td></tr>
<tr><td><a href="#controllers">Knobs or pedals do nothing</a></td><td>CC number and channel, the receiver’s mapping</td></tr>
</tbody></table></figure>

${issue('no-sound', 'No sound', {
  symptom: 'keys are pressed or a file plays, but nothing is heard.',
  causes: `<ul>
<li><strong>Messages never reach the receiver.</strong> The wrong output port is selected, the DAW’s MIDI input is disabled in its preferences, or the track is not record-armed or monitoring.</li>
<li><strong>Channel mismatch.</strong> The controller sends on channel 1 and the instrument listens on channel 2. Many hardware synths have a fixed receive channel.</li>
<li><strong>No instrument.</strong> A DAW MIDI track with no instrument plug-in, or an imported MIDI file whose tracks were created empty, is silent by design.</li>
<li><strong>Volume at zero.</strong> A file or controller sent CC 7 (volume) or CC 11 (expression) with value 0.</li>
<li><strong>Local control off.</strong> A keyboard with built-in sounds can disconnect its keys from its own sound engine (Local Off). It then plays only what comes back over MIDI.</li>
<li><strong>The audio side.</strong> The receiver gets the notes, but its audio output is muted or routed to another device.</li>
</ul>`,
  check: `<ol>
<li>Open the <a href="/web-midi-api/#monitor">monitor</a> and press a key. If nothing appears, the problem is upstream: the cable, the port or the device (see <a href="#devices">device not listed</a>).</li>
<li>Read the channel in the monitor’s output (<code>channel=1</code>) and compare it with the receiver’s setting.</li>
<li>For a file, open it in the <a href="/tools/midi-file-analyzer/">analyzer</a>. Check which channels carry notes, whether each has a Program Change, and whether CC 7 or CC 11 is set to 0.</li>
<li>Play the file in the <a href="/tools/midi-player/">MIDI player</a>. If it sounds there, the file is fine and the problem is in your DAW or synth setup.</li>
</ol>`,
  fix: '<p>Select the right port, set matching channels (or set the instrument to “omni”/any channel), assign an instrument, and send <code>Bn 07 64</code> (volume 100). On a keyboard with built-in sounds used with a DAW, turn Local Off <em>and</em> enable the DAW’s MIDI echo/thru, or turn Local On and disable the echo, but not both (see <a href="#doubled">doubled notes</a>).</p>',
})}

${issue('stuck-notes', 'Stuck notes (hanging notes)', {
  symptom: 'a note keeps sounding after the key is released, or after playback stops.',
  causes: `<ul>
<li><strong>Missing Note Off.</strong> Playback stopped, a cable was pulled, or an app crashed between a Note On and its Note Off. A program that stops a sequence without releasing what is sounding will leave notes hanging.</li>
<li><strong>Note Off that does not match.</strong> A release only ends a note with the same channel and note number. If transpose, octave shift or the split point changes while a key is held, the release goes to a different note. A channel change has the same effect.</li>
<li><strong>Zero-velocity Note On not handled.</strong> Your parser treats <code>9n kk 00</code> as a new note instead of a release.</li>
<li><strong>Sustain stuck on.</strong> CC 64 was left at 127, or the pedal is wired with reversed polarity. A pedal plugged in after the keyboard was switched on can read as pressed when it is released. Many keyboards detect polarity at power-on.</li>
<li><strong>Duplicated Note Ons</strong> from a MIDI loop: two Ons and one Off leave one voice sounding on some synths.</li>
<li><strong>Zero-length notes in a file.</strong> If the Off sorts before the On on the same tick, the note starts and never ends.</li>
</ul>`,
  check: `<ol>
<li>In the <a href="/web-midi-api/#monitor">monitor</a>, play the stuck key and look for its Note Off. Check that the channel and note number match the Note On.</li>
<li>Watch for <code>controlChange controller=64</code>. A value of 127 that never returns to 0 is a stuck pedal.</li>
<li>For a file, inspect the events in the <a href="/tools/midi-file-analyzer/">analyzer</a> and look for a Note On without a later release of the same note on the same channel.</li>
</ol>`,
  fix: `<p>To silence everything now, send a “panic” on all 16 channels. Release sustain first: by specification, All Notes Off does not cut notes that the sustain pedal is holding.</p>
${code(PANIC_BYTES)}
<p>The <a href="/web-midi-api/#sending">Web MIDI guide</a> has a <code>panic()</code> function that sends exactly this. Some devices ignore CC 120 or CC 123. In that case, send a Note Off for every note on every channel (128 × 16 messages), or power-cycle the device. In your own code, track what is sounding and release it on Stop. Apply transpose when the note starts, and store the transposed number for its release:</p>
${code(NOTE_TRACKER)}
<p>For pedal polarity, unplug and replug the pedal with the keyboard off, or use the keyboard’s polarity setting. The <a href="/tools/midi-cc-chart/#cc-64">CC 64 entry</a> in the CC chart describes the sustain controller.</p>`,
})}

${issue('octave', 'Wrong octave or wrong note names', {
  symptom: 'a part plays an octave too high or low, or two programs disagree on what a note is called.',
  causes: `<ul>
<li><strong>Naming convention, not pitch.</strong> MIDI note 60 is middle C everywhere, but depending on the product it is labelled C3, C4 or, less often, C5. This site uses C4. A “C3” in one program and a “C4” in another can be the same note.</li>
<li><strong>Real transposition.</strong> An octave button on the controller, a transpose setting on the DAW track, an instrument’s own octave or coarse-tune parameter, or a transposing instrument patch.</li>
<li><strong>Drum maps.</strong> On General MIDI channel 10, note numbers select drum sounds, so “wrong notes” there usually mean the drum map is wrong, not the pitch.</li>
</ul>`,
  check: '<p>Compare <em>note numbers</em>, not names. The <a href="/web-midi-api/#monitor">monitor</a> prints both (<code>note=60 (C4)</code>). The <a href="/tools/midi-note/">note calculator</a> converts any number to a name and frequency, and plays it, so you can match it by ear.</p>',
  fix: '<p>If the numbers match, only the labels differ: change the display setting, or tell your users which convention you use. If the numbers differ by 12, find the transpose setting that adds it. To shift a whole file deliberately, use the <a href="/tools/midi-transposer/">MIDI transposer</a>.</p>',
})}

${issue('timing', 'Latency, jitter and drift', {
  symptom: 'notes sound late after a key press (latency), unevenly (jitter), or slowly drift away from another device or the audio (drift).',
  causes: `<ul>
<li><strong>Latency</strong> usually comes from audio, not MIDI. Large audio buffers, Bluetooth headphones and heavy plug-ins all add delay between a note arriving and its sound.</li>
<li><strong>Jitter</strong> comes from scheduling with <code>setTimeout</code> or similar timers, which run late when the main thread is busy. MIDI over Bluetooth LE and busy USB hubs also add variable delay. On a 5-pin DIN cable each byte takes 320 µs, so a 10-note chord (30 bytes) is spread over about 9.6 ms, or about 6.7 ms with running status.</li>
<li><strong>Drift</strong> means two clocks disagree: both devices think they are the master, the tempo map was ignored on import, or MIDI clock (<code>F8</code>) is being followed without smoothing.</li>
</ul>`,
  check: `<ul>
<li>Compare timestamps in the <a href="/web-midi-api/#monitor">monitor</a>. Even gaps there mean the input is steady and the delay is in the sound path.</li>
<li>Check the audio buffer size in your DAW or audio settings. In the browser, read <code>AudioContext.baseLatency</code> and <code>outputLatency</code>.</li>
<li>Count clock sources: exactly one device should send <code>F8</code>/<code>FA</code>/<code>FC</code>, and every other device should follow it.</li>
</ul>`,
  fix: '<p>Lower the audio buffer size, use wired headphones for playing, and request <code>latencyHint: \'interactive\'</code> in Web Audio. In code, schedule ahead with timestamps rather than timers. Use the <a href="/web-audio-timing/#lookahead">look-ahead scheduler</a> for audio, and timestamped <a href="/web-midi-api/#sending"><code>send()</code></a> for MIDI. Make one device the clock master, and average incoming clock intervals before deriving a tempo. Use the <a href="/tools/bpm-delay-calculator/">BPM calculator</a> to check what the spacing should be.</p>',
})}

${issue('doubled', 'Doubled notes, flams and MIDI loops', {
  symptom: 'each note sounds twice or slightly flammed, notes pile up, or a device becomes unresponsive while the MIDI activity light stays on.',
  causes: `<ul>
<li><strong>Local control on plus DAW echo.</strong> The keyboard plays its own sound, and the DAW echoes the same notes back to it.</li>
<li><strong>Soft thru.</strong> A device forwards its input to its output, and the output is routed back to the input, directly or through a computer.</li>
<li><strong>Software loops.</strong> An app forwards input to an output, and that output is (directly or via a virtual port) one of its inputs. Each pass doubles the traffic until the port chokes.</li>
<li><strong>Two listeners.</strong> Two apps, or two tracks set to “all inputs”, play the same incoming notes.</li>
</ul>`,
  check: '<p>In the <a href="/web-midi-api/#monitor">monitor</a>, a loop shows every message twice (or endlessly) within a millisecond or two, often on two different inputs. Disconnect outputs one at a time until the duplicates stop.</p>',
  fix: '<p>Choose one path: Local Off with DAW echo, or Local On without it. Disable soft thru on devices that don’t need it. In your own forwarding code, never send to the port you are reading from, and if several ports could form a loop, tag or filter forwarded messages.</p>',
})}

${issue('devices', 'Device not detected', {
  symptom: 'the controller or interface does not appear in the port list.',
  causes: `<ul>
<li><strong>Cable or power.</strong> A charge-only USB cable has no data lines. Unpowered hubs may not supply enough current.</li>
<li><strong>Drivers.</strong> Most current USB MIDI devices are <em>class compliant</em>: they work with the drivers built into macOS, Windows, Linux, iOS and Android. Older or more complex devices may need the manufacturer’s driver, and some offer a class-compliant mode in their settings.</li>
<li><strong>Port held by another app.</strong> On Windows, many MIDI drivers have historically allowed only one application to open a port at a time, so a running DAW can hide a device from a browser.</li>
<li><strong>The app started before the device.</strong> Some programs only scan for devices at startup. (Web MIDI reports new devices through <code>statechange</code>.)</li>
</ul>`,
  check: '<p>First ask the operating system: Audio MIDI Setup on macOS, Device Manager on Windows, or <code>aconnect -l</code> / <code>amidi -l</code> on Linux. If the device is missing there, the problem is the cable, the power or the driver, not your app. If it is listed there but not in your app, look for another app holding the port, or restart the app.</p>',
  fix: '<p>Use a known data cable plugged directly into the computer. Install the manufacturer’s driver if the device is not class compliant. Close other MIDI apps. Restart the app (or browser) after connecting.</p>',
})}

${issue('web-midi', 'Web MIDI errors in the browser', {
  symptom: 'a web MIDI app says MIDI is unsupported, permission was denied, or no devices are found.',
  causes: `<ul>
<li><strong><code>navigator.<wbr>requestMIDIAccess</code> is undefined.</strong> The browser does not implement Web MIDI (Safari, and every browser on iPhone and iPad). Or the page is not a secure context (plain HTTP), or it runs in an iframe without <code>allow="midi"</code>.</li>
<li><strong><code>NotAllowedError</code> / <code>SecurityError</code>.</strong> The user or a policy blocked MIDI, possibly on an earlier visit. Chrome asks permission for all MIDI access starting with version 124, so older code that never expected a prompt can break.</li>
<li><strong>Sysex refused.</strong> The page asked for <code>{ sysex: true }</code> and the user declined, or it sent <code>F0</code> without sysex permission (an <code>InvalidAccessError</code>).</li>
<li><strong>Empty port lists.</strong> Access was granted, but the operating system sees no devices (see <a href="#devices">device not detected</a>).</li>
</ul>`,
  check: '<p>Open the <a href="/web-midi-api/#monitor">monitor</a>: it reports which of these cases applies. In Chrome, the site information icon in the address bar shows the MIDI permission. The <a href="/web-midi-api/#support">browser support table</a> lists current support.</p>',
  fix: '<p>Use a supported browser over HTTPS (or localhost). Allow MIDI in the site settings, then reload. Request sysex only when the feature needs it. Developers should catch every rejection and show the user what to do. The <a href="/web-midi-api/#access">error table</a> has wording you can reuse.</p>',
})}

${issue('file-import', 'MIDI files that import incorrectly', {
  symptom: 'everything lands on one track, the tempo is wrong, notes are in the wrong place, instruments are wrong, or notes are missing.',
  causes: `<ul>
<li><strong>Format 0 vs format 1.</strong> A format 0 file has one track holding all channels, and many DAWs import it as one track. Format 1 keeps one track per part.</li>
<li><strong>Tempo.</strong> No tempo event means 120 BPM. In format 1, tempo events belong in the first track. Files that put them elsewhere, and DAWs set to ignore file tempo, both give wrong speeds.</li>
<li><strong>Division.</strong> A reader that assumes a PPQ instead of reading the header misplaces every note. SMPTE-division files are not supported by some programs.</li>
<li><strong>Instruments.</strong> Missing Program Changes, or bank select messages that the receiving synth does not understand. Drums not on channel 10 play as pitched notes under General MIDI.</li>
<li><strong>Missing or doubled notes.</strong> Parsers that ignore running status or zero-velocity Note Ons. Truncated files whose track length runs past the end.</li>
<li><strong>Garbled names or lyrics.</strong> Text events have no declared encoding.</li>
</ul>`,
  check: '<p>Open the file in the <a href="/tools/midi-file-analyzer/">MIDI file analyzer</a>. Inspect the header (format, track count, division), then the tempo events, channels and Program Changes, and compare them with what the importer did. Then play it in the <a href="/tools/midi-player/">MIDI player</a> to hear the file as written.</p>',
  fix: '<p>Use your DAW’s “split by channel” option for format 0 files, or re-export as format 1. Enable “import tempo” (or the equivalent) in the DAW. Add Program Changes at tick 0 for each channel. If you are writing the exporter, check it against the <a href="/midi-files/#pitfalls">MIDI file pitfalls</a>, and test your reader with the <a href="/midi-test-files/">MIDI test files</a>.</p>',
})}

${issue('controllers', 'Knobs, faders or pedals do nothing', {
  symptom: 'notes play, but moving a control has no effect.',
  causes: '<ul><li>The control sends a CC number that the receiver does not map to anything. For example, CC 74 changes brightness only if the synth patch assigns it.</li><li>The control sends on a different channel from the notes.</li><li>The control sends NRPN/RPN sequences or 14-bit pairs, which the receiver only understands as complete sequences.</li><li>It sends Program Changes or notes instead of CCs (a controller in a different mode or preset).</li></ul>',
  check: '<p>Move the control with the <a href="/web-midi-api/#monitor">monitor</a> open and note the CC number, channel and value range. Look the number up in the <a href="/tools/midi-cc-chart/">CC chart</a> (for example, <a href="/tools/midi-cc-chart/#cc-74">CC 74</a>).</p>',
  fix: '<p>Use “MIDI learn” in the receiver, or remap the controller to a CC that the receiver already understands. Make sure notes and controls share a channel. For RPN-based parameters such as pitch bend range, send the full sequence shown in <a href="/midi-messages/#control-change">Control Change</a>.</p>',
})}

<p>Still stuck? Reduce the problem to the bytes. Capture what is sent with the monitor or the analyzer, and compare it with <a href="/midi-messages/">MIDI messages in bytes</a>. Once you can see the bytes, the cause is usually clear.</p>`,
};
