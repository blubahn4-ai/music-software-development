#!/usr/bin/env python3
"""Generate an original paired MIDI and MusicXML lesson using only Python."""

import struct
import xml.etree.ElementTree as ET
from pathlib import Path

PPQ = 480
MICROSECONDS_PER_BEAT = 625_000
OUT = Path(__file__).resolve().parent
TWO_BEATS = 2 * PPQ
BAR = 4 * PPQ


def vlq(number):
    result = [number & 0x7F]
    number >>= 7
    while number:
        result.insert(0, 0x80 | (number & 0x7F))
        number >>= 7
    return bytes(result)


def chunk(name, payload):
    return name + struct.pack(">I", len(payload)) + payload


def midi_bytes():
    tempo = b"\x00\xff\x51\x03" + MICROSECONDS_PER_BEAT.to_bytes(3, "big")
    meter = b"\x00\xff\x58\x04\x04\x02\x18\x08"
    # Beats 1–2 E4, beats 3–6 G4, beat 7 rest, beat 8 D4.
    notes = ((0, TWO_BEATS, 64), (TWO_BEATS, BAR, 67), (7 * PPQ, PPQ, 62))
    events = bytearray()
    previous_end = 0
    for start, duration, pitch in notes:
        events.extend(vlq(start - previous_end) + bytes((0x90, pitch, 80)))
        events.extend(vlq(duration) + bytes((0x80, pitch, 0)))
        previous_end = start + duration
    end = b"\x00\xff\x2f\x00"
    return (
        chunk(b"MThd", struct.pack(">HHH", 1, 2, PPQ))
        + chunk(b"MTrk", tempo + meter + end)
        + chunk(b"MTrk", bytes(events) + end)
    )


def child(parent, name, value=None, **attributes):
    element = ET.SubElement(parent, name, attributes)
    element.text = value
    return element


def score_note(measure, step, duration, note_type, tie=None):
    note = child(measure, "note")
    if step is None:
        child(note, "rest")
    else:
        pitch = child(note, "pitch")
        child(pitch, "step", step)
        child(pitch, "octave", "4")
    child(note, "duration", str(duration))
    if tie:
        child(note, "tie", type=tie)
    child(note, "type", note_type)
    if tie:
        child(child(note, "notations"), "tied", type=tie)


def musicxml_bytes():
    root = ET.Element("score-partwise", version="4.0")
    child(root, "movement-title", "Across the barline")
    part_list = child(root, "part-list")
    child(child(part_list, "score-part", id="P1"), "part-name", "Piano")
    part = child(root, "part", id="P1")
    first = child(part, "measure", number="1")
    attr = child(first, "attributes")
    child(attr, "divisions", "1")
    child(child(attr, "key"), "fifths", "0")
    meter = child(attr, "time")
    child(meter, "beats", "4")
    child(meter, "beat-type", "4")
    clef = child(attr, "clef")
    child(clef, "sign", "G")
    child(clef, "line", "2")
    child(first, "sound", tempo="96")
    score_note(first, "E", 2, "half")
    score_note(first, "G", 2, "half", "start")

    second = child(part, "measure", number="2")
    score_note(second, "G", 2, "half", "stop")
    score_note(second, None, 1, "quarter")
    score_note(second, "D", 1, "quarter")
    ET.indent(root, space="  ")
    return ET.tostring(root, encoding="utf-8", xml_declaration=True) + b"\n"


if __name__ == "__main__":
    (OUT / "across-the-barline.mid").write_bytes(midi_bytes())
    (OUT / "across-the-barline.musicxml").write_bytes(musicxml_bytes())
