# Across the Barline

A five-second original phrase in two formats for a classroom or a reproducible
MIDI bug report. The notation writes the G4 as two tied half notes crossing the
barline. The MIDI file represents it with one Note On and one Note Off.

1. Download [across-the-barline.mid](across-the-barline.mid) and open it in the
   [browser MIDI analyzer](https://music-software-development.com/tools/midi-file-analyzer/).
   Select the note track and look for MIDI note 67. The analyzer reads it locally.
2. Download [across-the-barline.musicxml](across-the-barline.musicxml) and open
   it in a notation editor or a text editor. Compare the two G4 notes and their
   `tie` and `tied` markers. Use the
   [MusicXML guide](https://music-software-development.com/musicxml-basics/)
   to find the two measures and read their durations.
3. Ask students why the analyzer reports three sounding notes while the score
   contains four pitched note elements. Have them find the quarter rest and
   calculate the length of the silence at 96 BPM.

| Event | MIDI pitch | Start tick | End tick |
| --- | ---: | ---: | ---: |
| E4 | 64 | 0 | 960 |
| G4, tied across the barline | 67 | 960 | 2880 |
| D4 | 62 | 3360 | 3840 |

The MIDI header declares format 1, two tracks and 480 ticks per quarter note.
The barline is at tick 1920. The rest is 480 ticks or 0.625 seconds. The tempo
track contains the 96 BPM and 4/4 events. Playback duration is five seconds.

Run `python3 make_phrase.py` in this directory to regenerate both files.
Python's standard library is sufficient. The generator and both original
fixtures are offered under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
This dedication applies to the three files in this pack.
