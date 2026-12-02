// Web MIDI helpers plus the live monitor on /web-midi-api/.
// The helpers take their dependencies as arguments so they can be tested in Node with fake ports.
import { noteName } from '../lib/smf.mjs';
import { describeMessage, toHex } from './midi-message.mjs';

// #region access
export class MidiUnavailableError extends Error {
  name = 'MidiUnavailableError';
}

/** Requests MIDI access, or throws MidiUnavailableError when the API is missing. */
export async function getMidiAccess({ sysex = false, nav = globalThis.navigator } = {}) {
  if (typeof nav?.requestMIDIAccess !== 'function') {
    throw new MidiUnavailableError(
      globalThis.isSecureContext === false
        ? 'Web MIDI needs a secure context: load the page over HTTPS or from http://localhost.'
        : 'This browser does not provide the Web MIDI API. Try a current Chrome, Edge or Firefox on desktop.',
    );
  }
  return nav.requestMIDIAccess({ sysex });
}

/** Turns a rejection from requestMIDIAccess into advice a user can act on. */
export function explainMidiError(error) {
  switch (error?.name) {
    case 'MidiUnavailableError':
      return error.message;
    case 'NotAllowedError': // current spec and browsers
    case 'SecurityError': // older spec text and implementations
      return 'MIDI access was blocked. Allow MIDI for this site in the browser’s site settings, then try again.';
    case 'NotSupportedError':
      return 'This system cannot provide MIDI with the requested options (for example sysex).';
    case 'InvalidStateError':
      return 'The operating system’s MIDI service reported an error. Reconnect the device or restart the browser.';
    case 'AbortError':
      return 'The MIDI request was interrupted. Reload the page and try again.';
    default:
      return 'MIDI could not start: ' + (error?.message ?? String(error));
  }
}
// #endregion access

// #region ports
/** Plain-object snapshot of every port, for display or logging. */
export function listPorts(access) {
  const info = (p) => ({ id: p.id, name: p.name, manufacturer: p.manufacturer, state: p.state, connection: p.connection });
  return { inputs: [...access.inputs.values()].map(info), outputs: [...access.outputs.values()].map(info) };
}

/**
 * Listens to every input, including devices plugged in later.
 * onMessage(data: Uint8Array, timeStamp: number, input) runs once per complete message.
 * Returns a function that stops listening and closes the inputs.
 */
export function watchInputs(access, onMessage, onChange = () => {}) {
  const attach = (input) => {
    input.onmidimessage = (event) => onMessage(event.data, event.timeStamp, input); // also opens the port
  };
  access.inputs.forEach(attach);
  access.onstatechange = (event) => {
    const { port } = event;
    if (port.type === 'input' && port.state === 'connected' && !port.onmidimessage) attach(port);
    onChange(port);
  };
  return () => {
    access.onstatechange = null;
    access.inputs.forEach((input) => {
      input.onmidimessage = null;
      input.close();
    });
  };
}
// #endregion ports

// #region send
/** Schedules a note on an output. Timestamps are in the performance.now() timebase (milliseconds). */
export function playNote(output, { note = 60, velocity = 100, channel = 1, durationMs = 500, at = performance.now() } = {}) {
  const ch = channel - 1; // 0–15 on the wire
  output.send([0x90 | ch, note, velocity], at);
  output.send([0x80 | ch, note, 0], at + durationMs);
}

/** "Panic": sustain off, All Sound Off (CC 120) and All Notes Off (CC 123) on all 16 channels. */
export function panic(output) {
  for (let ch = 0; ch < 16; ch++) {
    output.send([0xb0 | ch, 64, 0]);
    output.send([0xb0 | ch, 120, 0]);
    output.send([0xb0 | ch, 123, 0]);
  }
}
// #endregion send

/** One readable line per message, e.g. "90 3C 64  noteOn channel=1 note=60 (C4) velocity=100". */
export function formatMessage(data) {
  const { type, status, ...fields } = describeMessage(data);
  if ('note' in fields) fields.note = `${fields.note} (${noteName(fields.note)})`;
  const details = Object.entries(fields).map(([k, v]) => `${k}=${v}`).join(' ');
  return `${toHex(data.length > 12 ? data.slice(0, 12) : data)}${data.length > 12 ? ' …' : ''}  ${type}${details ? ' ' + details : ''}`;
}

// ---------------------------------------------------------------- page UI (only on pages with a [data-midi-monitor] element)

const NOISY = new Set([0xf8, 0xfe]); // clock and active sensing arrive many times per second

function startMonitorUi(root) {
  const $ = (id) => root.querySelector('#' + id);
  const status = $('midi-status');
  const connect = $('midi-connect');
  const controls = $('midi-controls');
  const outputs = $('midi-output');
  const inputs = $('midi-inputs');
  const log = $('midi-log');
  const hideNoisy = $('midi-hide-clock');
  const lines = [];
  let access = null;

  const write = (text) => {
    lines.push(text);
    if (lines.length > 200) lines.shift();
    log.textContent = lines.join('\n');
    log.parentElement.scrollTop = log.parentElement.scrollHeight; // the log is a <code> inside a <pre>
  };
  const refresh = () => {
    const { inputs: ins, outputs: outs } = listPorts(access);
    inputs.textContent = ins.length ? ins.map((p) => `${p.name} (${p.state})`).join(', ') : 'none found';
    const selected = outputs.value;
    outputs.replaceChildren(...outs.map((p) => new Option(`${p.name} (${p.state})`, p.id)));
    if (outs.some((p) => p.id === selected)) outputs.value = selected;
    $('midi-test').disabled = $('midi-panic').disabled = outs.length === 0;
  };
  const selectedOutput = () => access?.outputs.get(outputs.value);

  if (typeof navigator.requestMIDIAccess !== 'function') {
    connect.disabled = true;
    status.textContent = window.isSecureContext
      ? 'This browser does not provide the Web MIDI API, so the monitor cannot run here. The code on this page still applies in browsers that do.'
      : 'Web MIDI needs a secure context (HTTPS or localhost), so the monitor cannot run on this page.';
    return;
  }

  connect.addEventListener('click', async () => {
    connect.disabled = true;
    status.textContent = 'Waiting for the browser’s MIDI permission…';
    try {
      access = await getMidiAccess();
    } catch (error) {
      status.textContent = explainMidiError(error);
      connect.disabled = false;
      return;
    }
    controls.hidden = false;
    status.textContent = 'Connected. Play something on a MIDI input, or plug in a device: the lists update automatically.';
    refresh();
    watchInputs(
      access,
      (data, timeStamp, input) => {
        if (hideNoisy.checked && NOISY.has(data[0])) return;
        write(`${(timeStamp / 1000).toFixed(3)}s  ${input.name}  ${formatMessage(data)}`);
      },
      (port) => {
        write(`— ${port.type} “${port.name}” is ${port.state} (${port.connection})`);
        refresh();
      },
    );
  });
  $('midi-test').addEventListener('click', () => {
    const output = selectedOutput();
    if (!output) return;
    try {
      playNote(output, { note: 60, velocity: 100, durationMs: 400 });
      write(`→ sent 90 3C 64, then 80 3C 00 400 ms later, to ${output.name}`);
    } catch (error) {
      write(`→ send failed: ${error.message}`);
    }
  });
  $('midi-panic').addEventListener('click', () => {
    const output = selectedOutput();
    if (!output) return;
    panic(output);
    write(`→ sent CC 64=0, CC 120=0 and CC 123=0 on all 16 channels to ${output.name}`);
  });
  $('midi-clear').addEventListener('click', () => {
    lines.length = 0;
    log.textContent = '';
  });
  status.textContent = 'Press “Connect MIDI devices”. The browser will ask for permission; nothing is sent until you press a send button.';
}

if (typeof document !== 'undefined') {
  const root = document.querySelector('[data-midi-monitor]');
  if (root) startMonitorUi(root);
}
