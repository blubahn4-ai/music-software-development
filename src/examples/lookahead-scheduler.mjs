// Look-ahead scheduling for Web Audio, shown on /web-audio-timing/.
// The context and timers are parameters, so test/guides.test.mjs can drive it with a fake clock.

// #region scheduler
/**
 * A coarse timer wakes up every `interval` ms and schedules every step that starts
 * before currentTime + `lookahead` seconds, using the sample-accurate audio clock.
 * onStep(stepIndex, timeInSeconds) must schedule audio at exactly that time.
 */
export function createScheduler({ context, bpm = 120, stepsPerBeat = 4, lookahead = 0.1, interval = 25, onStep, timers = globalThis }) {
  let timer = null;
  let nextTime = 0;
  let step = 0;

  function fill() {
    const secondsPerStep = 60 / bpm / stepsPerBeat;
    // A throttled timer (background tab) can wake up late: skip steps that are already
    // in the past instead of playing them all at once.
    while (nextTime < context.currentTime) {
      nextTime += secondsPerStep;
      step += 1;
    }
    while (nextTime < context.currentTime + lookahead) {
      onStep(step, nextTime);
      nextTime += secondsPerStep;
      step += 1;
    }
  }

  return {
    start(delay = 0.05) {
      if (timer !== null) return;
      step = 0;
      nextTime = context.currentTime + delay;
      fill();
      timer = timers.setInterval(fill, interval);
    },
    stop() {
      timers.clearInterval(timer);
      timer = null;
    },
    setTempo(newBpm) {
      bpm = newBpm; // applies from the next step that is not yet scheduled
    },
    get running() {
      return timer !== null;
    },
  };
}
// #endregion scheduler

// #region click
/** A short sine click with an attack and decay, so the waveform never jumps (no pop). */
export function click(context, time, { frequency = 1000, peak = 0.3, duration = 0.05, destination = context.destination } = {}) {
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(peak, time + 0.002); // 2 ms attack
  gain.gain.exponentialRampToValueAtTime(0.0001, time + duration); // exponential ramps cannot reach 0
  osc.connect(gain).connect(destination);
  osc.start(time);
  osc.stop(time + duration + 0.01);
  osc.onended = () => gain.disconnect();
  return osc;
}
// #endregion click

// #region metronome
/** Call from a click/keydown handler: browsers only start audio after a user gesture. */
export async function startMetronome(context, bpm = 120, beatsPerBar = 4) {
  await context.resume();
  const scheduler = createScheduler({
    context,
    bpm,
    stepsPerBeat: 1,
    onStep: (beat, time) => click(context, time, { frequency: beat % beatsPerBar === 0 ? 1500 : 1000 }),
  });
  scheduler.start();
  return scheduler; // later: scheduler.stop(), scheduler.setTempo(140)
}
// #endregion metronome

// #region bridge
/** Converts an AudioContext time (s) to a performance.now() time (ms), e.g. for MIDIOutput.send(). */
export function audioTimeToPerformanceTime(context, audioTime) {
  const { contextTime, performanceTime } = context.getOutputTimestamp();
  return performanceTime + (audioTime - contextTime) * 1000;
}
// #endregion bridge
