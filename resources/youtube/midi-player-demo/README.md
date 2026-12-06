# YouTube demo: online MIDI player (practice controls, WAV export, file hand-off)

- **Video:** `midi-player-demo.mp4`, 1280×720, H.264 with AAC stereo audio at 48 kHz, 47 s, −14.6 LUFS integrated.
  - Re-recorded on December 6, 2026 from the live site (https://music-software-development.com/tools/midi-player/) after the sprint 7 release, so it shows the current player: speed, A–B loop, transpose, mute, WAV export and "Do more with this file" (now 9 tools, including the stuck note fixer).
  - `record.cjs` drives the page and writes the time of every step and caption (`timing.json`). `build-video.sh` muxes the MP4 and writes the captions file. Captions are also burned into the picture.
  - **Audio is the page's own sound, recorded during the take.** The recorder wraps the page's Web Audio output, so what you hear is exactly what the player played at that moment: 75% speed, the loop, +3 semitones, then the drums muted. Under the closing captions, the WAV file the video saves (original speed and key, drums muted) plays quietly and fades out.
  - Everything is the site's built-in preview synth playing its original sample song. There is no third-party music, sample or voice, so there is nothing to license and no Content ID risk.
- **Checked against the recording:**
  - Sound starts 0.04 s after Play is pressed (the player schedules notes 60 ms ahead) and stops within 0.03 s of Pause.
  - Frames at each caption show the matching state: speed 75%, the loop status, transpose +3, channel 10 muted, the saved WAV message, and MIDI cleanup opened with the same file.
- **Captions:** `midi-player-demo.en.srt` (English, 13 cues, from `timing.json`). Upload it in YouTube Studio under Subtitles.
- **Thumbnail:** `thumbnail-1280x720.png` (1280×720, 91 KB), made by `thumbnail.cjs`: the live player's real piano roll with a loop marked, beside "Slow down. Loop. Transpose." and "Free · no upload · export WAV".
- **Copy-paste files:** `title.txt`, `description.txt` and `tags.txt` hold exactly the text below.
- **Not uploaded:** this session has no YouTube access, and nothing here claims an upload. The owner uploads it, then adds the video URL to GitHub issue #5.

To re-record after the player changes: `node record.cjs /tmp/rec && bash build-video.sh /tmp/rec` (needs Playwright's Chromium, ffmpeg and Node).

## What the video says, and why it is accurate

| Claim | Where it comes from |
| --- | --- |
| Slow down, loop, transpose | Practice controls added December 5 (speed 50–150%, A–B loop with bar snap, ±12 semitones; drums never move) |
| "Save as WAV: original speed and key, only the channels you hear" | The WAV export ignores the practice settings by design and leaves out muted channels |
| "Open the same file in other tools without choosing it again" | The hub lists 9 MIDI tools (MIDI to WAV is left out because the player exports WAV itself). The caption gives no number, so it stays true when tools are added. |
| "Nothing is uploaded" | Files are read in the browser; the hand-off uses sessionStorage in the same tab |

The earlier version said "Download exactly what you hear as a WAV file". That stopped being true once speed and transpose existed, so it was replaced.

## Upload settings

- Visibility: Public. Category: Science & Technology. Language: English. Made for kids: No.
- Captions: upload `midi-player-demo.en.srt` as English.
- License: Standard YouTube License. Altered or synthetic content: No (a screen recording of a real tool).

## Title (65 characters; owner-approved December 6)

Free Online MIDI Player – Slow Down, Loop, Transpose & Export WAV

## Description

Play any MIDI (.mid) file in your browser and practise with it: slow it down, loop a passage, transpose it to your key, mute or solo channels, then save it as a WAV file. Free, no sign-up, and your file is never uploaded.

▶ Try it: https://music-software-development.com/tools/midi-player/?utm_source=youtube&utm_medium=organic_video&utm_campaign=midi_musicxml_demos&utm_content=midi-player

0:00 Play a MIDI file on a piano roll
0:10 Slow down, loop and transpose
0:25 Mute drums, save as WAV, open in other tools

In this demo:
• Load the built-in sample song, or drop in your own .mid file
• Speed 50–150%, an A–B loop that snaps to bar lines, and transpose ±12 semitones (drums stay put)
• Mute or solo any channel, such as the drums on channel 10
• Download as WAV: the original speed and key, with only the channels you can hear
• Open the same file in the MIDI cleanup, stuck note fixer, transposer, tempo changer, analyzer and more without choosing it again

The built-in synth is a simple preview, so your DAW's instruments will sound different. To save a slower or transposed file, use the free MIDI tempo changer or MIDI transposer on the same site.

## Chapters

The three timestamps in the description become YouTube chapters (each is at least 10 seconds long and the first starts at 0:00).

## Tags

midi player, online midi player, play midi file, midi piano roll, slow down midi, loop midi, transpose midi, midi to wav, midi practice, browser midi player

## Script (captions as recorded)

| Time | Caption |
| --- | --- |
| 0:00 | Have a MIDI file you can’t preview? Play it online, free. |
| 0:03 | Load the sample song, or drop in your own .mid file. Nothing is uploaded. |
| 0:05 | Every bar on the piano roll is a note |
| 0:09 | Practise a part: slow it down to 75% |
| 0:13 | Loop a passage: set the start and end, snapped to bar lines |
| 0:17 | Looping 0:04.8 (bar 3) to 0:08.8 (end of bar 4) |
| 0:21 | Transpose to your key, up or down 12 semitones; drums stay put |
| 0:25 | Mute or solo any channel, for example the drums on channel 10 |
| 0:29 | Save as WAV: original speed and key, only the channels you hear |
| 0:32 | Saved: sample-song.wav: 0:09.8, 23 notes, 0.8 MB. |
| 0:35 | Open the same file in other tools without choosing it again, such as MIDI cleanup |
| 0:39 | Cleanup opened it straight away: sample-song.mid |
| 0:42 | Free online MIDI player: music-software-development.com/tools/midi-player/ |
