// Non-JavaScript examples shown on the guides. They are kept here as strings so the page and
// test/guides.test.mjs use exactly the same text: the tests compile/run them when gcc or python3 exists.

/** C: VLQ encode/decode for Standard MIDI Files (/midi-files/). */
export const C_VLQ = String.raw`#include <stddef.h>
#include <stdint.h>

/* Writes value (0..0x0FFFFFFF) as a VLQ into out; returns the byte count (1-4). */
size_t vlq_write(uint32_t value, uint8_t out[4]) {
    uint8_t tmp[4];
    size_t n = 0;
    do {
        tmp[n++] = value & 0x7F;
        value >>= 7;
    } while (value != 0 && n < 4);
    for (size_t i = 0; i < n; i++)          /* most significant group first */
        out[i] = tmp[n - 1 - i] | (i + 1 < n ? 0x80 : 0x00);
    return n;
}

/* Reads a VLQ; returns bytes consumed, or 0 if it is truncated or longer than 4 bytes. */
size_t vlq_read(const uint8_t *in, size_t available, uint32_t *value) {
    uint32_t v = 0;
    for (size_t i = 0; i < 4 && i < available; i++) {
        v = (v << 7) | (in[i] & 0x7F);
        if ((in[i] & 0x80) == 0) {
            *value = v;
            return i + 1;
        }
    }
    return 0;
}
`;

/** Python (standard library only): writes the one-beat middle C file from /midi-files/. */
export const PY_WRITE_MIDI = String.raw`import struct

def vlq(value):
    out = [value & 0x7F]
    value >>= 7
    while value:
        out.insert(0, (value & 0x7F) | 0x80)
        value >>= 7
    return bytes(out)

def write_midi(path, events, ppq=480):
    """events: (absolute_tick, bytes) pairs for one track, written as format 0."""
    body, last = b"", 0
    for tick, data in sorted(events, key=lambda e: e[0]):  # stable sort
        body += vlq(tick - last) + bytes(data)
        last = tick
    body += b"\x00\xFF\x2F\x00"  # End of Track
    with open(path, "wb") as f:
        f.write(b"MThd" + struct.pack(">IHHH", 6, 0, 1, ppq))
        f.write(b"MTrk" + struct.pack(">I", len(body)) + body)

tempo = 500_000  # microseconds per quarter note = 120 BPM
write_midi("middle-c-one-beat.mid", [
    (0, [0xFF, 0x51, 0x03, *tempo.to_bytes(3, "big")]),
    (0, [0x90, 60, 100]),   # Note On, channel 1, middle C, velocity 100
    (480, [0x80, 60, 0]),   # Note Off one quarter note later
])
`;

/** Python: decode a MIDI message from raw bytes (/midi-messages/). */
export const PY_DESCRIBE = String.raw`def describe(msg):
    status = msg[0]
    kind, channel = status >> 4, (status & 0x0F) + 1
    if kind == 0x9 and msg[2] > 0:
        return f"Note On ch{channel} note={msg[1]} vel={msg[2]}"
    if kind in (0x8, 0x9):
        return f"Note Off ch{channel} note={msg[1]}"
    if kind == 0xB:
        return f"CC ch{channel} controller={msg[1]} value={msg[2]}"
    if kind == 0xC:
        return f"Program Change ch{channel} program={msg[1]}"
    if kind == 0xE:
        return f"Pitch Bend ch{channel} bend={(msg[1] | msg[2] << 7) - 8192}"
    return f"other: {bytes(msg).hex(' ')}"

print(describe([0x90, 60, 100]))   # Note On ch1 note=60 vel=100
print(describe([0x91, 60, 0]))     # Note Off ch2 note=60
print(describe([0xE0, 0x00, 0x40]))  # Pitch Bend ch1 bend=0
print(describe([0xE0, 0x7F, 0x7F]))  # Pitch Bend ch1 bend=8191
`;
