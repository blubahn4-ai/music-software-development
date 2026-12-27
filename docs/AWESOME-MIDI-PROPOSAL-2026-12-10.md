# Proposed contribution: awesome-midi (DRAFT, not submitted)

**Status: draft for owner approval. Nothing has been submitted, and no pull request or issue exists.**

Target: https://github.com/westonsoftware/awesome-midi (a list repo: README, LICENSE and .gitignore; latest commit "Refreshed the page structure").

## Guideline check

- The README says "Contributions are welcome! If you wish to contribute to this list, please read the contribution guidelines first."
- The repository has no CONTRIBUTING file, no `.github` folder, and no pull request template (checked on the read-only clone at commit 94a793c).
- Conclusion: there are no written rules to follow beyond the README's own format. The proposal below follows the list format of the nearest section.

## Where it fits

The nearest existing section is **Web MIDI → Tools**, which currently has one entry, and **MIDI Utilities**, which lists audio-to-MIDI converters. Our tools are browser-only MIDI file tools, not controllers or converters from audio. **Web MIDI → Tools** is the better fit. Our site does not implement Web MIDI output, so the entry must not imply it does.

## Proposed entry (one line, matching the list's style)

```
- [Music Software Development MIDI tools](https://music-software-development.com/tools/midi-player/) 🎹 - Free browser tools for MIDI files: a piano-roll player with mute, solo, loop and WAV export, plus a byte-level MIDI file analyzer. Files stay on your device.
```

### Claim check against our pages (source: site/pages)

| Claim in entry | Where it is stated | Status |
| --- | --- | --- |
| Free browser tools for MIDI files | player description: "Play MIDI files online for free, with no account" | verified in source |
| Piano-roll player with mute, solo, loop, WAV export | player description: "Watch a piano roll or falling notes, slow down, loop, mute or solo tracks and export WAV" | verified in source |
| Byte-level MIDI file analyzer | analyzer description: "every event with byte offsets" | verified in source |
| Files stay on your device | player description: "Files stay on your…" (truncated in grep); analyzer: "nothing is uploaded" | verified in source |
| Not a Web MIDI output tool | we have no Web MIDI output | not claimed |

Before submitting, the owner should re-check the exact wording of the player's "files stay on your device" sentence on the live site (the sandbox could not reach the live site).

## Why this is legitimate

- It is one entry in the list's existing style, in the section that fits.
- It describes what the tools do and does not compare them to competitors.
- It is free to list, needs no reciprocal link, and needs no payment.
- It is not a bulk submission, and it does not add other sites from our network.

## Owner decision needed

Approve or decline this one entry. If approved, the owner (or an account the owner controls) should open the pull request, since this session has read-only access to that repository. Do not submit it through automation without approval.
