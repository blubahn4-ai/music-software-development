// Lyrics from MIDI and karaoke (.kar) files: finds the words, joins syllables into timed lines and writes LRC, SRT or
// plain text. DOM-free; tested in Node (test/midi-lyrics.test.mjs).
import { decodeText, singlePattern, tempoMap } from '../lib/smf.mjs';

/** Text encodings karaoke files are often written in. The MIDI file itself does not say which one it uses. */
export const ENCODINGS = [
  ['auto', 'Automatic'], ['windows-1252', 'Western (Windows-1252)'], ['windows-1250', 'Central European (Windows-1250)'],
  ['windows-1251', 'Cyrillic (Windows-1251)'], ['shift_jis', 'Japanese (Shift JIS)'], ['gbk', 'Chinese, simplified (GBK)'],
  ['big5', 'Chinese, traditional (Big5)'], ['euc-kr', 'Korean (EUC-KR)'],
];

const decode = (event, encoding) => (encoding === 'auto' ? decodeText(event.data) : new TextDecoder(encoding).decode(event.data));
const isMeta = (e, type) => e.kind === 'meta' && e.metaType === type;

/** Whether the file says that it is a karaoke file (an @K text event in any track). */
const isKaraoke = (smf) => smf.tracks.some((t) => t.events.some((e) => isMeta(e, 0x01) && /^@K/.test(e.text)));

/**
 * Every set of words in the file, best first: [{ track, type: 'lyric' | 'text', name, count }]. Lyric events (FF 05)
 * are always words. Text events (FF 01) are also used for remarks, so they count only when they look sung: the file
 * is marked as karaoke, the track is called Words or Lyrics, or the events start lines with / or \.
 */
export function lyricSources(smf, karaoke = isKaraoke(smf)) {
  const out = [];
  smf.tracks.forEach((t, track) => {
    const name = t.events.find((e) => isMeta(e, 0x03))?.text?.trim() ?? '';
    const lyric = t.events.filter((e) => isMeta(e, 0x05) && e.text.trim());
    const text = t.events.filter((e) => isMeta(e, 0x01) && e.text.trim() && !e.text.startsWith('@'));
    const timed = new Set(text.map((e) => e.tick)).size > 1;
    const sung = timed && (karaoke || /^(words|lyrics?)\b/i.test(name) || text.filter((e) => /^[\\/]/.test(e.text)).length > 1);
    if (lyric.length) out.push({ track, type: 'lyric', name, count: lyric.length });
    if (sung) out.push({ track, type: 'text', name, count: text.length });
  });
  return out.sort((a, b) => b.count - a.count || (a.type === 'lyric' ? -1 : 1) - (b.type === 'lyric' ? -1 : 1) || a.track - b.track);
}

/** The @T title lines of a karaoke file, in order (usually the song title, then the artist). */
export function karaokeTitles(smf, encoding = 'auto') {
  return smf.tracks.flatMap((t) => t.events).filter((e) => isMeta(e, 0x01) && e.text.startsWith('@T')).map((e) => decode(e, encoding).slice(2).trim()).filter(Boolean);
}

/** Splits one event's text into pieces of words and break marks: 'a/b' → ['a', '/', 'b']. */
function pieces(text, slashes) {
  const parts = text.replace(/\r\n/g, '\n').split(slashes ? /([\\/\r\n])/ : /([\r\n])/);
  return parts.filter((p) => p !== '');
}

/** Longest line, in characters, when the file marks no line ends and lines have to be guessed. */
export const GUESS_LINE = 40;

/**
 * Timed lines from one source: { lines: [{ start, end, text, verse, words: [{ time, text }] }], guessed }.
 * `verse` marks the first line after a verse break; `guessed` says the file had no line breaks of its own.
 */
export function buildLines(smf, source, { encoding = 'auto' } = {}) {
  const map = tempoMap(smf);
  const type = source.type === 'lyric' ? 0x05 : 0x01;
  const events = smf.tracks[source.track].events
    .filter((e) => isMeta(e, type) && !(type === 0x01 && e.text.startsWith('@')))
    .map((e) => ({ time: map.ticksToSeconds(e.tick), text: decode(e, encoding).replace(/\0/g, '') }));
  const slashes = source.type === 'text' || events.filter((e) => /^[\\/]/.test(e.text)).length > 1;
  const counts = { '/': 0, '\\': 0, '\r': 0, '\n': 0 };
  for (const e of events) for (const p of pieces(e.text, slashes)) if (p in counts) counts[p]++;
  // Files disagree about which mark ends a line and which ends a verse. Verses are longer than lines, so the rarer one is the verse.
  const rarer = (a, b) => (counts[a] && counts[b] ? (counts[a] < counts[b] ? a : b) : null);
  // A file that leaves empty lines between verses says so itself.
  const doubled = /\n\n|\r\r/.test(events.map((e) => e.text.replace(/\r\n/g, '\n')).join(''));
  const verseMarks = new Set([rarer('\\', '/'), doubled ? null : rarer('\n', '\r')].filter(Boolean));
  const spaced = events.some((e) => /^[\\/\r\n]*\s*\S+\s$|^[\\/\r\n]* +\S/.test(e.text));

  const lines = [];
  let line = null;
  let verse = false;
  const close = () => { if (line?.words.some((w) => w.text.trim())) lines.push(line); line = null; };
  let breaks = 0; // marks in a row, also across events
  for (const e of events) {
    for (const p of pieces(e.text, slashes)) {
      if (p in counts) {
        if (line || lines.length) { if (verseMarks.has(p) || breaks > 0) verse = true; }
        close();
        breaks++;
        continue;
      }
      breaks = 0;
      if (!line) {
        if (!p.trim()) continue;
        line = { start: e.time, verse: verse && lines.length > 0, words: [] };
        verse = false;
      }
      line.words.push({ time: e.time, text: p });
    }
  }
  close();

  const marked = Object.values(counts).some(Boolean);
  for (const l of lines) joinSyllables(l, spaced);
  const guessed = !marked && lines.length === 1 && lines[0].words.length > 1;
  const result = guessed ? guessLines(lines[0].words) : lines;
  result.forEach((l, i) => {
    l.text = l.words.map((w) => w.text).join('').replace(/\s+/g, ' ').trim();
    const last = l.words.at(-1).time;
    const next = result[i + 1]?.start ?? Infinity;
    l.end = Math.max(l.start, Math.min(next, last + 4));
  });
  return { lines: result.filter((l) => l.text), guessed };
}

/** Scripts written without spaces between words. */
const UNSPACED = /[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff]$/;

/** Turns stored syllables into printable ones: a trailing hyphen joins, and files without any spaces get them. */
function joinSyllables(line, spaced) {
  const { words } = line;
  words.forEach((w, i) => {
    const last = i === words.length - 1;
    if (!last && /\S-$/.test(w.text)) w.text = w.text.slice(0, -1);
    else if (!spaced && !last && !UNSPACED.test(w.text)) w.text += ' ';
  });
}

/** Without line marks: a new line after a pause of 1.5 seconds or more, or before a word that would pass GUESS_LINE. */
function guessLines(words) {
  const out = [];
  let line = null;
  let length = 0;
  words.forEach((w, i) => {
    const before = words[i - 1];
    const wordStart = !before || /\s$/.test(before.text) || /^\s/.test(w.text);
    if (!line || w.time - before.time >= 1.5 || (wordStart && length + w.text.trim().length > GUESS_LINE)) {
      line = { start: w.time, verse: false, words: [] };
      length = 0;
      out.push(line);
    }
    line.words.push(w);
    length += w.text.length;
  });
  return out;
}

/** The tracks of a format 2 file are separate patterns, each with its own words and tempo; other files are one song. */
export const patternCount = (file) => (file.format === 2 ? file.tracks.length : 1);

/** For each pattern, whether it holds words. A karaoke mark in any track counts for the whole file. */
export function patternsWithLyrics(file) {
  const karaoke = isKaraoke(file);
  return Array.from({ length: patternCount(file) }, (_, i) => lyricSources(patternCount(file) > 1 ? singlePattern(file, i) : file, karaoke).length > 0);
}

/**
 * Everything the page needs, for one `pattern` (0-based) of a format 2 file or for the whole of any other file.
 * Returns { sources, titles, lines, guessed }; `lines` is empty when there are no words. `track` in a source is the
 * track of the file, also when a pattern was chosen.
 */
export function extractLyrics(file, { index = 0, encoding = 'auto', pattern = 0 } = {}) {
  const patterns = patternCount(file);
  const chosen = patterns > 1 ? Math.max(0, Math.min(pattern, patterns - 1)) : 0;
  const smf = patterns > 1 ? singlePattern(file, chosen) : file;
  const sources = lyricSources(smf, isKaraoke(file));
  const source = sources[index];
  return {
    sources: sources.map((s) => ({ ...s, track: s.track + chosen })),
    titles: karaokeTitles(smf, encoding),
    ...(source ? buildLines(smf, source, { encoding }) : { lines: [], guessed: false }),
  };
}

// ---------------------------------------------------------------- output formats

const pad = (n, width = 2) => String(n).padStart(width, '0');

/** Seconds as an LRC time, mm:ss.xx (hundredths). */
export function lrcTime(seconds) {
  const cs = Math.round(Math.max(0, seconds) * 100);
  return `${pad(Math.floor(cs / 6000))}:${pad(Math.floor(cs / 100) % 60)}.${pad(cs % 100)}`;
}

/** Seconds as a SubRip time, hh:mm:ss,mmm. */
export function srtTime(seconds) {
  const ms = Math.round(Math.max(0, seconds) * 1000);
  return `${pad(Math.floor(ms / 3_600_000))}:${pad(Math.floor(ms / 60_000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
}

/** LRC text. `words: true` adds a <mm:ss.xx> time before each syllable (the "enhanced" form some players read). */
export function toLrc({ lines, titles = [] }, { words = false } = {}) {
  const head = titles[0] ? [`[ti:${titles[0].replace(/[[\]\r\n]/g, ' ').trim()}]`] : [];
  return [...head, ...lines.map((l) => `[${lrcTime(l.start)}]${words ? l.words.map((w) => `<${lrcTime(w.time)}>${w.text}`).join('').trimEnd() : l.text}`)].join('\n') + '\n';
}

/** SubRip subtitles. A line stays until the next one starts, or for up to 4 seconds after its last syllable. */
export function toSrt({ lines }) {
  return lines.map((l, i) => `${i + 1}\n${srtTime(l.start)} --> ${srtTime(Math.max(l.end, l.start + 0.1))}\n${l.text}\n`).join('\n');
}

/** Plain text, with an empty line between verses. */
export const toText = ({ lines }) => lines.map((l) => (l.verse ? '\n' : '') + l.text).join('\n') + '\n';

/** Index of the line being sung at `time`, or -1 before the first one. */
export function lineAt(lines, time) {
  let lo = 0;
  let hi = lines.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].start <= time + 1e-6) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}
