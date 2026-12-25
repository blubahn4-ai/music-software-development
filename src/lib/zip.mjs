// Reads files out of a ZIP archive, such as a compressed MusicXML (.mxl) file. No DOM.
// Supports stored (0) and deflated (8) entries. Inflation uses the platform's DecompressionStream
// ('deflate-raw'), available in current browsers and Node 18+; tests may pass their own inflate function.

export class ZipError extends Error {
  constructor(message) { super(message); this.name = 'ZipError'; }
}

/** Lists entries: [{ name, method, compressedSize, size, offset }]. */
export function listZip(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new ZipError('Not a ZIP archive: no end-of-central-directory record');
  const count = view.getUint16(eocd + 10, true);
  let at = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder();
  const entries = [];
  for (let n = 0; n < count; n++) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== 0x02014b50) throw new ZipError('Damaged ZIP central directory');
    const method = view.getUint16(at + 10, true);
    const compressedSize = view.getUint32(at + 20, true);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    const offset = view.getUint32(at + 42, true);
    entries.push({ name: decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength)), method, compressedSize, size, offset });
    at += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

async function platformInflate(data) {
  if (typeof DecompressionStream === 'undefined') throw new ZipError('This browser cannot decompress ZIP files');
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Returns the bytes of one entry. */
export async function readZipEntry(input, entry, inflate = platformInflate) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(entry.offset, true) !== 0x04034b50) throw new ZipError(`Damaged ZIP entry ${entry.name}`);
  const start = entry.offset + 30 + view.getUint16(entry.offset + 26, true) + view.getUint16(entry.offset + 28, true);
  const data = bytes.subarray(start, start + entry.compressedSize);
  if (entry.method === 0) return data.slice();
  if (entry.method === 8) return inflate(data);
  throw new ZipError(`Unsupported ZIP compression method ${entry.method} for ${entry.name}`);
}

// ---------------------------------------------------------------- writing

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
/** CRC-32 as used by ZIP. */
export function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * A ZIP archive with stored (uncompressed) entries. `files` is [[name, string | Uint8Array]].
 * MIDI and MusicXML compress little enough that storing keeps this small and dependency-free.
 * The date is fixed (2026-12-04) so the same input always gives the same bytes.
 * Throws RangeError past the limits of the format (65,534 files, 4 GB), where the archive would be unreadable.
 */
export function writeStoredZip(files) {
  if (files.length > 0xfffe) throw new RangeError(`A ZIP file can hold at most 65,534 files; this one would need ${files.length.toLocaleString('en')}.`);
  const enc = new TextEncoder();
  const local = [];
  const central = [];
  let offset = 0;
  const u16 = (v) => [v & 0xff, (v >> 8) & 0xff];
  const u32 = (v) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff];
  for (const [name, content] of files) {
    const data = typeof content === 'string' ? enc.encode(content) : content;
    const nameBytes = enc.encode(name);
    const crc = crc32(data);
    const common = [...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(((2026 - 1980) << 9) | (12 << 5) | 4), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nameBytes.length), ...u16(0)];
    const header = [0x50, 0x4b, 0x03, 0x04, ...common, ...nameBytes];
    central.push([0x50, 0x4b, 0x01, 0x02, ...u16(20), ...common, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset), ...nameBytes]);
    local.push(Uint8Array.from(header), data);
    offset += header.length + data.length;
    if (offset > 0xf0000000) throw new RangeError('The files are too large for one ZIP file.');
  }
  const dir = Uint8Array.from(central.flat());
  const end = Uint8Array.from([0x50, 0x4b, 0x05, 0x06, ...u16(0), ...u16(0), ...u16(central.length), ...u16(central.length), ...u32(dir.length), ...u32(offset), ...u16(0)]);
  const out = new Uint8Array(offset + dir.length + end.length);
  let at = 0;
  for (const part of [...local, dir, end]) { out.set(part, at); at += part.length; }
  return out;
}
