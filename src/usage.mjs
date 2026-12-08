// Privacy-friendly usage counting. Sends { tool, action, source } to /api/usage with navigator.sendBeacon,
// which never delays the page. Nothing about the file (name, contents, size) or the visitor is sent.
// Respects Global Privacy Control and Do Not Track. Never throws.
import { parseUsage } from './usage-schema.mjs';

const LIMIT = 60; // beacons per page view, so a stuck loop cannot flood the counter
let sent = 0;

export function optedOut(nav = globalThis.navigator) {
  return Boolean(nav && (nav.globalPrivacyControl === true || nav.doNotTrack === '1' || globalThis.doNotTrack === '1'));
}

/** Counts one action. tool and action must be in the allowlist; source is 'sample' | 'example' | 'file' | 'none'. */
export function track(tool, action, source = 'none') {
  try {
    if (globalThis.location?.origin !== 'https://music-software-development.com' ||
        globalThis.document?.body?.dataset?.usageCounting !== 'on') return false;
    const body = JSON.stringify({ tool, action, source });
    if (!parseUsage(body) || optedOut() || sent >= LIMIT || typeof navigator?.sendBeacon !== 'function') return false;
    sent++;
    return navigator.sendBeacon('/api/usage', new Blob([body], { type: 'text/plain' }));
  } catch {
    return false;
  }
}
