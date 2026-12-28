// What a synth remembers on each MIDI channel: program, bank, controllers, pitch bend, channel pressure and RPN values.
// A file cut out of a song, or placed after another one, only sounds right if that state is put back. No DOM.

/** Controllers that Reset All Controllers (CC 121) leaves alone, after the MIDI Association's RP-015. */
const KEPT_BY_RESET = new Set([0, 32, 7, 39, 10, 42, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 91, 92, 93, 94, 95]);
/** Their usual power-on values (General MIDI: volume 100, pan centred, reverb send 40). */
const POWER_ON = { 7: 100, 39: 0, 10: 64, 42: 0, 70: 64, 71: 64, 72: 64, 73: 64, 74: 64, 75: 64, 76: 64, 77: 64, 78: 64, 79: 64, 91: 40, 92: 0, 93: 0, 94: 0, 95: 0 };

const DATA = new Set([6, 38, 96, 97]);
const newChannel = () => ({ program: null, bank: null, programBank: null, controllers: new Map(), bend: null, pressure: null, rpn: new Map(), selected: null });

/** Follows channel events in order. `channels.get(n)` is the state of channel n (0–15), if it had any. */
export class ChannelState {
  channels = new Map();

  apply(e) {
    if (e.kind !== 'channel') return;
    if (!this.channels.has(e.channel)) this.channels.set(e.channel, newChannel());
    const c = this.channels.get(e.channel);
    if (e.type === 'programChange') { c.program = e.program; c.programBank = c.bank && { ...c.bank }; }
    else if (e.type === 'pitchBend') c.bend = e.data;
    else if (e.type === 'channelAftertouch') c.pressure = e.pressure;
    else if (e.type === 'controlChange') this.#controller(c, e.controller, e.value);
  }

  #controller(c, n, value) {
    if (n === 121) {
      for (const k of [...c.controllers.keys()]) if (!KEPT_BY_RESET.has(k)) c.controllers.delete(k);
      c.bend = null;
      c.pressure = null;
      c.selected = null;
    } else if (n >= 120) return; // the other channel mode messages act once and are not remembered
    else if (n === 0 || n === 32) c.bank = { ...(c.bank ?? {}), [n]: value };
    else if (n >= 98 && n <= 101) {
      // 101/100 pick a registered parameter (RPN), 99/98 a non-registered one (NRPN); 127/127 picks none.
      const kind = n >= 100 ? 'rpn' : 'nrpn';
      const s = c.selected?.kind === kind ? { ...c.selected } : { kind, msb: 127, lsb: 127 };
      if (n % 2) s.msb = value; else s.lsb = value;
      c.selected = s;
    } else if (DATA.has(n)) {
      const s = c.selected;
      if (!s || (s.msb === 127 && s.lsb === 127) || n > 38) return; // increments are relative, so they cannot be restated
      const key = `${s.kind}:${s.msb}:${s.lsb}`;
      c.rpn.set(key, { ...s, ...(c.rpn.get(key) ?? {}), [n]: value });
    } else c.controllers.set(n, value);
  }

  /** Channel messages (byte arrays) that put `channel` into its present state, from power-on. */
  restore(channel) {
    const c = this.channels.get(channel);
    if (!c) return [];
    const cc = (n, v) => [0xb0 | channel, n, v];
    const out = [];
    const bank = (b) => { for (const n of [0, 32]) if (b?.[n] !== undefined) out.push(cc(n, b[n])); };
    if (c.program !== null) { bank(c.programBank); out.push([0xc0 | channel, c.program]); }
    // A bank chosen after the last program change waits for the next one.
    if (c.bank && JSON.stringify(c.bank) !== JSON.stringify(c.program === null ? null : c.programBank)) bank(c.bank);
    for (const [n, v] of [...c.controllers].sort((a, b) => a[0] - b[0])) out.push(cc(n, v));
    const select = (s) => (s.kind === 'rpn' ? [cc(101, s.msb), cc(100, s.lsb)] : [cc(99, s.msb), cc(98, s.lsb)]);
    for (const r of c.rpn.values()) out.push(...select(r), ...[6, 38].filter((n) => r[n] !== undefined).map((n) => cc(n, r[n])));
    if (c.selected) out.push(...select(c.selected));
    else if (c.rpn.size) out.push(cc(101, 127), cc(100, 127));
    if (c.bend) out.push([0xe0 | channel, ...c.bend]);
    if (c.pressure !== null) out.push([0xd0 | channel, c.pressure]);
    return out;
  }

  /** Channel messages that take `channel` back to power-on settings, as far as this file changed them. Program included. */
  reset(channel) {
    const c = this.channels.get(channel);
    if (!c) return [];
    const cc = (n, v) => [0xb0 | channel, n, v];
    const out = [];
    // Pitch bend range 2 semitones, fine and coarse tuning at their centre.
    for (const [lsb, coarse, fine] of [[0, 2, 0], [1, 64, 0], [2, 64, 0]]) if (c.rpn.has(`rpn:0:${lsb}`)) out.push(cc(101, 0), cc(100, lsb), cc(6, coarse), cc(38, fine));
    if (c.rpn.size) out.push(cc(101, 127), cc(100, 127));
    out.push(cc(121, 0));
    if (c.bend) out.push([0xe0 | channel, 0, 64]); // for synths that do not reset the bend with CC 121
    if (c.controllers.has(64)) out.push(cc(64, 0));
    for (const [n] of c.controllers) if (POWER_ON[n] !== undefined) out.push(cc(n, POWER_ON[n]));
    if (c.bank) out.push(cc(0, 0), cc(32, 0));
    if (c.program !== null) out.push([0xc0 | channel, 0]);
    return out;
  }
}
