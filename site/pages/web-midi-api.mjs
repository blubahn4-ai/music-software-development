import { code, snippet } from '../../src/examples/source.mjs';

const FEATURE_DETECT = `if (!('requestMIDIAccess' in navigator)) {
  // Not supported (e.g. Safari) or not a secure context: offer file import/export instead.
}`;

const IFRAME = `<iframe src="https://tools.example/editor" allow="midi"></iframe>`;

const USE_IT = `import { getMidiAccess, explainMidiError, listPorts, watchInputs, playNote } from './web-midi-monitor.mjs';
import { describeMessage } from './midi-message.mjs';

button.addEventListener('click', async () => {
  let access;
  try {
    access = await getMidiAccess();             // permission prompt appears here
  } catch (error) {
    status.textContent = explainMidiError(error);
    return;
  }
  console.table(listPorts(access).inputs);
  watchInputs(access, (data) => console.log(describeMessage(data)));
  const output = access.outputs.values().next().value;
  if (output) playNote(output, { note: 60, durationMs: 300 });
});`;

const SYSEX = `const access = await navigator.requestMIDIAccess({ sysex: true });
output.send([0xf0, 0x7e, 0x7f, 0x06, 0x01, 0xf7]);   // Universal Identity Request
// Without sysex permission, sending F0 throws an InvalidAccessError.`;

export default {
  path: '/web-midi-api/',
  kind: 'guide',
  order: 25,
  title: 'Web MIDI API tutorial with working code',
  description: 'Use MIDI devices from JavaScript: permissions, requestMIDIAccess, inputs and outputs, timestamped send, hot-plugging, errors, browser support, plus a live monitor.',
  updated: '2026-12-02',
  card: { rank: 3, name: 'Web MIDI API guide', summary: 'Connect MIDI keyboards and synths to a web page, with permissions, timestamps, hot-plugging and a live monitor.' },
  related: ['/midi-messages/', '/midi-tutorial/', '/midi-troubleshooting/', '/web-audio-timing/', '/music-sdk/', '/tools/midi-cc-chart/', '/tools/midi-message-decoder/', '/web-audio-synthesizer/', '/tools/sysex-checksum-calculator/'],
  scripts: ['/assets/examples/web-midi-monitor.mjs'],
  content: `<h1>Web MIDI API guide</h1>
<p>The Web MIDI API lets a web page talk to MIDI devices: keyboards, drum pads, synthesizers, interfaces and virtual ports. It gives you lists of inputs and outputs, delivers incoming messages as byte arrays, and sends bytes with optional timestamps. It does not make sound (use <a href="/web-audio-timing/">Web Audio</a> for that), read files, or speak MIDI 2.0. It is MIDI 1.0 bytes in and out.</p>
<p>This guide covers everything a real app needs: support and permissions, access, ports, receiving, timestamped sending, hot-plugging, closing and error handling. Every code block comes from <a href="/assets/examples/web-midi-monitor.mjs">one module</a> that the site’s tests run against simulated ports. The <a href="#monitor">live monitor</a> on this page uses the same module.</p>

<h2 id="support">Browser support (as of December 2026)</h2>
<figure><table>
<thead><tr><th>Browser</th><th>Web MIDI</th><th>Notes</th></tr></thead>
<tbody>
<tr><td>Chrome, Edge, Opera and other Chromium-based desktop browsers</td><td>Yes</td><td>Permission prompt for all MIDI access, not only sysex</td></tr>
<tr><td>Chrome on Android</td><td>Yes</td><td>Which USB or Bluetooth devices appear depends on Android and the device</td></tr>
<tr><td>Firefox desktop</td><td>Yes, since version 108</td><td>Access is granted through a site-permission prompt that Firefox implements as an add-on install</td></tr>
<tr><td>Firefox for Android</td><td>No</td><td></td></tr>
<tr><td>Safari on macOS</td><td>No native support</td><td>Third-party extensions exist; do not assume your users have one</td></tr>
<tr><td>Safari and other browsers on iPhone and iPad</td><td>No</td><td>iOS browsers use WebKit, which does not implement Web MIDI</td></tr>
</tbody></table></figure>
<p>This table summarises MDN and caniuse compatibility data available in December 2026. Support changes, so check <a href="https://caniuse.com/midi">caniuse.com/midi</a> before you rely on a specific version. In code, detect the feature instead of checking the browser name, and give unsupported browsers something useful, such as importing and exporting <a href="/midi-files/">MIDI files</a>:</p>
${code(FEATURE_DETECT)}

<h2 id="requirements">Secure context, permission and iframes</h2>
<ul>
<li><strong>Secure context.</strong> <code>navigator.<wbr>requestMIDIAccess</code> exists only on pages served over HTTPS or from <code>http://localhost</code>. On plain HTTP it is simply <code>undefined</code>.</li>
<li><strong>Permission.</strong> Chrome used to prompt only for sysex. Starting with Chrome 124 (rolled out gradually), it asks before granting any MIDI access. Firefox also asks. Call <code>requestMIDIAccess()</code> from a button click, so the prompt appears when the user expects it, and explain beforehand why you need it.</li>
<li><strong>Sysex</strong> (system exclusive, used for patch dumps and firmware) needs <code>{ sysex: true }</code> and a stronger prompt. Request it only if you need it. Some users will refuse.</li>
<li><strong>Iframes.</strong> MIDI is controlled by the <code>midi</code> Permissions Policy feature. A cross-origin iframe needs <code>allow="midi"</code>:</li>
</ul>
${code(IFRAME)}

<h2 id="access">Requesting access and handling errors</h2>
${snippet('web-midi-monitor.mjs', 'access')}
<figure><table>
<thead><tr><th>Failure</th><th>Typical cause</th><th>What to tell the user</th></tr></thead>
<tbody>
<tr><td><code>requestMIDIAccess</code> is undefined</td><td>Unsupported browser, insecure page, or an iframe without <code>allow="midi"</code></td><td>Which browsers work, or offer a non-MIDI fallback</td></tr>
<tr><td><code>NotAllowedError</code> or <code>SecurityError</code></td><td>The user (or a policy) denied the permission, or denied it earlier and the browser remembered</td><td>How to re-allow MIDI in the site settings</td></tr>
<tr><td><code>NotSupportedError</code></td><td>The system cannot provide the requested options (for example sysex)</td><td>Try again without sysex, or on another system</td></tr>
<tr><td><code>InvalidStateError</code></td><td>The operating system’s MIDI service failed</td><td>Reconnect the device or restart the browser</td></tr>
<tr><td><code>AbortError</code></td><td>The request was interrupted, for example by navigation</td><td>Try again</td></tr>
</tbody></table></figure>
<p>Browsers and specification versions have used both <code>NotAllowedError</code> and <code>SecurityError</code> for a denied permission, so handle both. Do not retry in a loop: after a denial, browsers typically reject immediately until the user changes the site setting.</p>

<h2 id="ports">Listing inputs and outputs</h2>
<p><code>access.inputs</code> and <code>access.outputs</code> are map-like objects keyed by port id. Each port has these properties:</p>
<ul>
<li><code>id</code>: save it to remember the user’s choice.</li>
<li><code>name</code> and <code>manufacturer</code>.</li>
<li><code>type</code>: <code>"input"</code> or <code>"output"</code>.</li>
<li><code>state</code>: <code>"connected"</code> or <code>"disconnected"</code>.</li>
<li><code>connection</code>: <code>"open"</code>, <code>"closed"</code> or <code>"pending"</code>.</li>
</ul>
${snippet('web-midi-monitor.mjs', 'ports')}
<p>A device with several jacks appears as several ports, and names are not unique. Show the name to the user, but store the id. If a remembered id is missing, fall back to the name, then ask the user.</p>

<h2 id="receiving">Receiving messages</h2>
<p>Setting <code>onmidimessage</code> opens the port and starts delivery. If you use <code>addEventListener('midimessage', …)</code> instead, call <code>input.open()</code> yourself. Each event carries:</p>
<ul>
<li><code>event.data</code>: a <code>Uint8Array</code> holding one complete message, already split for you (no running status).</li>
<li><code>event.timeStamp</code>: the arrival time in the same millisecond timebase as <code>performance.now()</code>.</li>
</ul>
<p>Decode the bytes with the <a href="/midi-messages/#parser">message parser</a>. Two kinds of message flood a naive log:</p>
<ul>
<li>Clock (<code>F8</code>), 24 times per beat when a device sends sync.</li>
<li>Active Sensing (<code>FE</code>), several times per second from some keyboards.</li>
</ul>
<p>Filter them unless you need them. Sysex messages are delivered only if access was granted with <code>sysex: true</code>.</p>

<h2 id="sending">Sending with timestamps</h2>
<p><code>output.send(data, timestamp)</code> takes complete messages and an optional timestamp in the <code>performance.now()</code> timebase. Without a timestamp, or with one in the past, the message goes out immediately. A future timestamp lets the browser and the operating system deliver the message on time, even if your main thread is busy then. This is the MIDI counterpart of <a href="/web-audio-timing/#lookahead">scheduling Web Audio ahead</a>.</p>
${snippet('web-midi-monitor.mjs', 'send')}
<ul>
<li>Data must be complete, valid messages. Running status and stray data bytes throw a <code>TypeError</code>.</li>
<li>Sending sysex (<code>F0 … F7</code>) without sysex permission throws an <code>InvalidAccessError</code>.</li>
<li>To play MIDI in sync with Web Audio, convert audio-clock times with <a href="/web-audio-timing/#latency"><code>getOutputTimestamp()</code></a>.</li>
<li>The specification defines <code>output.clear()</code> to drop queued messages, but browser support has been inconsistent. A “panic” like the one above is the reliable way to silence a device. Remember that Note Offs you have already queued will still be sent.</li>
</ul>
${code(SYSEX)}
<p>Roland instruments only accept data-set SysEx with a correct checksum; the <a href="/tools/sysex-checksum-calculator/">SysEx checksum calculator</a> builds and checks those messages. To turn MIDI input into sound in the same page, see <a href="/web-audio-synthesizer/">building a Web Audio synthesizer</a>.</p>

<h2 id="hot-plug">Hot-plugging: the statechange event</h2>
<p>When a device is connected or disconnected, <code>access.onstatechange</code> fires with <code>event.port</code>. It also fires when a port’s <code>connection</code> changes, for example when you open it. The <code>watchInputs</code> helper above attaches a handler to any input that appears later, and lets the UI refresh its lists. When a device returns, look up the user’s saved port id again rather than holding on to the old object. A disconnected output’s <code>send()</code> may throw an <code>InvalidStateError</code>, so wrap user-triggered sends in <code>try</code>/<code>catch</code>.</p>

<h2 id="closing">Closing</h2>
<p>Set <code>onmidimessage = null</code> and call <code>port.close()</code> on ports you no longer need. There is no method to release the <code>MIDIAccess</code> object itself. Drop your references, and the browser closes everything when the page unloads. On some operating systems, an open port can block other applications from using the same device, so close ports when your app is idle or in the background.</p>

<section class="tool" id="monitor" data-midi-monitor aria-labelledby="monitor-heading">
<h2 id="monitor-heading">Live MIDI monitor</h2>
<p id="midi-status" role="status">The monitor needs JavaScript.</p>
<div class="actions"><button type="button" id="midi-connect">Connect MIDI devices</button></div>
<div id="midi-controls" hidden>
<p>Inputs: <span id="midi-inputs">none found</span></p>
<p><label for="midi-output">Output for test messages</label><br><select id="midi-output"></select></p>
<p><label><input type="checkbox" id="midi-hide-clock" checked> Hide clock (F8) and active sensing (FE)</label></p>
<div class="actions"><button type="button" id="midi-test">Send middle C</button><button type="button" id="midi-panic">All notes off</button><button type="button" id="midi-clear">Clear log</button></div>
</div>
<pre tabindex="0" role="log" aria-label="MIDI message log"><code id="midi-log"></code></pre>
</section>
<p>The monitor runs entirely in your browser and sends nothing unless you press a send button. Each line shows the arrival time, the input, the raw bytes in hex and the decoded message. If it reports that Web MIDI is unavailable or blocked, the <a href="/midi-troubleshooting/#web-midi">Web MIDI section of the troubleshooting guide</a> explains why.</p>

<h2 id="full-example">Using the module in your page</h2>
<p>Copy <a href="/assets/examples/web-midi-monitor.mjs">web-midi-monitor.mjs</a> and <a href="/assets/examples/midi-message.mjs">midi-message.mjs</a> into your project. The monitor also imports a note-name helper from this site’s <a href="/assets/lib/smf.mjs">MIDI library</a>. Copy that too, or replace the import with your own function. Then wire the module to a button:</p>
${code(USE_IT)}

<h2 id="testing">Testing without hardware</h2>
<ul>
<li><strong>Virtual ports.</strong> macOS has the IAC Driver (Audio MIDI Setup). On Linux, software synths and ALSA virtual MIDI devices show up as ports. On Windows, use a DAW or a virtual-port utility.</li>
<li><strong>Fake ports in unit tests.</strong> Every helper here takes its dependencies as arguments: <code>getMidiAccess({ nav })</code>, and ports that only need <code>send()</code> or <code>onmidimessage</code>. The site’s tests pass plain objects that record what was sent and fire fake events, so the whole flow runs in Node with no browser.</li>
<li><strong>Permission states.</strong> Test denial deliberately. Block MIDI in the site settings and check that your error message is useful.</li>
</ul>

<h2 id="libraries">Libraries</h2>
<p>If you would rather work with note names and events than with bytes, <a href="https://github.com/djipco/webmidi">WEBMIDI.js</a> (Apache-2.0) wraps this API. For a comparison with native options, see <a href="/music-sdk/">music software SDKs</a>. For what the bytes mean, see <a href="/midi-messages/">MIDI messages in bytes</a>. When devices don’t show up or notes stick, see <a href="/midi-troubleshooting/">MIDI troubleshooting</a>.</p>`,
};
