import { code } from '../../src/examples/source.mjs';

const WEB = `const access = await navigator.requestMIDIAccess();
const out = access.outputs.values().next().value;
out.send([0x90, 60, 100]);                         // Note On now
out.send([0x80, 60, 0], performance.now() + 500);   // Note Off in 500 ms`;

const RTMIDI = `#include <chrono>
#include <thread>
#include <vector>
#include "RtMidi.h"

int main() {
    RtMidiOut out;                       // throws RtMidiError on failure
    if (out.getPortCount() == 0) return 1;
    out.openPort(0);
    std::vector<unsigned char> on{0x90, 60, 100}, off{0x80, 60, 0};
    out.sendMessage(&on);
    std::this_thread::sleep_for(std::chrono::milliseconds(500));
    out.sendMessage(&off);
}`;

const PYTHON = `import time
import rtmidi  # pip install python-rtmidi

out = rtmidi.MidiOut()
if out.get_ports():
    out.open_port(0)
    out.send_message([0x90, 60, 100])
    time.sleep(0.5)
    out.send_message([0x80, 60, 0])
    out.close_port()`;

export default {
  path: '/music-sdk/',
  kind: 'guide',
  order: 90,
  title: 'Music software SDKs and APIs compared',
  description: 'Compare Web Audio, Web MIDI, JUCE, RtMidi, PortMidi, libremidi and Python MIDI libraries, with licensing caveats and a checklist for choosing one.',
  updated: '2026-12-02',
  card: { rank: 9, name: 'Music software SDKs', summary: 'Compare browser and native audio and MIDI libraries, and pick one with a short checklist.', anchor: 'L004' },
  related: ['/web-midi-api/', '/web-audio-timing/', '/midi-files/', '/musicxml-basics/', '/midi-tutorial/', '/tools/musicxml-to-midi/', '/tools/midi-to-musicxml/'],
  content: `<h1>Music software SDKs and APIs</h1>
<p>Choose an API based on three things: where sound is made, how MIDI enters and leaves the app, and where users will run it. Below is a practical comparison of widely used options, the same task in three of them, and a checklist for deciding.</p>
<p>Looking for the Music Notation Library (MNL) SDK formerly described at this address? See <a href="https://www.arpegemusic.com/music-sdk.htm">Arpege Music’s MNL SDK page</a>.</p>

<h2 id="comparison">Comparison</h2>
<figure><table>
<thead><tr><th>Option</th><th>Language / platform</th><th>What it covers</th><th>Licence (verify)</th><th>Good fit</th></tr></thead>
<tbody>
<tr><td><a href="https://webaudio.github.io/web-audio-api/">Web Audio API</a></td><td>JavaScript, all current browsers</td><td>Audio graph, oscillators, sample playback, effects, AudioWorklet for custom DSP, a precise clock</td><td>Web standard, built into browsers</td><td>Browser instruments, players, education tools</td></tr>
<tr><td><a href="https://webaudio.github.io/web-midi-api/">Web MIDI API</a></td><td>JavaScript; Chromium-based browsers and desktop Firefox, not Safari</td><td>MIDI device input and output, sysex with extra permission</td><td>Web standard, built into supporting browsers</td><td>Patch editors, controller tools, browser DAWs</td></tr>
<tr><td><a href="https://juce.com/">JUCE</a></td><td>C++; Windows, macOS, Linux, iOS, Android</td><td>Applications and audio plug-ins (such as VST3 and AU), audio and MIDI I/O, GUI, DSP</td><td>Dual: an open-source copyleft option or commercial licences. Terms have changed between major versions.</td><td>Commercial plug-ins and desktop apps</td></tr>
<tr><td><a href="https://www.music.mcgill.ca/~gary/rtmidi/">RtMidi</a></td><td>C++ (bindings exist for other languages)</td><td>Real-time MIDI input and output over the platform APIs (CoreMIDI, ALSA, JACK, Windows Multimedia)</td><td>Permissive, MIT-style</td><td>Small native tools; pair with an audio library such as RtAudio or PortAudio</td></tr>
<tr><td><a href="https://github.com/PortMidi/portmidi">PortMidi</a></td><td>C</td><td>Real-time MIDI I/O with timestamped output</td><td>Permissive, MIT-style</td><td>C projects; the PortAudio companion</td></tr>
<tr><td><a href="https://github.com/celtera/libremidi">libremidi</a></td><td>Modern C++ (C++17 and later)</td><td>Real-time MIDI I/O and MIDI file reading/writing. A descendant of RtMidi and ModernMIDI that also works with MIDI 2.0 on some back ends.</td><td>Permissive (check the repository’s LICENSE file, which covers bundled code too)</td><td>New C++ code that wants a modern API</td></tr>
<tr><td><a href="https://mido.readthedocs.io/">mido</a> + <a href="https://github.com/SpotlightKid/python-rtmidi">python-rtmidi</a></td><td>Python</td><td>Messages, MIDI files and ports (python-rtmidi wraps RtMidi)</td><td>Permissive (MIT)</td><td>Scripts, batch file processing, test harnesses</td></tr>
<tr><td><a href="https://github.com/djipco/webmidi">WEBMIDI.js</a></td><td>JavaScript wrapper over Web MIDI</td><td>Friendlier events and note names on top of the Web MIDI API</td><td>Apache-2.0</td><td>Browser projects that would rather not parse bytes</td></tr>
<tr><td><a href="https://tonejs.github.io/">Tone.js</a></td><td>JavaScript framework over Web Audio</td><td>Synths, effects and a musical transport/scheduler</td><td>MIT</td><td>Browser music apps that need musical time quickly</td></tr>
</tbody></table></figure>
<p>Operating systems also provide MIDI directly: CoreMIDI on Apple platforms, the ALSA sequencer and raw MIDI interfaces on Linux, and on Windows both the long-standing Windows Multimedia MIDI API and Microsoft’s newer Windows MIDI Services. Check which one your target Windows versions provide. The cross-platform libraries above wrap these, and you rarely need to call them yourself unless you need a feature that a wrapper does not expose.</p>

<h2 id="licensing">Licensing caveats</h2>
<p>This table is a starting point, not legal advice. Licences change between versions, and the summary above may already be out of date. Before you commit, read the current licence file for the exact version you will ship. In general:</p>
<ul>
<li><strong>Permissive</strong> licences (MIT, BSD, Apache-2.0) allow closed-source use with attribution. Apache-2.0 adds patent and notice terms.</li>
<li><strong>Copyleft</strong> licences (GPL, AGPL) require you to release your source under the same terms when you distribute the program, and for AGPL, in some cases when users only interact with it over a network. Copyleft terms can also conflict with some app store rules.</li>
<li><strong>Dual-licensed</strong> frameworks offer copyleft for free and a commercial licence for closed-source products. Commercial tiers often depend on revenue or company size.</li>
<li><strong>Plug-in formats</strong> come with their own SDK terms, separate from your framework’s licence. Check each format you plan to ship.</li>
</ul>

<h2 id="same-task">The same note in three APIs</h2>
<p>Here is how to play middle C for half a second on the first MIDI output. Error handling is trimmed to the essentials. In the browser, Web MIDI timestamps the Note Off in advance:</p>
${code(WEB)}
<p>In C++ with RtMidi, the program sleeps between the messages, because RtMidi sends each message immediately:</p>
${code(RTMIDI)}
<p>In Python with python-rtmidi:</p>
${code(PYTHON)}
<p>The bytes are identical in all three, and the APIs differ mainly in how you find ports and how you time messages. The <a href="/web-midi-api/">Web MIDI guide</a> covers permissions, hot-plugging and timestamps in depth.</p>

<h2 id="checklist">Decision checklist</h2>
<ol>
<li><strong>Where will it run?</strong> Browser: Web Audio, plus Web MIDI if you need hardware. Safari and iPhone users will not have Web MIDI, so plan a fallback such as file import and export. Desktop or mobile app: a native library.</li>
<li><strong>Does it need to be a plug-in inside a DAW?</strong> Then you need a plug-in framework such as JUCE, or a format SDK directly. A MIDI I/O library alone is not enough.</li>
<li><strong>Does it make sound, or only move MIDI?</strong> MIDI-only tools (routers, editors, librarians) need just a MIDI library. Instruments need an audio engine as well.</li>
<li><strong>How tight is the timing?</strong> Live playing needs low audio latency (small buffers, native audio or AudioWorklet). Sequencing needs scheduling ahead of time (see <a href="/web-audio-timing/">audio timing</a>).</li>
<li><strong>Is the licence compatible with how you distribute?</strong> Closed-source, app store, open source, or internal use only. Check now, not at release.</li>
<li><strong>Do you need MIDI 2.0?</strong> Support is still uneven across operating systems and libraries. The Web MIDI API is MIDI 1.0 bytes only. Confirm with the current documentation of each option.</li>
<li><strong>Who will maintain it?</strong> Pick a language your team can debug at 2 a.m. Check that the project has recent releases and answers its issue reports.</li>
</ol>

<h2 id="portable">Keep portable code separate</h2>
<p>Put note and tempo data, MIDI encoding and scheduling rules in modules that can run without hardware or audio. Build thin adapters around the platform API. That lets you test an exported pattern byte for byte before you open a device, and switch libraries later without rewriting the music logic. This site follows that rule: its MIDI file code and the examples in these guides run unchanged in the browser and in Node’s test runner. For the data model, see <a href="/music-data-structures/">music data structures</a>. For file I/O, see the <a href="/midi-files/">Standard MIDI File guide</a>. For notation export, see <a href="/musicxml-basics/">MusicXML basics</a>.</p>`,
};
