import { MIN_BPM, MAX_BPM, MIN_BEATS, MAX_BEATS } from '../../src/tools/metronome-core.mjs';

const START_BPM = 100;
const beatOptions = Array.from({ length: MAX_BEATS - MIN_BEATS + 1 }, (_, i) => i + MIN_BEATS)
  .map((n) => '<option value="' + n + '"' + (n === 4 ? ' selected' : '') + '>' + n + '</option>').join('');
const dots = Array.from({ length: 4 }, (_, i) => '<span class="mt-dot' + (i === 0 ? ' mt-dot-accent' : '') + '"></span>').join('');

export default {
  path: '/tools/metronome/',
  kind: 'tool',
  order: 62,
  title: 'Online metronome with tap tempo',
  description: 'Free online metronome: 20–300 BPM, 1–12 beats per bar, accent, eighth/triplet/sixteenth subdivisions and tap tempo, timed on the Web Audio clock.',
  updated: '2026-12-02',
  card: { rank: 12, name: 'Online metronome', summary: 'Steady clicks with accents, subdivisions and tap tempo, scheduled on the audio clock.' },
  related: ['/tools/bpm-delay-calculator/', '/web-audio-timing/', '/tools/step-sequencer/'],
  scripts: ['/assets/tools/metronome.mjs'],
  styles: ['/assets/tools/metronome.css'],
  content: `<h1>Online metronome</h1>
<p>Set a tempo, press Start, and practise. Tap a steady beat on the Tap button (or the T key) to match a song you are hearing. Space starts and stops the metronome when the cursor is not in a form field.</p>
<section class="tool mt" id="mt-tool" aria-labelledby="mt-heading">
<h2 id="mt-heading" class="visually-hidden">Metronome controls</h2>
<div class="mt-display">
<div class="mt-dots" id="mt-dots" aria-hidden="true">${dots}</div>
<p class="mt-beat" id="mt-beat" aria-hidden="true">Stopped</p>
</div>
<div class="mt-tempo">
<div class="mt-bpm-field"><label for="mt-bpm">Tempo (BPM, ${MIN_BPM}–${MAX_BPM})</label>
<div class="mt-stepper"><button type="button" id="mt-minus" aria-label="Slower: minus 1 BPM">−</button><input id="mt-bpm" type="number" min="${MIN_BPM}" max="${MAX_BPM}" step="1" value="${START_BPM}" inputmode="numeric"><button type="button" id="mt-plus" aria-label="Faster: plus 1 BPM">+</button></div></div>
<div class="mt-slider"><label for="mt-bpm-range">Tempo slider</label><input id="mt-bpm-range" type="range" min="${MIN_BPM}" max="${MAX_BPM}" step="1" value="${START_BPM}"></div>
</div>
<div class="mt-actions">
<button type="button" id="mt-start" class="mt-start" aria-keyshortcuts="Space" disabled>Start</button>
<button type="button" id="mt-tap" class="mt-tap" aria-keyshortcuts="T" aria-describedby="mt-tap-count" disabled>Tap tempo</button>
<span id="mt-tap-count" class="mt-tap-count">Tap at least twice.</span>
</div>
<div class="mt-options">
<div><label for="mt-beats">Beats per bar</label><select id="mt-beats">${beatOptions}</select></div>
<div><label for="mt-sub">Subdivision</label><select id="mt-sub"><option value="none">None</option><option value="eighths">Eighths (2 per beat)</option><option value="triplets">Triplets (3 per beat)</option><option value="sixteenths">Sixteenths (4 per beat)</option></select></div>
<div><label for="mt-volume">Volume</label><input id="mt-volume" type="range" min="0" max="100" step="1" value="70"></div>
<div class="mt-check"><input id="mt-accent" type="checkbox" checked><label for="mt-accent">Accent beat 1</label></div>
</div>
<p id="mt-status" class="mt-status" role="status" aria-live="polite">The metronome needs JavaScript and Web Audio.</p>
</section>
<h2 id="audio-clock">Why this metronome stays steady</h2>
<p>A browser timer such as <code>setTimeout</code> fires when the page's main thread is free, which can be several milliseconds late while the page redraws or garbage collects. Clicks played straight from a timer wobble by that much, and the error is easy to hear. This metronome uses the timer only to look ahead: every 25 ms it checks which clicks fall in the next 100 ms and books each one at an exact time on the Web Audio clock (<code>AudioContext.currentTime</code>). The audio hardware then plays them on time even if the timer itself runs late, because each click was booked before it was due.</p>
<p>A tempo change is picked up at the start of the next beat, so the beat you are in finishes at its old length and nothing jumps. The flashing beat indicator reads the same clock: each animation frame compares the booked click times with the current audio time, so the lights follow the sound rather than the timer. The <a href="/web-audio-timing/">guide to scheduling audio in JavaScript</a> explains the technique in code.</p>
<h2 id="tap-tempo">How tap tempo works</h2>
<p>Each tap is timed, and the tempo is the average of up to the last eight gaps between taps, so one uneven tap does not throw it off. Pause for more than two seconds and the next tap starts a new count. The result is rounded to a whole BPM.</p>
<p>Need the tempo as delay times? The <a href="/tools/bpm-delay-calculator/">BPM to milliseconds calculator</a> converts it into straight, dotted and triplet note lengths.</p>
<p class="mt-limit">Keep this tab in the foreground for the steadiest timing: some browsers slow timers in background tabs, so the metronome books clicks further ahead while the tab is hidden.</p>`,
};
