# YouTube demo: online MIDI player with WAV export

- **Video:** `midi-player-demo.mp4`, 1280×720, H.264 with AAC stereo audio, 31 s.
  - Recorded on December 5, 2026 from the live site (https://music-software-development.com/tools/midi-player/) with Playwright, using `record.cjs`, which also writes the timing of each step and caption (`timing.json`). The captions are burned into the picture.
  - **Audio:** the site's own preview synth playing its original built-in sample song (generated in the browser by `makeSampleMidi()` in this repository), exported with the player's **Download as WAV** button: the full band while the video plays, the drums-muted export from the moment channel 10 is muted, and the drums-muted export again, quieter, under the closing captions. No third-party music, samples or voice, so there is nothing to license and no Content ID risk from other rights holders. Both exports were level-matched (gain 0.2 on the drums-muted export, which the player normalizes separately) so the mute is heard as the drums dropping out, not as a jump in volume.
- **Captions:** `midi-player-demo.en.srt` (English, 7 cues, timed from `timing.json`). Upload it in YouTube Studio under Subtitles so the text is searchable and readable on phones; the burned-in captions stay as well.
- **Thumbnail:** `thumbnail-1280x720.png`, a frame of the piano roll playing. Replace it with a designed thumbnail if you have one.
- **Not uploaded:** this session has no YouTube access, and nothing here claims an upload. The owner or ChatGPT Work uploads it, then adds the video URL to GitHub issue #5.

## Upload settings

- Visibility: Public. Category: Science & Technology. Language: English. Made for kids: No.
- Captions: upload `midi-player-demo.en.srt` as English.
- License: Standard YouTube License. Altered or synthetic content: No (a screen recording of a real tool).

## Title (79 characters)

Online MIDI Player: Play a MIDI File, See the Piano Roll and Export WAV (Free)

## Description

Play any MIDI (.mid) file in your browser, watch every note on a piano roll, mute or solo channels, and download what you hear as a WAV file. It's free, there's no sign-up, and your file is never uploaded.

▶ Try it: https://music-software-development.com/tools/midi-player/?utm_source=youtube&utm_medium=organic_video&utm_campaign=midi_musicxml_demos&utm_content=midi-player

In this demo:
• Load the built-in sample song, or drop in your own .mid file
• Every bar on the piano roll is a note; click the roll to jump
• Mute or solo a channel, such as the drums on channel 10
• Download as WAV exports only the channels you can hear

The built-in synth is a preview, so your DAW's instruments will sound different. For fixing files, see the free MIDI tempo changer, track splitter, MIDI to WAV converter and MIDI file analyzer on the same site.

## Tags

midi player, online midi player, midi player online, play midi file, midi piano roll, midi to wav, midi file viewer, browser midi player

## Script (captions as recorded)

| Time (approx.) | Caption |
| --- | --- |
| 0:00 | Have a MIDI file you can't preview? Play it online, free. |
| 0:05 | Load the sample song (or drop in your own .mid file) |
| 0:07 | Every bar on the piano roll is a note. Nothing is uploaded. |
| 0:12 | Mute or solo any channel, for example the drums on channel 10 |
| 0:16 | Download exactly what you hear as a WAV file |
| 0:20 | Saved: sample-song.wav: 0:09.8, 23 notes, 0.8 MB. |
| 0:24 | Free online MIDI player: music-software-development.com/tools/midi-player/ |

YouTube chapters were left out: they need at least 10 seconds per chapter, which this 31-second video cannot meet.
