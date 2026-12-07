# Directory and list submissions — ready to send, not sent (December 6, 2026)

> **Update, December 7 (sprint 8):** PR A's description is out of date since the player gained falling notes, per-track volume and the sustain pedal. Use the refreshed line in `docs/GROWTH-SPRINT-8-2026-12-07.md` (section *Promotion*).

Prepared for growth sprint 7. **Nothing here has been submitted.** Each submission needs the owner's approval, and is made from the owner's own GitHub account or email. There are no paid listings, no reciprocal-link requests and no bulk outreach. Each entry describes only what the tool does today.

The rules below were read from each publisher's own files on December 6, 2026. Where the rules could not be read, that is stated.

## 1. Awesome WebAudio (github.com/notthetup/awesome-webaudio)

**Rules (from `contributing.md`):**
- Search previous suggestions first.
- Make one pull request per suggestion.
- Use AP-style title case and the format `[Name](link) - Description.`
- Add new links at the bottom of the relevant category.
- Give the pull request and commit a useful title. The commit body should contain a link to the repository.
- Remove trailing whitespace.
- The list is active: the last merge was on November 30, 2026.

**Duplicate check:** no entry links to music-software-development.com.

**Note on the repository link:** this site's repository is private, so the commit body can only link to the site itself. Many existing entries are websites without a repository (for example Online Sequencer and AudioNodes). If the maintainer asks for a repository, say it is not public.

### PR A: the MIDI player (section **Packages → Apps**, add as the last line)

```markdown
- [MIDI Player With Piano Roll](https://music-software-development.com/tools/midi-player/) - Plays MIDI files through a small Web Audio synth with a scrolling piano roll, slow-down, A–B loop, transpose, per-channel mute and solo, and WAV export; files are read locally and never uploaded.
```

- **PR title:** `Add MIDI Player With Piano Roll to Apps`
- **Commit message:**
  ```
  Add MIDI Player With Piano Roll to Apps

  https://music-software-development.com/tools/midi-player/
  ```
- **PR body:**
  > Free browser MIDI player built on the Web Audio API: a lookahead scheduler drives oscillator voices, and WAV export renders the same voices in an OfflineAudioContext. No sign-up, no upload, no ads.

### PR B: Web Audio timing guide (section **Resources → Tutorials**, add as the last line). Send only after PR A is resolved.

```markdown
- [Web Audio Scheduling and Timing](https://music-software-development.com/web-audio-timing/) - How to play notes on time with a lookahead scheduler, why setTimeout alone drifts, and how to convert MIDI ticks to AudioContext time, with runnable examples.
```

- **PR title:** `Add Web Audio Scheduling and Timing to Tutorials`
- **Commit message:** same pattern as PR A, with the guide's URL.

Before sending PR B, open https://music-software-development.com/web-audio-timing/ and confirm that each claim in the description is still covered on the page.

## 2. Awesome JavaScript Audio (github.com/sc0ttj/awesome-javascript-audio)

**Rules:** the list has no contributing file. Its README is the only guide, and it shows this style: `- [name](link) - short lowercase description`, grouped under headings. Outside pull requests are merged (the last merge was #9 on November 18, 2026). Follow the style of the neighbouring lines and send one pull request per entry.

**Duplicate check:** no entry links to music-software-development.com.

### PR C: MIDI file analyzer (section **Developer tools**, add as the last line)

```markdown
- [MIDI file analyzer](https://music-software-development.com/tools/midi-file-analyzer/) - parse a .mid file in the browser and inspect every chunk, track and event (running status, meta events, SysEx), with a tempo map and a stuck-note check; nothing is uploaded
```

- **PR title:** `Add MIDI file analyzer to Developer tools`

### PR D: Web MIDI guide (section **Articles and videos → Web MIDI API**, add as the last line). Send only after PR C is resolved.

```markdown
- [Web MIDI API guide](https://music-software-development.com/web-midi-api/) - permissions, device hot-plugging, timestamps, sending a panic, and a live message monitor you can try in the page
```

- **PR title:** `Add Web MIDI API guide to Articles`

Before sending, confirm on the live page that each listed topic (permissions, hot-plugging, timestamps, panic, monitor) still has a section.

## 3. MusicXML software list (musicxml.com/software)

**Rules: not verified.** musicxml.com could not be reached from this environment, neither directly nor through the web-fetch tool. A web search found the list itself (more than 260 applications per MakeMusic's page), but no published submission procedure. Before sending anything, the owner should open https://www.musicxml.com/software/ and use whatever contact or submission route it gives. If there is none, the W3C Music Notation Community Group (github.com/w3c/musicxml) is the place to ask.

**Entry text** (adapt it to the page's format; each tool runs in the browser, is free, and needs no account):

> **Music Software Development — free MusicXML browser tools** (https://music-software-development.com/tools/). Web application.
> - **MIDI to MusicXML converter**: writes MusicXML 4.0 (partwise) from a Standard MIDI File, with quantized rhythms, voices, key, time and tempo.
> - **MusicXML to MIDI converter**: reads .musicxml and compressed .mxl and writes a Standard MIDI File.
> - **MusicXML validator**: checks a file against the official MusicXML 4.0 schema in the browser and explains each error.
> - **MusicXML measure checker**: finds measures whose note durations do not add up to the time signature, including pickups and multiple voices.
>
> All processing is local; files are never uploaded.

Check each claim against the live tool pages before sending, especially the MusicXML version and the support for compressed .mxl.

## Not prepared (from sprint 6 research)

- **AlternativeTo:** needs a free account, review can take months, and the link is nofollow.
- **KVR product database:** needs a verified developer account.

Both are owner decisions. No text is prepared unless requested.
