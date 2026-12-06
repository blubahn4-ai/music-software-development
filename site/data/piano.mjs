// Build-time markup for an accessible on-screen piano (buttons, one per key). Used by the chord identifier and the synth demo.
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const BLACK = new Set([1, 3, 6, 8, 10]);

/**
 * Two octaves of keys starting at a C (`low` = 48 or 60 …). `pressed: true` adds aria-pressed (toggle keys); otherwise keys are momentary.
 * Black keys are placed by class (bk-1 … bk-13) because the CSP forbids inline style attributes.
 */
export function piano(low, { pressed = false, label = 'Piano keyboard' } = {}) {
  if (low % 12) throw new RangeError('The keyboard must start on a C');
  const high = low + 23;
  const whites = [];
  const blacks = [];
  for (let n = low; n <= high; n++) {
    const name = NAMES[n % 12] + (Math.floor(n / 12) - 1);
    const attrs = `type="button" data-note="${n}" aria-label="${name}"${pressed ? ' aria-pressed="false"' : ''}`;
    if (BLACK.has(n % 12)) blacks.push(`<button ${attrs} class="black bk-${whites.length}"></button>`);
    else whites.push(`<button ${attrs} class="white">${n % 12 === 0 ? name : ''}</button>`);
  }
  // The wrapper scrolls sideways on phones so every key stays at least 24 px wide (WCAG 2.5.8); keys are buttons, so it is keyboard-reachable.
  return `<div class="piano-wrap"><div class="piano" role="group" aria-label="${label}">${whites.join('')}${blacks.join('')}</div></div>`;
}

