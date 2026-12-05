// Web Audio metronome. A 25 ms timer books clicks ~100 ms ahead on AudioContext.currentTime;
// the visual indicator compares those booked times with the audio clock on each animation frame.
import { MIN_BPM, MAX_BPM, clampBpm, createTaps, tap, startPosition, scheduleUntil } from './metronome-core.mjs';
import { track } from '../usage.mjs';

const LOOKAHEAD = 0.1; // seconds booked ahead while visible
const HIDDEN_LOOKAHEAD = 1.0; // background tabs may run timers only about once a second
const TIMER_MS = 25;
const START_DELAY = 0.06;

const root = document.querySelector('#mt-tool');
if (root) {
  const $ = (sel) => root.querySelector(sel);
  const bpmInput = $('#mt-bpm');
  const bpmRange = $('#mt-bpm-range');
  const startButton = $('#mt-start');
  const tapButton = $('#mt-tap');
  const tapCount = $('#mt-tap-count');
  const beatsSelect = $('#mt-beats');
  const subSelect = $('#mt-sub');
  const volume = $('#mt-volume');
  const accent = $('#mt-accent');
  const dotsBox = $('#mt-dots');
  const beatText = $('#mt-beat');
  const status = $('#mt-status');

  const settings = {
    bpm: clampBpm(bpmInput.value) ?? 100,
    beats: Number(beatsSelect.value),
    subdivision: subSelect.value,
    accent: accent.checked,
  };

  let context, master, run, timer, frame, pos;
  let running = false;
  let queue = [];
  let taps = createTaps();
  const sources = new Set();

  // ---------- Controls ----------

  function setBpm(value, { announce = false } = {}) {
    const bpm = clampBpm(value);
    if (bpm === null) return;
    settings.bpm = bpm;
    bpmInput.value = bpm;
    bpmRange.value = bpm;
    bpmInput.removeAttribute('aria-invalid');
    if (announce) status.textContent = 'Tempo ' + bpm + ' BPM' + (running ? ', from the next beat.' : '.');
  }

  bpmInput.addEventListener('input', () => {
    const n = Number(bpmInput.value);
    const ok = bpmInput.value !== '' && Number.isFinite(n) && n >= MIN_BPM && n <= MAX_BPM;
    bpmInput.setAttribute('aria-invalid', String(!ok));
    if (ok) {
      settings.bpm = Math.round(n);
      bpmRange.value = settings.bpm;
    }
  });
  bpmInput.addEventListener('change', () => setBpm(bpmInput.value === '' ? settings.bpm : bpmInput.value, { announce: true }));
  bpmRange.addEventListener('input', () => setBpm(bpmRange.value));
  bpmRange.addEventListener('change', () => setBpm(bpmRange.value, { announce: true }));
  $('#mt-minus').addEventListener('click', () => setBpm(settings.bpm - 1, { announce: true }));
  $('#mt-plus').addEventListener('click', () => setBpm(settings.bpm + 1, { announce: true }));

  function renderDots() {
    const dots = [];
    for (let i = 0; i < settings.beats; i++) {
      const dot = document.createElement('span');
      dot.className = 'mt-dot' + (i === 0 && settings.accent ? ' mt-dot-accent' : '');
      dots.push(dot);
    }
    dotsBox.replaceChildren(...dots);
  }

  beatsSelect.addEventListener('change', () => {
    settings.beats = Number(beatsSelect.value);
    renderDots();
  });
  subSelect.addEventListener('change', () => { settings.subdivision = subSelect.value; });
  accent.addEventListener('change', () => {
    settings.accent = accent.checked;
    renderDots();
  });

  const gainFor = () => (Number(volume.value) / 100) ** 2;
  volume.addEventListener('input', () => {
    if (master) master.gain.setTargetAtTime(gainFor(), context.currentTime, 0.015);
  });

  // ---------- Sound ----------

  const VOICES = {
    accent: { hz: 1760, peak: 1, length: 0.06, type: 'triangle' },
    beat: { hz: 1320, peak: 0.7, length: 0.05, type: 'triangle' },
    sub: { hz: 880, peak: 0.3, length: 0.035, type: 'sine' },
  };

  function click(time, level) {
    const voice = VOICES[level];
    const osc = context.createOscillator();
    const env = context.createGain();
    osc.type = voice.type;
    osc.frequency.value = voice.hz;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.exponentialRampToValueAtTime(voice.peak, time + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, time + voice.length);
    osc.connect(env).connect(run);
    osc.start(time);
    osc.stop(time + voice.length + 0.01);
    sources.add(osc);
    osc.addEventListener('ended', () => {
      sources.delete(osc);
      env.disconnect();
    });
  }

  // ---------- Scheduler ----------

  function schedule() {
    const now = context.currentTime;
    const result = scheduleUntil(pos, now + (document.hidden ? HIDDEN_LOOKAHEAD : LOOKAHEAD), settings);
    pos = result.pos;
    for (const event of result.events) {
      if (event.time < now) continue; // a long stall: skip clicks that are already late rather than bunch them up
      click(event.time, event.level);
      queue.push(event);
    }
  }

  function draw() {
    const heard = context.currentTime - (context.outputLatency || context.baseLatency || 0);
    let current;
    while (queue.length && queue[0].time <= heard) current = queue.shift();
    if (current) {
      if (current.sub === 0) {
        const dots = dotsBox.children;
        for (let i = 0; i < dots.length; i++) dots[i].classList.toggle('mt-on', i === current.beat);
        beatText.textContent = 'Beat ' + (current.beat + 1) + ' of ' + settings.beats;
      }
      dotsBox.classList.toggle('mt-sub-flash', current.sub > 0);
    }
    frame = requestAnimationFrame(draw);
  }

  async function start() {
    try {
      context ??= new AudioContext({ latencyHint: 'interactive' });
      await context.resume();
    } catch {
      status.textContent = 'Web Audio is not available in this browser, so the metronome cannot play.';
      return;
    }
    if (running) return;
    track('metronome', 'play');
    if (!master) {
      master = context.createGain();
      master.connect(context.destination);
    }
    master.gain.value = gainFor();
    run = context.createGain();
    run.connect(master);
    queue = [];
    pos = startPosition(context.currentTime + START_DELAY, settings);
    running = true;
    schedule();
    timer = setInterval(schedule, TIMER_MS);
    frame = requestAnimationFrame(draw);
    startButton.textContent = 'Stop';
    startButton.classList.add('mt-running');
    status.textContent = 'Playing at ' + settings.bpm + ' BPM, ' + settings.beats + ' beats per bar.';
  }

  function stop() {
    if (!running) return;
    running = false;
    clearInterval(timer);
    cancelAnimationFrame(frame);
    // Silence now: cut the run's gain, detach it and cancel every booked click.
    run.gain.setValueAtTime(0, context.currentTime);
    run.disconnect();
    for (const osc of sources) {
      try { osc.stop(); } catch { /* already stopped */ }
    }
    sources.clear();
    queue = [];
    for (const dot of dotsBox.children) dot.classList.remove('mt-on');
    dotsBox.classList.remove('mt-sub-flash');
    beatText.textContent = 'Stopped';
    startButton.textContent = 'Start';
    startButton.classList.remove('mt-running');
    status.textContent = 'Stopped.';
  }

  const toggle = () => (running ? stop() : start());
  startButton.addEventListener('click', toggle);

  // ---------- Tap tempo ----------

  function registerTap(timeMs) {
    const result = tap(taps, timeMs);
    taps = result.state;
    if (result.bpm === null) {
      tapCount.textContent = '1 tap. Keep tapping.';
      return;
    }
    const bpm = clampBpm(result.bpm);
    setBpm(bpm);
    tapCount.textContent = result.count + ' taps: ' + bpm + ' BPM.';
    status.textContent = 'Tap tempo ' + bpm + ' BPM from ' + result.count + ' taps' + (running ? ', applied from the next beat.' : '.');
  }

  // pointerdown is closer to the moment of the tap than click. A click with detail 0 comes from the
  // keyboard (Enter or Space on the focused button); pointer clicks were already counted on pointerdown.
  tapButton.addEventListener('pointerdown', (event) => {
    if (event.button === 0) registerTap(event.timeStamp);
  });
  tapButton.addEventListener('click', (event) => {
    if (event.detail === 0) registerTap(event.timeStamp);
  });

  // ---------- Keyboard shortcuts ----------

  const FORM_FIELD = 'input, select, textarea, button, a[href], summary, [contenteditable]:not([contenteditable="false"])';
  const TEXT_FIELD = 'input:not([type="range"]):not([type="checkbox"]):not([type="radio"]):not([type="button"]), select, textarea, [contenteditable]:not([contenteditable="false"])';

  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target instanceof Element ? event.target : document.body;
    if (event.key === ' ' && !target.closest(FORM_FIELD)) {
      event.preventDefault();
      if (!event.repeat) toggle();
    } else if ((event.key === 't' || event.key === 'T') && !event.repeat && !target.closest(TEXT_FIELD)) {
      event.preventDefault();
      registerTap(event.timeStamp);
    }
  });

  // Stop cleanly if the page is put in the back/forward cache.
  window.addEventListener('pagehide', stop);

  renderDots();
  startButton.disabled = false;
  tapButton.disabled = false;
  status.textContent = 'Ready. Press Start or Space.';
}
